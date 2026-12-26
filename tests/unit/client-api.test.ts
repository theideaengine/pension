import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError, NETWORK_MESSAGE, SESSION_MESSAGE, jsonInit, messageFromBody, messageOf, requestJson } from "@/lib/client-api";

const answer = (status: number, body: unknown) => vi.fn(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));

const failure = async (p: Promise<unknown>) => (await p.then(() => null, (e: unknown) => e)) as ApiRequestError;

afterEach(() => vi.unstubAllGlobals());

describe("messageFromBody", () => {
  it("reads both error shapes the routes use", () => {
    expect(messageFromBody({ error: "Goal not found" }, "x")).toBe("Goal not found");
    expect(messageFromBody({ error: { message: "Bad date" } }, "x")).toBe("Bad date");
  });
  it("falls back on anything else", () => {
    expect(messageFromBody(null, "fallback")).toBe("fallback");
    expect(messageFromBody({ error: "  " }, "fallback")).toBe("fallback");
    expect(messageFromBody({ error: { code: 1 } }, "fallback")).toBe("fallback");
    expect(messageFromBody("text", "fallback")).toBe("fallback");
  });
});

describe("requestJson", () => {
  it("returns the body of a good answer", async () => {
    vi.stubGlobal("fetch", answer(200, { goal: { id: "1" } }));
    await expect(requestJson("/api/goals", undefined, "Could not load")).resolves.toEqual({ goal: { id: "1" } });
  });

  it("says the app could not be reached when the request itself fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    const err = await failure(requestJson("/api/goals", undefined, "Could not save the goal"));
    expect(err).toBeInstanceOf(ApiRequestError);
    expect(err.message).toBe(`Could not save the goal. ${NETWORK_MESSAGE}`);
  });

  it("puts the server's reason after the action that failed", async () => {
    vi.stubGlobal("fetch", answer(400, { error: "Target amount must be positive" }));
    const err = await failure(requestJson("/api/goals", jsonInit("POST", {}), "Could not save the goal"));
    expect(err.message).toBe("Could not save the goal. Target amount must be positive");
    expect(err.status).toBe(400);
  });

  it("tells a signed-out person to sign in", async () => {
    vi.stubGlobal("fetch", answer(401, { error: "Unauthorized" }));
    const err = await failure(requestJson("/api/goals", undefined, "Could not load the goals"));
    expect(err.message).toBe(`Could not load the goals. ${SESSION_MESSAGE}`);
  });

  it("does not repeat the server's own generic text for a server error", async () => {
    vi.stubGlobal("fetch", answer(500, { error: "Failed to fetch goals" }));
    const err = await failure(requestJson("/api/goals", undefined, "Could not load the goals"));
    expect(err.message).toBe("Could not load the goals. The app had a problem. Try again in a moment.");
  });

  it("does not show a stack or raw html for a server error", async () => {
    vi.stubGlobal("fetch", answer(500, "<html>boom</html>"));
    const err = await failure(requestJson("/api/goals", undefined, "Could not load the goals"));
    expect(err.message).toBe("Could not load the goals. The app had a problem. Try again in a moment.");
  });
});

describe("messageOf and jsonInit", () => {
  it("uses the message of an ApiRequestError and the fallback for anything else", () => {
    expect(messageOf(new ApiRequestError("Could not save. No."), "fallback")).toBe("Could not save. No.");
    expect(messageOf(new Error("TypeError: x is undefined"), "fallback")).toBe("fallback");
  });
  it("builds JSON options", () => {
    expect(jsonInit("DELETE")).toEqual({ method: "DELETE" });
    expect(jsonInit("PUT", { a: 1 })).toEqual({ method: "PUT", headers: { "Content-Type": "application/json" }, body: '{"a":1}' });
  });
});
