// =============================================================================
// Mortgages API - Individual mortgage operations
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readModelBody } from "@/lib/validation/model-body";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// PUT /api/mortgages/[id] - Update mortgage
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await readModelBody(request, "Mortgage", ["lender","loanNumber","loanType","originalAmount","currentBalance","monthlyPayment","currency","interestRate","isFixedRate","termMonths","remainingMonths","includesEscrow","escrowAmount","extraPrincipal","status","notes","rateExpiryDate","startDate","endDate","paidOffDate"], {"partial":true});
    if (body instanceof NextResponse) return body;

    // Verify ownership
    const existing = await prisma.mortgage.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Mortgage not found" },
        { status: 404 },
      );
    }

    const updateData: Record<string, unknown> = {};

    const allowedFields = [
      "lender",
      "loanNumber",
      "loanType",
      "originalAmount",
      "currentBalance",
      "monthlyPayment",
      "currency",
      "interestRate",
      "isFixedRate",
      "termMonths",
      "remainingMonths",
      "includesEscrow",
      "escrowAmount",
      "extraPrincipal",
      "status",
      "notes",
    ];

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        updateData[field] = body[field];
      }
    }

    if (body.rateExpiryDate !== undefined) {
      updateData.rateExpiryDate = body.rateExpiryDate
        ? new Date(body.rateExpiryDate)
        : null;
    }
    if (body.startDate !== undefined) {
      updateData.startDate = new Date(body.startDate);
    }
    if (body.endDate !== undefined) {
      updateData.endDate = new Date(body.endDate);
    }
    if (body.paidOffDate !== undefined) {
      updateData.paidOffDate = body.paidOffDate
        ? new Date(body.paidOffDate)
        : null;
    }

    const mortgage = await prisma.mortgage.update({
      where: { id },
      data: updateData,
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
    logger.error("Error updating mortgage", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to update mortgage" },
      { status: 500 },
    );
  }
}

// DELETE /api/mortgages/[id] - Delete mortgage
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    // Verify ownership
    const mortgage = await prisma.mortgage.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!mortgage) {
      return NextResponse.json(
        { error: "Mortgage not found" },
        { status: 404 },
      );
    }

    await prisma.mortgage.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Error deleting mortgage", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to delete mortgage" },
      { status: 500 },
    );
  }
}
