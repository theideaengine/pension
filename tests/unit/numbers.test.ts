import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { childlessSurcharge, figuresSummary, ukRatesName } from "@/lib/calculators/constants";
import { calculateGermanPension } from "@/lib/calculators/german-pension";

// A mocked database: every write is recorded; `rows` says what a "model.method" answers.
const db = vi.hoisted(() => ({
  calls: [] as Array<{ model: string; method: string; args: any }>, // eslint-disable-line @typescript-eslint/no-explicit-any
  rows: {} as Record<string, unknown>,
  prompt: "",
}));

vi.mock("@/lib/prisma", () => {
  const model = (name: string) =>
    new Proxy({}, { get: (_t, method: string) => async (args: { data?: object }) => {
      db.calls.push({ model: name, method, args });
      const key = `${name}.${method}`;
      if (key in db.rows) return db.rows[key];
      if (method === "findMany" || method === "groupBy") return [];
      if (method === "count") return 0;
      if (method.startsWith("find")) return null;
      return { id: "row-1", messages: [], ...args?.data };
    } });
  return { prisma: new Proxy({}, { get: (_t, name: string) => model(name) }) };
});

const session = { userId: "user-a", user: { id: "user-a", email: "a@example.com", name: null, role: "USER" } };
vi.mock("@/lib/auth", () => ({ getSession: async () => session, verifyAuth: async () => session }));
vi.mock("@/lib/authorize", () => ({ requireUser: async () => session, AuthError: class extends Error {} }));
vi.mock("@/lib/rateLimit", () => ({ aiChatRateLimit: {}, withRateLimit: async () => null }));
vi.mock("@/lib/logger", () => ({ logger: { info: () => undefined, warn: () => undefined, error: () => undefined, debug: () => undefined } }));
vi.mock("@/lib/ai", async () => {
  const { buildSystemPrompt } = await import("@/lib/ai/types");
  return {
    buildSystemPrompt,
    AIProviderError: class extends Error {},
    getAIOrchestrator: () => ({
      getAvailableProvider: async () => "test",
      stream: async function* (request: { systemPrompt: string }) {
        db.prompt = request.systemPrompt;
      },
    }),
  };
});

