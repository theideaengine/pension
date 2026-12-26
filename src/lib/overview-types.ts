/**
 * The data contract of the Overview page. The page only displays this; it does no maths.
 *
 * MONEY RULES
 *  - Amounts are plain numbers in the currency named next to them. Different currencies are never added:
 *    fields that can hold several currencies are maps like { EUR: 1200, GBP: 80 }.
 *  - "today's money" (real) = purchasing power of today. "nominal" = the plain amount on the statement, today.
 */

export interface OverviewData {
  /** ISO timestamp the numbers were read. */
  asOf: string;
  /** true when the signed-in user is the invented demo household. */
  isDemo: boolean;
  /** The currency the person chose for display. Amounts with no currency of their own are in it. */
  displayCurrency: string;
  /** Where the pension figures come from, for the "figures as of" line. */
  figures: {
    checkedOn: string; // ISO date
    germanPensionValueEUR: number; // euro per Entgeltpunkt and month
    germanPensionValueValidFrom: string; // ISO date
    ukFullNewStatePensionWeeklyGBP: number;
    ukRatesValidFrom: string; // ISO date
  };

  pensions: {
    german: null | {
      name: string;
      /** EUR a month, gross, at today's pension value (no future pension increases). Real. */
      monthlyGrossEUR: number | null;
      /** EUR a month after estimated health and care contributions, before income tax. Real. */
      monthlyAfterHealthCareEUR: number | null;
      retirementAge: number | null; // years, 67.5 = 67 years 6 months
      entgeltpunkte: number | null;
      calculatedAt: string | null;
    };
    uk: null | {
      /** GBP a week at the rates of the current tax year. Real. */
      weeklyGBP: number | null;
      monthlyGBP: number | null;
      statePensionAge: { years: number; months: number };
      qualifyingYears: number;
      calculatedAt: string | null;
    };
    other: {
      count: number;
      /** Current value of defined-contribution pots, nominal, by currency. */
      currentValue: Record<string, number>;
      /** Expected monthly payout from them, by currency. Nominal as entered. */
      expectedMonthlyPayout: Record<string, number>;
    };
  };

  /** The most recently calculated gap analysis, or null. All amounts are in today's money (real) in `currency`. */
  gap: null | {
    name: string;
    currency: string;
    status: "ON_TRACK" | "AT_RISK" | "CRITICAL" | "NOT_CALCULATED";
    desiredMonthlyIncome: number;
    expectedMonthlyPension: number;
    monthlyGap: number | null;
    /** Capital needed at retirement to close the gap, real. */
    requiredCapital: number | null;
    calculatedAt: string | null;
  };

  portfolio: {
    holdingCount: number;
    accountCount: number;
    /** Market value by currency, nominal, as last synced or entered. */
    valueByCurrency: Record<string, number>;
    costByCurrency: Record<string, number>;
    unrealizedPnLByCurrency: Record<string, number>;
    lastUpdated: string | null;
  };

  goals: {
    activeCount: number;
    /** Average of the goals' own progress, in percent (0 to 100). */
    averageProgressPercent: number;
    /** At most five, soonest target date first. Amounts are nominal, in the goal's currency. */
    items: Array<{
      id: string;
      name: string;
      currency: string;
      currentAmount: number;
      targetAmount: number;
      progressPercent: number;
      targetDate: string;
    }>;
  };

  /** Latest Monte Carlo run of the baseline scenario, or null. Money is real. */
  projection: null | {
    scenarioName: string;
    currentAge: number;
    retirementAge: number;
    lifeExpectancy: number;
    successRatePercent: number | null;
    /** Median portfolio at the end of the plan, today's money (real) - or nominal for runs made before the real-terms change; see moneyBasis. */
    medianEndingValue: number | null;
    moneyBasis: "real";
    lastSimulatedAt: string | null;
  };

  /** This month's budget lines (planned against actual). Only lines in the display currency are added up. */
  budget: null | {
    month: number;
    year: number;
    currency: string;
    plannedIncome: number;
    plannedExpenses: number;
    actualIncome: number;
    actualExpenses: number;
    /** Lines in other currencies, left out of the sums above, as a net amount per currency. */
    otherCurrencies: Record<string, number>;
  };
}
