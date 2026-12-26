/**
 * UK Pension API
 *
 * CRUD operations for UK State Pension tracking records.
 * POST - Create/update UK pension record
 * GET  - List user's UK pension records
 */

import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { calculateUKPension } from "@/lib/calculators/uk-pension";

// POST /api/pensions/uk - Create or update UK pension record
const ukBody = z
  .object({ birthDate: z.string().min(8).max(40), qualifyingYears: z.number().min(0, "qualifyingYears must be between 0 and 60").max(60, "qualifyingYears must be between 0 and 60"), voluntaryNIPlanned: z.number().min(0).max(60).optional(), notes: z.string().max(2000).optional() })
  .strict();

export async function POST(request: NextRequest) {
  try {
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

    const parsed = ukBody.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid request" } },
        { status: 400 },
      );
    }
    const body = parsed.data;
    const birthDate = new Date(body.birthDate);
    if (isNaN(birthDate.getTime())) {
      return NextResponse.json(
        { success: false, error: { code: "MISSING_BIRTH_DATE", message: "birthDate is required" } },
        { status: 400 },
      );
    }
    const qualifyingYears = body.qualifyingYears;

    let calcResult;
    try {
      calcResult = calculateUKPension({ birthDate, qualifyingYears });
    } catch (e) {
      if (e instanceof RangeError) {
        return NextResponse.json(
          { success: false, error: { code: "INVALID_INPUT", message: e.message } },
          { status: 400 },
        );
      }
      throw e;
    }

    const fields = {
      birthDate,
      qualifyingYears,
      yearsToSPA: Math.round(calcResult.yearsToSPA),
      statePensionAge: calcResult.statePensionAge.years,
      statePensionAgeMonths: calcResult.statePensionAge.months,
      voluntaryNIPlanned: Math.max(0, Math.floor(Number(body.voluntaryNIPlanned) || 0)),
      weeklyEstimate: calcResult.weeklyPension,
      annualEstimate: calcResult.annualPension,
      forecastDate: new Date(),
      notes: body.notes,
      currency: "GBP",
      lastCalculatedAt: new Date(),
    };

    const pension = await prisma.uKPension.upsert({
      where: { userId: session.userId },
      update: fields,
      create: { userId: session.userId, ...fields },
    });

    return NextResponse.json({
      success: true,
      data: pension,
      metadata: {
        calculatedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    logger.error("Error creating UK pension", {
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
              : "Failed to create UK pension record",
        },
      },
      { status: 500 },
    );
  }
}

// GET /api/pensions/uk - List user's UK pension records
export async function GET(_request: NextRequest) {
  try {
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

    const pensions = await prisma.uKPension.findMany({
      where: { userId: session.userId },
    });

    return NextResponse.json({
      success: true,
      data: pensions,
      metadata: {
        count: pensions.length,
        retrievedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    logger.error("Error fetching UK pensions", {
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
              : "Failed to fetch UK pension records",
        },
      },
      { status: 500 },
    );
  }
}

// DELETE /api/pensions/uk - Remove the signed-in user's UK pension record
export async function DELETE() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } },
      { status: 401 },
    );
  }
  await prisma.uKPension.deleteMany({ where: { userId: session.userId } });
  return NextResponse.json({ success: true });
}
