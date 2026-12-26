// =============================================================================
// Trading212 Config API - Save/Get API Key Configuration
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { encryptSensitiveData, decryptSensitiveData } from "@/lib/auth";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { validateApiKey } from "@/lib/trading212";

// GET /api/trading212/config - Get current config (without key)
export async function GET() {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const config = await prisma.trading212Config.findUnique({
      where: { userId: session.userId },
      select: {
        id: true,
        accountId: true,
        syncInterval: true,
        autoSync: true,
        lastSyncAt: true,
        lastSyncStatus: true,
        lastSyncError: true,
        positionsSynced: true,
        dividendsSynced: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({
      configured: !!config,
      config: config
        ? {
            ...config,
            hasApiKey: true,
          }
        : null,
    });
  } catch (error) {
    logger.error("Error fetching Trading212 config", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch configuration" },
      { status: 500 },
    );
  }
}

// POST /api/trading212/config - Save API key configuration
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const parsedBody = z
      .object({ apiKey: z.string().trim().min(10).max(200).regex(/^[^:]+$/), apiSecret: z.string().trim().min(10).max(200) })
      .strict()
      .safeParse(body);
    // Kept and sent as "key:secret", the way Trading 212 signs a request in.
    const apiKey = parsedBody.success ? `${parsedBody.data.apiKey}:${parsedBody.data.apiSecret}` : "";

    if (!parsedBody.success) {
      return NextResponse.json(
        { error: "Enter the API key and the API secret" },
        { status: 400 },
      );
    }

    // Validate the API key against Trading212
    const isValid = await validateApiKey(apiKey);
    if (!isValid) {
      return NextResponse.json(
        { error: "Trading 212 did not accept the key and secret. Check both, and that the key may read the account." },
        { status: 400 },
      );
    }

    const encryptedKey = encryptSensitiveData(apiKey);

    const config = await prisma.trading212Config.upsert({
      where: { userId: session.userId },
      create: {
        userId: session.userId,
        apiKeyEncrypted: encryptedKey,
      },
      update: {
        apiKeyEncrypted: encryptedKey,
      },
      select: {
        id: true,
        accountId: true,
        syncInterval: true,
        autoSync: true,
        lastSyncAt: true,
        lastSyncStatus: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    logger.info("Trading212 config saved", { userId: session.userId });

    return NextResponse.json({
      success: true,
      config: { ...config, hasApiKey: true },
    });
  } catch (error) {
    logger.error("Error saving Trading212 config", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to save configuration" },
      { status: 500 },
    );
  }
}

// DELETE /api/trading212/config - Remove configuration
export async function DELETE() {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await prisma.trading212Config.deleteMany({
      where: { userId: session.userId },
    });

    logger.info("Trading212 config deleted", { userId: session.userId });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Error deleting Trading212 config", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to delete configuration" },
      { status: 500 },
    );
  }
}
