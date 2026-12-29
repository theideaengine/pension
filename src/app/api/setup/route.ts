// First start: open the demo household, or create the owner's login. Public by nature, so it answers
// 409 for good once an owner exists. Docker publishes the app on 127.0.0.1 only.

import { NextRequest } from "next/server";
import { z } from "zod";
import { createSession, deleteSession } from "@/lib/auth";
import { apiError, apiSuccess } from "@/lib/api-response";
import { authRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { createOwner, openDemo, SetupDoneError, needsSetup } from "@/lib/setup";
import { setupSchema } from "@/lib/validation/schemas";
import { logger } from "@/lib/logger";

export async function GET() {
  return apiSuccess({ needsSetup: await needsSetup() });
}

export async function POST(request: NextRequest) {
  try {
    const limited = await authRateLimit(request);
    if (!limited.success) return rateLimitResponse(limited);
    const body = setupSchema.parse(await request.json().catch(() => null));
    const user = body.mode === "demo" ? await openDemo() : await createOwner(body.email, body.password, body.currency);
    await deleteSession(); // the demo session, when somebody moves on to their own books
    await createSession(user.id, request.headers.get("user-agent") || undefined);
    return apiSuccess({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) return apiError(error.issues[0].message, 400);
    if (error instanceof SetupDoneError) return apiError("Already set up. Sign in instead.", 409);
    logger.error("Setup failed", { error: error instanceof Error ? error.message : String(error) });
    return apiError("Setup failed", 500);
  }
}
