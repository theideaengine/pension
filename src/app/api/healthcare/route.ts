// =============================================================================
// Healthcare API - List and Create expenses
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { totalsByCurrency } from "@/lib/display-currency";
import { getDisplayCurrency } from "@/lib/display-currency-store";
import { HealthcareCategory } from "@prisma/client";
import { readModelBody } from "@/lib/validation/model-body";

// GET /api/healthcare - Get healthcare expenses
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const year = searchParams.get("year");
    const category = searchParams.get("category") as HealthcareCategory | null;
    const limit = Math.min(
      parseInt(searchParams.get("limit") || "50") || 50,
      200,
    );

    if (year && !(/^\d{4}$/.test(year) && Number(year) >= 1900 && Number(year) <= 2200)) {
      return NextResponse.json({ error: "Invalid year" }, { status: 400 });
    }
    if (category && !Object.values(HealthcareCategory).includes(category)) {
      return NextResponse.json({ error: "Invalid category" }, { status: 400 });
    }

    const where = {
      userId: session.user.id,
      ...(year && { year: parseInt(year) }),
      ...(category && { category }),
    };
    // Sums add up only expenses in the display currency; the others are listed per currency.
    const display = await getDisplayCurrency(session.user.id);
    const whereDisplay = { ...where, currency: display };

    const [expenses, totals] = await Promise.all([
      prisma.healthcareExpense.findMany({
        where,
        orderBy: { date: "desc" },
        take: limit,
      }),
      prisma.healthcareExpense.aggregate({
        where: whereDisplay,
        _sum: {
          amount: true,
          insuranceCovered: true,
          outOfPocket: true,
        },
        _count: true,
      }),
    ]);

    // Calculate by category
    const byCategory = await prisma.healthcareExpense.groupBy({
      by: ["category"],
      where: whereDisplay,
      _sum: {
        amount: true,
        outOfPocket: true,
      },
      _count: true,
    });

    const otherExpenses = await prisma.healthcareExpense.findMany({
      where: { ...where, currency: { not: display } },
      select: { currency: true, outOfPocket: true },
    });

    // Calculate monthly breakdown
    const monthlyBreakdown = await prisma.healthcareExpense.groupBy({
      by: ["month", "year"],
      where: whereDisplay,
      _sum: {
        amount: true,
        outOfPocket: true,
      },
      orderBy: [{ year: "desc" }, { month: "desc" }],
    });

    return NextResponse.json({
      expenses: expenses.map((e) => ({
        ...e,
        amount: Number(e.amount),
        insuranceCovered: Number(e.insuranceCovered),
        outOfPocket: Number(e.outOfPocket),
      })),
      currency: display,
      otherCurrencies: totalsByCurrency(otherExpenses, (e) => e.currency, (e) => Number(e.outOfPocket)),
      totals: {
        totalAmount: Number(totals._sum.amount || 0),
        totalInsuranceCovered: Number(totals._sum.insuranceCovered || 0),
        totalOutOfPocket: Number(totals._sum.outOfPocket || 0),
        count: totals._count,
      },
      byCategory: byCategory.map((c) => ({
        category: c.category,
        totalAmount: Number(c._sum.amount || 0),
        totalOutOfPocket: Number(c._sum.outOfPocket || 0),
        count: c._count,
      })),
      monthlyBreakdown: monthlyBreakdown.map((m) => ({
        month: m.month,
        year: m.year,
        totalAmount: Number(m._sum.amount || 0),
        totalOutOfPocket: Number(m._sum.outOfPocket || 0),
      })),
    });
  } catch (error) {
    logger.error("Error fetching healthcare expenses", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch healthcare expenses" },
      { status: 500 },
    );
  }
}

// POST /api/healthcare - Create healthcare expense
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await readModelBody(request, "HealthcareExpense", ["name","description","category","provider","amount","currency","insuranceCovered","date","isRecurring","frequency","isTaxDeductible","receiptUrl","notes"], {"required":["name","category","amount","date"]});
    if (body instanceof NextResponse) return body;
    const {
      name,
      description,
      category,
      provider,
      amount,
      currency = "EUR",
      insuranceCovered = 0,
      date,
      isRecurring = false,
      frequency,
      isTaxDeductible = false,
      receiptUrl,
      notes,
    } = body;

    if (!name || !category || amount === undefined || !date) {
      return NextResponse.json(
        { error: "Name, category, amount, and date are required" },
        { status: 400 },
      );
    }

    const expenseDate = new Date(date);
    const outOfPocket = Number(amount) - Number(insuranceCovered);

    const expense = await prisma.healthcareExpense.create({
      data: {
        userId: session.user.id,
        name,
        description,
        category,
        provider,
        amount,
        currency,
        insuranceCovered,
        outOfPocket,
        date: expenseDate,
        month: expenseDate.getMonth() + 1,
        year: expenseDate.getFullYear(),
        isRecurring,
        frequency,
        isTaxDeductible,
        receiptUrl,
        notes,
      },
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
    logger.error("Error creating healthcare expense", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to create healthcare expense" },
      { status: 500 },
    );
  }
}
