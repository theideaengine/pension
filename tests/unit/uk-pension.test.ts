import { describe, expect, it } from "vitest";
import { calculateUKPension, calculateVoluntaryNI, deferralIncreasePercent, getStatePensionAge, newStatePensionWeekly } from "@/lib/calculators/uk-pension";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("State Pension age (gov.uk timetable)", () => {
  it.each([
    ["1954-10-06", "2020-10-06", 66, 0],
    ["1960-04-05", "2026-04-05", 66, 0],
    ["1960-04-06", "2026-05-06", 66, 1],
    ["1960-05-05", "2026-06-05", 66, 1],
    ["1960-05-06", "2026-07-06", 66, 2],
    // the three examples gov.uk gives for months that are too short
    ["1960-07-31", "2026-11-30", 66, 4],
    ["1960-12-31", "2027-09-30", 66, 9],
    ["1961-01-31", "2027-11-30", 66, 10],
    ["1961-03-05", "2028-02-05", 66, 11],
    ["1961-03-06", "2028-03-06", 67, 0],
    ["1977-04-05", "2044-04-05", 67, 0],
    ["1977-04-06", "2044-05-06", 67, 1],
    ["1977-05-31", "2044-07-06", 67, 2],
    ["1978-04-05", "2046-03-06", 68, 0],
    ["1978-04-06", "2046-04-06", 68, 0],
    ["1990-01-01", "2058-01-01", 68, 0],
  ])("born %s: pension from %s (%i years %i months)", (born, from, y, m) => {
    const spa = getStatePensionAge(d(born));
    expect(spa.date).toBe(from);
    expect(spa.years).toBe(y);
    expect(spa.months).toBe(m);
  });

  it("refuses birth dates before 6 October 1954", () => {
    expect(() => getStatePensionAge(d("1950-01-01"))).toThrow(RangeError);
  });
});

describe("amount", () => {
  it("is zero below 10 qualifying years and proportional to 35 above", () => {
    expect(newStatePensionWeekly(9)).toBe(0);
    expect(newStatePensionWeekly(10)).toBeCloseTo((241.3 * 10) / 35, 6);
    expect(newStatePensionWeekly(35)).toBeCloseTo(241.3, 6);
    expect(newStatePensionWeekly(50)).toBeCloseTo(241.3, 6);
  });

  it("full rate for a year is 241.30 x 52 = 12,547.60 pounds", () => {
    const r = calculateUKPension({ birthDate: d("1980-01-01"), qualifyingYears: 35, asOf: d("2026-12-19") });
    expect(r.annualPension).toBeCloseTo(12547.6, 2);
  });

  it("deferral adds 1 % per 9 weeks (52 weeks = 5.78 %)", () => {
    expect(deferralIncreasePercent(8)).toBe(0);
    expect(deferralIncreasePercent(9)).toBe(1);
    expect(deferralIncreasePercent(52)).toBeCloseTo(5.78, 2);
  });

  it("euro amounts only appear when a rate is given", () => {
    const base = { birthDate: d("1980-01-01"), qualifyingYears: 35, asOf: d("2026-12-19") };
    expect(calculateUKPension(base).weeklyPensionEUR).toBeNull();
    expect(calculateUKPension({ ...base, gbpToEur: 1.2 }).weeklyPensionEUR).toBeCloseTo(289.56, 2);
  });
});

describe("voluntary years", () => {
  it("cannot buy beyond 35 and costs 18.40 x 52 a year", () => {
    const v = calculateVoluntaryNI(33, 5);
    expect(v.yearsToFill).toBe(2);
    expect(v.costPerYear).toBeCloseTo(956.8, 2);
    expect(v.additionalWeeklyPension).toBeCloseTo((241.3 * 2) / 35, 2);
  });
  it("first years under 10 add nothing on their own", () => {
    expect(calculateVoluntaryNI(5, 3).additionalWeeklyPension).toBe(0);
  });
});
