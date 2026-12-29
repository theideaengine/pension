// =============================================================================
// PENSION - Budget Items API Route
// =============================================================================
// GET: List budget items with filtering
// POST: Create new budget item
// PUT: Update budget item
// DELETE: Delete budget item
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { partitionRows } from "@/lib/display-currency";
import { getDisplayCurrency } from "@/lib/display-currency-store";
import { verifyAuth } from "@/lib/auth";
import { createBudgetItemFullSchema } from "@/lib/validation/schemas";
import { updateSchemaFrom } from "@/lib/update-schema";

const updateBudgetItemSchema = updateSchemaFrom(createBudgetItemFullSchema).extend({ id: z.string().uuid("Invalid ID format") });

export async function GET(request: NextRequest) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const month = searchParams.get("month");
    const year = searchParams.get("year");
    const categoryId = searchParams.get("categoryId");
    const isActual = searchParams.get("isActual");

    const currentDate = new Date();
    const filterMonth = month ? parseInt(month) : currentDate.getMonth() + 1;
    const filterYear = year ? parseInt(year) : currentDate.getFullYear();

    const items = await prisma.budgetItem.findMany({
      where: {
        userId: payload.userId,
        month: filterMonth,
        year: filterYear,
        ...(categoryId && { categoryId }),
        ...(isActual !== null && { isActual: isActual === "true" }),
      },
      include: {
        category: {
          select: { id: true, name: true, type: true, color: true, icon: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    // The summary adds up only the items in the display currency; the others are listed per currency
    const display = await getDisplayCurrency(payload.userId);
    const { shown, others } = partitionRows(items, display, (i) => i.currency, (i) => Number(i.amount));
    const summary = {
      income: { planned: 0, actual: 0 },
      expense: { planned: 0, actual: 0 },
      savings: { planned: 0, actual: 0 },
      investment: { planned: 0, actual: 0 },
    };

    for (const item of shown) {
      const typeKey = item.category.type.toLowerCase() as keyof typeof summary;
      const amount = Number(item.amount);
      if (item.isActual) {
        summary[typeKey].actual += amount;
      } else {
        summary[typeKey].planned += amount;
      }
    }

    return NextResponse.json({
      items,
      month: filterMonth,
      year: filterYear,
      summary,
      currency: display,
      otherCurrencies: others,
    });
  } catch (error) {
    logger.error("Budget items fetch error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch budget items" },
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
    const parseResult = createBudgetItemFullSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
      );
    }

    const {
      categoryId,
      name,
      description,
      amount,
      currency,
      isRecurring,
      frequency,
      month,
      year,
      isActual,
    } = parseResult.data;

    // Verify category ownership
    const category = await prisma.budgetCategory.findFirst({
      where: { id: categoryId, userId: payload.userId },
    });

    if (!category) {
      return NextResponse.json(
        { error: "Category not found" },
        { status: 404 },
      );
    }

    // Calculate next occurrence for recurring items
    let nextOccurrence = null;
    if (isRecurring && frequency) {
      const baseDate = new Date(year, month - 1, 1);
      nextOccurrence = calculateNextOccurrence(baseDate, frequency);
    }

    const item = await prisma.budgetItem.create({
      data: {
        userId: payload.userId,
        categoryId,
        name,
        description,
        amount,
        currency,
        isRecurring,
        frequency,
        nextOccurrence,
        month,
        year,
        isActual,
      },
      include: {
        category: {
          select: { id: true, name: true, type: true, color: true },
        },
      },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    logger.error("Budget item creation error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to create budget item" },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const raw = await request.json().catch(() => null);
    const parsed = updateBudgetItemSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
      );
    }
    const body = parsed.data;
    const {
      id,
      categoryId,
      name,
      description,
      amount,
      currency,
      isRecurring,
      frequency,
      month,
      year,
      isActual,
    } = body;

    if (!id) {
      return NextResponse.json({ error: "Missing item id" }, { status: 400 });
    }

    // Verify ownership
    const existing = await prisma.budgetItem.findFirst({
      where: { id, userId: payload.userId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    // If changing category, verify new category ownership
    if (categoryId && categoryId !== existing.categoryId) {
      const category = await prisma.budgetCategory.findFirst({
        where: { id: categoryId, userId: payload.userId },
      });
      if (!category) {
        return NextResponse.json(
          { error: "Category not found" },
          { status: 404 },
        );
      }
    }

    // Recalculate next occurrence if recurrence changed
    let nextOccurrence = existing.nextOccurrence;
    if (isRecurring !== undefined || frequency !== undefined) {
      const newIsRecurring = isRecurring ?? existing.isRecurring;
      const newFrequency = frequency ?? existing.frequency;
      if (newIsRecurring && newFrequency) {
        const m = month ?? existing.month;
        const y = year ?? existing.year;
        const baseDate = new Date(y, m - 1, 1);
        nextOccurrence = calculateNextOccurrence(baseDate, newFrequency);
      } else {
        nextOccurrence = null;
      }
    }

    const item = await prisma.budgetItem.update({
      where: { id },
      data: {
        ...(categoryId !== undefined && { categoryId }),
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(amount !== undefined && { amount }),
        ...(currency !== undefined && { currency }),
        ...(isRecurring !== undefined && { isRecurring }),
        ...(frequency !== undefined && { frequency }),
        ...(month !== undefined && { month }),
        ...(year !== undefined && { year }),
        ...(isActual !== undefined && { isActual }),
        nextOccurrence,
      },
      include: {
        category: {
          select: { id: true, name: true, type: true, color: true },
        },
      },
    });

    return NextResponse.json({ item });
  } catch (error) {
    logger.error("Budget item update error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to update budget item" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Missing item id" }, { status: 400 });
    }

    // Verify ownership
    const existing = await prisma.budgetItem.findFirst({
      where: { id, userId: payload.userId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    await prisma.budgetItem.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Budget item delete error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to delete budget item" },
      { status: 500 },
    );
  }
}

function calculateNextOccurrence(baseDate: Date, frequency: string): Date {
  const next = new Date(baseDate);

  switch (frequency) {
    case "DAILY":
      next.setDate(next.getDate() + 1);
      break;
    case "WEEKLY":
      next.setDate(next.getDate() + 7);
      break;
    case "BIWEEKLY":
      next.setDate(next.getDate() + 14);
      break;
    case "MONTHLY":
      next.setMonth(next.getMonth() + 1);
      break;
    case "QUARTERLY":
      next.setMonth(next.getMonth() + 3);
      break;
    case "YEARLY":
      next.setFullYear(next.getFullYear() + 1);
      break;
  }

  return next;
}
