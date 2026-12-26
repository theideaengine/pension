import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createHoldingSchema, summarizeHoldings, updateHoldingSchema, valueHolding, valueOf } from "@/lib/holdings";

// ---- pure rules ---------------------------------------------------------------------------------------------

describe("holding rules", () => {
  const account = "11111111-1111-4111-8111-111111111111";

  it("gives an edit the same rules as an add", () => {
    const add = { accountId: account, symbol: "ABC", name: "ABC plc", quantity: 2, avgCostBasis: 10 };
    expect(createHoldingSchema.safeParse(add).success).toBe(true);
    expect(createHoldingSchema.safeParse({ ...add, quantity: 0 }).success).toBe(false);
    expect(updateHoldingSchema.safeParse({ quantity: 0 }).success).toBe(false);
    expect(createHoldingSchema.safeParse({ ...add, avgCostBasis: -1 }).success).toBe(false);
    expect(updateHoldingSchema.safeParse({ avgCostBasis: -1 }).success).toBe(false);
    expect(createHoldingSchema.safeParse({ ...add, name: " " }).success).toBe(false);
    expect(updateHoldingSchema.safeParse({ name: " " }).success).toBe(false);
    expect(updateHoldingSchema.safeParse({ assetType: "HOUSE" }).success).toBe(false);
    expect(updateHoldingSchema.safeParse({ currentPrice: -3 }).success).toBe(false);
    expect(updateHoldingSchema.safeParse({ currentPrice: null, sector: null }).success).toBe(true);
  });

  it("does not let an edit change the symbol, the account or the owner", () => {
    expect(updateHoldingSchema.safeParse({ symbol: "XYZ" }).success).toBe(false);
    expect(updateHoldingSchema.safeParse({ accountId: account }).success).toBe(false);
    expect(updateHoldingSchema.safeParse({ userId: "x" }).success).toBe(false);
  });

  it("values a holding from its price, and says nothing without one", () => {
    expect(valueHolding({ quantity: 10, avgCostBasis: 5, currentPrice: 8 })).toEqual({ currentValue: 80, unrealizedPnL: 30, unrealizedPnLPercent: 60 });
    expect(valueHolding({ quantity: 10, avgCostBasis: 0, currentPrice: 8 })?.unrealizedPnLPercent).toBe(0);
    expect(valueHolding({ quantity: 10, avgCostBasis: 5, currentPrice: null })).toBeNull();
    expect(valueHolding({ quantity: 10, avgCostBasis: 5, currentPrice: 0 })?.currentValue).toBe(0);
  });

  it("uses the cost for a holding without a value, and a real 0 as 0", () => {
    expect(valueOf({ currency: "EUR", quantity: 2, avgCostBasis: 10, currentValue: null, unrealizedPnL: null })).toBe(20);
    expect(valueOf({ currency: "EUR", quantity: 2, avgCostBasis: 10, currentValue: 0, unrealizedPnL: null })).toBe(0);
  });

  it("adds up only the display currency", () => {
    const rows = [
      { currency: "EUR", quantity: 2, avgCostBasis: 10, currentValue: 30, unrealizedPnL: 10 },
      { currency: "GBP", quantity: 1, avgCostBasis: 100, currentValue: 120, unrealizedPnL: 20 },
    ];
    const s = summarizeHoldings(rows, "EUR");
    expect(s.totalValue).toBe(30);
    expect(s.totalCost).toBe(20);
    expect(s.totalUnrealizedPnL).toBe(10);
    expect(s.otherCurrencies).toEqual({ GBP: 120 });
  });
});

// ---- the routes, with an in-memory database ------------------------------------------------------------------

type Row = Record<string, unknown> & { id: string; userId: string };
const db = vi.hoisted(() => ({
  session: null as null | { userId: string; user: { id: string; email: string; name: string | null; role: string } },
  goals: [] as Row[],
  holdings: [] as Row[],
  accounts: [] as Row[],
  currency: "EUR",
}));

