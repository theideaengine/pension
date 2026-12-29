import { describe, expect, it } from "vitest";
import {
  annualEntgeltpunkteToday,
  calculateBreakEven,
  calculateEntgeltpunkte,
  calculateGermanPension,
  calculateOptimalRetirement,
  calculateZugangsfaktor,
  healthAndCareDeductionRate,
  monthlyPensionFromFactors,
  regelaltersgrenze,
  RetirementAgeNotAllowedError,
} from "@/lib/calculators/german-pension";
import {
  latestFigureYear,
  AKTUELLER_RENTENWERT,
  BEITRAGSBEMESSUNGSGRENZE,
  DURCHSCHNITTSENTGELT,
  currentRentenwert,
  getDurchschnittsentgelt,
  regelaltersgrenzeMonths,
  taxableShare,
  veryLongInsuredAgeMonths,
} from "@/lib/calculators/constants";

const AS_OF = new Date("2026-12-19T12:00:00Z");

describe("official worked examples", () => {
  it("DRV formula example: 32.0 Entgeltpunkte x 0.95 x 42.52 = 1,292.61 euro", () => {
    expect(monthlyPensionFromFactors(32.0, 0.95, 1.0, 42.52)).toBeCloseTo(1292.608, 3);
  });

  it("Rentenanpassung 1 July 2026: 45 points x (42.52 - 40.79) = 77.85 euro more", () => {
    expect(45 * (42.52 - 40.79)).toBeCloseTo(77.85, 2);
  });

  it("DRV: 44,732 euro earned in 2023 is exactly one Entgeltpunkt", () => {
    expect(calculateEntgeltpunkte(44732, 2023).entgeltpunkte).toBe(1);
  });

  it("the pension value changes on 1 July", () => {
    expect(currentRentenwert(new Date("2026-06-30T00:00:00Z")).value).toBe(40.79);
    expect(currentRentenwert(new Date("2026-07-01T00:00:00Z")).value).toBe(42.52);
    expect(AKTUELLER_RENTENWERT.every((f) => f.status === "confirmed")).toBe(true);
  });
});

describe("Entgeltpunkte", () => {
  it("are capped by the contribution ceiling of that year, not by a fixed 2.0", () => {
    const r = calculateEntgeltpunkte(250000, 2026);
    expect(r.cappedAtCeiling).toBe(true);
    expect(r.entgeltpunkte).toBeCloseTo(101400 / 51944, 4); // 1.9521
    expect(calculateEntgeltpunkte(250000, 2025).entgeltpunkte).toBeCloseTo(96600 / 49147, 4);
  });

  it("refuse years without an official average (no silent extrapolation backwards)", () => {
    expect(() => calculateEntgeltpunkte(30000, 1999)).toThrow(RangeError);
  });

  it("every year 2002 to 2027 has both an average and a ceiling", () => {
    for (let y = 2002; y <= 2027; y++) {
      expect(DURCHSCHNITTSENTGELT[y].value).toBeGreaterThan(20000);
      expect(BEITRAGSBEMESSUNGSGRENZE[y].value).toBeGreaterThan(DURCHSCHNITTSENTGELT[y].value);
    }
  });

  it("flags years after the last known one as extrapolated", () => {
    expect(getDurchschnittsentgelt(2030).extrapolated).toBe(true);
    expect(getDurchschnittsentgelt(2026).extrapolated).toBe(false);
  });
});

describe("retirement age by year of birth (SGB VI section 235)", () => {
  it.each([
    [1946, 65, 0],
    [1947, 65, 1],
    [1955, 65, 9],
    [1958, 66, 0],
    [1959, 66, 2],
    [1960, 66, 4],
    [1963, 66, 10],
    [1964, 67, 0],
    [1990, 67, 0],
  ])("born %i: %i years %i months", (year, y, m) => {
    expect(regelaltersgrenze(year)).toEqual({ years: y, months: m });
  });

  it("very long insured (45 years) age, section 236b", () => {
    expect(veryLongInsuredAgeMonths(1953)).toBe(63 * 12 + 2);
    expect(veryLongInsuredAgeMonths(1958)).toBe(64 * 12);
    expect(veryLongInsuredAgeMonths(1963)).toBe(64 * 12 + 10);
    expect(veryLongInsuredAgeMonths(1964)).toBe(65 * 12);
  });
});

