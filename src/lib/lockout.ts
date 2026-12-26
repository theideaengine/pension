// =============================================================================
// Login lockout per e-mail address, kept in the database: a restart does not clear it.
// Every helper lets a database error through, and the login route turns that into a
// 500 without a session. A lockout that cannot be read never means "let them in".
// =============================================================================

import { createHash } from "node:crypto";
import { prisma } from "./prisma";

const LOCKOUT_THRESHOLDS = [
  { failures: 10, lockoutMs: 60 * 60 * 1000 },
  { failures: 5, lockoutMs: 15 * 60 * 1000 },
  { failures: 3, lockoutMs: 5 * 60 * 1000 },
];
const LOCKOUT_WINDOW_MS = 60 * 60 * 1000;

export interface LockoutStatus {
  locked: boolean;
  remainingMs: number;
  failures: number;
}

function emailHash(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

export async function checkLockout(email: string): Promise<LockoutStatus> {
  const row = await prisma.loginLockout.findUnique({ where: { emailHash: emailHash(email) } });
  const now = Date.now();
  if (!row || row.windowEnds.getTime() < now) {
    return { locked: false, remainingMs: 0, failures: 0 };
  }
  const remainingMs = Math.max(0, (row.lockedUntil?.getTime() ?? 0) - now);
  return { locked: remainingMs > 0, remainingMs, failures: row.failures };
}

export async function recordFailedLogin(email: string): Promise<LockoutStatus> {
  const key = emailHash(email);
  const now = Date.now();
  // Finished windows go first, so this address starts again from zero and old rows do not pile up.
  await prisma.loginLockout.deleteMany({ where: { windowEnds: { lt: new Date(now) } } });
  const row = await prisma.loginLockout.upsert({
    where: { emailHash: key },
    create: { emailHash: key, failures: 1, windowEnds: new Date(now + LOCKOUT_WINDOW_MS) },
    update: { failures: { increment: 1 } },
  });
  const threshold = LOCKOUT_THRESHOLDS.find((t) => row.failures >= t.failures);
  if (!threshold) return { locked: false, remainingMs: 0, failures: row.failures };

  const lockedUntil = new Date(now + threshold.lockoutMs);
  await prisma.loginLockout.update({
    where: { emailHash: key },
    // The window lasts at least as long as the lock, so the lock cannot end early.
    data: { lockedUntil, windowEnds: lockedUntil > row.windowEnds ? lockedUntil : row.windowEnds },
  });
  return { locked: true, remainingMs: threshold.lockoutMs, failures: row.failures };
}

export async function clearLockout(email: string): Promise<void> {
  await prisma.loginLockout.deleteMany({ where: { emailHash: emailHash(email) } });
}
