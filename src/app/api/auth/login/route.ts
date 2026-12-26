// Login: e-mail + password. Failed attempts are counted per address and lock it for a while.

import { NextRequest } from "next/server";
import { z } from "zod";
import { getUserByEmail, verifyPassword, createSession, updateLastLogin } from "@/lib/auth";
import { authRateLimit, rateLimitResponse, clientIp } from "@/lib/rateLimit";
import { checkLockout, recordFailedLogin, clearLockout } from "@/lib/lockout";
import { loginSchema } from "@/lib/validation/schemas";
import { apiSuccess, apiError } from "@/lib/api-response";
import { logger } from "@/lib/logger";

// A real hash (cost 12) of a throwaway text. An unknown address is checked against it, so the answer takes
// as long as for a real one and nobody can time which addresses have a login.
const DUMMY_HASH = "$2b$12$BwSQb.begMCVRZmtjSTIwOCWPEzdaa57btFgQ0mOH//FQKSQLhHJ2";

export async function POST(request: NextRequest) {
  try {
    const limited = await authRateLimit(request);
    if (!limited.success) return rateLimitResponse(limited, "Too many login attempts. Please try again later.");

    const { email, password } = loginSchema.parse(await request.json());

    const lockout = await checkLockout(email);
    if (lockout.locked) {
      const minutes = Math.ceil(lockout.remainingMs / 60000);
      return apiError(`Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`, 429);
    }

    const user = await getUserByEmail(email);
    const passwordOk = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
    // Demo users have a random password nobody knows, so they can never be signed into here.
    if (!user || !user.isActive || user.role === "DEMO" || !passwordOk) {
      await recordFailedLogin(email);
      return apiError("Invalid email or password", 401);
    }

    await clearLockout(email);
    await createSession(user.id, request.headers.get("user-agent") || undefined, clientIp(request));
    await updateLastLogin(user.id);
    // The limit is there for guesses: signing in and out on one day must not lock the owner out.
    authRateLimit.giveBack(request);

    return apiSuccess({ user: { id: user.id, email: user.email, name: user.name, role: user.role } });
  } catch (error) {
    if (error instanceof z.ZodError) return apiError(error.issues[0].message, 400);
    logger.error("Login error", { error: error instanceof Error ? error.message : String(error) });
    return apiError("An error occurred during login", 500);
  }
}
