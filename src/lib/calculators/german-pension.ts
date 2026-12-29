/**
 * German statutory pension (gesetzliche Rentenversicherung), old-age pension only.
 *
 * Monthly pension = Entgeltpunkte x Zugangsfaktor x Rentenartfaktor x aktueller Rentenwert
 * (https://www.deutsche-rentenversicherung.de/DRV/DE/Rente/Allgemeine-Informationen/Wie-wird-meine-Rente-berechnet/wie-wird-meine-rente-berechnet_node.html)
 *
 * Money convention: results are at TODAY'S pension value and today's average earnings. Pension value and
 * wages are assumed to grow together, so no inflation or wage growth enters the formula. The gap
 * analysis treats this pension as keeping its purchasing power.
 *
 * Not modelled (and said so on screen): Grundrente, disability and survivors' pensions, Mutterrente,
 * credits for child-raising or study, years in the former East before 2025, income tax.
 */

import type {
  BreakEvenAnalysis,
  EarningsYear,
  EntgeltpunkteResult,
  GermanPensionInputs,
  OptimalRetirementAnalysis,
  PensionCalculationResult,
  RetirementScenario,
} from "./types";
import {
  DEFAULT_PLANNING_AGE,
  EARLIEST_AGE_LONG_INSURED,
  childlessSurcharge,
  KRANKENVERSICHERUNG_RENTNER,
  latestFigureYear,
  PFLEGEVERSICHERUNG_RENTNER,
  RENTENARTFAKTOR_ALTERSRENTE,
  ZUGANGSFAKTOR,
  currentRentenwert,
  getBeitragsbemessungsgrenze,
  getDurchschnittsentgelt,
  regelaltersgrenzeMonths,
  taxableShare,
  veryLongInsuredAgeMonths,
} from "./constants";
import { roundTo } from "./utils";

export class RetirementAgeNotAllowedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RetirementAgeNotAllowedError";
  }
}

export function regelaltersgrenze(birthYear: number): { years: number; months: number } {
  const m = regelaltersgrenzeMonths(birthYear);
  return { years: Math.floor(m / 12), months: m % 12 };
}

export function regelaltersgrenzeDecimal(birthYear: number): number {
  return regelaltersgrenzeMonths(birthYear) / 12;
}

/** Entgeltpunkte of one year: min(earnings, ceiling) / average earnings, rounded to 4 places like the DRV does. */
export function calculateEntgeltpunkte(grossIncome: number, year: number): EntgeltpunkteResult {
  const avg = getDurchschnittsentgelt(year).value;
  const ceiling = getBeitragsbemessungsgrenze(year).value;
  const counted = Math.min(Math.max(0, grossIncome), ceiling);
  return {
    year,
    grossIncome,
    durchschnittsentgelt: avg,
    beitragsbemessungsgrenze: ceiling,
    entgeltpunkte: roundTo(counted / avg, 4),
    cappedAtCeiling: grossIncome > ceiling,
  };
}

export function calculateTotalEntgeltpunkte(earningsHistory: EarningsYear[]): {
  total: number;
  byYear: EntgeltpunkteResult[];
} {
  const byYear = earningsHistory.map((e) => calculateEntgeltpunkte(e.grossIncome, e.year));
  return { total: roundTo(byYear.reduce((s, r) => s + r.entgeltpunkte, 0), 4), byYear };
}

export interface ZugangsfaktorResult {
  zugangsfaktor: number;
  monthsEarlyOrLate: number;
  adjustmentPercent: number;
  pathway: PensionCalculationResult["pathway"];
}

/**
 * Zugangsfaktor (SGB VI section 77) for a retirement at `retirementMonths` of age.
 * Throws RetirementAgeNotAllowedError when no pension type allows that age.
 */
