// =============================================================================
// PENSION - Holdings API
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createHoldingSchema, summarizeHoldings, valueHolding } from "@/lib/holdings";
import { getDisplayCurrency } from "@/lib/display-currency-store";

// GET - List all holdings
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const accountId = searchParams.get("accountId");
    const assetType = searchParams.get("assetType");

    const where: Record<string, unknown> = { userId: session.userId };
    if (accountId) where.accountId = accountId;
    if (assetType) where.assetType = assetType;

    const holdings = await prisma.portfolioHolding.findMany({
      where,
      include: {
        account: {
          select: { name: true, type: true, provider: true },
        },
      },
      orderBy: { currentValue: "desc" },
      take: 100,
    });

    const display = await getDisplayCurrency(session.userId);

    return NextResponse.json({
      holdings,
      summary: summarizeHoldings(holdings, display),
    });
  } catch (error) {
    logger.error("List holdings error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch holdings" },
      { status: 500 },
    );
  }
}

// POST - Create new holding
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const data = createHoldingSchema.parse(body);

    // Verify account ownership
    const account = await prisma.financialAccount.findFirst({
      where: { id: data.accountId, userId: session.userId },
    });

    if (!account) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    // Check if holding already exists for this symbol in this account
    const existingHolding = await prisma.portfolioHolding.findUnique({
      where: {
        accountId_symbol: {
          accountId: data.accountId,
          symbol: data.symbol.toUpperCase(),
        },
      },
    });

    if (existingHolding) {
      return NextResponse.json(
        { error: "Holding already exists for this symbol in this account" },
        { status: 409 },
      );
    }

    const figures = valueHolding({ quantity: data.quantity, avgCostBasis: data.avgCostBasis, currentPrice: data.currentPrice });
    const currency = data.currency ?? account.currency;

    const holding = await prisma.portfolioHolding.create({
      data: {
        userId: session.userId,
        accountId: data.accountId,
        symbol: data.symbol.toUpperCase(),
        name: data.name,
        isin: data.isin,
        assetType: data.assetType,
        quantity: data.quantity,
        avgCostBasis: data.avgCostBasis,
        currency,
        currentPrice: data.currentPrice,
        ...(figures ?? {}),
        sector: data.sector,
        region: data.region,
        firstPurchaseDate: new Date(),
      },
    });

    return NextResponse.json({ holding }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message },
        { status: 400 },
      );
    }

    logger.error("Create holding error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to create holding" },
      { status: 500 },
    );
  }
}
