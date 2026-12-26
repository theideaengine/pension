// =============================================================================
// PENSION - Single Pension API Route
// =============================================================================
// GET: Get pension by ID
// PUT: Update pension
// DELETE: Delete pension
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

    const pension = await prisma.pensionTracking.findFirst({
      where: {
        id,
        userId: payload.userId,
      },
    });

    if (!pension) {
      return NextResponse.json({ error: "Pension not found" }, { status: 404 });
    }

    return NextResponse.json({ pension });
  } catch (error) {
    logger.error("Pension fetch error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch pension" },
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
    const body = await readModelBody(request, "PensionTracking", ["name","type","provider","policyNumber","country","currency","currentValue","totalContributions","employerContributions","monthlyContribution","projectedValue","projectedMonthlyPayout","startDate","vestingDate","retirementAge","payoutStartAge","status","isVested","allocation"], {"partial":true});
    if (body instanceof NextResponse) return body;

    // Verify ownership
    const existing = await prisma.pensionTracking.findFirst({
      where: { id, userId: payload.userId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Pension not found" }, { status: 404 });
    }

    const {
      name,
      type,
      provider,
      policyNumber,
      country,
      currency,
      currentValue,
      totalContributions,
      employerContributions,
      monthlyContribution,
      projectedValue,
      projectedMonthlyPayout,
      startDate,
      vestingDate,
      retirementAge,
      payoutStartAge,
      status,
      isVested,
      allocation,
    } = body;

    const pension = await prisma.pensionTracking.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(type !== undefined && { type }),
        ...(provider !== undefined && { provider }),
        ...(policyNumber !== undefined && { policyNumber }),
        ...(country !== undefined && { country }),
        ...(currency !== undefined && { currency }),
        ...(currentValue !== undefined && { currentValue }),
        ...(totalContributions !== undefined && { totalContributions }),
        ...(employerContributions !== undefined && { employerContributions }),
        ...(monthlyContribution !== undefined && { monthlyContribution }),
        ...(projectedValue !== undefined && { projectedValue }),
        ...(projectedMonthlyPayout !== undefined && { projectedMonthlyPayout }),
        ...(startDate !== undefined && { startDate: new Date(startDate) }),
        ...(vestingDate !== undefined && {
          vestingDate: vestingDate ? new Date(vestingDate) : null,
        }),
        ...(retirementAge !== undefined && { retirementAge }),
        ...(payoutStartAge !== undefined && { payoutStartAge }),
        ...(status !== undefined && { status }),
        ...(isVested !== undefined && { isVested }),
        ...(allocation !== undefined && { allocation }),
        lastSyncAt: new Date(),
      },
    });

    return NextResponse.json({ pension });
  } catch (error) {
    logger.error("Pension update error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to update pension" },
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
    const existing = await prisma.pensionTracking.findFirst({
      where: { id, userId: payload.userId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Pension not found" }, { status: 404 });
    }

    await prisma.pensionTracking.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Pension delete error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to delete pension" },
      { status: 500 },
    );
  }
}
