// =============================================================================
// PENSION - Cash Flow API Route
// =============================================================================
// GET: List cash flow items with projections
// POST: Create new cash flow item
// PUT: Update cash flow item
// DELETE: Delete cash flow item
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { partitionRows } from "@/lib/display-currency";
import { getDisplayCurrency } from "@/lib/display-currency-store";
import { verifyAuth } from "@/lib/auth";
import { createCashFlowItemSchema } from "@/lib/validation/schemas";
import { updateSchemaFrom } from "@/lib/update-schema";

const updateCashFlowItemSchema = updateSchemaFrom(createCashFlowItemSchema).extend({ id: z.string().uuid("Invalid ID format") });

export async function GET(request: NextRequest) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const type = searchParams.get("type");
    const certainty = searchParams.get("certainty");
    const projection = searchParams.get("projection") === "true";

    // Default to current month +/- 6 months
    const now = new Date();
    const defaultStart = new Date(now.getFullYear(), now.getMonth() - 6, 1);
    const defaultEnd = new Date(now.getFullYear(), now.getMonth() + 6, 0);

    const filterStart = startDate ? new Date(startDate) : defaultStart;
    if (startDate && isNaN(filterStart.getTime())) {
      return NextResponse.json({ error: "Invalid startDate" }, { status: 400 });
    }
    const filterEnd = endDate ? new Date(endDate) : defaultEnd;
    if (endDate && isNaN(filterEnd.getTime())) {
      return NextResponse.json({ error: "Invalid endDate" }, { status: 400 });
    }

    const items = await prisma.cashFlowItem.findMany({
      where: {
        userId: payload.userId,
        date: {
          gte: filterStart,
          lte: filterEnd,
        },
        ...(type && { type: type as "INCOME" | "EXPENSE" | "TRANSFER" }),
        ...(certainty && {
          certainty: certainty as
            | "CONFIRMED"
            | "EXPECTED"
            | "ESTIMATED"
            | "POTENTIAL",
        }),
      },
      orderBy: { date: "asc" },
    });

    // Generate projections for recurring items if requested
    let projectedItems: typeof items = [];
    if (projection) {
      const recurringItems = items.filter((i) => i.isRecurring);
      projectedItems = generateProjections(
        recurringItems,
        filterEnd,
      ) as typeof items;
    }

    // Combine actual and projected items
    const allItems = [...items, ...projectedItems].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    );

    // The balance and the monthly sums add up only the items in the display currency.
    // Items in another currency stay in the list, without a running balance, and are totalled per currency.
    const display = await getDisplayCurrency(payload.userId);
    const signed = (item: (typeof allItems)[number]) =>
      item.type === "INCOME" ? Number(item.amount) : item.type === "EXPENSE" ? -Number(item.amount) : 0;
    const { shown, others } = partitionRows(allItems, display, (i) => i.currency, signed);
    const inDisplay = new Set<unknown>(shown);

    let runningBalance = 0;
    const itemsWithBalance = allItems.map((item) => {
      if (!inDisplay.has(item)) return { ...item, runningBalance: null as number | null };
      const amount = Number(item.amount);
      if (item.type === "INCOME") {
        runningBalance += amount;
      } else if (item.type === "EXPENSE") {
        runningBalance -= amount;
      }
      // TRANSFER doesn't affect balance

      return {
        ...item,
        runningBalance: runningBalance as number | null,
      };
    });

    // Group by month for summary
    const monthlySummary: Record<
      string,
      { income: number; expense: number; net: number }
    > = {};

    for (const item of itemsWithBalance) {
      if (item.runningBalance === null) continue; // another currency
      const monthKey = `${item.year}-${String(item.month).padStart(2, "0")}`;
      if (!monthlySummary[monthKey]) {
        monthlySummary[monthKey] = { income: 0, expense: 0, net: 0 };
      }

      const amount = Number(item.amount);
      if (item.type === "INCOME") {
        monthlySummary[monthKey].income += amount;
        monthlySummary[monthKey].net += amount;
      } else if (item.type === "EXPENSE") {
        monthlySummary[monthKey].expense += amount;
        monthlySummary[monthKey].net -= amount;
      }
    }

    // Convert to sorted array
    const monthlyData = Object.entries(monthlySummary)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, data]) => ({ month, ...data }));

    return NextResponse.json({
      items: itemsWithBalance,
      monthlyData,
      currency: display,
      otherCurrencies: others,
      dateRange: {
        start: filterStart.toISOString(),
        end: filterEnd.toISOString(),
      },
    });
  } catch (error) {
    logger.error("Cash flow fetch error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch cash flow" },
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

    const body = await request.json();
    const parseResult = createCashFlowItemSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
      );
    }

    const {
      name,
      description,
      type,
      amount,
      currency,
      date,
      isRecurring,
      frequency,
      category,
      source,
      destination,
      certainty,
    } = parseResult.data;

    const itemDate = new Date(date);

    const item = await prisma.cashFlowItem.create({
      data: {
        userId: payload.userId,
        name,
        description,
        type,
        amount,
        currency,
        date: itemDate,
        month: itemDate.getMonth() + 1,
        year: itemDate.getFullYear(),
        isRecurring,
        frequency,
        category,
        source,
        destination,
        certainty,
      },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    logger.error("Cash flow item creation error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to create cash flow item" },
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
    const parsed = updateCashFlowItemSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
      );
    }
    const body = parsed.data;
    const {
      id,
      name,
      description,
      type,
      amount,
      currency,
      date,
      isRecurring,
      frequency,
      category,
      source,
      destination,
      certainty,
    } = body;

    if (!id) {
      return NextResponse.json({ error: "Missing item id" }, { status: 400 });
    }

    // Verify ownership
    const existing = await prisma.cashFlowItem.findFirst({
      where: { id, userId: payload.userId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    // Calculate month/year if date changed
    let month = existing.month;
    let year = existing.year;
    if (date) {
      const itemDate = new Date(date);
      month = itemDate.getMonth() + 1;
      year = itemDate.getFullYear();
    }

    const item = await prisma.cashFlowItem.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(type !== undefined && { type }),
        ...(amount !== undefined && { amount }),
        ...(currency !== undefined && { currency }),
        ...(date !== undefined && { date: new Date(date) }),
        ...(isRecurring !== undefined && { isRecurring }),
        ...(frequency !== undefined && { frequency }),
        ...(category !== undefined && { category }),
        ...(source !== undefined && { source }),
        ...(destination !== undefined && { destination }),
        ...(certainty !== undefined && { certainty }),
        month,
        year,
      },
    });

    return NextResponse.json({ item });
  } catch (error) {
    logger.error("Cash flow item update error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to update cash flow item" },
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
    const existing = await prisma.cashFlowItem.findFirst({
      where: { id, userId: payload.userId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    await prisma.cashFlowItem.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Cash flow item delete error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to delete cash flow item" },
      { status: 500 },
    );
  }
}

// Generate future projections for recurring items
const MAX_PROJECTIONS_PER_ITEM = 52;

function generateProjections(
  items: Record<string, unknown>[],
  endDate: Date,
): Record<string, unknown>[] {
  const projections: Record<string, unknown>[] = [];
  const now = new Date();

  for (const item of items) {
    if (!item.frequency) continue;

    let nextDate = new Date(item.date as string);

    // Skip to future dates
    while (nextDate <= now) {
      nextDate = advanceDate(nextDate, item.frequency as string);
    }

    // Generate projections until end date (capped to prevent runaway loops)
    let count = 0;
    while (nextDate <= endDate && count < MAX_PROJECTIONS_PER_ITEM) {
      projections.push({
        ...item,
        id: `projected-${item.id}-${nextDate.getTime()}`,
        date: new Date(nextDate),
        month: nextDate.getMonth() + 1,
        year: nextDate.getFullYear(),
        certainty: item.certainty === "CONFIRMED" ? "EXPECTED" : item.certainty,
        isProjected: true,
      });
      nextDate = advanceDate(nextDate, item.frequency as string);
      count++;
    }
  }

  return projections;
}

function advanceDate(date: Date, frequency: string): Date {
  const next = new Date(date);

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
