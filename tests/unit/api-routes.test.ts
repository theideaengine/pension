import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";

const state = vi.hoisted(() => ({ session: null as null | { userId: string; user: { id: string; email: string; name: string | null; role: string } }, calls: [] as Array<{ model: string; method: string; args: unknown }> }));

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return {
    ...actual,
    getSession: async () => state.session,
    verifyAuth: async () => state.session,
  };
});

vi.mock("@/lib/logger", () => ({ logger: { info: () => undefined, warn: () => undefined, error: () => undefined, debug: () => undefined } }));

vi.mock("@/lib/prisma", () => {
  // Any model, any method: record the call and answer "nothing found".
  const model = (name: string) =>
    new Proxy({}, { get: (_t, method: string) => async (args: unknown) => { state.calls.push({ model: name, method, args }); if (method === "findMany") return [];
      if (method === "count") return 0;
      // A lookup that does not filter on the caller finds a record that belongs to somebody else.
      if (method === "findUnique" && !JSON.stringify(args).includes("user-a")) return { id: "someone-elses-id", userId: "user-b", contributions: [] };
      return null; } });
  return { prisma: new Proxy({}, { get: (_t, name: string) => (name === "$transaction" ? async () => [] : model(name)) }) };
});

const API = path.resolve(import.meta.dirname, "../../src/app/api");
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

function routeFiles(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) routeFiles(p, out);
    else if (e.name === "route.ts") out.push(p);
  }
  return out;
}

// Open on purpose: sign-in, sign-out, first-run setup, health check, and the pure-maths calculators
// (those sit behind the proxy's signed-cookie check and touch no data).
const OPEN = ["auth/login", "auth/logout", "setup", "health", "calculators"];
const rel = (f: string) => path.relative(API, path.dirname(f)).replace(/\\/g, "/");

const request = (method: string) =>
  new NextRequest("http://127.0.0.1:3174/api/x", {
    method,
    headers: { "content-type": "application/json", origin: "http://127.0.0.1:3174" },
    body: method === "GET" || method === "DELETE" ? undefined : "{}",
  });
const ctx = { params: Promise.resolve({ id: "someone-elses-id" }) };

beforeEach(() => {
  state.session = null;
  state.calls = [];
});

describe("API routes need a signed-in user", () => {
  const files = routeFiles(API).filter((f) => !OPEN.some((o) => rel(f) === o || rel(f).startsWith(o + "/")));

  it("found the routes", () => {
    expect(files.length).toBeGreaterThan(30);
  });

  it("every method of every protected route answers 401 without a session and touches no data", async () => {
    const failures: string[] = [];
    for (const f of files) {
      const mod = (await import(/* @vite-ignore */ f)) as Record<string, (r: NextRequest, c: typeof ctx) => Promise<Response>>;
      for (const m of METHODS) {
        if (typeof mod[m] !== "function") continue;
        const res = await mod[m](request(m), ctx);
        if (res.status !== 401) failures.push(`${m} ${rel(f)} -> ${res.status}`);
      }
    }
    expect(failures).toEqual([]);
    expect(state.calls).toEqual([]);
  });
});

describe("one user cannot reach another user's records", () => {
  const userA = { userId: "user-a", user: { id: "user-a", email: "a@example.test", name: null, role: "USER" } };

  it("an account id from someone else is looked up together with the caller's id and answers 404", async () => {
    state.session = userA;
    const mod = await import("@/app/api/portfolio/accounts/[id]/route");
    const res = await mod.GET(request("GET"), ctx);
    expect(res.status).toBe(404);
    const lookup = state.calls.find((c) => c.model === "financialAccount");
    expect(lookup?.args).toMatchObject({ where: { id: "someone-elses-id", userId: "user-a" } });
  });

  it("every id route either filters on the caller's id or refuses a record owned by somebody else, and never changes it", async () => {
    state.session = userA;
    const idRoutes = routeFiles(API).filter((f) => rel(f).includes("["));
    const problems: string[] = [];
    for (const f of idRoutes) {
      const mod = (await import(/* @vite-ignore */ f)) as Record<string, (r: NextRequest, c: typeof ctx) => Promise<Response>>;
      for (const m of METHODS) {
        if (typeof mod[m] !== "function") continue;
        state.calls = [];
        const res = await mod[m](request(m), ctx).catch(() => null);
        const writes = state.calls.filter((c) => /^(create|update|updateMany|upsert|delete|deleteMany)$/.test(c.method) && !JSON.stringify(c.args).includes("user-a"));
        const reads = state.calls.filter((c) => /^(findFirst|findUnique)$/.test(c.method) && JSON.stringify(c.args).includes("someone-elses-id") && !JSON.stringify(c.args).includes("user-a"));
        if (writes.length) problems.push(`${m} ${rel(f)} wrote ${writes.map((w) => w.model + "." + w.method).join(",")} without the caller's id`);
        if (reads.length && res && res.status === 200) problems.push(`${m} ${rel(f)} answered 200 for a record owned by another user`);
      }
    }
    expect(problems).toEqual([]);
  });
});
