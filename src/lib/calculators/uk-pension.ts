/**
 * UK new State Pension (for people who reach State Pension age on or after 6 April 2016).
 *
 * Amount = full weekly rate x qualifying years / 35, when there are at least 10 qualifying years.
 * Rates and rules: see constants.ts (each figure has its gov.uk source). The calculation is an estimate;
 * the State Pension forecast on gov.uk is the authority for your own record. Not modelled: contracted-out
 * deductions, protected payments, overseas rules, Pension Credit.
 *
 * Money convention: results are in pounds at the current tax year's rates ("today's money").
 */

import {
  DEFAULT_PLANNING_AGE,
  UK_CLASS_3_WEEKLY,
  UK_DEFERRAL_RATE_PER_9_WEEKS,
  UK_NEW_STATE_PENSION_WEEKLY,
  UK_QUALIFYING_YEARS,
} from "./constants";
import { roundTo } from "./utils";

export interface StatePensionAge {
  years: number;
  months: number;
  /** ISO date the State Pension can start. */
  date: string;
  /** True when the age is set by law only for people born earlier; for later cohorts it is the scheduled age and may change. */
  scheduledOnly: boolean;
}

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

/**
 * State Pension age from the date of birth (Pensions Acts 1995, 2007, 2014; timetable on gov.uk).
 *  - born 6 Oct 1954 to 5 Apr 1960: 66
 *  - born 6 Apr 1960 to 5 Mar 1961: 66 and 1 to 11 months, counted from the birthday. When the month is too
 *    short its last day counts (gov.uk: born 31 July 1960, 66 years and 4 months on 30 November 2026)
 *  - born 6 Mar 1961 to 5 Apr 1977: 67
 *  - born 6 Apr 1977 to 5 Apr 1978: a fixed date, the 6th of a month, one for each month of birth
 *  - born from 6 Apr 1978: 68 (scheduled; the government has not legislated it beyond what is on gov.uk)
 * Born before 6 Oct 1954 is not supported: other rules apply and most of those people are retired.
 */
export function getStatePensionAge(birthDate: Date): StatePensionAge {
  const y = birthDate.getUTCFullYear();
  const m = birthDate.getUTCMonth();
  const d = birthDate.getUTCDate();
  const b = utc(y, m, d).getTime();

  if (b < utc(1954, 9, 6).getTime()) {
    throw new RangeError("Born before 6 October 1954: the State Pension age is below 66 and other rules apply. Use your gov.uk forecast.");
  }

  let date: Date;
  let scheduledOnly = false;
  /** Months above the whole years inside a phase-in band (gov.uk states the age this way); null = from the birthday. */
  let nominal: { years: number; months: number } | null = null;

  if (b < utc(1960, 3, 6).getTime()) {
    date = utc(y + 66, m, d);
  } else if (b < utc(1961, 2, 6).getTime()) {
    const k0 = (y - 1960) * 12 + (m - 3) - (d < 6 ? 1 : 0);
    const k = k0 + 1;
    const lastDay = utc(y, m + 66 * 12 + k + 1, 0).getUTCDate();
    date = utc(y, m + 66 * 12 + k, Math.min(d, lastDay));
    nominal = { years: 66, months: k };
  } else if (b < utc(1977, 3, 6).getTime()) {
    date = utc(y + 67, m, d);
  } else if (b < utc(1978, 3, 6).getTime()) {
    const k0 = (y - 1977) * 12 + (m - 3) - (d < 6 ? 1 : 0);
    const k = k0 + 1;
    date = utc(1977, 3 + k0 + 67 * 12 + k, 6);
    nominal = k === 12 ? { years: 68, months: 0 } : { years: 67, months: k };
    scheduledOnly = true;
  } else {
    date = utc(y + 68, m, d);
    scheduledOnly = true;
  }

  let months = (date.getUTCFullYear() - y) * 12 + (date.getUTCMonth() - m);
  if (date.getUTCDate() < d) months--;
  return {
    years: nominal ? nominal.years : Math.floor(months / 12),
    months: nominal ? nominal.months : months % 12,
    date: date.toISOString().slice(0, 10),
    scheduledOnly,
  };
}

export interface UKPensionInputs {
  birthDate: Date;
  qualifyingYears: number;
  /** Weeks you choose not to claim after State Pension age. 0 = claim at once. */
  deferralWeeks?: number;
  /** Pounds to euro; only needed to show euro figures. No rate is built in. */
  gbpToEur?: number;
  lifeExpectancy?: number;
  asOf?: Date;
}

export interface UKPensionResult {
  weeklyPension: number;
  monthlyPension: number;
  annualPension: number;
  weeklyPensionEUR: number | null;
  monthlyPensionEUR: number | null;
  annualPensionEUR: number | null;

  statePensionAge: StatePensionAge;
  yearsToSPA: number;

  qualifyingYears: number;
  yearsNeededForFull: number;
  gapToFull: number;
  percentOfFull: number;
  eligible: boolean;

  deferral: { weeks: number; increasePercent: number; weeklyAfterDeferral: number };

  fullWeeklyRate: number;
  fullAnnualRate: number;
  ratesValidFrom: string;
  /** Total from State Pension age to life expectancy at today's rates. */
  lifetimeEstimate: number;
  notes: string[];
}

export function deferralIncreasePercent(weeks: number): number {
  if (!(weeks >= 9)) return 0;
  return roundTo((weeks / 9) * UK_DEFERRAL_RATE_PER_9_WEEKS.value * 100, 2);
}

