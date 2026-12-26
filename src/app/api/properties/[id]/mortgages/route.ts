// =============================================================================
// Properties API - Mortgage management
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readModelBody } from "@/lib/validation/model-body";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET /api/properties/[id]/mortgages - Get mortgages for property
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    // Verify property ownership
    const property = await prisma.property.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!property) {
      return NextResponse.json(
        { error: "Property not found" },
        { status: 404 },
      );
    }

    const mortgages = await prisma.mortgage.findMany({
      where: { propertyId: id },
      orderBy: { startDate: "desc" },
    });

    return NextResponse.json({
      mortgages: mortgages.map((m) => ({
        ...m,
        originalAmount: Number(m.originalAmount),
        currentBalance: Number(m.currentBalance),
        monthlyPayment: Number(m.monthlyPayment),
        interestRate: Number(m.interestRate),
        extraPrincipal: Number(m.extraPrincipal),
        escrowAmount: m.escrowAmount ? Number(m.escrowAmount) : null,
      })),
    });
  } catch (error) {
    logger.error("Error fetching mortgages", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch mortgages" },
      { status: 500 },
    );
  }
}

// POST /api/properties/[id]/mortgages - Add mortgage to property
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await readModelBody(request, "Mortgage", ["lender","loanNumber","loanType","originalAmount","currentBalance","monthlyPayment","currency","interestRate","isFixedRate","rateExpiryDate","termMonths","startDate","includesEscrow","escrowAmount","extraPrincipal","notes"], {"required":["lender","loanType","originalAmount","currentBalance","monthlyPayment","interestRate","termMonths","startDate"]});
    if (body instanceof NextResponse) return body;

    // Verify property ownership
    const property = await prisma.property.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!property) {
      return NextResponse.json(
        { error: "Property not found" },
        { status: 404 },
      );
    }

    const {
      lender,
      loanNumber,
      loanType,
      originalAmount,
      currentBalance,
      monthlyPayment,
      currency = "EUR",
      interestRate,
      isFixedRate = true,
      rateExpiryDate,
      termMonths,
      startDate,
      includesEscrow = false,
      escrowAmount,
      extraPrincipal = 0,
      notes,
    } = body;

    if (
      !lender ||
      !loanType ||
      !originalAmount ||
      !currentBalance ||
      !monthlyPayment ||
      !interestRate ||
      !termMonths ||
      !startDate
    ) {
      return NextResponse.json(
        {
          error:
            "Lender, type, amounts, rate, term, and start date are required",
        },
        { status: 400 },
      );
    }

    const start = new Date(startDate);
    const end = new Date(start);
    end.setMonth(end.getMonth() + termMonths);

    // Calculate remaining months
    const now = new Date();
    const monthsElapsed =
      (now.getFullYear() - start.getFullYear()) * 12 +
      (now.getMonth() - start.getMonth());
    const remainingMonths = Math.max(0, termMonths - monthsElapsed);

    const mortgage = await prisma.mortgage.create({
      data: {
        userId: session.user.id,
        propertyId: id,
        lender,
        loanNumber,
        loanType,
        originalAmount,
        currentBalance,
        monthlyPayment,
        currency,
        interestRate,
        isFixedRate,
        rateExpiryDate: rateExpiryDate ? new Date(rateExpiryDate) : null,
        termMonths,
        startDate: start,
        endDate: end,
        remainingMonths,
        includesEscrow,
        escrowAmount,
        extraPrincipal,
        notes,
      },
    });

    return NextResponse.json({
      mortgage: {
        ...mortgage,
        originalAmount: Number(mortgage.originalAmount),
        currentBalance: Number(mortgage.currentBalance),
        monthlyPayment: Number(mortgage.monthlyPayment),
        interestRate: Number(mortgage.interestRate),
        extraPrincipal: Number(mortgage.extraPrincipal),
        escrowAmount: mortgage.escrowAmount
          ? Number(mortgage.escrowAmount)
          : null,
      },
    });
  } catch (error) {
    logger.error("Error creating mortgage", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to create mortgage" },
      { status: 500 },
    );
  }
}
