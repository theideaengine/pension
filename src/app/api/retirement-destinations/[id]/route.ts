// =============================================================================
// PENSION - Single Retirement Destination API Route
// =============================================================================
// GET: Get destination by ID
// PUT: Update destination
// DELETE: Delete destination
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { readModelBody } from "@/lib/validation/model-body";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const destination = await prisma.retirementDestination.findFirst({
      where: {
        id,
        userId: payload.userId,
      },
    });

    if (!destination) {
      return NextResponse.json(
        { error: "Destination not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({ destination });
  } catch (error) {
    logger.error("Retirement destination fetch error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch retirement destination" },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await readModelBody(request, "RetirementDestination", ["country","city","region","costOfLivingIndex","housingCost","healthcareCost","foodCost","transportCost","utilitiesCost","otherCosts","climateScore","healthcareScore","safetyScore","infrastructureScore","taxRate","taxNotes","visaRequired","visaNotes","localCurrency","exchangeRate","isShortlisted","notes","ranking"], {"partial":true});
    if (body instanceof NextResponse) return body;

    // Verify ownership
    const existing = await prisma.retirementDestination.findFirst({
      where: { id, userId: payload.userId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Destination not found" },
        { status: 404 },
      );
    }

    const {
      country,
      city,
      region,
      costOfLivingIndex,
      housingCost,
      healthcareCost,
      foodCost,
      transportCost,
      utilitiesCost,
      otherCosts,
      climateScore,
      healthcareScore,
      safetyScore,
      infrastructureScore,
      taxRate,
      taxNotes,
      visaRequired,
      visaNotes,
      localCurrency,
      exchangeRate,
      isShortlisted,
      notes,
      ranking,
    } = body;

    // Recalculate total if any cost component changed
    let totalMonthlyCost = existing.totalMonthlyCost;
    if (
      housingCost !== undefined ||
      healthcareCost !== undefined ||
      foodCost !== undefined ||
      transportCost !== undefined ||
      utilitiesCost !== undefined ||
      otherCosts !== undefined
    ) {
      totalMonthlyCost =
        (housingCost ?? Number(existing.housingCost)) +
        (healthcareCost ?? Number(existing.healthcareCost)) +
        (foodCost ?? Number(existing.foodCost)) +
        (transportCost ?? Number(existing.transportCost)) +
        (utilitiesCost ?? Number(existing.utilitiesCost)) +
        (otherCosts ?? Number(existing.otherCosts));
    }

    const destination = await prisma.retirementDestination.update({
      where: { id },
      data: {
        ...(country !== undefined && { country }),
        ...(city !== undefined && { city }),
        ...(region !== undefined && { region }),
        ...(costOfLivingIndex !== undefined && { costOfLivingIndex }),
        ...(housingCost !== undefined && { housingCost }),
        ...(healthcareCost !== undefined && { healthcareCost }),
        ...(foodCost !== undefined && { foodCost }),
        ...(transportCost !== undefined && { transportCost }),
        ...(utilitiesCost !== undefined && { utilitiesCost }),
        ...(otherCosts !== undefined && { otherCosts }),
        totalMonthlyCost,
        ...(climateScore !== undefined && { climateScore }),
        ...(healthcareScore !== undefined && { healthcareScore }),
        ...(safetyScore !== undefined && { safetyScore }),
        ...(infrastructureScore !== undefined && { infrastructureScore }),
        ...(taxRate !== undefined && { taxRate }),
        ...(taxNotes !== undefined && { taxNotes }),
        ...(visaRequired !== undefined && { visaRequired }),
        ...(visaNotes !== undefined && { visaNotes }),
        ...(localCurrency !== undefined && { localCurrency }),
        ...(exchangeRate !== undefined && { exchangeRate }),
        ...(isShortlisted !== undefined && { isShortlisted }),
        ...(notes !== undefined && { notes }),
        ...(ranking !== undefined && { ranking }),
      },
    });

    return NextResponse.json({ destination });
  } catch (error) {
    logger.error("Retirement destination update error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to update retirement destination" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    // Verify ownership
    const existing = await prisma.retirementDestination.findFirst({
      where: { id, userId: payload.userId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Destination not found" },
        { status: 404 },
      );
    }

    await prisma.retirementDestination.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Retirement destination delete error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to delete retirement destination" },
      { status: 500 },
    );
  }
}
