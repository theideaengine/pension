/**
 * Types of the retirement gap analysis.
 *
 * Money convention: every amount you enter is in TODAY'S money (purchasing power of today).
 * The analysis works in today's money ("real"): inflation is taken out of returns, so a pension that
 * rises with inflation stays flat in the results, and a fixed pension loses value after it starts.
 * Nominal (future-euro) totals are given in separate fields that say "Nominal".
 */

export type Currency = "EUR" | "GBP" | "USD";
export type GapStatus = "ON_TRACK" | "AT_RISK" | "CRITICAL" | "SURPLUS";
export type RiskLevel = "LOW" | "MEDIUM" | "HIGH";

export interface PensionSource {
  name: string;
  type: "german" | "uk" | "private" | "company" | "other";
  /** Monthly amount in today's money, in `currency`. */
  monthlyAmount: number;
  currency: Currency;
  startAge: number;
  endAge?: number; // undefined = for life
  /** true: the payment keeps its purchasing power (indexed). false: a fixed amount that loses value to inflation. */
  inflationAdjusted: boolean;
  /** 0-100: share of the amount you count on. */
  certainty: number;
}

export interface GapAnalysisInputs {
  currentAge: number;
  retirementAge: number;
  lifeExpectancy: number;

  /** Monthly income you want in retirement, in today's money. */
  desiredMonthlyIncome: number;
  /** The currency of the whole analysis. */
  currency: Currency;
  /** Units of `currency` for one unit of the foreign currency, e.g. { GBP: 1.15 } when 1 GBP = 1.15 EUR. Required for every foreign currency used. */
  fxRates?: Partial<Record<Currency, number>>;

  pensionSources: PensionSource[];

  existingAssets?: number;
  /** Monthly saving until retirement, in today's money (it rises with inflation). */
  monthlyContribution?: number;

  /** Yearly inflation, default 2 %. */
  inflationRate?: number;
  /** Nominal yearly return of your savings before fees, default 5 %. */
  investmentReturnRate?: number;
  /** Yearly fund and platform fees, default 0.3 %. */
  annualFeeRate?: number;

  germanPensionId?: string;
  ukPensionId?: string;
}

export interface MonthlyBreakdown {
  totalPensionIncome: number;
  desiredIncome: number;
  gap: number;
  gapPercent: number;
  sources: Array<{ name: string; amount: number; percentOfTotal: number }>;
}

export interface YearlyProjection {
  year: number;
  age: number;
  /** All yearly amounts below are in today's money. */
  pensionIncome: number;
  desiredIncome: number;
  gap: number;
  cumulativeGap: number;
  /** Savings at the end of the year, in today's money. */
  existingAssets: number;
  /** Gap not covered by savings in this year. */
  uncoveredGap: number;
  /** Multiply a today's-money figure by this to get future euros of that year. */
  inflationFactor: number;
}

export interface GapSummary {
  status: GapStatus;
  riskLevel: RiskLevel;
  monthlyGap: number;
  annualGap: number;
  /** Sum of all yearly gaps in retirement, in today's money. */
  lifetimeGap: number;
  /** The same gaps in future euros (each year inflated). */
  lifetimeGapNominal: number;
  /** Part of the lifetime gap that savings do not cover, in today's money. */
  uncoveredLifetimeGap: number;
  /** Age at which savings run out; null when they last to the end. */
  savingsLastUntilAge: number | null;
  coveragePercent: number;
  yearsOfRetirement: number;
}

export interface SavingsRequirement {
  /** Capital needed at retirement to pay all gaps, in today's money. */
  requiredLumpSum: number;
  requiredMonthlySavings: number;
  currentMonthlySavings: number;
  savingsGap: number;
  yearsToRetirement: number;
  /** Your savings at retirement, in today's money. */
  projectedAssets: number;
  willMeetGoal: boolean;
  shortfall: number;
}

export interface Scenario {
  name: string;
  description: string;
  retirementAge: number;
  monthlyContribution: number;
  gapAtRetirement: number;
  lifetimeGap: number;
  uncoveredLifetimeGap: number;
  status: GapStatus;
  notes: string[];
}

export interface Recommendation {
  priority: "HIGH" | "MEDIUM" | "LOW";
  category: "INCREASE_SAVINGS" | "DELAY_RETIREMENT" | "REDUCE_GOAL" | "ADD_INCOME_SOURCE";
  title: string;
  description: string;
  impact: string;
  actionItems: string[];
}

export interface GapAnalysisResult {
  summary: GapSummary;
  monthlyBreakdown: MonthlyBreakdown;
  savingsRequirement: SavingsRequirement;
  yearlyProjections: YearlyProjection[];
  scenarios: Scenario[];
  recommendations: Recommendation[];
  assumptions: {
    inflationRate: number;
    investmentReturnRate: number;
    annualFeeRate: number;
    realReturnRate: number;
    currency: Currency;
    moneyBasis: "today's money (real)";
  };
  metadata: {
    calculatedAt: string;
    pensionSourcesCount: number;
    yearsProjected: number;
  };
}

export interface ScenarioParams {
  name: string;
  retirementAgeAdjustment?: number;
  monthlyContributionAdjustment?: number;
  desiredIncomeAdjustment?: number;
  additionalPensionSource?: PensionSource;
}

/** Convert with the rate the user supplied. Throws when a foreign currency has no rate. */
export function convertToBase(
  amount: number,
  from: Currency,
  base: Currency,
  fxRates: Partial<Record<Currency, number>> = {},
): number {
  if (from === base) return amount;
  const rate = fxRates[from];
  if (!rate || !(rate > 0)) {
    throw new RangeError(`An exchange rate for ${from} to ${base} is needed (1 ${from} = ? ${base}).`);
  }
  return amount * rate;
}
