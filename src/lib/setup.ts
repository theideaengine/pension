/** First start: nobody has created a login yet. The demo household is a user of its own. */

import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { hashPassword } from "./auth-core";
import { buildDemo } from "./demo-data";
import { DEFAULT_DISPLAY_CURRENCY } from "./display-currency";
import { prisma } from "./prisma";
import { calculateGermanPension } from "./calculators/german-pension";
import { calculateUKPension } from "./calculators/uk-pension";
import { calculateGapAnalysis } from "./calculators/gap-analysis";

export const DEMO_EMAIL = "demo@example.invalid";

/** The demo user does not count as an owner. */
export async function needsSetup(): Promise<boolean> {
  return (await prisma.user.count({ where: { role: { not: "DEMO" } } })) === 0;
}

export class SetupDoneError extends Error {}

/** One setup at a time, and none once an owner exists: two clicks must not create two owners. */
async function guarded<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(710002)`;
      if ((await tx.user.count({ where: { role: { not: "DEMO" } } })) > 0) throw new SetupDoneError();
      return work(tx);
    },
    { timeout: 60_000, maxWait: 10_000 },
  );
}

export interface SetupUser {
  id: string;
  email: string;
}

/** The owner's login with empty books in the chosen currency. The demo, if there was one, is deleted with all its data. */
export async function createOwner(email: string, password: string, currency: string = DEFAULT_DISPLAY_CURRENCY): Promise<SetupUser> {
  const passwordHash = await hashPassword(password);
  return guarded(async (tx) => {
    await tx.user.deleteMany({ where: { role: "DEMO" } });
    const user = await tx.user.create({
      data: { email: email.trim().toLowerCase(), passwordHash, role: "USER" },
      select: { id: true, email: true },
    });
    await tx.currencyPreference.create({ data: { userId: user.id, baseCurrency: currency } });
    return user;
  });
}

/** Opens the demo user (creating it once). Nobody can sign in to it with a password: the hash is of a random value that is thrown away. */
export async function openDemo(today: Date = new Date()): Promise<SetupUser> {
  const passwordHash = await hashPassword(randomBytes(32).toString("hex"));
  return guarded(async (tx) => {
    const there = await tx.user.findUnique({ where: { email: DEMO_EMAIL }, select: { id: true, email: true, role: true } });
    if (there?.role === "DEMO") return { id: there.id, email: there.email };

    const d = buildDemo(today);
    const user = await tx.user.create({
      data: { email: DEMO_EMAIL, passwordHash, role: "DEMO", name: "Demo household" },
      select: { id: true, email: true },
    });
    const userId = user.id;
    const year = today.getUTCFullYear();
    const month = today.getUTCMonth() + 1;
    const now = new Date(today);

    // Pensions -----------------------------------------------------------------
    const de = calculateGermanPension({
      birthDate: d.birthDate,
      currentEntgeltpunkte: d.german.currentEntgeltpunkte,
      futureAnnualIncome: d.german.futureAnnualIncome,
      plannedRetirementAge: d.german.plannedRetirementAge,
      lifeExpectancy: d.german.lifeExpectancy,
      asOf: today,
    });
    await tx.germanPension.create({
      data: {
        userId,
        name: d.german.name,
        birthDate: d.birthDate,
        currentEntgeltpunkte: d.german.currentEntgeltpunkte,
        statementDate: new Date(Date.UTC(year, 0, 15)),
        plannedRetirementAge: d.german.plannedRetirementAge,
        lifeExpectancy: d.german.lifeExpectancy,
        futureAnnualIncome: d.german.futureAnnualIncome,
        calculatedEntgeltpunkte: de.totalEntgeltpunkte,
        calculatedMonthlyPension: de.monthlyPension,
        calculatedAnnualPension: de.annualPension,
        calculatedLifetimePension: de.lifetimePension,
        zugangsfaktor: de.zugangsfaktor,
        regelaltersgrenze: de.regelaltersgrenze.years + de.regelaltersgrenze.months / 12,
        estimatedNetMonthly: de.estimatedNetMonthlyBeforeTax,
        lastCalculatedAt: now,
      },
    });

    const uk = calculateUKPension({ birthDate: d.birthDate, qualifyingYears: d.uk.qualifyingYears, asOf: today });
    await tx.uKPension.create({
      data: {
        userId,
        birthDate: d.birthDate,
        qualifyingYears: d.uk.qualifyingYears,
        yearsToSPA: Math.round(uk.yearsToSPA),
        statePensionAge: uk.statePensionAge.years,
        statePensionAgeMonths: uk.statePensionAge.months,
        weeklyEstimate: uk.weeklyPension,
        annualEstimate: uk.annualPension,
        forecastDate: now,
        currency: "GBP",
        lastCalculatedAt: now,
      },
    });

    await tx.pensionTracking.create({
      data: {
        userId,
        name: d.occupational.name,
        type: "OCCUPATIONAL",
        provider: d.occupational.provider,
        country: "DE",
        currency: "EUR",
        currentValue: d.occupational.currentValue,
        totalContributions: d.occupational.currentValue * 0.8,
        monthlyContribution: d.occupational.monthlyContribution,
        projectedMonthlyPayout: d.occupational.projectedMonthlyPayout,
        startDate: new Date(Date.UTC(year - 12, 0, 1)),
        retirementAge: 67,
        payoutStartAge: 67,
        status: "ACTIVE",
      },
    });

    // Portfolio ----------------------------------------------------------------
    const account = await tx.financialAccount.create({
      data: { userId, name: d.account.name, type: "BROKERAGE", provider: d.account.provider, currency: "EUR", balance: 0, lastSyncAt: now },
    });
    for (const h of d.holdings) {
      const value = h.quantity * h.price;
      const cost = h.quantity * h.avgCost;
      await tx.portfolioHolding.create({
        data: {
          userId,
          accountId: account.id,
          symbol: h.symbol,
          name: h.name,
          assetType: h.assetType,
          quantity: h.quantity,
          avgCostBasis: h.avgCost,
          currency: "EUR",
          currentPrice: h.price,
          currentValue: Math.round(value * 100) / 100,
          unrealizedPnL: Math.round((value - cost) * 100) / 100,
          unrealizedPnLPercent: Math.round(((value - cost) / cost) * 10000) / 100,
          sector: h.sector,
          region: h.region,
          lastUpdated: now,
        },
      });
    }

    // Goals --------------------------------------------------------------------
    for (const g of d.goals) {
      await tx.financialGoal.create({
        data: {
          userId,
          name: g.name,
          type: g.type,
          priority: g.priority,
          targetAmount: g.target,
          currentAmount: g.current,
          progressPercent: Math.round((g.current / g.target) * 10000) / 100,
          monthlyContribution: g.monthly,
          targetDate: new Date(Date.UTC(year + g.yearsToTarget, month - 1, 1)),
          currency: "EUR",
        },
      });
    }

    // Budget and cash flow -----------------------------------------------------
    for (const c of d.budget) {
      const cat = await tx.budgetCategory.create({
        data: { userId, name: c.category, type: c.type },
      });
      for (const item of c.items) {
        await tx.budgetItem.create({
          data: { userId, categoryId: cat.id, name: item.name, amount: item.planned, month, year, isActual: false, isRecurring: true, frequency: "MONTHLY" },
        });
        await tx.budgetItem.create({
          data: { userId, categoryId: cat.id, name: item.name, amount: item.actual, month, year, isActual: true },
        });
      }
    }
    for (const f of d.cashFlow) {
      await tx.cashFlowItem.create({
        data: { userId, name: f.name, type: f.type, amount: f.amount, category: f.category, certainty: f.certainty, date: new Date(Date.UTC(year, month - 1, 1)), month, year, isRecurring: true, frequency: "MONTHLY" },
      });
    }

    // Retirement scenario and gap analysis -------------------------------------
    await tx.scenario.create({
      data: {
        userId,
        name: d.scenario.name,
        isBaseline: true,
        currentAge: d.scenario.currentAge,
        retirementAge: d.scenario.retirementAge,
        lifeExpectancy: d.scenario.lifeExpectancy,
        annualExpenses: d.scenario.annualExpenses,
        inflationRate: 2,
        expectedReturn: 5,
        returnVolatility: 14,
        currentPortfolio: d.scenario.currentPortfolio,
        monthlyContribution: d.scenario.monthlyContribution,
        statePensionAge: d.scenario.retirementAge,
        statePensionAmount: d.scenario.statePensionAmount,
      },
    });

    const gapInput = {
      currentAge: d.scenario.currentAge,
      retirementAge: d.scenario.retirementAge,
      lifeExpectancy: d.scenario.lifeExpectancy,
      desiredMonthlyIncome: d.gap.desiredMonthlyIncome,
      currency: "EUR" as const,
      pensionSources: [
        { name: "State pension", type: "german" as const, monthlyAmount: d.gap.germanPensionAmount, currency: "EUR" as const, startAge: d.scenario.retirementAge, inflationAdjusted: true, certainty: 100 },
        { name: "Workplace pension", type: "company" as const, monthlyAmount: d.gap.privatePensionAmount, currency: "EUR" as const, startAge: d.scenario.retirementAge, inflationAdjusted: false, certainty: 100 },
      ],
      existingAssets: d.gap.existingAssets,
      monthlyContribution: d.gap.monthlyContribution,
    };
    const gap = calculateGapAnalysis(gapInput);
    await tx.pensionGapAnalysis.create({
      data: {
        userId,
        name: d.gap.name,
        currentAge: gapInput.currentAge,
        retirementAge: gapInput.retirementAge,
        lifeExpectancy: gapInput.lifeExpectancy,
        desiredMonthlyIncome: gapInput.desiredMonthlyIncome,
        currency: "EUR",
        expectedMonthlyPension: d.gap.germanPensionAmount + d.gap.privatePensionAmount,
        germanPensionAmount: d.gap.germanPensionAmount,
        privatePensionAmount: d.gap.privatePensionAmount,
        inflationRate: 2,
        expectedReturnRate: 5,
        existingAssets: d.gap.existingAssets,
        monthlyContribution: d.gap.monthlyContribution,
        monthlyGap: gap.summary.monthlyGap,
        annualGap: gap.summary.annualGap,
        totalLifetimeGap: gap.summary.lifetimeGap,
        inflationAdjustedGap: gap.summary.lifetimeGapNominal,
        requiredSavings: gap.savingsRequirement.requiredLumpSum,
        requiredMonthlyContribution: gap.savingsRequirement.requiredMonthlySavings,
        yearByYearProjection: gap.yearlyProjections as unknown as Prisma.InputJsonValue,
        gapStatus: gap.summary.status === "SURPLUS" ? "ON_TRACK" : gap.summary.status,
        lastCalculatedAt: now,
      },
    });

    // Property, mortgage, healthcare -------------------------------------------
    const property = await tx.property.create({
      data: {
        userId,
        name: d.property.name,
        propertyType: "HOUSE",
        city: d.property.city,
        country: "DE",
        purchasePrice: d.property.purchasePrice,
        purchaseDate: new Date(Date.UTC(year - 8, 3, 1)),
        currentValue: d.property.currentValue,
        lastValuationDate: now,
        isPrimaryResidence: true,
      },
    });
    const m = d.property.mortgage;
    await tx.mortgage.create({
      data: {
        userId,
        propertyId: property.id,
        lender: m.lender,
        loanType: "FIXED",
        originalAmount: m.originalAmount,
        currentBalance: m.balance,
        monthlyPayment: m.payment,
        interestRate: m.rate,
        termMonths: m.termMonths,
        startDate: new Date(Date.UTC(year - 8, 3, 1)),
        endDate: new Date(Date.UTC(year - 8, 3 + m.termMonths, 1)),
        remainingMonths: m.remainingMonths,
      },
    });
    for (const h of d.healthcare) {
      await tx.healthcareExpense.create({
        data: { userId, name: h.name, category: h.category, amount: h.amount, insuranceCovered: h.covered, outOfPocket: h.amount - h.covered, isRecurring: h.frequency !== undefined, frequency: h.frequency, date: new Date(Date.UTC(year, month - 1, 5)), month, year },
      });
    }

    return user;
  });
}
