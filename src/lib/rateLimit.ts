// =============================================================================
// Rate limits. Kept in memory: this app runs as a single process for a single
// household, so nothing has to be shared between servers. A restart clears the
// counters; the login lockout (lockout.ts) is in the database and survives it.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";

interface RateLimitConfig {
  maxRequests: number;
  windowMs: number;
  keyPrefix?: string;
}

interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
}

interface MemoryEntry {
  count: number;
  resetTime: number;
}

const memoryStore = new Map<string, MemoryEntry>();
const CLEANUP_INTERVAL = 60_000;
let lastCleanup = Date.now();

function cleanupExpiredEntries(): void {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL) return;
  lastCleanup = now;
  for (const [key, entry] of memoryStore) {
    if (entry.resetTime < now) memoryStore.delete(key);
  }
}

function increment(key: string, windowMs: number): MemoryEntry {
  cleanupExpiredEntries();
  const now = Date.now();
  let entry = memoryStore.get(key);
  if (!entry || entry.resetTime < now) {
    entry = { count: 0, resetTime: now + windowMs };
    memoryStore.set(key, entry);
  }
  entry.count++;
  return entry;
}

/**
 * The address a request counts under. X-Forwarded-For is only read when TRUST_PROXY=1,
 * because anyone can send that header themselves. Without a trusted proxy every request
 * shares one bucket, which is right for a planner on one computer; the per-email lockout
 * still tells users apart.
 */
export function clientIp(request: NextRequest): string {
  if (process.env.TRUST_PROXY !== "1") return "local";
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return (
      forwarded
        .split(",")
        .map((s) => s.trim())
        .pop() || "unknown"
    );
  }
  return request.headers.get("x-real-ip") || "unknown";
}

export function createRateLimiter(config: RateLimitConfig) {
  const { maxRequests, windowMs, keyPrefix = "rl" } = config;

  const keyOf = (request: NextRequest, identifier?: string) => `${keyPrefix}:${identifier || clientIp(request)}`;

  /** Takes one attempt back, for a request that should not count (a login that worked). */
  function giveBack(request: NextRequest, identifier?: string): void {
    const entry = memoryStore.get(keyOf(request, identifier));
    if (entry && entry.count > 0) entry.count--;
  }

  async function rateLimit(
    request: NextRequest,
    identifier?: string,
  ): Promise<RateLimitResult> {
    const key = keyOf(request, identifier);
    const { count, resetTime } = increment(key, windowMs);
    return {
      success: count <= maxRequests,
      limit: maxRequests,
      remaining: Math.max(0, maxRequests - count),
      reset: resetTime,
    };
  }

  return Object.assign(rateLimit, { giveBack });
}

export function rateLimitResponse(
  result: RateLimitResult,
  message = "Too many requests, please try again later.",
): NextResponse {
  const headers = {
    "X-RateLimit-Limit": result.limit.toString(),
    "X-RateLimit-Remaining": result.remaining.toString(),
    "X-RateLimit-Reset": result.reset.toString(),
    "Retry-After": Math.max(
      1,
      Math.ceil((result.reset - Date.now()) / 1000),
    ).toString(),
  };
  return NextResponse.json({ error: message }, { status: 429, headers });
}

/** Run a limiter; returns a 429 response when the limit is hit, otherwise null. */
export async function withRateLimit(
  request: NextRequest,
  limiter: ReturnType<typeof createRateLimiter>,
  identifier?: string,
): Promise<NextResponse | null> {
  const result = await limiter(request, identifier);
  return result.success ? null : rateLimitResponse(result);
}

/** 100 requests per minute. */
export const standardRateLimit = createRateLimiter({
  maxRequests: 100,
  windowMs: 60 * 1000,
  keyPrefix: "rl:api",
});

/** 10 login attempts per 15 minutes per address. */
export const authRateLimit = createRateLimiter({
  maxRequests: 10,
  windowMs: 15 * 60 * 1000,
  keyPrefix: "rl:auth",
});

/** 20 AI messages per minute. */
export const aiChatRateLimit = createRateLimiter({
  maxRequests: 20,
  windowMs: 60 * 1000,
  keyPrefix: "rl:ai",
});

/** 60 calculator requests per minute. */
export const calculatorRateLimit = createRateLimiter({
  maxRequests: 60,
  windowMs: 60 * 1000,
  keyPrefix: "rl:calc",
});
