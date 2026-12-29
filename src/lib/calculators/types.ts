/** Shared types of the German pension calculator. All money is in euro. */

export interface EarningsYear {
  year: number;
  /** Gross annual earnings subject to pension contributions, in euro of that year. */
  grossIncome: number;
}

export interface EntgeltpunkteResult {
  year: number;
  grossIncome: number;
  durchschnittsentgelt: number;
  beitragsbemessungsgrenze: number;
  entgeltpunkte: number;
  cappedAtCeiling: boolean;
}

export interface GermanPensionInputs {
  birthDate: Date;
  /** Entgeltpunkte already shown on your Renteninformation. Use this OR earningsHistory. */
  currentEntgeltpunkte?: number;
  /** Past years from 2002 on (the Deutsche Mark years are not supported). */
  earningsHistory?: EarningsYear[];
  /**
   * Gross earnings per year you expect until retirement, in today's money, i.e. you keep your position
   * relative to average earnings. Leave out for "no more contributions".
   */
  futureAnnualIncome?: number;
  /** Planned retirement age in years (63.5 = 63 years 6 months). Default: the standard retirement age. */
  plannedRetirementAge?: number;
  /** 35 years of qualifying time: retirement from 63 is possible, with deductions. */
  hasLongInsuredPeriod?: boolean;
  /** 45 years of qualifying time: retirement before the standard age without deductions from a set age. */
  hasVeryLongInsuredPeriod?: boolean;
  /** No children: care insurance costs more (the surcharge in force on the day, see constants.ts). */
  childless?: boolean;
  lifeExpectancy?: number;
  /** Day the calculation is made; defaults to now. */
  asOf?: Date;
}

export interface PensionCalculationResult {
  totalEntgeltpunkte: number;
  entgeltpunkteFromFuture: number;
  zugangsfaktor: number;
  rentenartfaktor: number;
  aktuellerRentenwert: number;
  aktuellerRentenwertValidFrom: string;

  /** Gross monthly pension at today's pension value. */
  monthlyPension: number;
  annualPension: number;
  /** Monthly pension times months from retirement to life expectancy, at today's pension value (no later increases). */
  lifetimePension: number;

  regelaltersgrenze: { years: number; months: number };
  retirementAge: number;
  monthsEarlyOrLate: number;
  earlyRetirementReduction: number; // percent
  delayedRetirementIncrease: number; // percent
  pathway: "standard" | "late" | "long-insured" | "very-long-insured";

  entgeltpunkteByYear: EntgeltpunkteResult[];
  contributionYears: number;

  taxablePercentage: number | null;
  healthAndCareDeduction: number;
  /** Gross pension minus the estimated health and care contributions. Income tax is NOT included. */
  estimatedNetMonthlyBeforeTax: number;
  notes: string[];
}

export interface RetirementScenario {
  retirementAge: number;
  monthlyPension: number;
  annualPension: number;
  lifetimePension: number;
  zugangsfaktor: number;
  adjustmentPercent: number;
}

export interface OptimalRetirementAnalysis {
  optimalAge: number;
  monthlyBenefit: number;
  lifetimeBenefit: number;
  reasoning: string;
  scenarios: RetirementScenario[];
}

export interface BreakEvenAnalysis {
  earlyAge: number;
  lateAge: number;
  /** Age at which the total received with the later start has caught up. null when it never does. */
  breakEvenAge: number | null;
  breakEvenYears: number | null;
  earlyTotalAtBreakEven: number | null;
  lateTotalAtBreakEven: number | null;
}

export interface ValidationError {
  field: string;
  code: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}