export function newStatePensionWeekly(qualifyingYears: number): number {
  const q = UK_QUALIFYING_YEARS.value;
  const years = Math.min(Math.max(0, qualifyingYears), q.full);
  if (years < q.minimum) return 0;
  return (UK_NEW_STATE_PENSION_WEEKLY.value * years) / q.full;
}

export function calculateUKPension(inputs: UKPensionInputs): UKPensionResult {
  const asOf = inputs.asOf ?? new Date();
  const q = UK_QUALIFYING_YEARS.value;
  const years = Math.min(Math.max(0, inputs.qualifyingYears), q.full);
  const spa = getStatePensionAge(inputs.birthDate);

  const base = newStatePensionWeekly(inputs.qualifyingYears);
  const deferralWeeks = Math.max(0, inputs.deferralWeeks ?? 0);
  const increase = deferralIncreasePercent(deferralWeeks);
  const weekly = base * (1 + increase / 100);
  const monthly = (weekly * 52) / 12;
  const annual = weekly * 52;

  const spaDate = new Date(spa.date + "T00:00:00Z");
  const yearsToSPA = Math.max(0, (spaDate.getTime() - asOf.getTime()) / (365.25 * 24 * 3600 * 1000));
  const lifeExpectancy = inputs.lifeExpectancy ?? DEFAULT_PLANNING_AGE;
  const ageAtStart = spa.years + spa.months / 12 + deferralWeeks / 52;
  const lifetime = annual * Math.max(0, lifeExpectancy - ageAtStart);

  const rate = inputs.gbpToEur;
  const eur = (v: number) => (rate && rate > 0 ? roundTo(v * rate, 2) : null);

  const notes: string[] = [];
  if (years < q.minimum) notes.push(`Fewer than ${q.minimum} qualifying years: no new State Pension is paid on this record.`);
  if (spa.scheduledOnly) notes.push("This State Pension age is the scheduled one; the government reviews it and it may change.");
  if (UK_NEW_STATE_PENSION_WEEKLY.status !== "confirmed") notes.push("The weekly rate is not confirmed.");

  return {
    weeklyPension: roundTo(weekly, 2),
    monthlyPension: roundTo(monthly, 2),
    annualPension: roundTo(annual, 2),
    weeklyPensionEUR: eur(weekly),
    monthlyPensionEUR: eur(monthly),
    annualPensionEUR: eur(annual),
    statePensionAge: spa,
    yearsToSPA: roundTo(yearsToSPA, 1),
    qualifyingYears: years,
    yearsNeededForFull: q.full,
    gapToFull: Math.max(0, q.full - years),
    percentOfFull: roundTo((years / q.full) * 100, 1),
    eligible: years >= q.minimum,
    deferral: { weeks: deferralWeeks, increasePercent: increase, weeklyAfterDeferral: roundTo(weekly, 2) },
    fullWeeklyRate: UK_NEW_STATE_PENSION_WEEKLY.value,
    fullAnnualRate: roundTo(UK_NEW_STATE_PENSION_WEEKLY.value * 52, 2),
    ratesValidFrom: UK_NEW_STATE_PENSION_WEEKLY.validFrom,
    lifetimeEstimate: roundTo(lifetime, 2),
    notes,
  };
}

export interface VoluntaryNIAnalysis {
  yearsToFill: number;
  costPerYear: number;
  totalCost: number;
  additionalWeeklyPension: number;
  additionalAnnualPension: number;
  /** Years of drawing the extra pension needed to get the cost back (no discounting, no uprating). */
  breakEvenYears: number | null;
  note: string;
}

/** What buying `yearsToFill` voluntary Class 3 years costs and adds, at this year's rates. */
export function calculateVoluntaryNI(currentQualifyingYears: number, yearsToFill: number): VoluntaryNIAnalysis {
  const q = UK_QUALIFYING_YEARS.value;
  const room = Math.max(0, q.full - currentQualifyingYears);
  const fill = Math.max(0, Math.min(yearsToFill, room));
  const costPerYear = roundTo(UK_CLASS_3_WEEKLY.value * 52, 2);
  const totalCost = roundTo(costPerYear * fill, 2);
  // A year only adds pension while the total stays under 35, and none of it counts below 10 years in total.
  const before = newStatePensionWeekly(currentQualifyingYears);
  const after = newStatePensionWeekly(currentQualifyingYears + fill);
  const weekly = after - before;
  const annual = weekly * 52;
  return {
    yearsToFill: fill,
    costPerYear,
    totalCost,
    additionalWeeklyPension: roundTo(weekly, 2),
    additionalAnnualPension: roundTo(annual, 2),
    breakEvenYears: annual > 0 ? roundTo(totalCost / annual, 1) : null,
    note: "Whether a year can be bought, and for which tax years, depends on your record: check on gov.uk before paying.",
  };
}

/** Quick figure without dates. */
export function quickEstimate(
  qualifyingYears: number,
  birthDate: Date,
): { weekly: number; monthly: number; annual: number; spaYears: number; spaMonths: number } {
  const weekly = newStatePensionWeekly(qualifyingYears);
  const spa = getStatePensionAge(birthDate);
  return {
    weekly: roundTo(weekly, 2),
    monthly: roundTo((weekly * 52) / 12, 2),
    annual: roundTo(weekly * 52, 2),
    spaYears: spa.years,
    spaMonths: spa.months,
  };
}
