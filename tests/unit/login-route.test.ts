import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// POST /api/auth/login: every refused login does the same work, and a login that works does not count.

const getUserByEmail = vi.fn();
const verifyPassword = vi.fn();
vi.mock("@/lib/auth", () => ({
  getUserByEmail: (...a: unknown[]) => getUserByEmail(...a),
  verifyPassword: (...a: unknown[]) => verifyPassword(...a),
  createSession: vi.fn(),
  updateLastLogin: vi.fn(),
}));
vi.mock("@/lib/lockout", () => ({
  checkLockout: async () => ({ locked: false, remainingMs: 0, failures: 0 }),
  recordFailedLogin: vi.fn(),
  clearLockout: vi.fn(),
}));

import { POST } from "@/app/api/auth/login/route";

const login = () =>
  POST(
    new NextRequest("http://127.0.0.1:3174/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "a@example.com", password: "some password" }),
    }),
  );
const user = (over: object = {}) => ({ id: "u1", email: "a@example.com", name: "A", role: "OWNER", isActive: true, passwordHash: "stored", ...over });

beforeEach(() => {
  getUserByEmail.mockReset();
  verifyPassword.mockReset();
});

describe("login", () => {
  it("checks a password for an unknown, a disabled and a demo login too, and answers the same", async () => {
    verifyPassword.mockResolvedValue(true);
    const bodies = [];
    for (const found of [null, user({ isActive: false }), user({ role: "DEMO" })]) {
      getUserByEmail.mockResolvedValue(found);
      const res = await login();
      expect(res.status).toBe(401);
      bodies.push(await res.json());
    }
    expect(verifyPassword).toHaveBeenCalledTimes(3);
    expect(verifyPassword.mock.calls[0][1]).toMatch(/^\$2b\$12\$/);
    expect(new Set(bodies.map((b) => JSON.stringify(b))).size).toBe(1);
  });

  it("lets the owner sign in more often than the limit, and still stops guesses", async () => {
    getUserByEmail.mockResolvedValue(user());
    verifyPassword.mockResolvedValue(true);
    // three refused logins above count, the good ones do not
    for (let i = 0; i < 15; i++) expect((await login()).status).toBe(200);
    verifyPassword.mockResolvedValue(false);
    for (let i = 0; i < 7; i++) expect((await login()).status).toBe(401);
    expect((await login()).status).toBe(429);
  });
});
