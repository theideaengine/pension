import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAuthStatus, getAccounts } from "@/lib/ibkr/client";
import { logger } from "@/lib/logger";

// POST - Test connection and save/update IBKR connection
const connectBody = z.object({ accountId: z.string().max(64).optional() }).strict();

export async function POST(request: NextRequest) {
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

    // Test IB Gateway connection
    const authStatus = await getAuthStatus();

    if (!authStatus.authenticated) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "NOT_AUTHENTICATED",
            message:
              "The Interactive Brokers gateway is not signed in. Sign in on the gateway's own page, then try again.",
          },
        },
        { status: 503 },
      );
    }

    // Get account info
    const accounts = await getAccounts();
    if (accounts.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "NO_ACCOUNTS",
            message: "No IBKR accounts found. Verify IB Gateway configuration.",
          },
        },
        { status: 404 },
      );
    }

    const primaryAccount = accounts[0];
    const parsedBody = connectBody.safeParse(await request.json().catch(() => ({})));
    if (!parsedBody.success) {
      return NextResponse.json({ success: false, error: { code: "VALIDATION_ERROR", message: "accountId must be text of at most 64 characters" } }, { status: 400 });
    }
    const accountId = parsedBody.data.accountId || primaryAccount.accountId;
    // The id becomes part of later gateway addresses, so only one the gateway itself lists is stored.
    if (!accounts.some((a) => a.accountId === accountId)) {
      return NextResponse.json({ success: false, error: { code: "UNKNOWN_ACCOUNT", message: "The gateway does not list this account" } }, { status: 400 });
    }

    // Upsert connection
    const connection = await prisma.iBKRConnection.upsert({
      where: { userId: session.userId },
      update: {
        accountId,
        status: "connected",
        syncErrors: 0,
      },
      create: {
        userId: session.userId,
        accountId,
        status: "connected",
      },
    });

    logger.info("IBKR connection established", {
      userId: session.userId,
      accountId,
    });

    return NextResponse.json({
      success: true,
      data: {
        connectionId: connection.id,
        accountId: connection.accountId,
        status: connection.status,
        availableAccounts: accounts.map((a) => ({
          accountId: a.accountId,
          displayName: a.displayName || a.accountTitle,
          type: a.type,
          currency: a.currency,
        })),
      },
    });
  } catch (error) {
    logger.error("IBKR connect failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "CONNECTION_FAILED",
          message:
            error instanceof Error
              ? error.message
              : "Failed to connect to IB Gateway",
        },
      },
      { status: 500 },
    );
  }
}

// DELETE - Disconnect IBKR
export async function DELETE(_request: NextRequest) {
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

    await prisma.iBKRConnection.deleteMany({
      where: { userId: session.userId },
    });

    return NextResponse.json({ success: true, message: "IBKR disconnected" });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "DISCONNECT_FAILED",
          message:
            error instanceof Error ? error.message : "Failed to disconnect",
        },
      },
      { status: 500 },
    );
  }
}