beforeEach(() => {
  db.calls = [];
  db.rows = {};
  db.prompt = "";
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const request = (path: string, body?: unknown) =>
  new NextRequest(`http://127.0.0.1:3174/api/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe("care surcharge without children", () => {
  const person = { birthDate: new Date("1965-05-10T00:00:00Z"), currentEntgeltpunkte: 40, childless: true };

  it("is 0.6 points to the end of 2026 and 0.9 from 2027", () => {
    expect(childlessSurcharge(new Date("2026-12-31T12:00:00Z"))).toBe(0.006);
    expect(childlessSurcharge(new Date("2027-01-01T00:00:00Z"))).toBe(0.009);
    const rate = (day: string) => {
      const r = calculateGermanPension({ ...person, asOf: new Date(day) });
      return r.healthAndCareDeduction / r.monthlyPension;
    };
    expect(rate("2026-12-31T12:00:00Z")).toBeCloseTo(0.0875 + 0.036 + 0.006, 4);
    expect(rate("2027-01-02T12:00:00Z")).toBeCloseTo(0.0875 + 0.036 + 0.009, 4);
  });
});

describe("the year a pension starts", () => {
  const share = (born: string) =>
    calculateGermanPension({ birthDate: new Date(`${born}T00:00:00Z`), currentEntgeltpunkte: 40, asOf: new Date("2026-12-29T12:00:00Z") }).taxablePercentage;

  it("is the month after the standard age is reached", () => {
    expect(share("1964-12-15")).toBeCloseTo(0.87, 6); // 67 in December 2031, first pension January 2032
    expect(share("1964-12-01")).toBeCloseTo(0.865, 6); // born on the 1st: December 2031
    expect(share("1964-11-15")).toBeCloseTo(0.865, 6);
  });
});

describe("the figures named under the calculators", () => {
  it("are those of the year the calculation uses", () => {
    expect(figuresSummary(new Date("2026-12-31T12:00:00Z")).germany).toMatchObject({ year: 2026, durchschnittsentgelt: 51944, beitragsbemessungsgrenze: 101400 });
    expect(figuresSummary(new Date("2027-01-01T12:00:00Z")).germany).toMatchObject({ year: 2027, durchschnittsentgelt: 53452, beitragsbemessungsgrenze: 106200 });
  });
});

describe("healthcare projection", () => {
  const year = new Date().getFullYear();
  const project = async (query: string) => {
    const { GET } = await import("@/app/api/healthcare/projections/route");
    return (await GET(request(`healthcare/projections?${query}`))).json();
  };
  const sum = (year: number, outOfPocket: number) => ({ year, _sum: { amount: outOfPocket, outOfPocket } });

  it("adds up exactly the years it names, with the raised costs the bars show", async () => {
    db.rows["healthcareExpense.findMany"] = [{ name: "Premium", category: "INSURANCE_PREMIUM", date: new Date(), outOfPocket: 100, frequency: "MONTHLY" }];
    const ten = await project("years=10&inflation=0");
    expect(ten.projections).toHaveLength(11);
    expect(ten.totalProjectedCost).toBe(12_000);
    const fifteen = await project("years=15&inflation=0");
    expect(fifteen.totalProjectedCost).toBe(10 * 1200 + 5 * 1800);
    expect(fifteen.projections[15].retirementProjectedCost).toBe(1800);
  });

  it("does not count the partly entered year as a full one", async () => {
    db.rows["healthcareExpense.groupBy"] = [sum(year - 2, 900), sum(year - 1, 1100), sum(year, 40)];
    expect(await project("years=5")).toMatchObject({ baseAnnualCost: 1000, baseFromThisYear: false });
  });

  it("says when this year is all there is", async () => {
    db.rows["healthcareExpense.groupBy"] = [sum(year, 40)];
    expect(await project("years=5")).toMatchObject({ baseAnnualCost: 40, baseFromThisYear: true });
  });
});

describe("property totals", () => {
  it("are your share, with the whole properties beside them", async () => {
    const property = (currency: string, currentValue: number, ownershipPercent: number, owed: number) => ({
      currency,
      currentValue,
      ownershipPercent,
      purchasePrice: currentValue,
      mortgages: owed ? [{ currency, currentBalance: owed }] : [],
    });
    db.rows["property.findMany"] = [property("EUR", 400_000, 50, 100_000), property("EUR", 100_000, 100, 0), property("USD", 200_000, 25, 0)];
    const { GET } = await import("@/app/api/properties/route");
    const { summary } = await (await GET()).json();
    expect(summary).toMatchObject({ totalValue: 300_000, totalMortgageBalance: 50_000, totalEquity: 250_000, wholeValue: 500_000, wholeEquity: 400_000 });
    expect(summary.otherCurrencies).toEqual({ USD: 50_000 });
  });
});

describe("the name of the UK rate", () => {
  it("is this year's only until the next tax year starts", () => {
    expect(ukRatesName("2026-04-06", new Date("2027-04-05T12:00:00Z"))).toBe("this year's rates");
    expect(ukRatesName("2026-04-06", new Date("2027-04-06T12:00:00Z"))).toBe("the rates from 2026-04-06");
  });
});

describe("what the AI adviser is told", () => {
  it("counts as upcoming only dividends from today on, and as income only those already paid", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2030-06-20T15:00:00Z"));
    db.rows["dividend.count"] = 2;
    const { POST } = await import("@/app/api/ai/chat/stream/route");
    await (await POST(request("ai/chat/stream", { message: "Dividends?", includeContext: true }))).text();

    const where = (method: string) => db.calls.find((c) => c.model === "dividend" && c.method === method)?.args.where.payDate;
    expect(where("count")).toEqual({ gte: new Date("2030-06-20T00:00:00Z") });
    expect(where("groupBy").lte).toEqual(new Date("2030-06-20T15:00:00Z"));
    expect(db.prompt).toContain("Upcoming Dividends: 2");
  });

  it("counts one German pension and keeps currencies apart", async () => {
    db.rows["germanPension.findMany"] = [{ calculatedMonthlyPension: null }, { calculatedMonthlyPension: 1200 }, { calculatedMonthlyPension: 1100 }];
    db.rows["dividend.groupBy"] = [
      { currency: "EUR", _sum: { totalAmount: 10 } },
      { currency: "USD", _sum: { totalAmount: 25 } },
    ];
    db.rows["transaction.count"] = 2;
    db.rows["transaction.findMany"] = [
      { type: "BUY", symbol: "AAA", amount: 50, currency: "GBP", transactionDate: new Date("2026-12-20T00:00:00Z") },
      { type: "BUY", symbol: "BBB", amount: 60, currency: "EUR", transactionDate: new Date("2026-12-21T00:00:00Z") },
    ];
    const { POST } = await import("@/app/api/ai/chat/stream/route");
    await (await POST(request("ai/chat/stream", { message: "How am I doing?", includeContext: true }))).text();

    expect(db.prompt).toContain("German (DRV): €1200");
    expect(db.prompt).toContain("Monthly Dividend Income: €10");
    expect(db.prompt).toContain("Monthly Dividend Income in USD (not converted): 25");
    expect(db.prompt).toContain("BUY AAA 50 GBP");
    expect(db.prompt).toContain("BUY BBB €60");
  });
});

describe("IBKR: the gain in percent", () => {
  it("is stored with the gain", async () => {
    vi.stubEnv("IBKR_GATEWAY_URL", "http://gateway.invalid");
    const position = { ticker: "aaa", contractDesc: "AAA", position: 10, assetClass: "STK", mktValue: 1100, unrealizedPnl: 100, avgCost: 100, currency: "USD" };
    vi.stubGlobal("fetch", async (url: string) => new Response(JSON.stringify(url.endsWith("/0") ? [position] : [])));
    const { syncPositions } = await import("@/lib/ibkr/sync");
    await syncPositions("user-a", "acc-1", "U0000000");
    expect(db.calls.find((c) => c.model === "portfolioHolding" && c.method === "create")?.args.data).toMatchObject({ unrealizedPnL: 100, unrealizedPnLPercent: 10 });
  });
});
