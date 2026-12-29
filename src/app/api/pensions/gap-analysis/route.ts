/**
 * Pension Gap Analysis API
 *
 * POST - Create new gap analysis
 * GET  - List user's gap analyses
 */

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { createGapRecordBody } from "@/lib/validation/gap-record";
import { prisma } from "@/lib/prisma";
import {
  createGapAnalysis,
  getGapAnalysesByUser,
} from "@/lib/database/pensionService";
import { calculateGapAnalysis } from "@/lib/calculators/gap-analysis";
import { calculateGapFromRecord, gapRecordResults } from "@/lib/calculators/gap-record";
import { getSession } from "@/lib/auth";

// POST /api/pensions/gap-analysis - Create new gap analysis
export async function POST(request: NextRequest) {
  try {
    // Authenticate user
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
    const userId = session.userId;

    const parsed = createGapRecordBody.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid request" } },
        { status: 400 },
      );
    }
    const body = parsed.data;

    if (body.germanPensionId) {
      const own = await prisma.germanPension.findFirst({ where: { id: body.germanPensionId, userId }, select: { id: true } });
      if (!own) {
        return NextResponse.json(
          { success: false, error: { code: "NOT_FOUND", message: "Pension record not found" } },
          { status: 404 },
        );
      }
    }

    // Calculated right away, so the Overview never shows a saved analysis as "not calculated". The calculator
    // page sends what it calculated with (sources, start ages, indexation, fees), and that is kept.
    const inputs = body.calculationInputs;
    const result = inputs ? calculateGapAnalysis(inputs) : calculateGapFromRecord(body);

    const analysis = await createGapAnalysis(userId, {
      name: body.name,
      germanPensionId: body.germanPensionId,
      currentAge: body.currentAge,
      retirementAge: body.retirementAge,
      lifeExpectancy: body.lifeExpectancy,
      desiredMonthlyIncome: body.desiredMonthlyIncome,
      currency: body.currency,
      expectedMonthlyPension: inputs ? result.monthlyBreakdown.totalPensionIncome : body.expectedMonthlyPension,
      germanPensionAmount: body.germanPensionAmount ?? undefined,
      privatePensionAmount: body.privatePensionAmount ?? undefined,
      otherIncomeAmount: body.otherIncomeAmount ?? undefined,
      inflationRate: body.inflationRate,
      expectedReturnRate: body.expectedReturnRate,
      existingAssets: body.existingAssets,
      monthlyContribution: body.monthlyContribution,
      notes: body.notes ?? undefined,
      calculationInputs: inputs,
      results: gapRecordResults(result),
    });

    return NextResponse.json({
      success: true,
      data: analysis,
      metadata: {
        createdAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    if (error instanceof RangeError) {
      return NextResponse.json(
        { success: false, error: { code: "INVALID_INPUT", message: error.message } },
        { status: 400 },
      );
    }
    logger.error("Error creating gap analysis", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "CREATE_ERROR",
          message:
            error instanceof Error
              ? error.message
              : "Failed to create gap analysis",
        },
      },
      { status: 500 },
    );
  }
}

// GET /api/pensions/gap-analysis - List user's gap analyses
export async function GET(_request: NextRequest) {
  try {
    // Authenticate user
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
    const userId = session.userId;

    const analyses = await getGapAnalysesByUser(userId);

    return NextResponse.json({
      success: true,
      data: analyses,
      metadata: {
        count: analyses.length,
        retrievedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    logger.error("Error fetching gap analyses", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "FETCH_ERROR",
          message:
            error instanceof Error
              ? error.message
              : "Failed to fetch gap analyses",
        },
      },
      { status: 500 },
    );
  }
}
