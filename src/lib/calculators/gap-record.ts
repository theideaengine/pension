/**
 * The figures stored with a saved gap analysis: the same function the calculator page uses (today's money,
 * see gap-analysis.ts), so a saved analysis says what the screen said.
 */

import { capDecimal } from "../decimal";
import { calculateGapAnalysis } from "./gap-analysis";
import type { Currency, GapAnalysisResult, PensionSource } from "./gap-types";

export function gapRecordResults(r: GapAnalysisResult) {
  const money = (v: number) => capDecimal(v, 18, 2);
  const status = r.summary.status === "SURPLUS" ? "ON_TRACK" : r.summary.status;
  return {
    monthlyGap: money(r.summary.monthlyGap),
    annualGap: money(r.summary.annualGap),
    totalLifetimeGap: money(r.summary.lifetimeGap), // today's money
    inflationAdjustedGap: money(r.summary.lifetimeGapNominal), // future euros
    requiredSavings: money(r.savingsRequirement.requiredLumpSum),
    requiredMonthlyContribution: money(r.savingsRequirement.requiredMonthlySavings),
    yearByYearProjection: r.yearlyProjections as unknown as object,
    gapStatus: status as "ON_TRACK" | "AT_RISK" | "CRITICAL",
  };
}

/** For a record without stored calculator inputs: the pensions start at the retirement age. */
export function calculateGapFromRecord(params: {
  currentAge: number;
  retirementAge: number;
  lifeExpectancy: number;
  desiredMonthlyIncome: number;
  expectedMonthlyPension: number;
  germanPensionAmount?: number | null;
  privatePensionAmount?: number | null;
  otherIncomeAmount?: number | null;
  currency: Currency;
  inflationRate: number;
  expectedReturnRate: number;
  existingAssets: number;
  monthlyContribution: number;
}) {
  const split = [params.germanPensionAmount, params.privatePensionAmount, params.otherIncomeAmount];
  const hasSplit = split.some((v) => (v ?? 0) > 0);
  const base = { currency: params.currency, startAge: params.retirementAge, certainty: 100 };
  const pensionSources: PensionSource[] = hasSplit
    ? [
        { ...base, name: "State pension", type: "german" as const, monthlyAmount: params.germanPensionAmount ?? 0, inflationAdjusted: true },
        { ...base, name: "Private pension", type: "private" as const, monthlyAmount: params.privatePensionAmount ?? 0, inflationAdjusted: false },
        { ...base, name: "Other income", type: "other" as const, monthlyAmount: params.otherIncomeAmount ?? 0, inflationAdjusted: false },
      ].filter((x) => x.monthlyAmount > 0)
    : [{ ...base, name: "Expected pension", type: "other" as const, monthlyAmount: params.expectedMonthlyPension, inflationAdjusted: true }];

  return calculateGapAnalysis({
    currentAge: params.currentAge,
    retirementAge: params.retirementAge,
    lifeExpectancy: params.lifeExpectancy,
    desiredMonthlyIncome: params.desiredMonthlyIncome,
    currency: params.currency,
    pensionSources,
    existingAssets: params.existingAssets,
    monthlyContribution: params.monthlyContribution,
    inflationRate: params.inflationRate / 100,
    investmentReturnRate: params.expectedReturnRate / 100,
  });
}
