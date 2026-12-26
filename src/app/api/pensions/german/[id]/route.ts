/**
 * German Pension API - Individual Record
 *
 * GET    - Get pension record by ID
 * PUT    - Update pension record
 * DELETE - Delete pension record
 */

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { getSession } from "@/lib/auth";
import {
  getGermanPension,
  updateGermanPension,
  deleteGermanPension,
  updateGermanPensionCalculation,
} from "@/lib/database/pensionService";
import { calculateGermanPension } from "@/lib/calculators/german-pension";
import type { EarningsYear } from "@/lib/calculators/types";
import { readModelBody } from "@/lib/validation/model-body";

interface RouteContext {
  params: Promise<{ id: string }>;
}

// GET /api/pensions/german/[id] - Get pension record
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const userId = (await getSession())?.userId ?? null;
    if (!userId) {
      return NextResponse.json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } }, { status: 401 });
    }
    const pension = await getGermanPension(id);

    if (!pension || pension.userId !== userId) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Pension record not found" },
        },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      data: pension,
    });
  } catch (error) {
    logger.error("Error fetching German pension", {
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
              : "Failed to fetch pension record",
        },
      },
      { status: 500 },
    );
  }
}

// PUT /api/pensions/german/[id] - Update pension record
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const userId = (await getSession())?.userId ?? null;
    if (!userId) {
      return NextResponse.json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } }, { status: 401 });
    }
    const body = await readModelBody(request, "GermanPension", ["name","birthDate","currentEntgeltpunkte","statementDate","statementMonthlyPension","plannedRetirementAge","lifeExpectancy","hasLongInsuredPeriod","hasVeryLongInsuredPeriod","childless","futureAnnualIncome"], {"partial":true});
    if (body instanceof NextResponse) return body;

    // Check if record exists
    const existing = await getGermanPension(id);
    if (!existing || existing.userId !== userId) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Pension record not found" },
        },
        { status: 404 },
      );
    }

    // Update fields
    const updateData: Record<string, unknown> = {};
    if (body.name !== undefined) updateData.name = body.name;
    if (body.birthDate !== undefined)
      updateData.birthDate = new Date(body.birthDate);
    if (body.currentEntgeltpunkte !== undefined)
      updateData.currentEntgeltpunkte = body.currentEntgeltpunkte;
    if (body.statementDate !== undefined)
      updateData.statementDate = new Date(body.statementDate);
    if (body.statementMonthlyPension !== undefined)
      updateData.statementMonthlyPension = body.statementMonthlyPension;
    if (body.plannedRetirementAge !== undefined)
      updateData.plannedRetirementAge = body.plannedRetirementAge;
    if (body.lifeExpectancy !== undefined)
      updateData.lifeExpectancy = body.lifeExpectancy;
    if (body.hasLongInsuredPeriod !== undefined)
      updateData.hasLongInsuredPeriod = !!body.hasLongInsuredPeriod;
    if (body.hasVeryLongInsuredPeriod !== undefined)
      updateData.hasVeryLongInsuredPeriod = !!body.hasVeryLongInsuredPeriod;
    if (body.childless !== undefined)
      updateData.childless = !!body.childless;
    if (body.futureAnnualIncome !== undefined)
      updateData.futureAnnualIncome = body.futureAnnualIncome;

    const pension = await updateGermanPension(id, updateData);

    return NextResponse.json({
      success: true,
      data: pension,
    });
  } catch (error) {
    logger.error("Error updating German pension", {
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
              : "Failed to update pension record",
        },
      },
      { status: 500 },
    );
  }
}

// DELETE /api/pensions/german/[id] - Delete pension record
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const userId = (await getSession())?.userId ?? null;
    if (!userId) {
      return NextResponse.json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } }, { status: 401 });
    }

    // Check if record exists
    const existing = await getGermanPension(id);
    if (!existing || existing.userId !== userId) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Pension record not found" },
        },
        { status: 404 },
      );
    }

    await deleteGermanPension(id);

    return NextResponse.json({
      success: true,
      message: "Pension record deleted",
    });
  } catch (error) {
    logger.error("Error deleting German pension", {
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
              : "Failed to delete pension record",
        },
      },
      { status: 500 },
    );
  }
}

// POST /api/pensions/german/[id] - Recalculate pension
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const userId = (await getSession())?.userId ?? null;
    if (!userId) {
      return NextResponse.json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } }, { status: 401 });
    }
    const pension = await getGermanPension(id);

    if (!pension || pension.userId !== userId) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Pension record not found" },
        },
        { status: 404 },
      );
    }

    // Build earnings history from contributions
    const earningsHistory: EarningsYear[] = pension.contributions.map((c) => ({
      year: c.year,
      grossIncome: Number(c.grossIncome),
    }));

    // Calculate pension
    const result = calculateGermanPension({
      birthDate: pension.birthDate,
      earningsHistory,
      plannedRetirementAge: pension.plannedRetirementAge
        ? Number(pension.plannedRetirementAge)
        : undefined,
      currentEntgeltpunkte: pension.currentEntgeltpunkte
        ? Number(pension.currentEntgeltpunkte)
        : undefined,
      lifeExpectancy: pension.lifeExpectancy,
      hasLongInsuredPeriod: pension.hasLongInsuredPeriod,
      hasVeryLongInsuredPeriod: pension.hasVeryLongInsuredPeriod,
      childless: pension.childless,
      futureAnnualIncome: pension.futureAnnualIncome ? Number(pension.futureAnnualIncome) : undefined,
    });

    // Update cached results
    await updateGermanPensionCalculation(id, {
      calculatedEntgeltpunkte: result.totalEntgeltpunkte,
      calculatedMonthlyPension: result.monthlyPension,
      calculatedAnnualPension: result.annualPension,
      calculatedLifetimePension: result.lifetimePension,
      zugangsfaktor: result.zugangsfaktor,
      regelaltersgrenze:
        result.regelaltersgrenze.years + result.regelaltersgrenze.months / 12,
      estimatedNetMonthly: result.estimatedNetMonthlyBeforeTax,
    });

    // Get updated record
    const updated = await getGermanPension(id);

    return NextResponse.json({
      success: true,
      data: {
        pension: updated,
        calculation: result,
      },
      metadata: {
        calculatedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "RetirementAgeNotAllowedError" || error instanceof RangeError)) {
      return NextResponse.json(
        { success: false, error: { code: "INVALID_INPUT", message: error.message } },
        { status: 400 },
      );
    }
    logger.error("Error calculating German pension", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "CALCULATION_ERROR",
          message:
            error instanceof Error
              ? error.message
              : "Failed to calculate pension",
        },
      },
      { status: 500 },
    );
  }
}
