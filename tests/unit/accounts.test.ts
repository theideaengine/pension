import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createAccountSchema, updateAccountSchema } from "@/lib/accounts";

describe("account rules", () => {
  it("gives an edit the same rules as an add", () => {
    expect(createAccountSchema.safeParse({ name: "  ", type: "BANK" }).success).toBe(false);
    expect(updateAccountSchema.safeParse({ name: "  " }).success).toBe(false);
    expect(createAccountSchema.safeParse({ name: "A", type: "HOUSE" }).success).toBe(false);
    expect(updateAccountSchema.safeParse({ type: "HOUSE" }).success).toBe(false);
    expect(createAccountSchema.safeParse({ name: "A", type: "BANK", currency: "EURO" }).success).toBe(false);
    expect(updateAccountSchema.safeParse({ currency: "EURO" }).success).toBe(false);
    expect(updateAccountSchema.safeParse({ balance: Number.POSITIVE_INFINITY }).success).toBe(false);
    expect(updateAccountSchema.safeParse({ balance: 12.5, currency: "gbp" })).toMatchObject({ success: true, data: { currency: "GBP" } });
  });

  it("does not let an edit set the owner or the id", () => {
    expect(updateAccountSchema.safeParse({ userId: "x" }).success).toBe(false);
    expect(updateAccountSchema.safeParse({ id: "x" }).success).toBe(false);
  });

  it("lets an add leave the currency to the route", () => {
    const parsed = createAccountSchema.parse({ name: "Savings", type: "BANK" });
    expect(parsed.currency).toBeUndefined();
    expect(parsed.balance).toBe(0);
  });
});

type Row = { id: string; userId: string; name: string; currency: string };
const db = vi.hoisted(() => ({
  session: null as null | { userId: string; user: { id: string; email: string; name: string | null; role: string } },
  accounts: [] as Array<Record<string, unknown>>,
  display: "EUR",
}));

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return { ...actual, getSession: async () => db.session, verifyAuth: async () => db.session };
});
vi.mock("@/lib/logger", () => ({ logger: { info: () => undefined, warn: () => undefined, error: () => undefined, debug: () => undefined } }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    currencyPreference: { findUnique: async () => ({ baseCurrency: db.display }) },
    financialAccount: {
      findFirst: async ({ where }: { where: Partial<Row> }) => db.accounts.find((a) => a.id === where.id && a.userId === where.userId) ?? null,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: "new", ...data };
        db.accounts.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = db.accounts.find((a) => a.id === where.id)!;
        Object.assign(row, data);
        return row;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        db.accounts = db.accounts.filter((a) => a.id !== where.id);
      },
    },
  },
}));

const call = (method: string, body?: unknown) =>
  new NextRequest("http://127.0.0.1:3174/api/x", {
    method,
    headers: { "content-type": "application/json", origin: "http://127.0.0.1:3174" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  db.session = { userId: "user-a", user: { id: "user-a", email: "a@example.test", name: null, role: "USER" } };
  db.display = "GBP";
  db.accounts = [
    { id: "acc-a", userId: "user-a", name: "Mine", currency: "EUR", balance: 1 },
    { id: "acc-b", userId: "user-b", name: "Theirs", currency: "EUR", balance: 1 },
  ];
});

describe("accounts routes", () => {
  it("creates an account in the display currency when none is sent", async () => {
    const { POST } = await import("@/app/api/portfolio/accounts/route");
    const res = await POST(call("POST", { name: "Savings", type: "BANK" }));
    expect(res.status).toBe(201);
    expect(db.accounts.at(-1)).toMatchObject({ userId: "user-a", currency: "GBP" });
  });

  it("keeps a currency that was sent", async () => {
    const { POST } = await import("@/app/api/portfolio/accounts/route");
    await POST(call("POST", { name: "Savings", type: "BANK", currency: "USD" }));
    expect(db.accounts.at(-1)).toMatchObject({ currency: "USD" });
  });

  it("changes your own account and refuses a bad value with the reason", async () => {
    const { PATCH } = await import("@/app/api/portfolio/accounts/[id]/route");
    expect((await PATCH(call("PATCH", { name: "Renamed", balance: 50 }), ctx("acc-a"))).status).toBe(200);
    expect(db.accounts[0]).toMatchObject({ name: "Renamed", balance: 50 });
    const bad = await PATCH(call("PATCH", { name: " " }), ctx("acc-a"));
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toBe("Name is required");
    expect(db.accounts[0].name).toBe("Renamed");
  });

  it("answers 404 for somebody else's account and leaves it alone", async () => {
    const { PATCH, DELETE } = await import("@/app/api/portfolio/accounts/[id]/route");
    expect((await PATCH(call("PATCH", { name: "Mine now" }), ctx("acc-b"))).status).toBe(404);
    expect((await DELETE(call("DELETE"), ctx("acc-b"))).status).toBe(404);
    expect(db.accounts[1].name).toBe("Theirs");
  });

  it("deletes your own account", async () => {
    const { DELETE } = await import("@/app/api/portfolio/accounts/[id]/route");
    expect((await DELETE(call("DELETE"), ctx("acc-a"))).status).toBe(200);
    expect(db.accounts.map((a) => a.id)).toEqual(["acc-b"]);
  });
});
