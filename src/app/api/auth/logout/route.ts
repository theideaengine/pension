// =============================================================================
// PENSION - Logout API Route
// =============================================================================

import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { deleteSession } from "@/lib/auth";

export async function POST() {
  try {
    await deleteSession();

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Logout error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "An error occurred during logout" },
      { status: 500 },
    );
  }
}