export function calculateZugangsfaktor(
  birthYear: number,
  retirementMonths: number,
  opts: { longInsured?: boolean; veryLongInsured?: boolean } = {},
): ZugangsfaktorResult {
  const rag = regelaltersgrenzeMonths(birthYear);
  const diff = retirementMonths - rag;
  const rates = ZUGANGSFAKTOR.value;

  if (diff >= 0) {
    return {
      zugangsfaktor: roundTo(1 + diff * rates.perMonthLate, 4),
      monthsEarlyOrLate: diff,
      adjustmentPercent: roundTo(diff * rates.perMonthLate * 100, 2),
      pathway: diff === 0 ? "standard" : "late",
    };
  }

  if (opts.veryLongInsured && retirementMonths >= veryLongInsuredAgeMonths(birthYear)) {
    return { zugangsfaktor: 1, monthsEarlyOrLate: diff, adjustmentPercent: 0, pathway: "very-long-insured" };
  }

  const earliest = EARLIEST_AGE_LONG_INSURED.value * 12;
  if (opts.longInsured && retirementMonths >= earliest) {
    const early = -diff;
    return {
      zugangsfaktor: roundTo(1 - early * rates.perMonthEarly, 4),
      monthsEarlyOrLate: diff,
      adjustmentPercent: roundTo(-early * rates.perMonthEarly * 100, 2),
      pathway: "long-insured",
    };
  }

  throw new RetirementAgeNotAllowedError(
    `Retirement before the standard age (${formatAge(rag)}) needs 35 years of qualifying time (earliest age 63, with deductions) or 45 years (no deductions from ${formatAge(veryLongInsuredAgeMonths(birthYear))}). Tick the box that applies to you, or choose a later age.`,
  );
}

function formatAge(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  return m === 0 ? `${y}` : `${y} years ${m} months`;
}

/** The core formula. */
export function monthlyPensionFromFactors(
  entgeltpunkte: number,
  zugangsfaktor: number,
  rentenartfaktor: number,
  aktuellerRentenwert: number,
): number {
  return entgeltpunkte * zugangsfaktor * rentenartfaktor * aktuellerRentenwert;
}

/** Entgeltpunkte a year of contributions adds when earnings stay at `annualIncome` (today's money). */
export function annualEntgeltpunkteToday(annualIncome: number, today: Date = new Date()): number {
  const year = latestFigureYear(today);
  const avg = getDurchschnittsentgelt(year).value;
  const ceiling = getBeitragsbemessungsgrenze(year).value;
  return Math.min(Math.max(0, annualIncome), ceiling) / avg;
}

/** Estimated health and care contributions a pensioner pays on the gross pension (income tax excluded). */
export function healthAndCareDeductionRate(person: { childless?: boolean; birthDate: Date }, on: Date = new Date()): number {
  const kv = KRANKENVERSICHERUNG_RENTNER.value;
  const pv = PFLEGEVERSICHERUNG_RENTNER.value;
  const surcharge = person.childless && person.birthDate.getUTCFullYear() >= pv.surchargeFromBirthYear;
  return (kv.general + kv.averageAdditional) / 2 + pv.rate + (surcharge ? childlessSurcharge(on) : 0);
}

function wholeMonthsBetween(from: Date, to: Date): number {
  return (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth());
}

