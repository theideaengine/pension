// =============================================================================
// PENSION - Scenarios API Route
// =============================================================================
// GET: List all scenarios for user
// POST: Create new scenario
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { createScenarioBody as createScenarioSchema } from "@/lib/validation/scenario";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { logger } from "@/lib/logger";

export async function GET(request: NextRequest) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const scenarios = await prisma.scenario.findMany({
      where: { userId: payload.userId },
      include: {
        simulations: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            successRate: true,
            percentile50: true,
            createdAt: true,
          },
        },
      },
      orderBy: [{ isBaseline: "desc" }, { updatedAt: "desc" }],
    });

    return NextResponse.json({ scenarios });
  } catch (error) {
    logger.error("Scenarios fetch error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch scenarios" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const parseResult = createScenarioSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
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
    } = parseResult.data;

    // If setting as baseline, unset any existing baseline
    if (isBaseline) {
      await prisma.scenario.updateMany({
        where: { userId: payload.userId, isBaseline: true },
        data: { isBaseline: false },
      });
    }

    const scenario = await prisma.scenario.create({
      data: {
        userId: payload.userId,
        name,
        description,
        isBaseline: isBaseline || false,
        retirementAge,
        lifeExpectancy: lifeExpectancy || 90,
        currentAge,
        annualExpenses,
        inflationRate: inflationRate || 2.5,
        expectedReturn: expectedReturn || 7.0,
        returnVolatility: returnVolatility || 15.0,
        incomeSources: incomeSources === null || incomeSources === undefined ? Prisma.DbNull : incomeSources,
        currentPortfolio: currentPortfolio || 0,
        monthlyContribution: monthlyContribution || 0,
        statePensionAge,
        statePensionAmount,
      },
    });

    return NextResponse.json({ scenario }, { status: 201 });
  } catch (error) {
    logger.error("Scenario creation error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to create scenario" },
      { status: 500 },
    );
  }
}
