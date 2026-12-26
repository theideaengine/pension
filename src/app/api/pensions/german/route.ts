/**
 * German Pension API
 *
 * CRUD operations for German DRV pension records.
 * POST - Create new pension record
 * GET  - List user's pension records
 */

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import {
  createGermanPension,
  getGermanPensionsByUser,
} from "@/lib/database/pensionService";
import { getSession } from "@/lib/auth";
import { readModelBody } from "@/lib/validation/model-body";

// POST /api/pensions/german - Create new German pension record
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

    const body = await readModelBody(request, "GermanPension", ["name","birthDate","currentEntgeltpunkte","statementDate","statementMonthlyPension","plannedRetirementAge","lifeExpectancy","hasLongInsuredPeriod","hasVeryLongInsuredPeriod","childless","futureAnnualIncome"], {"required":["birthDate"]});
    if (body instanceof NextResponse) return body;

    if (!body.birthDate) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "MISSING_BIRTH_DATE",
            message: "Birth date is required",
          },
        },
        { status: 400 },
      );
    }

    const pension = await createGermanPension(userId, {
      name: body.name,
      birthDate: new Date(body.birthDate),
      currentEntgeltpunkte: body.currentEntgeltpunkte,
      statementDate: body.statementDate
        ? new Date(body.statementDate)
        : undefined,
      statementMonthlyPension: body.statementMonthlyPension,
      plannedRetirementAge: body.plannedRetirementAge,
      lifeExpectancy: body.lifeExpectancy,
      hasLongInsuredPeriod: body.hasLongInsuredPeriod,
      hasVeryLongInsuredPeriod: body.hasVeryLongInsuredPeriod,
      childless: body.childless,
      futureAnnualIncome: body.futureAnnualIncome,
    });

    return NextResponse.json({
      success: true,
      data: pension,
      metadata: {
        createdAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    logger.error("Error creating German pension", {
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
              : "Failed to create pension record",
        },
      },
      { status: 500 },
    );
  }
}

// GET /api/pensions/german - List user's German pension records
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

    const pensions = await getGermanPensionsByUser(userId);

    return NextResponse.json({
      success: true,
      data: pensions,
      metadata: {
        count: pensions.length,
        retrievedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    logger.error("Error fetching German pensions", {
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
              : "Failed to fetch pension records",
        },
      },
      { status: 500 },
    );
  }
}
