/**
 * Pension Gap Analysis API - Individual Record
 *
 * GET    - Get gap analysis by ID
 * PUT    - Update gap analysis
 * POST   - Calculate/recalculate gap
 * DELETE - Delete gap analysis
 */

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { agesProblem } from "@/lib/validation/scenario";
import { updateGapRecordBody } from "@/lib/validation/gap-record";
import { getSession } from "@/lib/auth";
import { Prisma } from "@prisma/client";
import { calculateGapAnalysis } from "@/lib/calculators/gap-analysis";
import { calculateGapFromRecord, gapRecordResults } from "@/lib/calculators/gap-record";
import type { Currency, GapAnalysisInputs } from "@/lib/calculators/gap-types";
import {
  getGapAnalysis,
  updateGapAnalysis,
  deleteGapAnalysis,
  updateGapAnalysisResults,
} from "@/lib/database/pensionService";

interface RouteContext {
  params: Promise<{ id: string }>;
}

// The stored calculator inputs after an edit of the record. A new pension total or currency replaces the list of
// sources, which the record cannot express, so the stored inputs are dropped.
function editedInputs(stored: GapAnalysisInputs, edit: Partial<Record<string, unknown>>) {
  const replaced = ["expectedMonthlyPension", "germanPensionAmount", "privatePensionAmount", "otherIncomeAmount", "currency"];
  if (replaced.some((k) => edit[k] !== undefined)) return Prisma.DbNull;
  const same = ["currentAge", "retirementAge", "lifeExpectancy", "desiredMonthlyIncome", "existingAssets", "monthlyContribution"];
  return {
    ...stored,
    ...Object.fromEntries(same.filter((k) => edit[k] !== undefined).map((k) => [k, edit[k]])),
    ...(typeof edit.inflationRate === "number" && { inflationRate: edit.inflationRate / 100 }),
    ...(typeof edit.expectedReturnRate === "number" && { investmentReturnRate: edit.expectedReturnRate / 100 }),
  } as unknown as Prisma.InputJsonValue;
}

// GET /api/pensions/gap-analysis/[id] - Get gap analysis
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const userId = (await getSession())?.userId ?? null;
    if (!userId) {
      return NextResponse.json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } }, { status: 401 });
    }
    const analysis = await getGapAnalysis(id);

    if (!analysis || analysis.userId !== userId) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Gap analysis not found" },
        },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      data: analysis,
    });
  } catch (error) {
    logger.error("Error fetching gap analysis", {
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
              : "Failed to fetch gap analysis",
        },
      },
      { status: 500 },
    );
  }
}

// PUT /api/pensions/gap-analysis/[id] - Update gap analysis
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const userId = (await getSession())?.userId ?? null;
    if (!userId) {
      return NextResponse.json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } }, { status: 401 });
    }
    const body = await request.json().catch(() => null);

    // Check if record exists
    const existing = await getGapAnalysis(id);
    if (!existing || existing.userId !== userId) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Gap analysis not found" },
        },
        { status: 404 },
      );
    }

    const parsed = updateGapRecordBody.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid request" } },
        { status: 400 },
      );
    }
    const problem = agesProblem({
      currentAge: parsed.data.currentAge ?? existing.currentAge,
      retirementAge: parsed.data.retirementAge ?? existing.retirementAge,
      lifeExpectancy: parsed.data.lifeExpectancy ?? existing.lifeExpectancy,
    });
    if (problem) {
      return NextResponse.json({ success: false, error: { code: "VALIDATION_ERROR", message: problem } }, { status: 400 });
    }
    const data = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
    const stored = existing.calculationInputs as unknown as GapAnalysisInputs | null;
    const analysis = await updateGapAnalysis(id, {
      ...data,
      ...(stored && { calculationInputs: editedInputs(stored, parsed.data) }),
    });

    return NextResponse.json({
      success: true,
      data: analysis,
    });
  } catch (error) {
    logger.error("Error updating gap analysis", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "UPDATE_ERROR",
          message:
            error instanceof Error
              ? error.message
              : "Failed to update gap analysis",
        },
      },
      { status: 500 },
    );
  }
}

// POST /api/pensions/gap-analysis/[id] - Calculate gap
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const userId = (await getSession())?.userId ?? null;
    if (!userId) {
      return NextResponse.json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } }, { status: 401 });
    }
    const analysis = await getGapAnalysis(id);

    if (!analysis || analysis.userId !== userId) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Gap analysis not found" },
        },
        { status: 404 },
      );
    }

    // With stored calculator inputs the result is the one the screen showed; without them, from the record's columns.
    const stored = analysis.calculationInputs as unknown as GapAnalysisInputs | null;
    const results = gapRecordResults(stored ? calculateGapAnalysis(stored) : calculateGapFromRecord({
      currentAge: analysis.currentAge,
      retirementAge: analysis.retirementAge,
      lifeExpectancy: analysis.lifeExpectancy,
      desiredMonthlyIncome: Number(analysis.desiredMonthlyIncome),
      expectedMonthlyPension: Number(analysis.expectedMonthlyPension),
      germanPensionAmount: analysis.germanPensionAmount === null ? null : Number(analysis.germanPensionAmount),
      privatePensionAmount: analysis.privatePensionAmount === null ? null : Number(analysis.privatePensionAmount),
      otherIncomeAmount: analysis.otherIncomeAmount === null ? null : Number(analysis.otherIncomeAmount),
      currency: (analysis.currency as Currency) ?? "EUR",
      inflationRate: Number(analysis.inflationRate),
      expectedReturnRate: Number(analysis.expectedReturnRate),
      existingAssets: Number(analysis.existingAssets),
      monthlyContribution: Number(analysis.monthlyContribution),
    }));

    // Update results
    await updateGapAnalysisResults(id, results);

    // Get updated record
    const updated = await getGapAnalysis(id);

    return NextResponse.json({
      success: true,
      data: {
        analysis: updated,
        calculation: results,
      },
      metadata: {
        calculatedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    if (error instanceof RangeError) {
      return NextResponse.json(
        { success: false, error: { code: "INVALID_INPUT", message: error.message } },
        { status: 400 },
      );
    }
    logger.error("Error calculating gap", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "CALCULATION_ERROR",
          message:
            error instanceof Error ? error.message : "Failed to calculate gap",
        },
      },
      { status: 500 },
    );
  }
}

// DELETE /api/pensions/gap-analysis/[id] - Delete gap analysis
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const userId = (await getSession())?.userId ?? null;
    if (!userId) {
      return NextResponse.json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } }, { status: 401 });
    }

    const existing = await getGapAnalysis(id);
    if (!existing || existing.userId !== userId) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Gap analysis not found" },
        },
        { status: 404 },
      );
    }

    await deleteGapAnalysis(id);

    return NextResponse.json({
      success: true,
      message: "Gap analysis deleted",
    });
  } catch (error) {
    logger.error("Error deleting gap analysis", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "DELETE_ERROR",
          message:
            error instanceof Error
              ? error.message
              : "Failed to delete gap analysis",
        },
      },
      { status: 500 },
    );
  }
}