export function calculateGermanPension(inputs: GermanPensionInputs): PensionCalculationResult {
  const asOf = inputs.asOf ?? new Date();
  const birthYear = inputs.birthDate.getUTCFullYear();
  const rag = regelaltersgrenzeMonths(birthYear);
  const retirementMonths = Math.round((inputs.plannedRetirementAge ?? rag / 12) * 12);
  const lifeExpectancy = inputs.lifeExpectancy ?? DEFAULT_PLANNING_AGE;

  const zf = calculateZugangsfaktor(birthYear, retirementMonths, {
    longInsured: inputs.hasLongInsuredPeriod,
    veryLongInsured: inputs.hasVeryLongInsuredPeriod,
  });

  let pastEP = 0;
  let byYear: EntgeltpunkteResult[] = [];
  if (inputs.currentEntgeltpunkte !== undefined) {
    pastEP = inputs.currentEntgeltpunkte;
  } else if (inputs.earningsHistory?.length) {
    const r = calculateTotalEntgeltpunkte(inputs.earningsHistory);
    pastEP = r.total;
    byYear = r.byYear;
  }

  const ageMonthsNow = wholeMonthsBetween(inputs.birthDate, asOf);
  const monthsOfFutureContributions = Math.max(0, retirementMonths - ageMonthsNow);
  const futureEP = inputs.futureAnnualIncome
    ? (annualEntgeltpunkteToday(inputs.futureAnnualIncome, asOf) * monthsOfFutureContributions) / 12
    : 0;

  const totalEP = roundTo(pastEP + futureEP, 4);
  const rw = currentRentenwert(asOf);
  const artf = RENTENARTFAKTOR_ALTERSRENTE.value;

  const monthly = monthlyPensionFromFactors(totalEP, zf.zugangsfaktor, artf, rw.value);
  const retirementYears = Math.max(0, lifeExpectancy * 12 - retirementMonths) / 12;

  // The pension starts the month after the age is reached. Born on the 1st, the age is reached the month before.
  const startsAfter = inputs.birthDate.getUTCDate() === 1 ? 0 : 1;
  const retirementYear = new Date(
    Date.UTC(birthYear, inputs.birthDate.getUTCMonth() + retirementMonths + startsAfter, 1),
  ).getUTCFullYear();
  const share = taxableShare(retirementYear);
  const deduction = monthly * healthAndCareDeductionRate(inputs, asOf);

  const notes: string[] = [];
  if (share === null) {
    notes.push("The taxable share is only shown for pensions that start in 2023 or later.");
  }
  if (futureEP > 0 && inputs.currentEntgeltpunkte === undefined && !inputs.earningsHistory?.length) {
    notes.push("No past Entgeltpunkte entered: only the expected future years are counted.");
  }

  return {
    totalEntgeltpunkte: totalEP,
    entgeltpunkteFromFuture: roundTo(futureEP, 4),
    zugangsfaktor: zf.zugangsfaktor,
    rentenartfaktor: artf,
    aktuellerRentenwert: rw.value,
    aktuellerRentenwertValidFrom: rw.validFrom,
    monthlyPension: roundTo(monthly, 2),
    annualPension: roundTo(monthly * 12, 2),
    lifetimePension: roundTo(monthly * 12 * retirementYears, 2),
    regelaltersgrenze: regelaltersgrenze(birthYear),
    retirementAge: retirementMonths / 12,
    monthsEarlyOrLate: zf.monthsEarlyOrLate,
    earlyRetirementReduction: zf.adjustmentPercent < 0 ? -zf.adjustmentPercent : 0,
    delayedRetirementIncrease: zf.adjustmentPercent > 0 ? zf.adjustmentPercent : 0,
    pathway: zf.pathway,
    entgeltpunkteByYear: byYear,
    contributionYears: byYear.length,
    taxablePercentage: share ? share.value : null,
    healthAndCareDeduction: roundTo(deduction, 2),
    estimatedNetMonthlyBeforeTax: roundTo(monthly - deduction, 2),
    notes,
  };
}

/** Ages (in months) a person may retire at, from the earliest allowed to `maxAge`, in half-year steps. */
function allowedAges(inputs: GermanPensionInputs, maxAge: number): number[] {
  const birthYear = inputs.birthDate.getUTCFullYear();
  const rag = regelaltersgrenzeMonths(birthYear);
  let earliest = rag;
  if (inputs.hasLongInsuredPeriod) earliest = Math.min(earliest, EARLIEST_AGE_LONG_INSURED.value * 12);
  if (inputs.hasVeryLongInsuredPeriod) earliest = Math.min(earliest, veryLongInsuredAgeMonths(birthYear));
  const ages: number[] = [];
  for (let m = earliest; m <= maxAge * 12; m += 6) ages.push(m);
  if (!ages.includes(rag)) ages.push(rag);
  return ages.sort((a, b) => a - b);
}

