/**
 * Pension Database Service
 *
 * CRUD operations for German (DRV) pension records and gap analyses.
 * Handles contribution history, calculation caching, and gap analysis.
 */

import { DEFAULT_PLANNING_AGE } from "../calculators/constants";
import { prisma } from "../prisma";
import type { Prisma } from "@prisma/client";

// ============================================================================
// Types
// ============================================================================

export type GermanPensionWithContributions = Prisma.GermanPensionGetPayload<{
  include: { contributions: true };
}>;

export type GapAnalysisWithPensions = Prisma.PensionGapAnalysisGetPayload<{
  include: { germanPension: true };
}>;

// ============================================================================
// German Pension (DRV)
// ============================================================================

export async function createGermanPension(
  userId: string,
  data: {
    name?: string;
    birthDate: Date;
    currentEntgeltpunkte?: number;
    statementDate?: Date;
    statementMonthlyPension?: number;
    plannedRetirementAge?: number;
    lifeExpectancy?: number;
    hasLongInsuredPeriod?: boolean;
    hasVeryLongInsuredPeriod?: boolean;
    childless?: boolean;
    futureAnnualIncome?: number;
  },
) {
  return prisma.germanPension.create({
    data: {
      userId,
      name: data.name || "DRV Pension",
      birthDate: data.birthDate,
      currentEntgeltpunkte: data.currentEntgeltpunkte,
      statementDate: data.statementDate,
      statementMonthlyPension: data.statementMonthlyPension,
      plannedRetirementAge: data.plannedRetirementAge,
      lifeExpectancy: data.lifeExpectancy || DEFAULT_PLANNING_AGE,
      hasLongInsuredPeriod: data.hasLongInsuredPeriod ?? false,
      hasVeryLongInsuredPeriod: data.hasVeryLongInsuredPeriod ?? false,
      childless: data.childless ?? false,
      futureAnnualIncome: data.futureAnnualIncome,
    },
    include: { contributions: true },
  });
}

export async function getGermanPension(
  id: string,
): Promise<GermanPensionWithContributions | null> {
  return prisma.germanPension.findUnique({
    where: { id },
    include: {
      contributions: {
        orderBy: { year: "asc" },
      },
    },
  });
}

