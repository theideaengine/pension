import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { updateSchemaFrom } from "@/lib/update-schema";
import { createBudgetCategorySchema, createBudgetItemFullSchema, createCashFlowItemSchema } from "@/lib/validation/schemas";

const uuid = "11111111-1111-4111-8111-111111111111";

describe("an edit follows the create rules", () => {
  const item = { categoryId: uuid, name: "Rent", amount: 900, month: 3, year: 2026 };
  const updateItem = updateSchemaFrom(createBudgetItemFullSchema);

  it("accepts an empty edit and does not fill in the create defaults", () => {
    expect(updateItem.parse({})).toEqual({});
    expect(updateItem.parse({ amount: 10 })).toEqual({ amount: 10 });
  });

  it("refuses what the create form refuses", () => {
    for (const bad of [{ name: "" }, { month: 13 }, { year: 1800 }, { currency: "EURO" }, { categoryId: "x" }, { amount: "ten" }]) {
      expect(createBudgetItemFullSchema.safeParse({ ...item, ...bad }).success, JSON.stringify(bad)).toBe(false);
      expect(updateItem.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it("refuses fields the create form does not have", () => {
    expect(updateItem.safeParse({ userId: "x" }).success).toBe(false);
  });

  it("lets a field that is optional on create be cleared with null", () => {
    const updateCategory = updateSchemaFrom(createBudgetCategorySchema);
    expect(updateCategory.parse({ monthlyLimit: null })).toEqual({ monthlyLimit: null });
    expect(updateCategory.safeParse({ monthlyLimit: -5 }).success).toBe(false);
    expect(updateCategory.safeParse({ name: null }).success).toBe(false);
  });

  it("knows the same category types as the database", () => {
    expect(createBudgetCategorySchema.safeParse({ name: "Pot", type: "SAVINGS" }).success).toBe(true);
    expect(createBudgetCategorySchema.safeParse({ name: "Pot", type: "INVESTMENT" }).success).toBe(true);
    expect(createBudgetCategorySchema.safeParse({ name: "Pot", type: "GIFT" }).success).toBe(false);
  });

  it("checks cash-flow edits like cash-flow creates", () => {
    const update = updateSchemaFrom(createCashFlowItemSchema);
    expect(update.safeParse({ type: "LOAN" }).success).toBe(false);
    expect(update.safeParse({ date: "next week" }).success).toBe(false);
    expect(update.parse({ certainty: "ESTIMATED" })).toEqual({ certainty: "ESTIMATED" });
  });
});

type Row = Record<string, unknown> & { id: string; userId: string };
const db = vi.hoisted(() => ({
  session: null as null | { userId: string; user: { id: string; email: string; name: string | null; role: string } },
  items: [] as Array<Record<string, unknown>>,
  categories: [] as Array<Record<string, unknown>>,
  flows: [] as Array<Record<string, unknown>>,
}));

const owned = (rows: Array<Record<string, unknown>>, where: Partial<Row>) => rows.find((r) => r.id === where.id && r.userId === where.userId) ?? null;

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return { ...actual, getSession: async () => db.session, verifyAuth: async () => db.session };
});
vi.mock("@/lib/logger", () => ({ logger: { info: () => undefined, warn: () => undefined, error: () => undefined, debug: () => undefined } }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    budgetItem: {
      findFirst: async ({ where }: { where: Partial<Row> }) => owned(db.items, where),
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => Object.assign(db.items.find((r) => r.id === where.id)!, data),
      delete: async ({ where }: { where: { id: string } }) => {
        db.items = db.items.filter((r) => r.id !== where.id);
      },
    },
    budgetCategory: {
      findFirst: async ({ where }: { where: Partial<Row> }) => owned(db.categories, where),
      findUnique: async () => null,
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => Object.assign(db.categories.find((r) => r.id === where.id)!, data),
    },
    cashFlowItem: {
      findFirst: async ({ where }: { where: Partial<Row> }) => owned(db.flows, where),
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => Object.assign(db.flows.find((r) => r.id === where.id)!, data),
      delete: async ({ where }: { where: { id: string } }) => {
        db.flows = db.flows.filter((r) => r.id !== where.id);
      },
    },
  },
}));