export function calculateOptimalRetirement(inputs: GermanPensionInputs): OptimalRetirementAnalysis {
  const birthYear = inputs.birthDate.getUTCFullYear();
  const rag = regelaltersgrenzeMonths(birthYear);
  const lifeExpectancy = inputs.lifeExpectancy ?? DEFAULT_PLANNING_AGE;

  const scenarios: RetirementScenario[] = [];
  for (const months of allowedAges(inputs, Math.min(70, lifeExpectancy - 1))) {
    let r: PensionCalculationResult;
    try {
      r = calculateGermanPension({ ...inputs, plannedRetirementAge: months / 12 });
    } catch (e) {
      if (e instanceof RetirementAgeNotAllowedError) continue;
      throw e;
    }
    scenarios.push({
      retirementAge: months / 12,
      monthlyPension: r.monthlyPension,
      annualPension: r.annualPension,
      lifetimePension: r.lifetimePension,
      zugangsfaktor: r.zugangsfaktor,
      adjustmentPercent: r.delayedRetirementIncrease - r.earlyRetirementReduction,
    });
  }
  if (scenarios.length === 0) throw new RetirementAgeNotAllowedError("No allowed retirement age found for these inputs.");

  const optimal = scenarios.reduce((best, cur) => (cur.lifetimePension > best.lifetimePension ? cur : best));
  const ragYears = rag / 12;
  let reasoning: string;
  if (optimal.retirementAge < ragYears) {
    reasoning = `Retiring at ${optimal.retirementAge} gives the highest total until age ${lifeExpectancy}, even with the deduction of ${Math.abs(optimal.adjustmentPercent)} %. Counted at today's pension value, without discounting.`;
  } else if (optimal.retirementAge > ragYears) {
    reasoning = `Retiring at ${optimal.retirementAge} gives the highest total until age ${lifeExpectancy}, with a supplement of ${optimal.adjustmentPercent} %. Counted at today's pension value, without discounting.`;
  } else {
    reasoning = `Retiring at the standard age of ${ragYears} gives the highest total until age ${lifeExpectancy}. Counted at today's pension value, without discounting.`;
  }

  return {
    optimalAge: optimal.retirementAge,
    monthlyBenefit: optimal.monthlyPension,
    lifetimeBenefit: optimal.lifetimePension,
    reasoning,
    scenarios,
  };
}

/** Age at which the total received from `lateAge` overtakes the total received from `earlyAge`. */
export function calculateBreakEven(
  inputs: GermanPensionInputs,
  earlyAge: number,
  lateAge: number,
): BreakEvenAnalysis {
  const early = calculateGermanPension({ ...inputs, plannedRetirementAge: earlyAge });
  const late = calculateGermanPension({ ...inputs, plannedRetirementAge: lateAge });
  const mE = early.monthlyPension;
  const mL = late.monthlyPension;
  if (!(lateAge > earlyAge) || mL <= mE) {
    return { earlyAge, lateAge, breakEvenAge: null, breakEvenYears: null, earlyTotalAtBreakEven: null, lateTotalAtBreakEven: null };
  }
  // mE * (T - earlyAge) = mL * (T - lateAge)  =>  T = (mL * lateAge - mE * earlyAge) / (mL - mE)
  const t = (mL * lateAge - mE * earlyAge) / (mL - mE);
  return {
    earlyAge,
    lateAge,
    breakEvenAge: roundTo(t, 1),
    breakEvenYears: roundTo(t - lateAge, 1),
    earlyTotalAtBreakEven: Math.round(mE * 12 * (t - earlyAge)),
    lateTotalAtBreakEven: Math.round(mL * 12 * (t - lateAge)),
  };
}

/** Quick figure from the Entgeltpunkte on the Renteninformation. */
export function quickEstimate(
  entgeltpunkte: number,
  birthYear: number,
  retirementAge?: number,
  opts: { longInsured?: boolean; veryLongInsured?: boolean; asOf?: Date } = {},
): { monthly: number; annual: number; zugangsfaktor: number } {
  const months = Math.round((retirementAge ?? regelaltersgrenzeDecimal(birthYear)) * 12);
  const zf = calculateZugangsfaktor(birthYear, months, opts);
  const rw = currentRentenwert(opts.asOf ?? new Date()).value;
  const monthly = monthlyPensionFromFactors(entgeltpunkte, zf.zugangsfaktor, RENTENARTFAKTOR_ALTERSRENTE.value, rw);
  return { monthly: roundTo(monthly, 2), annual: roundTo(monthly * 12, 2), zugangsfaktor: zf.zugangsfaktor };
}

/** Entgeltpunkte needed for a target monthly pension. */
export function requiredEntgeltpunkte(
  targetMonthlyPension: number,
  birthYear: number,
  retirementAge?: number,
  opts: { longInsured?: boolean; veryLongInsured?: boolean; asOf?: Date } = {},
): number {
  const months = Math.round((retirementAge ?? regelaltersgrenzeDecimal(birthYear)) * 12);
  const zf = calculateZugangsfaktor(birthYear, months, opts);
  const rw = currentRentenwert(opts.asOf ?? new Date()).value;
  return roundTo(targetMonthlyPension / (zf.zugangsfaktor * RENTENARTFAKTOR_ALTERSRENTE.value * rw), 2);
}
