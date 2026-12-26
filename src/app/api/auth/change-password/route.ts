// =============================================================================
// PENSION - Change Password API Route
// =============================================================================
// Changes password and invalidates ALL existing sessions.
// User must re-login after password change.
// =============================================================================

import { NextRequest } from "next/server";
import { z } from "zod";
import { verifyAuth, changePassword } from "@/lib/auth";
import { authRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { apiSuccess, apiError } from "@/lib/api-response";
import { logger } from "@/lib/logger";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z
    .string()
    .min(12, "Password must be at least 12 characters")
});

export async function POST(request: NextRequest) {
  try {
    // Rate limit: same as auth (5 per 15 min)
    const rateLimitResult = await authRateLimit(request);
    if (!rateLimitResult.success) {
      return rateLimitResponse(rateLimitResult);
    }

    // Require authentication
    const session = await verifyAuth();
    if (!session) return apiError("Unauthorized", 401);

    const body = await request.json();
    const { currentPassword, newPassword } = changePasswordSchema.parse(body);

    // Prevent reuse of same password
    if (currentPassword === newPassword) {
      return apiError(
        "New password must be different from current password",
        400,
      );
    }

    const result = await changePassword(
      session.userId,
      currentPassword,
      newPassword,
    );

    if (!result.success) {
      return apiError(result.error || "Password change failed", 400);
    }

    logger.info("Password changed successfully", {
      userId: session.userId,
      invalidatedSessions: result.invalidatedSessions,
    });

    return apiSuccess({
      message: "Password changed successfully. Please log in again.",
      invalidatedSessions: result.invalidatedSessions,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return apiError(error.issues[0].message, 400);
    }

    if (error instanceof Error && error.message === "Unauthorized") {
      return apiError("Unauthorized", 401);
    }

    logger.error("Password change error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return apiError("An error occurred during password change", 500);
  }
}
