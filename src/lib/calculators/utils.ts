/** Small helpers shared by the calculators: dates, formatting, rounding, validation. */

import type { GermanPensionInputs, ValidationError, ValidationResult } from "./types";

export function calculateAge(birthDate: Date, referenceDate: Date = new Date()): number {
  let age = referenceDate.getUTCFullYear() - birthDate.getUTCFullYear();
  const monthDiff = referenceDate.getUTCMonth() - birthDate.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && referenceDate.getUTCDate() < birthDate.getUTCDate())) age--;
  return age;
}

/** Age in years with the months as a fraction (63.5 = 63 years 6 months). */
export function calculateAgeDecimal(birthDate: Date, referenceDate: Date = new Date()): number {
  let months =
    (referenceDate.getUTCFullYear() - birthDate.getUTCFullYear()) * 12 +
    (referenceDate.getUTCMonth() - birthDate.getUTCMonth());
  if (referenceDate.getUTCDate() < birthDate.getUTCDate()) months--;
  return months / 12;
}

export function formatEuro(amount: number, options?: { decimals?: number }): string {
  const decimals = options?.decimals ?? 2;
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
}

export function formatEntgeltpunkte(points: number): string {
  return points.toFixed(4).replace(".", ",");
}

/** `value` is a fraction (0.186 = 18.6 %). */
export function formatPercent(value: number, decimals: number = 1): string {
  return new Intl.NumberFormat("en-GB", {
    style: "percent",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function validateGermanPensionInputs(inputs: GermanPensionInputs): ValidationResult {
  const errors: ValidationError[] = [];
  const currentYear = new Date().getUTCFullYear();

  if (!(inputs.birthDate instanceof Date) || isNaN(inputs.birthDate.getTime())) {
    errors.push({ field: "birthDate", code: "REQUIRED", message: "A valid date of birth is required" });
  } else {
    const birthYear = inputs.birthDate.getUTCFullYear();
    if (birthYear < 1930 || birthYear > currentYear - 16) {
      errors.push({ field: "birthDate", code: "OUT_OF_RANGE", message: "Birth year must be between 1930 and " + (currentYear - 16) });
    }
  }

  if (!inputs.earningsHistory?.length && inputs.currentEntgeltpunkte === undefined && !inputs.futureAnnualIncome) {
    errors.push({
      field: "currentEntgeltpunkte",
      code: "REQUIRED",
      message: "Enter the Entgeltpunkte from your Renteninformation, your past earnings, or your expected earnings",
    });
  }

  for (const e of inputs.earningsHistory ?? []) {
    if (!(e.grossIncome >= 0)) {
      errors.push({ field: `earningsHistory[${e.year}]`, code: "INVALID_VALUE", message: `Invalid earnings for ${e.year}` });
    }
    if (e.year < 2002 || e.year > currentYear + 1) {
      errors.push({ field: `earningsHistory[${e.year}]`, code: "OUT_OF_RANGE", message: `Earnings years run from 2002 to ${currentYear + 1}` });
    }
  }

  if (inputs.plannedRetirementAge !== undefined && (inputs.plannedRetirementAge < 60 || inputs.plannedRetirementAge > 75)) {
    errors.push({ field: "plannedRetirementAge", code: "OUT_OF_RANGE", message: "Retirement age must be between 60 and 75" });
  }

  if (inputs.currentEntgeltpunkte !== undefined && (!(inputs.currentEntgeltpunkte >= 0) || inputs.currentEntgeltpunkte > 150)) {
    errors.push({ field: "currentEntgeltpunkte", code: "OUT_OF_RANGE", message: "Entgeltpunkte must be between 0 and 150" });
  }

  if (inputs.futureAnnualIncome !== undefined && !(inputs.futureAnnualIncome >= 0)) {
    errors.push({ field: "futureAnnualIncome", code: "INVALID_VALUE", message: "Expected earnings cannot be negative" });
  }

  return { valid: errors.length === 0, errors };
}
