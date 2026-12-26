import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

afterEach(() => {
  vi.unstubAllEnvs();
});

const req = (headers: Record<string, string>) => new NextRequest("http://127.0.0.1:3174/api/x", { headers });

describe("rate limit address", () => {
  it("ignores X-Forwarded-For unless TRUST_PROXY=1", async () => {
    const { clientIp } = await import("@/lib/rateLimit");
    expect(clientIp(req({ "x-forwarded-for": "203.0.113.9" }))).toBe("local");
    expect(clientIp(req({ "x-forwarded-for": "198.51.100.1" }))).toBe("local");
  });

  it("uses the last X-Forwarded-For entry when a proxy is trusted", async () => {
    vi.stubEnv("TRUST_PROXY", "1");
    const { clientIp } = await import("@/lib/rateLimit");
    expect(clientIp(req({ "x-forwarded-for": "10.0.0.1, 203.0.113.9" }))).toBe("203.0.113.9");
  });
});

describe("session token storage", () => {
  it("stores a hash, never the cookie value", async () => {
    const { hashSessionToken } = await import("@/lib/auth");
    const token = "header.payload.signature";
    const stored = hashSessionToken(token);
    expect(stored).toMatch(/^[0-9a-f]{64}$/);
    expect(stored).not.toContain("payload");
    expect(hashSessionToken(token)).toBe(stored);
  });
});

describe("request proxy", () => {
  const call = async (path: string, init: { method?: string; headers?: Record<string, string> } = {}) => {
    const { proxy } = await import("@/proxy");
    const r = new NextRequest(`http://127.0.0.1:3174${path}`, { method: init.method ?? "GET", headers: { host: "127.0.0.1:3174", ...init.headers } });
    return proxy(r);
  };

  it("refuses an unknown Host header", async () => {
    const res = await call("/dashboard", { headers: { host: "evil.example" } });
    expect(res.status).toBe(421);
  });

  it("refuses a write without Origin and one from another site", async () => {
    expect((await call("/api/goals", { method: "POST" })).status).toBe(403);
    expect((await call("/api/goals", { method: "POST", headers: { origin: "http://evil.example" } })).status).toBe(403);
  });

  it("answers 401 on a data call without a session cookie and redirects pages to the login", async () => {
    vi.stubEnv("JWT_SECRET", "test-secret-test-secret-test-secret-0123456789");
    expect((await call("/api/goals")).status).toBe(401);
    const page = await call("/dashboard");
    expect(page.status).toBe(307);
    expect(page.headers.get("location")).toContain("/login");
  });

  it("sends the security headers", async () => {
    const res = await call("/login");
    expect(res.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
  });

  it("an API path that ends like a static file still needs Origin and a session", async () => {
    expect((await call("/api/goals/x.js", { method: "DELETE" })).status).toBe(403);
    expect((await call("/api/goals/x.png")).status).toBe(401);
  });

  it("allows scripts by a fresh nonce only, on the request and the response", async () => {
    const res = await call("/login", { headers: { "x-nonce": "chosen-by-client" } });
    const csp = res.headers.get("content-security-policy") ?? "";
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1] ?? "";
    expect(nonce).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(csp).toContain(`script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`);
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(res.headers.get("x-middleware-request-content-security-policy")).toBe(csp);
    expect(res.headers.get("x-middleware-request-x-nonce")).toBe(nonce);
    expect((await call("/login")).headers.get("content-security-policy")).not.toBe(csp);
  });

  it.each(["short-secret", "changeme-changeme-changeme-changeme", ""])("refuses to verify with the secret %j", async (weak) => {
    vi.stubEnv("JWT_SECRET", weak);
    expect((await call("/api/goals")).status).toBe(500);
  });
});
