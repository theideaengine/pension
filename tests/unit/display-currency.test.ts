import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  DEFAULT_DISPLAY_CURRENCY,
  currencySymbol,
  describeOthers,
  formatMoney,
  isDisplayCurrency,
  otherCurrencyNote,
  partitionRows,
  safeCurrency,
  splitTotals,
  totalsByCurrency,
} from "@/lib/display-currency";

describe("display currency helpers", () => {
  it("knows which currencies can be chosen", () => {
    expect(isDisplayCurrency("EUR")).toBe(true);
    expect(isDisplayCurrency("GBP")).toBe(true);
    expect(isDisplayCurrency("XYZ")).toBe(false);
    expect(isDisplayCurrency("eur")).toBe(false);
    expect(isDisplayCurrency(null)).toBe(false);
  });

  it("falls back to the default for anything that is not a code", () => {
    expect(safeCurrency("GBP")).toBe("GBP");
    expect(safeCurrency("gbp")).toBe(DEFAULT_DISPLAY_CURRENCY);
    expect(safeCurrency("")).toBe(DEFAULT_DISPLAY_CURRENCY);
    expect(safeCurrency(undefined)).toBe(DEFAULT_DISPLAY_CURRENCY);
  });

  it("formats an amount in the currency it is in", () => {
    expect(formatMoney(1234, "EUR")).toBe("€1,234");
    expect(formatMoney(1234.5, "GBP", 2)).toBe("£1,234.50");
    expect(formatMoney(1234, "USD")).toContain("1,234");
    expect(currencySymbol("EUR")).toBe("€");
    expect(currencySymbol("GBP")).toBe("£");
  });

  it("adds up per currency and never across currencies", () => {
    const rows = [
      { c: "EUR", v: 100 },
      { c: "EUR", v: 50 },
      { c: "USD", v: 70 },
      { c: "GBP", v: Number.NaN },
    ];
    expect(totalsByCurrency(rows, (r) => r.c, (r) => r.v)).toEqual({ EUR: 150, USD: 70, GBP: 0 });
  });

  it("splits the display currency from the rest", () => {
    expect(splitTotals({ EUR: 150, USD: 70 }, "EUR")).toEqual({ total: 150, others: { USD: 70 } });
    expect(splitTotals({ USD: 70 }, "EUR")).toEqual({ total: 0, others: { USD: 70 } });
  });

  it("keeps rows in the display currency and totals the rest apart", () => {
    const rows = [
      { c: "EUR", v: 10 },
      { c: "USD", v: 20 },
      { c: "USD", v: 5 },
    ];
    const { shown, others } = partitionRows(rows, "EUR", (r) => r.c, (r) => r.v);
    expect(shown).toEqual([{ c: "EUR", v: 10 }]);
    expect(others).toEqual({ USD: 25 });
  });

  it("says what was left out of a total, and nothing when nothing was", () => {
    expect(describeOthers({ USD: 25, GBP: 3 })).toBe("US$25 and £3");
    expect(otherCurrencyNote({ USD: 25 })).toBe("Not included in the total, because it is in another currency: US$25.");
    expect(otherCurrencyNote({})).toBe("");
    expect(otherCurrencyNote({ USD: 0 })).toBe("");
    expect(otherCurrencyNote(undefined)).toBe("");
  });
});

// ---- the route ----------------------------------------------------------------------------------------------

const state = vi.hoisted(() => ({
  session: null as null | { userId: string; user: { id: string; email: string; name: string | null; role: string } },
  rows: new Map<string, string>(),
}));

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return { ...actual, getSession: async () => state.session, verifyAuth: async () => state.session };
});
vi.mock("@/lib/logger", () => ({ logger: { info: () => undefined, warn: () => undefined, error: () => undefined, debug: () => undefined } }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    currencyPreference: {
      findUnique: async ({ where }: { where: { userId: string } }) => (state.rows.has(where.userId) ? { baseCurrency: state.rows.get(where.userId) } : null),
      upsert: async ({ where, create }: { where: { userId: string }; create: { baseCurrency: string } }) => {
        state.rows.set(where.userId, create.baseCurrency);
        return { baseCurrency: create.baseCurrency };
      },
    },
  },
}));

const user = (id: string) => ({ userId: id, user: { id, email: `${id}@example.test`, name: null, role: "USER" } });
const put = (body: unknown) =>
  new NextRequest("http://127.0.0.1:3174/api/currency", {
    method: "PUT",
    headers: { "content-type": "application/json", origin: "http://127.0.0.1:3174" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("/api/currency", () => {
  beforeEach(() => {
    state.session = user("user-a");
    state.rows.clear();
  });

  it("answers euro for someone who never chose", async () => {
    const { GET } = await import("@/app/api/currency/route");
    const body = await (await GET()).json();
    expect(body.data.currency).toBe("EUR");
    expect(body.data.available).toContain("GBP");
  });

  it("saves a choice per user and reads it back", async () => {
    const { GET, PUT } = await import("@/app/api/currency/route");
    expect((await PUT(put({ currency: "GBP" }))).status).toBe(200);
    expect((await (await GET()).json()).data.currency).toBe("GBP");
    state.session = user("user-b");
    expect((await (await GET()).json()).data.currency).toBe("EUR");
  });

  it("refuses a currency that is not on the list, extra fields and broken JSON", async () => {
    const { PUT } = await import("@/app/api/currency/route");
    expect((await PUT(put({ currency: "XYZ" }))).status).toBe(400);
    expect((await PUT(put({ currency: "EUR", userId: "user-b" }))).status).toBe(400);
    expect((await PUT(put("{not json"))).status).toBe(400);
    expect(state.rows.size).toBe(0);
  });

  it("answers 401 without a session", async () => {
    state.session = null;
    const { GET, PUT } = await import("@/app/api/currency/route");
    expect((await GET()).status).toBe(401);
    expect((await PUT(put({ currency: "GBP" }))).status).toBe(401);
  });
});
