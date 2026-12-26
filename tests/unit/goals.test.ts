import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createGoalSchema, progressPercent, projectedCompletion, summarizeGoals, updateGoalSchema } from "@/lib/goals";

// ---- pure rules ---------------------------------------------------------------------------------------------

describe("goal rules", () => {
  const base = { name: "House", type: "HOME_PURCHASE", targetAmount: 1000, targetDate: "2030-01-01T00:00:00.000Z" };

  it("accepts what the create form sends, including no monthly contribution", () => {
    const parsed = createGoalSchema.safeParse({ ...base, description: "", currentAmount: 0, monthlyContribution: null, currency: "EUR" });
    expect(parsed.success).toBe(true);
  });

  it("gives an edit the same rules as a create", () => {
    expect(updateGoalSchema.safeParse({ name: "  " }).success).toBe(false);
    expect(createGoalSchema.safeParse({ ...base, name: "  " }).success).toBe(false);
    expect(updateGoalSchema.safeParse({ targetAmount: 0 }).success).toBe(false);
    expect(createGoalSchema.safeParse({ ...base, targetAmount: 0 }).success).toBe(false);
    expect(updateGoalSchema.safeParse({ currentAmount: -1 }).success).toBe(false);
    expect(updateGoalSchema.safeParse({ targetDate: "tomorrow" }).success).toBe(false);
    expect(updateGoalSchema.safeParse({ currency: "EURO" }).success).toBe(false);
    expect(updateGoalSchema.safeParse({ type: "LOTTERY" }).success).toBe(false);
    expect(updateGoalSchema.safeParse({ status: "DONE" }).success).toBe(false);
    expect(updateGoalSchema.safeParse({ status: "PAUSED", currentAmount: 5 }).success).toBe(true);
  });

  it("refuses fields an edit must not touch", () => {
    expect(updateGoalSchema.safeParse({ userId: "someone" }).success).toBe(false);
    expect(updateGoalSchema.safeParse({ progressPercent: 100 }).success).toBe(false);
  });

  it("works out progress and the projected date", () => {
    expect(progressPercent({ targetAmount: 200, currentAmount: 50 })).toBe(25);
    expect(progressPercent({ targetAmount: 0, currentAmount: 50 })).toBe(0);
    const today = new Date("2026-01-15T00:00:00Z");
    expect(projectedCompletion({ targetAmount: 1000, currentAmount: 400, monthlyContribution: 100 }, today)?.toISOString().slice(0, 7)).toBe("2026-07");
    expect(projectedCompletion({ targetAmount: 1000, currentAmount: 1000, monthlyContribution: 100 }, today)).toBeNull();
    expect(projectedCompletion({ targetAmount: 1000, currentAmount: 0, monthlyContribution: null }, today)).toBeNull();
  });

  it("adds up only the display currency and lists the rest", () => {
    const goals = [
      { currency: "EUR", status: "ACTIVE", targetAmount: "1000", currentAmount: "250" },
      { currency: "EUR", status: "COMPLETED", targetAmount: 500, currentAmount: 500 },
      { currency: "USD", status: "ACTIVE", targetAmount: 9000, currentAmount: 100 },
    ];
    const s = summarizeGoals(goals, "EUR");
    expect(s.totalTarget).toBe(1500);
    expect(s.totalCurrent).toBe(750);
    expect(s.overallProgress).toBe(50);
    expect(s.otherCurrenciesTarget).toEqual({ USD: 9000 });
    expect(s.otherCurrenciesCurrent).toEqual({ USD: 100 });
    expect(s.activeGoals).toBe(2);
    expect(s.completedGoals).toBe(1);
    expect(s.totalGoals).toBe(3);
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

describe("PUT and DELETE /api/goals/[id]", () => {
  it("changes your own goal and recalculates the progress", async () => {
    const { PUT } = await import("@/app/api/goals/[id]/route");
    const res = await PUT(call("PUT", { currentAmount: 500, name: "New car" }), ctx("goal-a"));
    expect(res.status).toBe(200);
    expect(db.goals[0]).toMatchObject({ name: "New car", currentAmount: 500, progressPercent: 50 });
    expect(db.goals[0].projectedCompletion).toBeInstanceOf(Date);
  });

  it("marks a goal completed once and keeps the date when other fields change", async () => {
    const { PUT } = await import("@/app/api/goals/[id]/route");
    await PUT(call("PUT", { status: "COMPLETED" }), ctx("goal-a"));
    const doneAt = db.goals[0].completedAt;
    expect(doneAt).toBeInstanceOf(Date);
    await PUT(call("PUT", { name: "Renamed" }), ctx("goal-a"));
    expect(db.goals[0].completedAt).toBe(doneAt);
    await PUT(call("PUT", { status: "ACTIVE" }), ctx("goal-a"));
    expect(db.goals[0].completedAt).toBeNull();
  });

  it("answers 400 with the reason and changes nothing for a value the create form would refuse", async () => {
    const { PUT } = await import("@/app/api/goals/[id]/route");
    const res = await PUT(call("PUT", { targetAmount: -5 }), ctx("goal-a"));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Target amount must be positive");
    expect(db.goals[0].targetAmount).toBe(1000);
    expect((await PUT(call("PUT", { userId: "user-b" }), ctx("goal-a"))).status).toBe(400);
  });

  it("answers 404 for somebody else's goal and leaves it alone", async () => {
    const { PUT, DELETE } = await import("@/app/api/goals/[id]/route");
    expect((await PUT(call("PUT", { name: "Mine now" }), ctx("goal-b"))).status).toBe(404);
    expect((await DELETE(call("DELETE"), ctx("goal-b"))).status).toBe(404);
    expect(db.goals.find((g) => g.id === "goal-b")?.name).toBe("Other");
  });

  it("deletes your own goal", async () => {
    const { DELETE } = await import("@/app/api/goals/[id]/route");
    expect((await DELETE(call("DELETE"), ctx("goal-a"))).status).toBe(200);
    expect(db.goals.map((g) => g.id)).toEqual(["goal-b"]);
  });

  it("answers 401 without a session", async () => {
    db.session = null;
    const { PUT, DELETE } = await import("@/app/api/goals/[id]/route");
    expect((await PUT(call("PUT", {}), ctx("goal-a"))).status).toBe(401);
    expect((await DELETE(call("DELETE"), ctx("goal-a"))).status).toBe(401);
  });
});

