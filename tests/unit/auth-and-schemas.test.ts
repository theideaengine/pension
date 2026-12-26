import { beforeEach, describe, expect, it, vi } from "vitest";
import { decryptSensitiveData, encryptSensitiveData } from "@/lib/auth";
import { hashPassword, verifyPassword, encodeJwtSecret, signHs256, verifyHs256 } from "@/lib/auth-core";
import { loginSchema, setupSchema } from "@/lib/validation/schemas";
import { createRateLimiter } from "@/lib/rateLimit";
import { checkLockout, recordFailedLogin, clearLockout } from "@/lib/lockout";
import { NextRequest } from "next/server";

type Row = { emailHash: string; failures: number; windowEnds: Date; lockedUntil: Date | null };

// The login_lockouts table: it outlives a reloaded module, as the database outlives a restart of the app.
const table = vi.hoisted(() => ({ rows: new Map<string, Row>() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    loginLockout: {
      findUnique: async ({ where }: { where: { emailHash: string } }) => table.rows.get(where.emailHash) ?? null,
      deleteMany: async ({ where }: { where: { emailHash?: string; windowEnds?: { lt: Date } } }) => {
        for (const [key, row] of table.rows) {
          if (where.emailHash === key || (where.windowEnds && row.windowEnds < where.windowEnds.lt)) table.rows.delete(key);
        }
      },
      upsert: async ({ where, create }: { where: { emailHash: string }; create: Omit<Row, "lockedUntil"> }) => {
        const row = table.rows.get(where.emailHash);
        const next = row ? { ...row, failures: row.failures + 1 } : { ...create, lockedUntil: null };
        table.rows.set(where.emailHash, next);
        return next;
      },
      update: async ({ where, data }: { where: { emailHash: string }; data: Partial<Row> }) => {
        table.rows.set(where.emailHash, { ...table.rows.get(where.emailHash)!, ...data });
      },
    },
  },
}));

beforeEach(() => table.rows.clear());

describe("passwords and tokens", () => {
  it("hashes and verifies", async () => {
    const h = await hashPassword("a long password here");
    expect(h.startsWith("$2")).toBe(true);
    expect(await verifyPassword("a long password here", h)).toBe(true);
    expect(await verifyPassword("another password", h)).toBe(false);
  });

  it("tokens are verified with the algorithm pinned and fail with another key", async () => {
    const key = encodeJwtSecret("x".repeat(40), { minLength: 32 });
    const token = await signHs256({ userId: "u1" }, key, { expiresIn: "1h" });
    expect((await verifyHs256(token, key)).userId).toBe("u1");
    await expect(verifyHs256(token, encodeJwtSecret("y".repeat(40)))).rejects.toThrow();
    expect(() => encodeJwtSecret("short", { minLength: 32 })).toThrow();
  });
});

describe("stored broker keys", () => {
  it("round-trip and are not readable in the database form", () => {
    const enc = encryptSensitiveData("my-broker-key-123");
    expect(enc).not.toContain("my-broker-key-123");
    expect(decryptSensitiveData(enc)).toBe("my-broker-key-123");
  });
  it("a changed ciphertext is refused", () => {
    const enc = encryptSensitiveData("secret");
    const [iv, tag, data] = enc.split(":");
    const tampered = `${iv}:${tag}:${(data[0] === "0" ? "1" : "0") + data.slice(1)}`;
    expect(() => decryptSensitiveData(tampered)).toThrow();
  });
});

describe("input schemas", () => {
  it("login needs an e-mail and a password", () => {
    expect(loginSchema.safeParse({ email: "a@example.com", password: "x" }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "nope", password: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@example.com", password: "" }).success).toBe(false);
  });
  it("setup: demo needs nothing, own login needs 12 characters", () => {
    expect(setupSchema.safeParse({ mode: "demo" }).success).toBe(true);
    expect(setupSchema.safeParse({ mode: "own", email: "a@example.com", password: "short" }).success).toBe(false);
    expect(setupSchema.safeParse({ mode: "own", email: "a@example.com", password: "twelve chars!" }).success).toBe(true);
    expect(setupSchema.safeParse({ mode: "other" }).success).toBe(false);
    const own = { mode: "own", email: "a@example.com", password: "twelve chars!" };
    expect(setupSchema.parse(own)).toMatchObject({ currency: "EUR" });
    expect(setupSchema.parse({ ...own, currency: "GBP" })).toMatchObject({ currency: "GBP" });
    expect(setupSchema.safeParse({ ...own, currency: "XXX" }).success).toBe(false);
  });
});

describe("limits", () => {
  it("rate limiter blocks after the maximum", async () => {
    const limiter = createRateLimiter({ maxRequests: 2, windowMs: 60000, keyPrefix: "t" });
    const req = new NextRequest("http://localhost/x");
    expect((await limiter(req, "k1")).success).toBe(true);
    expect((await limiter(req, "k1")).success).toBe(true);
    expect((await limiter(req, "k1")).success).toBe(false);
    expect((await limiter(req, "k2")).success).toBe(true);
  });
  it("gives one attempt back, and never goes below zero", async () => {
    const limiter = createRateLimiter({ maxRequests: 2, windowMs: 60000, keyPrefix: "back" });
    const req = new NextRequest("http://localhost/x");
    limiter.giveBack(req);
    for (let i = 0; i < 6; i++) {
      expect((await limiter(req)).success).toBe(true);
      limiter.giveBack(req);
    }
    await limiter(req);
    await limiter(req);
    expect((await limiter(req)).success).toBe(false);
  });
  it("login lockout starts after 3 failures and clears", async () => {
    const mail = "lock@example.com";
    await recordFailedLogin(mail);
    await recordFailedLogin(mail);
    expect((await checkLockout(mail)).locked).toBe(false);
    expect((await recordFailedLogin(mail)).locked).toBe(true);
    expect((await checkLockout(mail)).locked).toBe(true);
    await clearLockout(mail);
    expect((await checkLockout(mail)).locked).toBe(false);
  });
  it("the lock survives a restart, and the table holds no address", async () => {
    const mail = "Restart@Example.com";
    for (let i = 0; i < 3; i++) await recordFailedLogin(mail);
    vi.resetModules();
    const restarted = await import("@/lib/lockout");
    expect((await restarted.checkLockout("restart@example.com")).locked).toBe(true);
    expect(JSON.stringify([...table.rows.values()])).not.toMatch(/restart@/i);
  });
  it("ten failures lock for an hour, and a finished window starts again from zero", async () => {
    const mail = "long@example.com";
    for (let i = 0; i < 9; i++) await recordFailedLogin(mail);
    const tenth = await recordFailedLogin(mail);
    expect(tenth.remainingMs).toBe(60 * 60 * 1000);
    const [row] = [...table.rows.values()];
    expect(row.windowEnds.getTime()).toBeGreaterThanOrEqual(row.lockedUntil!.getTime());
    row.windowEnds = new Date(Date.now() - 1);
    expect((await checkLockout(mail)).locked).toBe(false);
    expect((await recordFailedLogin(mail)).failures).toBe(1);
  });
});
