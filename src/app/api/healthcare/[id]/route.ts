// =============================================================================
// Healthcare API - Individual expense operations
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readModelBody } from "@/lib/validation/model-body";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET /api/healthcare/[id] - Get single expense
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const expense = await prisma.healthcareExpense.findFirst({
      where: {
        id,
        userId: session.user.id,
      },
    });

    if (!expense) {
      return NextResponse.json({ error: "Expense not found" }, { status: 404 });
    }

    return NextResponse.json({
      expense: {
        ...expense,
        amount: Number(expense.amount),
        insuranceCovered: Number(expense.insuranceCovered),
        outOfPocket: Number(expense.outOfPocket),
      },
    });
  } catch (error) {
    logger.error("Error fetching healthcare expense", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch healthcare expense" },
      { status: 500 },
    );
  }
}

// PUT /api/healthcare/[id] - Update expense
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await readModelBody(request, "HealthcareExpense", ["name","description","category","provider","amount","currency","insuranceCovered","date","isRecurring","frequency","isTaxDeductible","receiptUrl","notes"], {"partial":true});
    if (body instanceof NextResponse) return body;

    // Verify ownership
    const existing = await prisma.healthcareExpense.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Expense not found" }, { status: 404 });
    }

    const {
      name,
      description,
      category,
      provider,
      amount,
      currency,
      insuranceCovered,
      date,
      isRecurring,
      frequency,
      isTaxDeductible,
      receiptUrl,
      notes,
    } = body;

    const updateData: Record<string, unknown> = {};

    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (category !== undefined) updateData.category = category;
    if (provider !== undefined) updateData.provider = provider;
    if (currency !== undefined) updateData.currency = currency;
    if (isRecurring !== undefined) updateData.isRecurring = isRecurring;
    if (frequency !== undefined) updateData.frequency = frequency;
    if (isTaxDeductible !== undefined)
      updateData.isTaxDeductible = isTaxDeductible;
    if (receiptUrl !== undefined) updateData.receiptUrl = receiptUrl;
    if (notes !== undefined) updateData.notes = notes;

    if (date !== undefined) {
      const expenseDate = new Date(date);
      updateData.date = expenseDate;
      updateData.month = expenseDate.getMonth() + 1;
      updateData.year = expenseDate.getFullYear();
    }

    if (amount !== undefined || insuranceCovered !== undefined) {
      const newAmount =
        amount !== undefined ? Number(amount) : Number(existing.amount);
      const newInsuranceCovered =
        insuranceCovered !== undefined
          ? Number(insuranceCovered)
          : Number(existing.insuranceCovered);

      updateData.amount = newAmount;
      updateData.insuranceCovered = newInsuranceCovered;
      updateData.outOfPocket = newAmount - newInsuranceCovered;
    }

    const expense = await prisma.healthcareExpense.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({
      expense: {
        ...expense,
        amount: Number(expense.amount),
        insuranceCovered: Number(expense.insuranceCovered),
        outOfPocket: Number(expense.outOfPocket),
      },
    });
  } catch (error) {
    logger.error("Error updating healthcare expense", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to update healthcare expense" },
      { status: 500 },
    );
  }
}

// DELETE /api/healthcare/[id] - Delete expense
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    // Verify ownership
    const expense = await prisma.healthcareExpense.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!expense) {
      return NextResponse.json({ error: "Expense not found" }, { status: 404 });
    }

    await prisma.healthcareExpense.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Error deleting healthcare expense", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to delete healthcare expense" },
      { status: 500 },
    );
  }
}
