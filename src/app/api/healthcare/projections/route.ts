// =============================================================================
// Healthcare API - Future projections
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getDisplayCurrency } from "@/lib/display-currency-store";

// GET /api/healthcare/projections - Project future healthcare costs
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const years = parseInt(searchParams.get("years") || "10");
    const yearsToProject = Math.min(60, Math.max(0, Number.isNaN(years) ? 10 : years));
    const inflationRate = parseFloat(searchParams.get("inflation") || "3.5"); // Healthcare inflation typically higher

    // The projection works on the expenses in the display currency only
    const display = await getDisplayCurrency(session.user.id);

    // Get historical data
    const currentYear = new Date().getFullYear();
    const historicalExpenses = await prisma.healthcareExpense.groupBy({
      by: ["year"],
      where: {
        userId: session.user.id,
        currency: display,
        year: { gte: currentYear - 3 },
      },
      _sum: {
        amount: true,
        outOfPocket: true,
      },
    });

    // Get recurring expenses
    const recurringExpenses = await prisma.healthcareExpense.findMany({
      where: {
        userId: session.user.id,
        currency: display,
        isRecurring: true,
      },
    });

    // A recurring cost entered again (each payment, or a new price) is still one cost: the newest row counts.
    const newest = new Map<string, (typeof recurringExpenses)[number]>();
    for (const expense of recurringExpenses) {
      const key = JSON.stringify([expense.name.trim().toLowerCase(), expense.category]);
      const seen = newest.get(key);
      if (!seen || expense.date > seen.date) newest.set(key, expense);
    }

    // Calculate base annual cost from recurring expenses
    let baseAnnualCost = 0;
    for (const expense of newest.values()) {
      const amount = Number(expense.outOfPocket);
      switch (expense.frequency) {
        case "DAILY":
          baseAnnualCost += amount * 365;
          break;
        case "WEEKLY":
          baseAnnualCost += amount * 52;
          break;
        case "BIWEEKLY":
          baseAnnualCost += amount * 26;
          break;
        case "MONTHLY":
          baseAnnualCost += amount * 12;
          break;
        case "QUARTERLY":
          baseAnnualCost += amount * 4;
          break;
        case "YEARLY":
          baseAnnualCost += amount;
          break;
        default:
          baseAnnualCost += amount * 12; // Default to monthly
      }
    }

    // If no recurring expenses, use the average of the complete years. The current year is only partly entered:
    // it counts when there is nothing else, and the page then says so.
    let baseFromThisYear = false;
    if (baseAnnualCost === 0 && historicalExpenses.length > 0) {
      const complete = historicalExpenses.filter((e) => e.year < currentYear);
      const used = complete.length > 0 ? complete : historicalExpenses.filter((e) => e.year === currentYear);
      baseFromThisYear = complete.length === 0 && used.length > 0;
      const total = used.reduce((sum, e) => sum + Number(e._sum.outOfPocket || 0), 0);
      baseAnnualCost = used.length > 0 ? total / used.length : 0;
    }

    // Nothing entered: the projection stays at zero and the page says so. No cost is invented.

    // Assumption of this app, shown on the page: half as much again from year 10 on
    const retirementMultiplier = 1.5;

    // Project future costs with inflation: this year (0) and the `yearsToProject` years after it
    const projections = [];
    let cumulativeCost = 0;

    for (let i = 0; i <= yearsToProject; i++) {
      const year = currentYear + i;
      const inflationMultiplier = Math.pow(1 + inflationRate / 100, i);
      const projectedCost = baseAnnualCost * inflationMultiplier;
      const retirementProjectedCost = i >= 10 ? projectedCost * retirementMultiplier : projectedCost;
      cumulativeCost += retirementProjectedCost;

      projections.push({
        year,
        projectedCost: Math.round(projectedCost * 100) / 100,
        retirementProjectedCost: Math.round(retirementProjectedCost * 100) / 100,
        cumulativeCost: Math.round(cumulativeCost * 100) / 100,
        inflationMultiplier: Math.round(inflationMultiplier * 1000) / 1000,
      });
    }

    // The total over N years is the first N of those bars
    const totalProjectedCost = yearsToProject > 0 ? projections[yearsToProject - 1].cumulativeCost : 0;

    return NextResponse.json({
      currency: display,
      baseAnnualCost: Math.round(baseAnnualCost * 100) / 100,
      baseFromThisYear,
      inflationRate,
      yearsProjected: yearsToProject,
      historicalYears: historicalExpenses.map((e) => ({
        year: e.year,
        totalCost: Number(e._sum.amount || 0),
        outOfPocket: Number(e._sum.outOfPocket || 0),
      })),
      projections,
      totalProjectedCost,
      recurringExpensesCount: newest.size,
      assumptions: {
        healthcareInflationRate: inflationRate,
        retirementCostMultiplier: retirementMultiplier,
        note: "Projections assume constant coverage and no major health events",
      },
    });
  } catch (error) {
    logger.error("Error projecting healthcare costs", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to project healthcare costs" },
      { status: 500 },
    );
  }
}
