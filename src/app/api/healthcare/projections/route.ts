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
    const yearsToProject = parseInt(searchParams.get("years") || "10");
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

    // Calculate base annual cost from recurring expenses
    let baseAnnualCost = 0;
    for (const expense of recurringExpenses) {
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

    // If no recurring expenses, use historical average
    if (baseAnnualCost === 0 && historicalExpenses.length > 0) {
      const totalHistorical = historicalExpenses.reduce(
        (sum, e) => sum + Number(e._sum.outOfPocket || 0),
        0,
      );
      baseAnnualCost = totalHistorical / historicalExpenses.length;
    }

    // If still no data, use a reasonable default
    if (baseAnnualCost === 0) {
      baseAnnualCost = 2400; // a default of 200 a month when nothing is entered
    }

    // Project future costs with inflation
    const projections = [];
    let cumulativeCost = 0;

    for (let i = 0; i <= yearsToProject; i++) {
      const year = currentYear + i;
      const inflationMultiplier = Math.pow(1 + inflationRate / 100, i);
      const projectedCost = baseAnnualCost * inflationMultiplier;
      cumulativeCost += projectedCost;

      projections.push({
        year,
        projectedCost: Math.round(projectedCost * 100) / 100,
        cumulativeCost: Math.round(cumulativeCost * 100) / 100,
        inflationMultiplier: Math.round(inflationMultiplier * 1000) / 1000,
      });
    }

    // Calculate retirement healthcare needs (age 65+ typically higher costs)
    const retirementMultiplier = 1.5; // Healthcare costs typically increase 50% in retirement
    const retirementProjections = projections.map((p, i) => ({
      ...p,
      retirementProjectedCost:
        i >= 10
          ? Math.round(p.projectedCost * retirementMultiplier * 100) / 100
          : p.projectedCost,
    }));

    return NextResponse.json({
      currency: display,
      baseAnnualCost: Math.round(baseAnnualCost * 100) / 100,
      inflationRate,
      yearsProjected: yearsToProject,
      historicalYears: historicalExpenses.map((e) => ({
        year: e.year,
        totalCost: Number(e._sum.amount || 0),
        outOfPocket: Number(e._sum.outOfPocket || 0),
      })),
      projections: retirementProjections,
      totalProjectedCost: Math.round(cumulativeCost * 100) / 100,
      recurringExpensesCount: recurringExpenses.length,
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
