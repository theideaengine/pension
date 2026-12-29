import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { germanPrefill } from "@/lib/calculators/gap-prefill";
import { calculateGapAnalysis } from "@/lib/calculators/gap-analysis";
import { gapInputSchema } from "@/lib/calculators/gap-schema";
import { repeatsBetween } from "@/lib/recurrence";
import { capDecimal } from "@/lib/decimal";
import { valueHolding } from "@/lib/holdings";
import { holdingFrom } from "@/lib/trading212";
import { modelBodySchema } from "@/lib/validation/model-body";

// A mocked database: every call is recorded; `rows` says what a "model.method" answers.
const db = vi.hoisted(() => ({
  calls: [] as Array<{ model: string; method: string; args: any }>, // eslint-disable-line @typescript-eslint/no-explicit-any
  rows: {} as Record<string, unknown>,
}));

vi.mock("@/lib/prisma", () => {
  const model = (name: string) =>
    new Proxy({}, { get: (_t, method: string) => async (args: { data?: object; create?: object }) => {
      db.calls.push({ model: name, method, args });
      const key = `${name}.${method}`;
      if (key in db.rows) return db.rows[key];
      if (method === "findMany" || method === "groupBy") return [];
      if (method.startsWith("find")) return null;
      return { id: "row-1", ...(args?.data ?? args?.create) };
    } });
  return { prisma: new Proxy({}, { get: (_t, name: string) => model(name) }) };
});

vi.mock("@/lib/auth", () => {
  const session = { userId: "user-a", user: { id: "user-a", email: "a@example.com", name: null, role: "USER" } };
  return { getSession: async () => session, verifyAuth: async () => session, decryptSensitiveData: () => "key:secret" };
});

vi.mock("@/lib/logger", () => ({ logger: { info: () => undefined, warn: () => undefined, error: () => undefined, debug: () => undefined } }));

