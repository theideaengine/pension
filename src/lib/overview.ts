/** Reads everything the Overview page shows, for ONE user. No display logic here. */

import { prisma } from "./prisma";
import { FIGURES_CHECKED_ON, UK_NEW_STATE_PENSION_WEEKLY, currentRentenwert } from "./calculators/constants";
import type { OverviewData } from "./overview-types";
import { healthAndCareDeductionRate } from "./calculators/german-pension";
import { partitionRows } from "./display-currency";
import { getDisplayCurrency } from "./display-currency-store";

const num = (v: { toNumber(): number } | number | null | undefined): number | null =>
  v === null || v === undefined ? null : typeof v === "number" ? v : v.toNumber();

function addTo(map: Record<string, number>, key: string, value: number | null) {
  if (value === null) return;
  map[key] = Math.round(((map[key] ?? 0) + value) * 100) / 100;
}

export async function getOverview(userId: string, now: Date = new Date()): Promise<OverviewData> {
  const displayCurrency = await getDisplayCurrency(userId);
  const month = now.getUTCMonth() + 1;
  const year = now.getUTCFullYear();

  const [user, german, uk, others, gap, holdings, accountCount, goals, scenario, budgetItems] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { role: true } }),
    prisma.germanPension.findFirst({ where: { userId }, orderBy: { updatedAt: "desc" } }),
    prisma.uKPension.findUnique({ where: { userId } }),
    prisma.pensionTracking.findMany({ where: { userId }, select: { currentValue: true, projectedMonthlyPayout: true, currency: true } }),
    prisma.pensionGapAnalysis.findFirst({ where: { userId }, orderBy: { updatedAt: "desc" } }),
    prisma.portfolioHolding.findMany({
      where: { userId },
      select: { currency: true, currentValue: true, avgCostBasis: true, quantity: true, unrealizedPnL: true, lastUpdated: true },
    }),
    prisma.financialAccount.count({ where: { userId } }),
    prisma.financialGoal.findMany({ where: { userId, status: "ACTIVE" }, orderBy: { targetDate: "asc" } }),
    prisma.scenario.findFirst({ where: { userId }, orderBy: [{ isBaseline: "desc" }, { updatedAt: "desc" }] }),
    prisma.budgetItem.findMany({ where: { userId, month, year }, include: { category: { select: { type: true } } } }),
  ]);

  const rw = currentRentenwert(now);

  const valueByCurrency: Record<string, number> = {};
  const costByCurrency: Record<string, number> = {};
  const pnlByCurrency: Record<string, number> = {};
  let lastUpdated: Date | null = null;
  for (const h of holdings) {
    addTo(valueByCurrency, h.currency, num(h.currentValue));
    addTo(costByCurrency, h.currency, (num(h.avgCostBasis) ?? 0) * (num(h.quantity) ?? 0));
    addTo(pnlByCurrency, h.currency, num(h.unrealizedPnL));
    if (h.lastUpdated && (!lastUpdated || h.lastUpdated > lastUpdated)) lastUpdated = h.lastUpdated;
  }

  const otherValue: Record<string, number> = {};
  const otherPayout: Record<string, number> = {};
  for (const p of others) {
    addTo(otherValue, p.currency, num(p.currentValue));
    addTo(otherPayout, p.currency, num(p.projectedMonthlyPayout));
  }

  let budget: OverviewData["budget"] = null;
  if (budgetItems.length > 0) {
    const signed = (b: (typeof budgetItems)[number]) => (b.category.type === "INCOME" ? 1 : -1) * (num(b.amount) ?? 0);
    const { shown, others } = partitionRows(budgetItems, displayCurrency, (b) => b.currency, signed);
    const sum = (actual: boolean, type: "INCOME" | "EXPENSE") =>
      Math.round(shown.filter((b) => b.isActual === actual && b.category.type === type).reduce((s, b) => s + (num(b.amount) ?? 0), 0) * 100) / 100;
    budget = {
      month,
      year,
      currency: displayCurrency,
      plannedIncome: sum(false, "INCOME"),
      plannedExpenses: sum(false, "EXPENSE"),
      actualIncome: sum(true, "INCOME"),
      actualExpenses: sum(true, "EXPENSE"),
      otherCurrencies: others,
    };
  }

  const germanMonthly = german ? num(german.calculatedMonthlyPension) : null;

  return {
    asOf: now.toISOString(),
    isDemo: user?.role === "DEMO",
    displayCurrency,
    figures: {
      checkedOn: FIGURES_CHECKED_ON,
      germanPensionValueEUR: rw.value,
      germanPensionValueValidFrom: rw.validFrom,
      ukFullNewStatePensionWeeklyGBP: UK_NEW_STATE_PENSION_WEEKLY.value,
      ukRatesValidFrom: UK_NEW_STATE_PENSION_WEEKLY.validFrom,
    },
    pensions: {
      german: german
        ? {
            name: german.name,
            monthlyGrossEUR: germanMonthly,
            monthlyAfterHealthCareEUR: germanMonthly === null ? null : Math.round(germanMonthly * (1 - healthAndCareDeductionRate(german, now)) * 100) / 100,
            retirementAge: num(german.plannedRetirementAge) ?? num(german.regelaltersgrenze),
            entgeltpunkte: num(german.calculatedEntgeltpunkte) ?? num(german.currentEntgeltpunkte),
            calculatedAt: german.lastCalculatedAt?.toISOString() ?? null,
          }
        : null,
      uk: uk
        ? {
            weeklyGBP: uk.weeklyEstimate,
            monthlyGBP: uk.annualEstimate === null ? null : Math.round((uk.annualEstimate / 12) * 100) / 100,
            statePensionAge: { years: uk.statePensionAge, months: uk.statePensionAgeMonths },
            qualifyingYears: uk.qualifyingYears,
            calculatedAt: uk.lastCalculatedAt?.toISOString() ?? null,
          }
        : null,
      other: { count: others.length, currentValue: otherValue, expectedMonthlyPayout: otherPayout },
    },
    gap: gap
      ? {
          name: gap.name,
          currency: gap.currency,
          status: gap.gapStatus === "NOT_CALCULATED" ? "NOT_CALCULATED" : gap.gapStatus,
          desiredMonthlyIncome: num(gap.desiredMonthlyIncome) ?? 0,
          expectedMonthlyPension: num(gap.expectedMonthlyPension) ?? 0,
          monthlyGap: num(gap.monthlyGap),
          requiredCapital: num(gap.requiredSavings),
          calculatedAt: gap.lastCalculatedAt?.toISOString() ?? null,
        }
      : null,
    portfolio: {
      holdingCount: holdings.length,
      accountCount,
      valueByCurrency,
      costByCurrency,
      unrealizedPnLByCurrency: pnlByCurrency,
      lastUpdated: lastUpdated ? (lastUpdated as Date).toISOString() : null,
    },
    goals: {
      activeCount: goals.length,
      averageProgressPercent: goals.length ? Math.round((goals.reduce((s, g) => s + (num(g.progressPercent) ?? 0), 0) / goals.length) * 10) / 10 : 0,
      items: goals.slice(0, 5).map((g) => ({
        id: g.id,
        name: g.name,
        currency: g.currency,
        currentAmount: num(g.currentAmount) ?? 0,
        targetAmount: num(g.targetAmount) ?? 0,
        progressPercent: num(g.progressPercent) ?? 0,
        targetDate: g.targetDate.toISOString(),
      })),
    },
    projection: scenario
      ? {
          scenarioName: scenario.name,
          currentAge: scenario.currentAge,
          retirementAge: scenario.retirementAge,
          lifeExpectancy: scenario.lifeExpectancy,
          successRatePercent: num(scenario.successRate),
          medianEndingValue: num(scenario.medianEndingValue),
          moneyBasis: "real",
          lastSimulatedAt: scenario.lastSimulatedAt?.toISOString() ?? null,
        }
      : null,
    budget,
  };
}
