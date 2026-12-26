// =============================================================================
// PENSION - Single Scenario API Route
// =============================================================================
// GET: Get scenario by ID with simulations
// PUT: Update scenario
// DELETE: Delete scenario
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { agesProblem, updateScenarioBody } from "@/lib/validation/scenario";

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

    const scenario = await prisma.scenario.findFirst({
      where: {
        id,
        userId: payload.userId,
      },
      include: {
        simulations: {
          orderBy: { createdAt: "desc" },
          take: 10,
        },
      },
    });

    if (!scenario) {
      return NextResponse.json(
        { error: "Scenario not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({ scenario });
  } catch (error) {
    logger.error("Scenario fetch error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch scenario" },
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
    const body = await request.json().catch(() => null);
    const parsed = updateScenarioBody.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid request" }, { status: 400 });
    }

    // Verify ownership
    const existing = await prisma.scenario.findFirst({
      where: { id, userId: payload.userId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Scenario not found" },
        { status: 404 },
      );
    }

    const {
      name,
      description,
      isBaseline,
      retirementAge,
      lifeExpectancy,
      currentAge,
      annualExpenses,
      inflationRate,
      expectedReturn,
      returnVolatility,
      incomeSources,
      currentPortfolio,
      monthlyContribution,
      statePensionAge,
      statePensionAmount,
    } = parsed.data;

    const merged = {
      currentAge: currentAge ?? existing.currentAge,
      retirementAge: retirementAge ?? existing.retirementAge,
      lifeExpectancy: lifeExpectancy ?? existing.lifeExpectancy,
    };
    const problem = agesProblem(merged);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });

    // If setting as baseline, unset any existing baseline
    if (isBaseline && !existing.isBaseline) {
      await prisma.scenario.updateMany({
        where: { userId: payload.userId, isBaseline: true },
        data: { isBaseline: false },
      });
    }

    const scenario = await prisma.scenario.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(isBaseline !== undefined && { isBaseline }),
        ...(retirementAge !== undefined && { retirementAge }),
        ...(lifeExpectancy !== undefined && { lifeExpectancy }),
        ...(currentAge !== undefined && { currentAge }),
        ...(annualExpenses !== undefined && { annualExpenses }),
        ...(inflationRate !== undefined && { inflationRate }),
        ...(expectedReturn !== undefined && { expectedReturn }),
        ...(returnVolatility !== undefined && { returnVolatility }),
        ...(incomeSources !== undefined && { incomeSources: incomeSources === null ? Prisma.DbNull : incomeSources }),
        ...(currentPortfolio !== undefined && { currentPortfolio }),
        ...(monthlyContribution !== undefined && { monthlyContribution }),
        ...(statePensionAge !== undefined && { statePensionAge }),
        ...(statePensionAmount !== undefined && { statePensionAmount }),
        // Clear cached results since params changed
        successRate: null,
        medianEndingValue: null,
        lastSimulatedAt: null,
      },
    });

    return NextResponse.json({ scenario });
  } catch (error) {
    logger.error("Scenario update error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to update scenario" },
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
    const existing = await prisma.scenario.findFirst({
      where: { id, userId: payload.userId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Scenario not found" },
        { status: 404 },
      );
    }

    await prisma.scenario.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Scenario delete error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to delete scenario" },
      { status: 500 },
    );
  }
}