const A = "22222222-2222-4222-8222-222222222222";
const B = "33333333-3333-4333-8333-333333333333";
const call = (method: string, body?: unknown, query = "") =>
  new NextRequest(`http://127.0.0.1:3174/api/x${query}`, {
    method,
    headers: { "content-type": "application/json", origin: "http://127.0.0.1:3174" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

beforeEach(() => {
  db.session = { userId: "user-a", user: { id: "user-a", email: "a@example.test", name: null, role: "USER" } };
  db.items = [
    { id: A, userId: "user-a", name: "Rent", amount: 900, categoryId: uuid, isRecurring: true, isActual: true, month: 3, year: 2026, frequency: "MONTHLY", nextOccurrence: null },
    { id: B, userId: "user-b", name: "Theirs", amount: 5, categoryId: uuid, isRecurring: false, isActual: false, month: 3, year: 2026, frequency: null, nextOccurrence: null },
  ];
  db.categories = [
    { id: A, userId: "user-a", name: "Housing", type: "EXPENSE", isActive: true },
    { id: B, userId: "user-b", name: "Theirs", type: "EXPENSE", isActive: true },
  ];
  db.flows = [
    { id: A, userId: "user-a", name: "Salary", type: "INCOME", amount: 3000, month: 3, year: 2026 },
    { id: B, userId: "user-b", name: "Theirs", type: "INCOME", amount: 1, month: 3, year: 2026 },
  ];
});

describe("budget item routes", () => {
  it("changes your own item and leaves the fields it did not mention", async () => {
    const { PUT } = await import("@/app/api/budget/items/route");
    expect((await PUT(call("PUT", { id: A, amount: 950 }))).status).toBe(200);
    expect(db.items[0]).toMatchObject({ amount: 950, name: "Rent", isRecurring: true, isActual: true });
  });

  it("answers 400 with the reason for a bad value and 404 for somebody else's item", async () => {
    const { PUT, DELETE } = await import("@/app/api/budget/items/route");
    const bad = await PUT(call("PUT", { id: A, name: "" }));
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toBe("Item name is required");
    expect((await PUT(call("PUT", { id: B, name: "Mine now" }))).status).toBe(404);
    expect((await DELETE(call("DELETE", undefined, `?id=${B}`))).status).toBe(404);
    expect(db.items[1].name).toBe("Theirs");
  });

  it("deletes your own item", async () => {
    const { DELETE } = await import("@/app/api/budget/items/route");
    expect((await DELETE(call("DELETE", undefined, `?id=${A}`))).status).toBe(200);
    expect(db.items.map((i) => i.id)).toEqual([B]);
  });
});

describe("budget category routes", () => {
  it("changes your own category and answers 404 for somebody else's", async () => {
    const { PUT, DELETE } = await import("@/app/api/budget/categories/route");
    expect((await PUT(call("PUT", { id: A, name: "Home", type: "SAVINGS" }))).status).toBe(200);
    expect(db.categories[0]).toMatchObject({ name: "Home", type: "SAVINGS" });
    expect((await PUT(call("PUT", { id: B, name: "Mine now" }))).status).toBe(404);
    expect((await DELETE(call("DELETE", undefined, `?id=${B}`))).status).toBe(404);
    expect(db.categories[1]).toMatchObject({ name: "Theirs", isActive: true });
  });

  it("removes a category by switching it off, so entries keep their history", async () => {
    const { DELETE } = await import("@/app/api/budget/categories/route");
    expect((await DELETE(call("DELETE", undefined, `?id=${A}`))).status).toBe(200);
    expect(db.categories[0].isActive).toBe(false);
  });
});

describe("cash-flow routes", () => {
  it("changes your own entry, answers 400 for a bad date and 404 for somebody else's", async () => {
    const { PUT, DELETE } = await import("@/app/api/cash-flow/route");
    expect((await PUT(call("PUT", { id: A, amount: 3200, date: "2026-05-01" }))).status).toBe(200);
    expect(db.flows[0]).toMatchObject({ amount: 3200, month: 5, year: 2026 });
    expect((await PUT(call("PUT", { id: A, date: "soon" }))).status).toBe(400);
    expect((await PUT(call("PUT", { id: B, name: "Mine now" }))).status).toBe(404);
    expect((await DELETE(call("DELETE", undefined, `?id=${B}`))).status).toBe(404);
    expect(db.flows[1].name).toBe("Theirs");
  });

  it("deletes your own entry", async () => {
    const { DELETE } = await import("@/app/api/cash-flow/route");
    expect((await DELETE(call("DELETE", undefined, `?id=${A}`))).status).toBe(200);
    expect(db.flows.map((f) => f.id)).toEqual([B]);
  });
});