export async function getGermanPensionsByUser(
  userId: string,
): Promise<GermanPensionWithContributions[]> {
  return prisma.germanPension.findMany({
    where: { userId },
    include: {
      contributions: {
        orderBy: { year: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function updateGermanPension(
  id: string,
  data: Partial<{
    name: string;
    birthDate: Date;
    currentEntgeltpunkte: number;
    statementDate: Date;
    statementMonthlyPension: number;
    plannedRetirementAge: number;
    lifeExpectancy: number;
    hasLongInsuredPeriod: boolean;
    hasVeryLongInsuredPeriod: boolean;
    childless: boolean;
    futureAnnualIncome: number;
  }>,
) {
  return prisma.germanPension.update({
    where: { id },
    data,
    include: { contributions: true },
  });
}

export async function updateGermanPensionCalculation(
  id: string,
  results: {
    calculatedEntgeltpunkte: number;
    calculatedMonthlyPension: number;
    calculatedAnnualPension: number;
    calculatedLifetimePension: number;
    zugangsfaktor: number;
    regelaltersgrenze: number;
    estimatedNetMonthly: number;
  },
) {
  return prisma.germanPension.update({
    where: { id },
    data: {
      ...results,
      lastCalculatedAt: new Date(),
    },
  });
}

export async function deleteGermanPension(id: string) {
  return prisma.germanPension.delete({
    where: { id },
  });
}

// German Pension Contributions
export async function addGermanContribution(
  germanPensionId: string,
  data: {
    year: number;
    grossIncome: number;
    durchschnittsentgelt: number;
    entgeltpunkte: number;
    cappedAtCeiling?: boolean;
    source?: "MANUAL" | "DRV_STATEMENT" | "PAYSLIP" | "TAX_RETURN" | "ESTIMATE";
  },
) {
  return prisma.germanPensionContribution.upsert({
    where: {
      germanPensionId_year: {
        germanPensionId,
        year: data.year,
      },
    },
    update: {
      grossIncome: data.grossIncome,
      durchschnittsentgelt: data.durchschnittsentgelt,
      entgeltpunkte: data.entgeltpunkte,
      cappedAtCeiling: data.cappedAtCeiling || false,
      source: data.source || "MANUAL",
    },
    create: {
      germanPensionId,
      year: data.year,
      grossIncome: data.grossIncome,
      durchschnittsentgelt: data.durchschnittsentgelt,
      entgeltpunkte: data.entgeltpunkte,
      cappedAtCeiling: data.cappedAtCeiling || false,
      source: data.source || "MANUAL",
    },
  });
}

export async function bulkAddGermanContributions(
  germanPensionId: string,
  contributions: Array<{
    year: number;
    grossIncome: number;
    durchschnittsentgelt: number;
    entgeltpunkte: number;
    cappedAtCeiling?: boolean;
    source?: "MANUAL" | "DRV_STATEMENT" | "PAYSLIP" | "TAX_RETURN" | "ESTIMATE";
  }>,
) {
  // Use transaction for bulk upsert
  return prisma.$transaction(
    contributions.map((c) =>
      prisma.germanPensionContribution.upsert({
        where: {
          germanPensionId_year: {
            germanPensionId,
            year: c.year,
          },
        },
        update: {
          grossIncome: c.grossIncome,
          durchschnittsentgelt: c.durchschnittsentgelt,
          entgeltpunkte: c.entgeltpunkte,
          cappedAtCeiling: c.cappedAtCeiling || false,
          source: c.source || "MANUAL",
        },
        create: {
          germanPensionId,
          year: c.year,
          grossIncome: c.grossIncome,
          durchschnittsentgelt: c.durchschnittsentgelt,
          entgeltpunkte: c.entgeltpunkte,
          cappedAtCeiling: c.cappedAtCeiling || false,
          source: c.source || "MANUAL",
        },
      }),
    ),
  );
}

export async function deleteGermanContribution(id: string) {
  return prisma.germanPensionContribution.delete({
    where: { id },
  });
}

export async function deleteGermanContributionByYear(
  germanPensionId: string,
  year: number,
) {
  return prisma.germanPensionContribution.delete({
    where: {
      germanPensionId_year: {
        germanPensionId,
        year,
      },
    },
  });
}

// ============================================================================
// Pension Gap Analysis
// ============================================================================

export async function createGapAnalysis(
  userId: string,
  data: {
    name?: string;
    germanPensionId?: string;
    currentAge: number;
    retirementAge: number;
    lifeExpectancy?: number;
    desiredMonthlyIncome: number;
    currency?: string;
    expectedMonthlyPension: number;
    germanPensionAmount?: number;
    privatePensionAmount?: number;
    otherIncomeAmount?: number;
    inflationRate?: number;
    expectedReturnRate?: number;
    existingAssets?: number;
    monthlyContribution?: number;
    notes?: string;
    calculationInputs?: object;
    results?: GapResults;
  },
) {
  return prisma.pensionGapAnalysis.create({
    data: {
      userId,
      name: data.name || "Gap Analysis",
      germanPensionId: data.germanPensionId,
      currentAge: data.currentAge,
      retirementAge: data.retirementAge,
      lifeExpectancy: data.lifeExpectancy || DEFAULT_PLANNING_AGE,
      desiredMonthlyIncome: data.desiredMonthlyIncome,
      currency: data.currency || "EUR",
      expectedMonthlyPension: data.expectedMonthlyPension,
      germanPensionAmount: data.germanPensionAmount,
      privatePensionAmount: data.privatePensionAmount,
      otherIncomeAmount: data.otherIncomeAmount,
      inflationRate: data.inflationRate ?? 2.0,
      expectedReturnRate: data.expectedReturnRate ?? 5.0,
      existingAssets: data.existingAssets || 0,
      monthlyContribution: data.monthlyContribution || 0,
      notes: data.notes,
      calculationInputs: data.calculationInputs as Prisma.InputJsonValue | undefined,
      ...(data.results && { ...data.results, lastCalculatedAt: new Date() }),
    },
    include: {
      germanPension: true,
    },
  });
}

export async function getGapAnalysis(
  id: string,
): Promise<GapAnalysisWithPensions | null> {
  return prisma.pensionGapAnalysis.findUnique({
    where: { id },
    include: {
      germanPension: true,
    },
  });
}

export async function getGapAnalysesByUser(
  userId: string,
): Promise<GapAnalysisWithPensions[]> {
  return prisma.pensionGapAnalysis.findMany({
    where: { userId },
    include: {
      germanPension: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function updateGapAnalysis(
  id: string,
  data: Partial<{
    name: string;
    currentAge: number;
    retirementAge: number;
    lifeExpectancy: number;
    desiredMonthlyIncome: number;
    expectedMonthlyPension: number;
    germanPensionAmount: number;
    privatePensionAmount: number;
    otherIncomeAmount: number;
    inflationRate: number;
    expectedReturnRate: number;
    existingAssets: number;
    monthlyContribution: number;
    notes: string;
    calculationInputs: Prisma.InputJsonValue | typeof Prisma.DbNull;
  }>,
) {
  return prisma.pensionGapAnalysis.update({
    where: { id },
    data,
    include: {
      germanPension: true,
    },
  });
}

export interface GapResults {
  monthlyGap: number;
  annualGap: number;
  totalLifetimeGap: number;
  inflationAdjustedGap: number;
  requiredSavings: number;
  requiredMonthlyContribution: number;
  yearByYearProjection?: object;
  gapStatus: "NOT_CALCULATED" | "ON_TRACK" | "AT_RISK" | "CRITICAL";
}

export async function updateGapAnalysisResults(id: string, results: GapResults) {
  return prisma.pensionGapAnalysis.update({
    where: { id },
    data: {
      ...results,
      lastCalculatedAt: new Date(),
    },
  });
}

export async function deleteGapAnalysis(id: string) {
  return prisma.pensionGapAnalysis.delete({
    where: { id },
  });
}

// ============================================================================
// Utility Functions
// ============================================================================

export async function getUserPensionSummary(userId: string) {
  const [germanPensions, gapAnalyses] = await Promise.all([
    prisma.germanPension.findMany({
      where: { userId },
      select: {
        id: true,
        name: true,
        calculatedMonthlyPension: true,
        lastCalculatedAt: true,
      },
    }),
    prisma.pensionGapAnalysis.findMany({
      where: { userId },
      select: {
        id: true,
        name: true,
        monthlyGap: true,
        gapStatus: true,
        lastCalculatedAt: true,
      },
    }),
  ]);

  return {
    germanPensions,
    gapAnalyses,
    totalGermanPensions: germanPensions.length,
    totalGapAnalyses: gapAnalyses.length,
  };
}
