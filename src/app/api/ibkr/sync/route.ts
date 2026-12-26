import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { performFullSync } from "@/lib/ibkr/sync";

// POST - Trigger manual sync
export async function POST(_request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "UNAUTHORIZED", message: "Authentication required" },
        },
        { status: 401 },
      );
    }

    const connection = await prisma.iBKRConnection.findUnique({
      where: { userId: session.userId },
    });

    if (!connection) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "NOT_CONNECTED",
            message: "No IBKR connection found. Connect first via Settings.",
          },
        },
        { status: 404 },
      );
    }

    const result = await performFullSync(session.userId, connection.id);

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "SYNC_FAILED",
          message: error instanceof Error ? error.message : "Sync failed",
        },
      },
      { status: 500 },
    );
  }
}
