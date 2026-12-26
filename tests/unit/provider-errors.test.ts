import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// What the outside world answers never reaches the screen as it is, and never decides what is stored.

const session = { userId: "u1", user: { id: "u1", role: "OWNER" } };
vi.mock("@/lib/auth", () => ({ getSession: async () => session }));
const upsert = vi.fn(async (a: { create: { accountId: string } }) => ({ id: "c1", accountId: a.create.accountId, status: "connected" }));
const groupBy = vi.fn(async () => []);
vi.mock("@/lib/prisma", () => ({
  prisma: {
    iBKRConnection: { upsert: (a: never) => upsert(a) },
    healthcareExpense: { groupBy: () => groupBy(), findMany: async () => [] },
  },
}));
vi.mock("@/lib/display-currency-store", () => ({ getDisplayCurrency: async () => "EUR" }));
vi.mock("@/lib/ibkr/client", () => ({
  getAuthStatus: async () => ({ authenticated: true }),
  getAccounts: async () => [{ accountId: "U0000001" }, { accountId: "U0000002" }],
}));

import { AIProviderError, providerFailure } from "@/lib/ai/types";
import { OpenAIProvider } from "@/lib/ai/providers/openai";
import { POST as connect } from "@/app/api/ibkr/connect/route";
import { GET as projections } from "@/app/api/healthcare/projections/route";

beforeEach(() => {
  upsert.mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const refusal = () =>
  new Response(JSON.stringify({ error: { message: "Incorrect API key provided: sk-abc***xyz", type: "invalid_request_error", code: "invalid_api_key" } }), { status: 401 });

describe("AI providers", () => {
  it("a refusal keeps the status and the short code, not the provider's text", async () => {
    const e = await providerFailure("OpenAI", refusal());
    expect(e).toBeInstanceOf(AIProviderError);
    expect(e.message).toBe("OpenAI did not answer (HTTP 401, invalid_api_key). Check the API key.");
    expect((await providerFailure("X", new Response("<html>secret</html>", { status: 502 }))).message).toBe("X did not answer (HTTP 502). The fault is on its side, try again later.");
    expect((await providerFailure("X", new Response(JSON.stringify({ error: { code: "Bad KEY sk-1" } }), { status: 429 }))).message).not.toContain("sk-1");
  });

  it("both ways of asking use it", async () => {
    vi.stubGlobal("fetch", async () => refusal());
    const p = new OpenAIProvider("sk-abcxyz", "m");
    const ask = { messages: [{ role: "user" as const, content: "hello" }] };
    await expect(p.complete(ask)).rejects.toThrow(/HTTP 401, invalid_api_key/);
    await expect(p.stream(ask).next()).rejects.toThrow(/HTTP 401, invalid_api_key/);
  });
});

describe("Interactive Brokers connection", () => {
  const post = (body: object) =>
    connect(new NextRequest("http://127.0.0.1:3174/api/ibkr/connect", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));

  it("stores only an account the gateway lists", async () => {
    expect((await post({ accountId: "U0000002" })).status).toBe(200);
    expect(upsert.mock.calls[0][0].create.accountId).toBe("U0000002");
    expect((await post({})).status).toBe(200);
    upsert.mockClear();
    const res = await post({ accountId: "../../iserver/account" });
    expect(res.status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe("healthcare projection", () => {
  it("invents no cost when nothing is entered", async () => {
    const body = await (await projections(new NextRequest("http://127.0.0.1:3174/api/healthcare/projections?years=5"))).json();
    expect(body.baseAnnualCost).toBe(0);
    expect(body.totalProjectedCost).toBe(0);
  });
});