describe("Zugangsfaktor", () => {
  const born1978 = 1978;
  it("is 1.000 at the standard age", () => {
    expect(calculateZugangsfaktor(born1978, 67 * 12).zugangsfaktor).toBe(1);
  });
  it("loses 0.3 % per month early: 36 months = 0.892, 48 months = 0.856", () => {
    expect(calculateZugangsfaktor(born1978, 64 * 12, { longInsured: true }).zugangsfaktor).toBe(0.892);
    expect(calculateZugangsfaktor(born1978, 63 * 12, { longInsured: true }).zugangsfaktor).toBe(0.856);
  });
  it("gains 0.5 % per month late: 12 months = 1.060", () => {
    expect(calculateZugangsfaktor(born1978, 68 * 12).zugangsfaktor).toBe(1.06);
  });
  it("has no deduction for 45 insured years from the set age", () => {
    const r = calculateZugangsfaktor(1963, veryLongInsuredAgeMonths(1963), { veryLongInsured: true });
    expect(r.zugangsfaktor).toBe(1);
    expect(r.pathway).toBe("very-long-insured");
  });
  it("refuses an early age that no pension type allows", () => {
    expect(() => calculateZugangsfaktor(born1978, 65 * 12)).toThrow(RetirementAgeNotAllowedError);
    expect(() => calculateZugangsfaktor(born1978, 62 * 12, { longInsured: true })).toThrow(RetirementAgeNotAllowedError);
  });
});

describe("full calculation", () => {
  const birthDate = new Date("1978-06-01T00:00:00Z");

  it("pension = points x factor x pension value", () => {
    const r = calculateGermanPension({ birthDate, currentEntgeltpunkte: 24.3, plannedRetirementAge: 67, asOf: AS_OF });
    expect(r.monthlyPension).toBeCloseTo(24.3 * 42.52, 2);
    expect(r.zugangsfaktor).toBe(1);
  });

  it("future years add points at (earnings up to the ceiling) / average earnings", () => {
    const r = calculateGermanPension({ birthDate, currentEntgeltpunkte: 24.3, futureAnnualIncome: 51944, plannedRetirementAge: 67, asOf: AS_OF });
    // 1978-06-01: age 48y6m at 2026-12-19, so 18y6m left = 18.5 years at 1.0 point
    expect(r.entgeltpunkteFromFuture).toBeCloseTo(18.5, 1);
  });

  it("uses the figures of the calendar year it is asked for, and the latest ones after that", () => {
    expect(latestFigureYear(new Date("2026-12-31T12:00:00Z"))).toBe(2026);
    expect(latestFigureYear(new Date("2027-01-01T12:00:00Z"))).toBe(2027);
    expect(latestFigureYear(new Date("2040-06-01T12:00:00Z"))).toBe(2027); // no later figures in the table yet
    const in2026 = annualEntgeltpunkteToday(60000, new Date("2026-06-01T12:00:00Z"));
    const in2027 = annualEntgeltpunkteToday(60000, new Date("2027-06-01T12:00:00Z"));
    expect(in2026).toBeCloseTo(60000 / getDurchschnittsentgelt(2026).value, 6);
    expect(in2027).toBeCloseTo(60000 / getDurchschnittsentgelt(2027).value, 6);
    expect(in2027).toBeLessThan(in2026);
  });

  it("income above the ceiling adds no more than the ceiling", () => {
    const high = calculateGermanPension({ birthDate, futureAnnualIncome: 400000, plannedRetirementAge: 67, asOf: AS_OF });
    const ceiling = calculateGermanPension({ birthDate, futureAnnualIncome: 101400, plannedRetirementAge: 67, asOf: AS_OF });
    expect(high.totalEntgeltpunkte).toBe(ceiling.totalEntgeltpunkte);
  });

  it("past earnings add points year by year", () => {
    const r = calculateGermanPension({
      birthDate,
      earningsHistory: [
        { year: 2023, grossIncome: 44732 },
        { year: 2024, grossIncome: 47085 / 2 },
      ],
      plannedRetirementAge: 67,
      asOf: AS_OF,
    });
    expect(r.totalEntgeltpunkte).toBeCloseTo(1.5, 4);
    expect(r.contributionYears).toBe(2);
  });

  it("net figure takes off health and care contributions but not income tax", () => {
    const r = calculateGermanPension({ birthDate, currentEntgeltpunkte: 30, plannedRetirementAge: 67, asOf: AS_OF });
    expect(r.estimatedNetMonthlyBeforeTax).toBeCloseTo(r.monthlyPension - r.healthAndCareDeduction, 2);
    expect(r.healthAndCareDeduction / r.monthlyPension).toBeCloseTo((0.146 + 0.029) / 2 + 0.036, 4);
  });

  it("people without children pay 0.6 points more for care, except those born before 1940", () => {
    const rate = (born: string, childless?: boolean) => healthAndCareDeductionRate({ birthDate: new Date(`${born}T00:00:00Z`), childless }, AS_OF);
    expect(rate("1965-01-01", true) - rate("1965-01-01", false)).toBeCloseTo(0.006, 10);
    expect(rate("1965-01-01")).toBe(rate("1965-01-01", false));
    expect(rate("1939-12-31", true)).toBe(rate("1939-12-31", false));
    const base = { birthDate, currentEntgeltpunkte: 30, plannedRetirementAge: 67, asOf: AS_OF };
    const withChildren = calculateGermanPension(base);
    const without = calculateGermanPension({ ...base, childless: true });
    expect(without.monthlyPension).toBe(withChildren.monthlyPension);
    expect(without.healthAndCareDeduction - withChildren.healthAndCareDeduction).toBeCloseTo(withChildren.monthlyPension * 0.006, 1);
  });

  it("taxable share: 84 % for 2026 retirees, +0.5 points a year", () => {
    expect(taxableShare(2026)?.value).toBeCloseTo(0.84, 6);
    expect(taxableShare(2025)?.value).toBeCloseTo(0.835, 6);
    expect(taxableShare(2027)?.value).toBeCloseTo(0.845, 6);
    expect(taxableShare(2050)?.value).toBeCloseTo(0.96, 6);
    expect(taxableShare(2058)?.value).toBe(1);
    expect(taxableShare(2070)?.value).toBe(1);
    expect(taxableShare(2022)).toBeNull();
  });

  it("the standard age follows the birth year table", () => {
    expect(regelaltersgrenzeMonths(1978)).toBe(67 * 12);
  });
});