const match = (row: Row, where: Record<string, unknown>) => Object.entries(where).every(([k, v]) => row[k] === v);

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return { ...actual, getSession: async () => db.session, verifyAuth: async () => db.session };
});
vi.mock("@/lib/logger", () => ({ logger: { info: () => undefined, warn: () => undefined, error: () => undefined, debug: () => undefined } }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    currencyPreference: { findUnique: async () => ({ baseCurrency: db.currency }) },
    financialAccount: { findFirst: async ({ where }: { where: Record<string, unknown> }) => db.accounts.find((r) => match(r, where)) ?? null },
    financialGoal: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => db.goals.find((r) => match(r, where)) ?? null,
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = db.goals.find((r) => r.id === where.id)!;
        Object.assign(row, data);
        return row;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        db.goals = db.goals.filter((r) => r.id !== where.id);
      },
    },
    portfolioHolding: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => db.holdings.find((r) => match(r, where)) ?? null,
      findUnique: async ({ where }: { where: { id: string } }) => db.holdings.find((r) => r.id === where.id) ?? null,
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const rows = db.holdings.filter((r) => match(r, where));
        rows.forEach((r) => Object.assign(r, data));
        return { count: rows.length };
      },
      deleteMany: async ({ where }: { where: Record<string, unknown> }) => {
        const before = db.holdings.length;
        db.holdings = db.holdings.filter((r) => !match(r, where));
        return { count: before - db.holdings.length };
      },
    },
  },
}));

const user = (id: string) => ({ userId: id, user: { id, email: `${id}@example.test`, name: null, role: "USER" } });
const call = (method: string, body?: unknown) =>
  new NextRequest("http://127.0.0.1:3174/api/x", {
    method,
    headers: { "content-type": "application/json", origin: "http://127.0.0.1:3174" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  db.session = user("user-a");
  db.currency = "EUR";
  db.accounts = [{ id: "acc-a", userId: "user-a", currency: "EUR" }];
  db.goals = [
    { id: "goal-a", userId: "user-a", name: "Car", targetAmount: 1000, currentAmount: 100, monthlyContribution: 100, status: "ACTIVE", completedAt: null, projectedCompletion: null },
    { id: "goal-b", userId: "user-b", name: "Other", targetAmount: 500, currentAmount: 0, monthlyContribution: null, status: "ACTIVE", completedAt: null, projectedCompletion: null },
  ];
  db.holdings = [
    { id: "hold-a", userId: "user-a", accountId: "acc-a", symbol: "ABC", name: "ABC", quantity: 10, avgCostBasis: 5, currentPrice: 8, currentValue: 80, unrealizedPnL: 30, unrealizedPnLPercent: 60 },
    { id: "hold-b", userId: "user-b", accountId: "acc-b", symbol: "XYZ", name: "XYZ", quantity: 1, avgCostBasis: 1, currentPrice: null, currentValue: null, unrealizedPnL: null, unrealizedPnLPercent: null },
  ];
});

describe("PATCH and DELETE /api/portfolio/holdings/[id]", () => {
  it("changes your own holding and revalues it from the price", async () => {
    const { PATCH } = await import("@/app/api/portfolio/holdings/[id]/route");
    const res = await PATCH(call("PATCH", { quantity: 20 }), ctx("hold-a"));
    expect(res.status).toBe(200);
    expect(db.holdings[0]).toMatchObject({ quantity: 20, currentValue: 160, unrealizedPnL: 60 });
    await PATCH(call("PATCH", { currentPrice: 4 }), ctx("hold-a"));
    expect(db.holdings[0]).toMatchObject({ currentValue: 80, unrealizedPnL: -20 });
  });

  it("answers 400 with the reason for a value the add form would refuse", async () => {
    const { PATCH } = await import("@/app/api/portfolio/holdings/[id]/route");
    const res = await PATCH(call("PATCH", { quantity: 0 }), ctx("hold-a"));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Quantity must be greater than 0");
    expect(db.holdings[0].quantity).toBe(10);
    expect((await PATCH(call("PATCH", { symbol: "NEW" }), ctx("hold-a"))).status).toBe(400);
  });

  it("answers 404 for somebody else's holding and leaves it alone", async () => {
    const { PATCH, DELETE } = await import("@/app/api/portfolio/holdings/[id]/route");
    expect((await PATCH(call("PATCH", { name: "Mine now" }), ctx("hold-b"))).status).toBe(404);
    expect((await DELETE(call("DELETE"), ctx("hold-b"))).status).toBe(404);
    expect(db.holdings.find((h) => h.id === "hold-b")?.name).toBe("XYZ");
  });

  it("deletes your own holding", async () => {
    const { DELETE } = await import("@/app/api/portfolio/holdings/[id]/route");
    expect((await DELETE(call("DELETE"), ctx("hold-a"))).status).toBe(200);
    expect(db.holdings.map((h) => h.id)).toEqual(["hold-b"]);
  });

  it("answers 400, not 500, for a body that is not JSON", async () => {
    const { PATCH } = await import("@/app/api/portfolio/holdings/[id]/route");
    const res = await PATCH(new NextRequest("http://127.0.0.1:3174/api/x", { method: "PATCH", headers: { origin: "http://127.0.0.1:3174" }, body: "{oops" }), ctx("hold-a"));
    expect(res.status).toBe(400);
  });
});
