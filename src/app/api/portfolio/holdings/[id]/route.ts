// =============================================================================
// PENSION - Single Holding API
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { updateHoldingSchema, valueHolding } from "@/lib/holdings";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET - Get single holding with transactions
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const holding = await prisma.portfolioHolding.findFirst({
      where: { id, userId: session.userId },
      include: {
        account: {
          select: { name: true, type: true, provider: true },
        },
        transactions: {
          orderBy: { transactionDate: "desc" },
          take: 50,
        },
        dividends: {
          orderBy: { exDate: "desc" },
          take: 20,
        },
      },
    });

    if (!holding) {
      return NextResponse.json({ error: "Holding not found" }, { status: 404 });
    }

    return NextResponse.json({ holding });
  } catch (error) {
    logger.error("Get holding error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch holding" },
      { status: 500 },
    );
  }
}

// PATCH - Update holding
export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json().catch(() => null);
    const data = updateHoldingSchema.parse(body);

    // Ownership check, then the update filtered on the owner again
    const existing = await prisma.portfolioHolding.findFirst({
      where: { id, userId: session.userId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Holding not found" }, { status: 404 });
    }

    // Value and profit follow the quantity, cost and price as they are after this change
    const price =
      data.currentPrice !== undefined
        ? data.currentPrice
        : existing.currentPrice === null
          ? null
          : Number(existing.currentPrice);
    const figures = valueHolding({
      quantity: data.quantity ?? Number(existing.quantity),
      avgCostBasis: data.avgCostBasis ?? Number(existing.avgCostBasis),
      currentPrice: price,
    });

    const result = await prisma.portfolioHolding.updateMany({
      where: { id, userId: session.userId },
      data: {
        ...data,
        ...(figures ?? {}),
        lastUpdated: new Date(),
      },
    });

    if (result.count === 0) {
      return NextResponse.json({ error: "Holding not found" }, { status: 404 });
    }

    const holding = await prisma.portfolioHolding.findUnique({ where: { id } });
    return NextResponse.json({ holding });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message },
        { status: 400 },
      );
    }

    logger.error("Update holding error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to update holding" },
      { status: 500 },
    );
  }
}

// DELETE - Delete holding
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    // Atomic ownership check + delete
    const result = await prisma.portfolioHolding.deleteMany({
      where: { id, userId: session.userId },
    });

    if (result.count === 0) {
      return NextResponse.json({ error: "Holding not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Delete holding error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to delete holding" },
      { status: 500 },
    );
  }
}