describe("analysis", () => {
  const birthDate = new Date("1963-03-10T00:00:00Z");
  const base = { birthDate, currentEntgeltpunkte: 40, hasLongInsuredPeriod: true, asOf: AS_OF, lifeExpectancy: 85 };

  it("lists only allowed ages and orders them", () => {
    const o = calculateOptimalRetirement(base);
    expect(o.scenarios[0].retirementAge).toBe(63);
    expect(o.scenarios.every((s, i, a) => i === 0 || s.retirementAge > a[i - 1].retirementAge)).toBe(true);
  });

  it("break-even age: totals are equal there", () => {
    const b = calculateBreakEven(base, 63, 66 + 10 / 12);
    expect(b.breakEvenAge).not.toBeNull();
    expect(b.earlyTotalAtBreakEven).toBeCloseTo(b.lateTotalAtBreakEven as number, -2);
  });
});


describe("optimal retirement age", () => {
  const base = { birthDate: new Date("1980-02-01T00:00:00Z"), currentEntgeltpunkte: 30, futureAnnualIncome: 0, lifeExpectancy: 85, asOf: new Date("2026-01-01T00:00:00Z") };

  it("lists the allowed ages and picks the one with the highest total", () => {
    const r = calculateOptimalRetirement(base);
    expect(r.scenarios.length).toBeGreaterThan(3);
    const best = Math.max(...r.scenarios.map((s) => s.lifetimePension));
    expect(r.lifetimeBenefit).toBe(best);
    expect(r.scenarios.find((s) => s.retirementAge === r.optimalAge)?.monthlyPension).toBe(r.monthlyBenefit);
  });

  it("a later start pays a higher monthly amount", () => {
    const r = calculateOptimalRetirement(base);
    const sorted = [...r.scenarios].sort((a, b) => a.retirementAge - b.retirementAge);
    expect(sorted[sorted.length - 1].monthlyPension).toBeGreaterThan(sorted[0].monthlyPension);
  });
});