const request = (path: string, method = "GET", body?: unknown) =>
  new NextRequest(`http://127.0.0.1:3174/api/${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
const written = (model: string, method: string) => db.calls.find((c) => c.model === model && c.method === method)?.args;

beforeEach(() => {
  db.calls = [];
  db.rows = {};
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const inputs = {
  currentAge: 40,
  retirementAge: 60,
  lifeExpectancy: 90,
  desiredMonthlyIncome: 3000,
  currency: "EUR",
  pensionSources: [{ name: "State", type: "german", monthlyAmount: 1000, startAge: 67, inflationAdjusted: true }],
  existingAssets: 10000,
  monthlyContribution: 100,
  inflationRate: 0,
  investmentReturnRate: 0,
  annualFeeRate: 0.01,
};
const record = {
  name: "Gap analysis", currentAge: 40, retirementAge: 60, lifeExpectancy: 90, desiredMonthlyIncome: 3000, currency: "EUR",
  expectedMonthlyPension: 0, inflationRate: 0, expectedReturnRate: 0, existingAssets: 10000, monthlyContribution: 100,
};

describe("a saved gap analysis", () => {
  it("is calculated on create, from the sources and fees the screen used", async () => {
    const { POST } = await import("@/app/api/pensions/gap-analysis/route");
    expect((await POST(request("x", "POST", { ...record, calculationInputs: inputs }))).status).toBe(200);
    const screen = calculateGapAnalysis(gapInputSchema.parse(inputs));
    const data = written("pensionGapAnalysis", "create").data;
    expect(data).toMatchObject({
      monthlyGap: screen.summary.monthlyGap,
      requiredSavings: screen.savingsRequirement.requiredLumpSum,
      totalLifetimeGap: screen.summary.lifetimeGap,
      gapStatus: "CRITICAL",
      inflationRate: 0,
      expectedReturnRate: 0,
      calculationInputs: { annualFeeRate: 0.01, pensionSources: [{ startAge: 67, inflationAdjusted: true, currency: "EUR" }] },
    });
    expect(data.lastCalculatedAt).toBeInstanceOf(Date);
  });

  it("is calculated without calculator inputs too, and keeps an entered 0 %", async () => {
    const { POST } = await import("@/app/api/pensions/gap-analysis/route");
    await POST(request("x", "POST", { ...record, expectedMonthlyPension: 1000 }));
    expect(written("pensionGapAnalysis", "create").data).toMatchObject({ monthlyGap: 2000, inflationRate: 0, expectedReturnRate: 0 });
  });

  it("recalculates from the stored inputs", async () => {
    db.rows["pensionGapAnalysis.findUnique"] = { ...record, id: "row-1", userId: "user-a", calculationInputs: gapInputSchema.parse(inputs) };
    const { POST } = await import("@/app/api/pensions/gap-analysis/[id]/route");
    await POST(request("x", "POST"), { params: Promise.resolve({ id: "row-1" }) });
    expect(written("pensionGapAnalysis", "update").data.requiredSavings).toBe(
      calculateGapAnalysis(gapInputSchema.parse(inputs)).savingsRequirement.requiredLumpSum,
    );
  });

  it("asks for a missing exchange rate instead of failing", async () => {
    const { POST } = await import("@/app/api/pensions/gap-analysis/route");
    const foreign = { ...inputs, pensionSources: [{ ...inputs.pensionSources[0], currency: "GBP" }] };
    expect((await POST(request("x", "POST", { ...record, calculationInputs: foreign }))).status).toBe(400);
  });
});

describe("the German pension prefill", () => {
  const saved = (amount: unknown, planned: unknown) => ({ name: "DRV", calculatedMonthlyPension: amount, plannedRetirementAge: planned, regelaltersgrenze: "67" });

  it("takes only the newest calculated record", () => {
    expect(germanPrefill([saved(null, null), saved("1200", "65"), saved("900", "63")])).toEqual({ name: "DRV", amount: "1200", startAge: "65" });
    expect(germanPrefill([])).toBeNull();
  });
  it("starts at the record's standard age when none was planned", () => {
    expect(germanPrefill([saved("1200", null)])?.startAge).toBe("67");
  });
});

describe("an entered 0 in a scenario", () => {
  it("is stored as 0", async () => {
    const { POST } = await import("@/app/api/scenarios/route");
    await POST(request("x", "POST", { name: "Cash", currentAge: 60, retirementAge: 65, annualExpenses: 1000, inflationRate: 0, expectedReturn: 0, returnVolatility: 0 }));
    expect(written("scenario", "create").data).toMatchObject({ inflationRate: 0, expectedReturn: 0, returnVolatility: 0 });
  });
});

describe("recurring cash flow", () => {
  const day = (s: string) => new Date(`${s}T00:00:00Z`);
  const days = (anchor: string, frequency: string, from: string, to: string) =>
    repeatsBetween(day(anchor), frequency, day(from), day(to)).map((d) => d.toISOString().slice(0, 10));

  it("keeps the day of the month, shortened only where the month is short", () => {
    expect(days("2030-01-31", "MONTHLY", "2030-01-01", "2030-05-31")).toEqual(["2030-02-28", "2030-03-31", "2030-04-30", "2030-05-31"]);
    expect(days("2028-02-29", "YEARLY", "2029-01-01", "2032-12-31")).toEqual(["2029-02-28", "2030-02-28", "2031-02-28", "2032-02-29"]);
  });
  it("reaches a range far from the anchor", () => {
    expect(days("2000-01-01", "DAILY", "2030-03-01", "2030-03-02")).toEqual(["2030-03-01", "2030-03-02"]);
    expect(days("2000-01-15", "QUARTERLY", "2030-01-01", "2030-06-30")).toEqual(["2030-01-15", "2030-04-15"]);
    expect(days("2030-01-01", "NEVER", "2030-01-01", "2030-12-31")).toEqual([]);
  });

  it("lists past and future repeats of an entry older than the list", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(day("2030-06-20"));
    db.rows["cashFlowItem.findMany"] = [{ id: "rent", name: "Rent", type: "EXPENSE", amount: 100, currency: "EUR", date: day("2028-01-31"), month: 1, year: 2028, isRecurring: true, frequency: "MONTHLY", certainty: "CONFIRMED" }];
    const { GET } = await import("@/app/api/cash-flow/route");
    const get = async (projection: boolean) =>
      (await (await GET(request(`cash-flow?startDate=2030-04-01&endDate=2030-07-31&projection=${projection}`))).json()).items;

    const all = await get(true);
    expect(all.map((i: { date: string }) => i.date.slice(0, 10))).toEqual(["2030-04-30", "2030-05-31", "2030-06-30", "2030-07-31"]);
    expect(all[0]).toMatchObject({ sourceId: "rent", certainty: "CONFIRMED" });
    expect(all[2]).toMatchObject({ certainty: "EXPECTED" });
    expect(all[1].sourceId).toBeUndefined();
    expect((await get(false)).map((i: { date: string }) => i.date.slice(0, 10))).toEqual(["2030-04-30", "2030-05-31"]);
    expect(written("cashFlowItem", "findMany").where.OR).toContainEqual({ isRecurring: true, date: { lte: day("2030-07-31") } });
  });
});

describe("healthcare", () => {
  const row = (date: string, outOfPocket: number, name = "Premium") => ({ name, category: "INSURANCE_PREMIUM", date: new Date(date), outOfPocket, frequency: "MONTHLY" });

  it("counts a recurring cost once, at its newest amount", async () => {
    db.rows["healthcareExpense.findMany"] = [row("2030-01-01", 100), row("2030-03-01", 120), row("2030-02-01", 110), row("2030-01-01", 10, "Other plan")];
    const { GET } = await import("@/app/api/healthcare/projections/route");
    const body = await (await GET(request("healthcare/projections?years=1"))).json();
    expect(body).toMatchObject({ baseAnnualCost: 1560, recurringExpensesCount: 2 });
  });

  it("keeps the years between 0 and 60", async () => {
    const { GET } = await import("@/app/api/healthcare/projections/route");
    for (const [asked, used] of [["100000", 60], ["-5", 0], ["abc", 10]] as const) {
      expect((await (await GET(request(`healthcare/projections?years=${asked}`))).json()).yearsProjected).toBe(used);
    }
  });

  it("refuses a bad year or category in the list", async () => {
    const { GET } = await import("@/app/api/healthcare/route");
    for (const query of ["year=abc", "year=12", "category=abc"]) {
      expect((await GET(request(`healthcare?${query}`))).status, query).toBe(400);
    }
    db.rows["healthcareExpense.aggregate"] = { _sum: {}, _count: 0 };
    expect((await GET(request("healthcare?year=2030&category=DENTAL"))).status).toBe(200);
  });

  it("refuses a negative amount and stores the currency in capitals", () => {
    const schema = modelBodySchema("HealthcareExpense", ["amount", "insuranceCovered", "currency"]);
    expect(schema.safeParse({ amount: -1 }).success).toBe(false);
    expect(schema.safeParse({ insuranceCovered: -1 }).success).toBe(false);
    expect(schema.parse({ amount: 0, currency: "eur" })).toEqual({ amount: 0, currency: "EUR" });
  });

  it("keeps a beneficiary's share between 0 and 100", () => {
    const schema = modelBodySchema("EstateBeneficiary", ["percentage"]);
    for (const [share, ok] of [[-1, false], [101, false], [0, true], [100, true]] as const) {
      expect(schema.safeParse({ percentage: share }).success, String(share)).toBe(ok);
    }
  });
});

describe("a body that is not JSON", () => {
  it("answers 400 on every create route", async () => {
    const routes = [
      "budget/categories", "budget/items", "cash-flow", "estate", "pensions", "properties", "retirement-destinations", "scenarios", "goals",
    ];
    for (const r of routes) {
      const { POST } = (await import(/* @vite-ignore */ `../../src/app/api/${r}/route.ts`)) as { POST: (req: NextRequest) => Promise<Response> };
      expect((await POST(request(r, "POST", "{not json"))).status, r).toBe(400);
    }
  });
});

describe("huge ratios fit their columns", () => {
  it("is capped", () => {
    expect(capDecimal(5000, 5, 2)).toBe(999.99);
    expect(capDecimal(-1e9, 8, 4)).toBe(-9999.9999);
    expect(capDecimal(12.5, 5, 2)).toBe(12.5);
    expect(valueHolding({ quantity: 1, avgCostBasis: 1, currentPrice: 1000 })?.unrealizedPnLPercent).toBe(9999.9999);
    const position = { instrument: { ticker: "EXMP_EQ", currency: "USD" }, quantity: 1, averagePricePaid: 1, currentPrice: 1000 };
    expect(holdingFrom(position)?.unrealizedPnLPercent).toBe(9999.9999);
  });
  it("is capped where a goal is saved", async () => {
    const { POST } = await import("@/app/api/goals/route");
    await POST(request("goals", "POST", { name: "Pot", type: "CUSTOM", targetAmount: 100, currentAmount: 5000, currency: "EUR", targetDate: "2040-01-01T00:00:00Z" }));
    expect(written("financialGoal", "create").data.progressPercent).toBe(999.99);
  });
});

describe("Trading 212: sold positions", () => {
  const position = { instrument: { ticker: "KEPT_EQ", currency: "USD" }, quantity: 1, averagePricePaid: 1, currentPrice: 2 };
  const summary = (invested?: number) => ({ currency: "EUR", ...(invested !== undefined && { investments: { currentValue: invested } }) });

  async function sync(positions: unknown, account: unknown = summary(100), positionsStatus = 200) {
    db.rows["trading212Config.findUnique"] = { apiKeyEncrypted: "x" };
    db.rows["financialAccount.findFirst"] = { id: "acc-1", currency: "EUR" };
    vi.stubGlobal("fetch", async (url: string) =>
      url.includes("positions")
        ? new Response(JSON.stringify(positions), { status: positionsStatus })
        : new Response(JSON.stringify(url.includes("summary") ? account : { items: [] })));
    const { POST } = await import("@/app/api/trading212/sync/route");
    const status = (await POST()).status;
    return { status, zeroed: written("portfolioHolding", "updateMany") };
  }

  it("zeroes what a complete list no longer has", async () => {
    const { zeroed } = await sync([position]);
    expect(zeroed.where).toMatchObject({ userId: "user-a", accountId: "acc-1", symbol: { notIn: ["KEPT_EQ"] } });
    expect(zeroed.data).toMatchObject({ quantity: 0, currentValue: 0 });
  }, 20_000);
  it("zeroes all on an empty list when nothing is invested", async () => {
    expect((await sync([], summary(0))).zeroed.where.symbol).toEqual({ notIn: [] });
  }, 20_000);
  it("wipes nothing on an error, a partial answer or a missing section", async () => {
    for (const [name, args, status] of [
      ["error", [{}, summary(0), 500], 500],
      ["not a list", [{ items: [] }, summary(0)], 500],
      ["position without a ticker", [[position, { quantity: 1 }]], 200],
      ["empty but still invested", [[], summary(100)], 200],
      ["empty without the invested section", [[], summary()], 200],
    ] as const) {
      db.calls = [];
      const got = await sync(...(args as unknown as [unknown, unknown?, number?]));
      expect(got, name).toEqual({ status, zeroed: undefined });
    }
  }, 30_000);
});

describe("IBKR: sold positions", () => {
  const position = { ticker: "kept", contractDesc: "KEPT", position: 1, assetClass: "STK" };

  async function sync(pages: unknown[], gross?: { amount: number; isNull: boolean }) {
    vi.resetModules();
    vi.stubEnv("IBKR_GATEWAY_URL", "http://gateway.invalid");
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.includes("/summary")) return new Response(JSON.stringify(gross ? { grosspositionvalue: gross } : {}));
      const page = pages[Number(url.split("/").pop())] ?? [];
      return page === "error" ? new Response("down", { status: 503 }) : new Response(JSON.stringify(page));
    });
    const { syncPositions } = await import("@/lib/ibkr/sync");
    const result = await syncPositions("user-a", "acc-1", "U0000000");
    vi.unstubAllEnvs();
    return { result, zeroed: written("portfolioHolding", "updateMany") };
  }

  it("zeroes what a complete list no longer has", async () => {
    expect((await sync([[position]])).zeroed.where.symbol).toEqual({ notIn: ["KEPT"] });
  });
  it("zeroes all on an empty list when the summary says nothing is held", async () => {
    expect((await sync([[]], { amount: 0, isNull: false })).zeroed.where.symbol).toEqual({ notIn: [] });
  });
  it("wipes nothing on an error, a partial answer or a missing section", async () => {
    for (const [name, pages, gross] of [
      ["error on the second page", [[position], "error"], undefined],
      ["second page not a list", [[position], {}], undefined],
      ["position without a symbol", [[position, { position: 1 }]], undefined],
      ["empty but still held", [[]], { amount: 100, isNull: false }],
      ["empty without the value", [[]], undefined],
      ["empty with an unknown value", [[]], { amount: 0, isNull: true }],
    ] as const) {
      db.calls = [];
      expect((await sync([...pages], gross)).zeroed, name).toBeUndefined();
    }
  });
});
