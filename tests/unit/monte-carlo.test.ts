import { describe, expect, it } from "vitest";
import { createRandom, logNormalParams, runMonteCarlo, type SimulationParams } from "@/lib/calculators/monte-carlo";

const params = (over: Partial<SimulationParams> = {}): SimulationParams => ({
  currentPortfolio: 100000,
  monthlyContribution: 500,
  annualExpenses: 24000,
  inflationRate: 2,
  expectedReturn: 5,
  returnVolatility: 14,
  yearsToRetirement: 20,
  yearsInRetirement: 25,
  statePensionAmount: 1000,
  statePensionStartYear: 20,
  ...over,
});

describe("random numbers", () => {
  it("are repeatable for one seed and differ between seeds", () => {
    const a = createRandom(7);
    const b = createRandom(7);
    const c = createRandom(8);
    const xs = [a(), a(), a()];
    expect(xs).toEqual([b(), b(), b()]);
    expect(xs).not.toEqual([c(), c(), c()]);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
  });
});

describe("log-normal returns", () => {
  it("have the requested average and spread", () => {
    const { m, s } = logNormalParams(0.05, 0.14);
    const rnd = createRandom(3);
    const n = 200000;
    let sum = 0;
    let sum2 = 0;
    for (let i = 0; i < n; i++) {
      const z = Math.sqrt(-2 * Math.log(Math.max(rnd(), 1e-12))) * Math.cos(2 * Math.PI * rnd());
      const r = Math.exp(m + s * z) - 1;
      sum += r;
      sum2 += r * r;
    }
    const mean = sum / n;
    const sd = Math.sqrt(sum2 / n - mean * mean);
    expect(mean).toBeCloseTo(0.05, 2);
    expect(sd).toBeCloseTo(0.14, 2);
  });
});

describe("simulation", () => {
  it("same seed, same result", () => {
    const a = runMonteCarlo(params(), 2000, 42);
    const b = runMonteCarlo(params(), 2000, 42);
    expect(a).toEqual(b);
  });

  it("different seed, different result", () => {
    expect(runMonteCarlo(params(), 2000, 1).mean).not.toBe(runMonteCarlo(params(), 2000, 2).mean);
  });

  it("without volatility it follows the real-return arithmetic exactly", () => {
    const r = runMonteCarlo(params({ returnVolatility: 0, statePensionAmount: 0, annualExpenses: 0, monthlyContribution: 0, yearsToRetirement: 10, yearsInRetirement: 5 }), 10, 1);
    const growth = 1.05 / 1.02;
    expect(r.percentiles.p50).toBeCloseTo(100000 * Math.pow(growth, 15), 4);
  });

  it("fees lower the outcome", () => {
    const no = runMonteCarlo(params({ feeRate: 0 }), 3000, 5);
    const yes = runMonteCarlo(params({ feeRate: 1 }), 3000, 5);
    expect(yes.percentiles.p50).toBeLessThan(no.percentiles.p50);
    expect(yes.successRate).toBeLessThanOrEqual(no.successRate);
  });

  it("higher spending never raises the success rate", () => {
    const low = runMonteCarlo(params({ annualExpenses: 20000 }), 3000, 5);
    const high = runMonteCarlo(params({ annualExpenses: 40000 }), 3000, 5);
    expect(high.successRate).toBeLessThanOrEqual(low.successRate);
  });

  it("a fixed pension is worth less than an indexed one", () => {
    const idx = runMonteCarlo(params({ statePensionIndexed: true }), 3000, 5);
    const fix = runMonteCarlo(params({ statePensionIndexed: false }), 3000, 5);
    expect(fix.successRate).toBeLessThanOrEqual(idx.successRate);
  });

  it("is in today's money: with return = inflation and no fees the portfolio only changes by what is saved and spent", () => {
    const r = runMonteCarlo(params({ expectedReturn: 2, returnVolatility: 0, statePensionAmount: 0, annualExpenses: 12000, yearsToRetirement: 10, yearsInRetirement: 5 }), 5, 1);
    // 100000 + 10 x 6000 saved - 5 x 12000 spent, no real growth
    expect(r.percentiles.p50).toBeCloseTo(100000 + 60000 - 60000, 3);
  });

  it("handles retirement today and a portfolio that cannot last", () => {
    const r = runMonteCarlo(params({ yearsToRetirement: 0, currentPortfolio: 1000, statePensionAmount: 0 }), 500, 1);
    expect(r.successRate).toBe(0);
    expect(r.percentiles.p50).toBe(0);
  });

  it("has one chart point per year, from today to the end of the plan", () => {
    const r = runMonteCarlo(params({ expectedReturn: 2, returnVolatility: 0, statePensionAmount: 0, annualExpenses: 12000, yearsToRetirement: 2, yearsInRetirement: 3 }), 5, 1);
    expect(r.yearlyProjections.map((p) => p.year)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(r.yearlyProjections.map((p) => Math.round(p.p50))).toEqual([100000, 106000, 112000, 100000, 88000, 76000]);
  });

  it("rejects an empty retirement", () => {
    expect(() => runMonteCarlo(params({ yearsInRetirement: 0 }), 10)).toThrow(RangeError);
  });
});

describe("withdrawal rate at retirement", () => {
  it("is the first year's need divided by the median pot, as a percent", () => {
    const r = runMonteCarlo(params({ statePensionAmount: 0, annualExpenses: 20000 }), 2000, 5);
    expect(r.medianAtRetirement).toBeGreaterThan(0);
    expect(r.withdrawalRateAtRetirement).toBeCloseTo((20000 / r.medianAtRetirement) * 100, 6);
  });

  it("is lower when a state pension is already paid in the first year of retirement", () => {
    const without = runMonteCarlo(params({ statePensionAmount: 0 }), 2000, 5);
    const withPension = runMonteCarlo(params({ statePensionAmount: 1000, statePensionStartYear: 20 }), 2000, 5);
    expect(withPension.withdrawalRateAtRetirement).toBeLessThan(without.withdrawalRateAtRetirement);
    // 24000 a year of costs, 12000 covered by the pension
    expect(withPension.withdrawalRateAtRetirement).toBeCloseTo((12000 / withPension.medianAtRetirement) * 100, 6);
  });

  it("ignores a pension that starts after the first retirement year", () => {
    const late = runMonteCarlo(params({ statePensionAmount: 1000, statePensionStartYear: 30 }), 2000, 5);
    expect(late.withdrawalRateAtRetirement).toBeCloseTo((24000 / late.medianAtRetirement) * 100, 6);
  });

  it("shrinks a fixed pension by inflation when it started before retirement", () => {
    const fixed = runMonteCarlo(params({ statePensionAmount: 1000, statePensionStartYear: 10, statePensionIndexed: false }), 2000, 5);
    const indexed = runMonteCarlo(params({ statePensionAmount: 1000, statePensionStartYear: 10, statePensionIndexed: true }), 2000, 5);
    expect(fixed.withdrawalRateAtRetirement).toBeGreaterThan(indexed.withdrawalRateAtRetirement);
  });

  it("is 0 when nothing is left at retirement", () => {
    const r = runMonteCarlo(params({ currentPortfolio: 0, monthlyContribution: 0, yearsToRetirement: 0, yearsInRetirement: 5, annualExpenses: 10000, statePensionAmount: 0 }), 200, 2);
    expect(r.withdrawalRateAtRetirement).toBe(0);
  });
});
