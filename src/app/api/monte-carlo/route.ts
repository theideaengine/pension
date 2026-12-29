// =============================================================================
// PENSION - Monte Carlo Simulation API Route
// =============================================================================
// POST: Run Monte Carlo simulation for a scenario
// GET: Get simulation history
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { standardRateLimit, withRateLimit } from "@/lib/rateLimit";
import { logger } from "@/lib/logger";
import { runMonteCarloSchema } from "@/lib/validation/schemas";
import { runMonteCarlo } from "@/lib/calculators/monte-carlo";
import { capDecimal } from "@/lib/decimal";

export async function GET(request: NextRequest) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const scenarioId = searchParams.get("scenarioId");
    const limit = Math.min(Math.max(parseInt(searchParams.get("limit") || "10") || 10, 1), 100);

    const simulations = await prisma.monteCarloSimulation.findMany({
      where: {
        userId: payload.userId,
        ...(scenarioId && { scenarioId }),
      },
      include: {
        scenario: {
          select: { id: true, name: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return NextResponse.json({ simulations });
  } catch (error) {
    logger.error("Simulations fetch error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch simulations" },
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

    // Apply rate limiting (100 requests per minute) - Monte Carlo is CPU-intensive
    const rateLimitResponse = await withRateLimit(
      request,
      standardRateLimit,
      payload.userId,
    );
    if (rateLimitResponse) {
      return rateLimitResponse;
    }

    const body = await request.json().catch(() => null);
    const parseResult = runMonteCarloSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
      );
    }

    const { scenarioId, numSimulations, seed, feeRate } = parseResult.data;

    // Get the scenario
    const scenario = await prisma.scenario.findFirst({
      where: { id: scenarioId, userId: payload.userId },
    });

    if (!scenario) {
      return NextResponse.json(
        { error: "Scenario not found" },
        { status: 404 },
      );
    }

    // Run simulation
    const startTime = Date.now();

    const yearsToRetirement = scenario.retirementAge - scenario.currentAge;
    const yearsInRetirement = scenario.lifeExpectancy - scenario.retirementAge;
    const totalYears = yearsToRetirement + yearsInRetirement;

    const result = runMonteCarlo(
      {
        currentPortfolio: Number(scenario.currentPortfolio),
        monthlyContribution: Number(scenario.monthlyContribution),
        annualExpenses: Number(scenario.annualExpenses),
        inflationRate: Number(scenario.inflationRate),
        expectedReturn: Number(scenario.expectedReturn),
        returnVolatility: Number(scenario.returnVolatility),
        feeRate,
        yearsToRetirement,
        yearsInRetirement,
        statePensionAmount: scenario.statePensionAmount
          ? Number(scenario.statePensionAmount)
          : 0,
        statePensionStartYear: scenario.statePensionAge
          ? scenario.statePensionAge - scenario.currentAge
          : yearsToRetirement,
      },
      numSimulations,
      seed,
    );

    const executionTime = Date.now() - startTime;

    // Save simulation result
    const simulation = await prisma.monteCarloSimulation.create({
      data: {
        userId: payload.userId,
        scenarioId,
        numSimulations,
        yearsToProject: totalYears,
        successRate: result.successRate,
        failureRate: result.failureRate,
        percentile5: result.percentiles.p5,
        percentile10: result.percentiles.p10,
        percentile25: result.percentiles.p25,
        percentile50: result.percentiles.p50,
        percentile75: result.percentiles.p75,
        percentile90: result.percentiles.p90,
        percentile95: result.percentiles.p95,
        meanEndingValue: result.mean,
        standardDeviation: result.standardDeviation,
        safeWithdrawalRate: capDecimal(result.withdrawalRateAtRetirement, 5, 2),
        seed: result.seed,
        yearlyProjections: result.yearlyProjections,
        executionTimeMs: executionTime,
      },
    });

    // Update scenario with latest results
    await prisma.scenario.update({
      where: { id: scenarioId },
      data: {
        successRate: result.successRate,
        medianEndingValue: result.percentiles.p50,
        lastSimulatedAt: new Date(),
      },
    });

    return NextResponse.json({
      simulation,
      result,
      currentAge: scenario.currentAge,
      retirementAge: scenario.retirementAge,
      executionTimeMs: executionTime,
    });
  } catch (error) {
    if (error instanceof RangeError) return NextResponse.json({ error: error.message }, { status: 400 });
    logger.error("Monte Carlo simulation error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to run simulation" },
      { status: 500 },
    );
  }
}
