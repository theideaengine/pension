import { describe, expect, it } from "vitest";
import { calculateGapAnalysis, quickGapEstimate, realReturn, sourceMonthlyAt } from "@/lib/calculators/gap-analysis";
import type { GapAnalysisInputs, PensionSource } from "@/lib/calculators/gap-types";

const source = (over: Partial<PensionSource> = {}): PensionSource => ({
  name: "Pension",
  type: "german",
  monthlyAmount: 1000,
  currency: "EUR",
  startAge: 67,
  inflationAdjusted: true,
  certainty: 100,
  ...over,
});

const base = (over: Partial<GapAnalysisInputs> = {}): GapAnalysisInputs => ({
  currentAge: 47,
  retirementAge: 67,
  lifeExpectancy: 87,
  desiredMonthlyIncome: 2000,
  currency: "EUR",
  pensionSources: [source()],
  existingAssets: 0,
  monthlyContribution: 0,
  inflationRate: 0.02,
  investmentReturnRate: 0.05,
  annualFeeRate: 0,
  ...over,
});

describe("real return", () => {
  it("takes inflation and fees out", () => {
    expect(realReturn(0.05, 0, 0.02)).toBeCloseTo(1.05 / 1.02 - 1, 10);
    expect(realReturn(0.05, 0.005, 0.02)).toBeCloseTo(1.045 / 1.02 - 1, 10);
    expect(realReturn(0.02, 0, 0.02)).toBeCloseTo(0, 10);
  });
});

describe("indexed and fixed pensions", () => {
  it("an indexed pension keeps its value, a fixed one loses it after it starts", () => {
    const indexed = source({ inflationAdjusted: true });
    const fixed = source({ inflationAdjusted: false });
    expect(sourceMonthlyAt(indexed, 77, 0.02, "EUR", {})).toBe(1000);
    expect(sourceMonthlyAt(fixed, 67, 0.02, "EUR", {})).toBe(1000);
    expect(sourceMonthlyAt(fixed, 77, 0.02, "EUR", {})).toBeCloseTo(1000 / Math.pow(1.02, 10), 6);
  });
  it("is zero before it starts and after it ends", () => {
    expect(sourceMonthlyAt(source({ endAge: 80 }), 66, 0.02, "EUR", {})).toBe(0);
    expect(sourceMonthlyAt(source({ endAge: 80 }), 80, 0.02, "EUR", {})).toBe(0);
  });
  it("certainty scales the amount", () => {
    expect(sourceMonthlyAt(source({ certainty: 50 }), 70, 0.02, "EUR", {})).toBe(500);
  });
});

describe("gap in today's money", () => {
  it("is the wanted income minus the pension at retirement", () => {
    const r = calculateGapAnalysis(base());
    expect(r.summary.monthlyGap).toBe(1000);
    expect(r.summary.lifetimeGap).toBe(1000 * 12 * 20);
    expect(r.summary.coveragePercent).toBe(50);
  });

  it("the nominal total is larger than the real total by the inflation of the years in between", () => {
    const r = calculateGapAnalysis(base());
    expect(r.summary.lifetimeGapNominal).toBeGreaterThan(r.summary.lifetimeGap);
    const expected = Array.from({ length: 20 }, (_, k) => 12000 * Math.pow(1.02, 20 + k)).reduce((a, b) => a + b, 0);
    expect(r.summary.lifetimeGapNominal).toBeCloseTo(expected, 0);
  });

  it("a fixed pension widens the gap over time, an indexed one does not", () => {
    const fixed = calculateGapAnalysis(base({ pensionSources: [source({ inflationAdjusted: false })] }));
    const indexed = calculateGapAnalysis(base());
    expect(fixed.summary.lifetimeGap).toBeGreaterThan(indexed.summary.lifetimeGap);
  });

  it("no gap means surplus", () => {
    const r = calculateGapAnalysis(base({ desiredMonthlyIncome: 900 }));
    expect(r.summary.status).toBe("SURPLUS");
    expect(r.summary.monthlyGap).toBe(0);
  });
});

describe("savings requirement", () => {
  it("required capital is the discounted sum of the yearly gaps", () => {
    const rr = realReturn(0.05, 0, 0.02);
    const r = calculateGapAnalysis(base());
    let expected = 0;
    for (let k = 0; k < 20; k++) expected += 12000 / Math.pow(1 + rr, k);
    expect(r.savingsRequirement.requiredLumpSum).toBeCloseTo(expected, 0);
  });

  it("saving the suggested extra amount closes the shortfall (round trip)", () => {
    const first = calculateGapAnalysis(base());
    const extra = first.savingsRequirement.savingsGap;
    expect(extra).toBeGreaterThan(0);
    const second = calculateGapAnalysis(base({ monthlyContribution: extra }));
    expect(second.summary.uncoveredLifetimeGap).toBeLessThan(1);
    expect(second.summary.status).toBe("ON_TRACK");
    expect(second.savingsRequirement.willMeetGoal).toBe(true);
  });

  it("more savings never make it worse", () => {
    const a = calculateGapAnalysis(base({ monthlyContribution: 100 }));
    const b = calculateGapAnalysis(base({ monthlyContribution: 300 }));
    expect(b.summary.uncoveredLifetimeGap).toBeLessThanOrEqual(a.summary.uncoveredLifetimeGap);
  });

  it("retirement today with savings: no accumulation phase", () => {
    const r = calculateGapAnalysis(base({ currentAge: 67, existingAssets: 100000 }));
    expect(r.savingsRequirement.projectedAssets).toBe(100000);
    expect(r.savingsRequirement.yearsToRetirement).toBe(0);
  });

  it("fees lower the real return and raise the capital needed", () => {
    const no = calculateGapAnalysis(base({ annualFeeRate: 0 }));
    const yes = calculateGapAnalysis(base({ annualFeeRate: 0.01 }));
    expect(yes.savingsRequirement.requiredLumpSum).toBeGreaterThan(no.savingsRequirement.requiredLumpSum);
  });
});

describe("currencies", () => {
  it("never mixes currencies without a rate", () => {
    expect(() => calculateGapAnalysis(base({ pensionSources: [source({ currency: "GBP" })] }))).toThrow(/exchange rate/i);
  });
  it("converts with the rate that was given", () => {
    const r = calculateGapAnalysis(base({ pensionSources: [source({ currency: "GBP", monthlyAmount: 1000 })], fxRates: { GBP: 1.2 } }));
    expect(r.monthlyBreakdown.totalPensionIncome).toBe(1200);
  });
});

describe("edge cases", () => {
  it("rejects impossible ages", () => {
    expect(() => calculateGapAnalysis(base({ retirementAge: 40 }))).toThrow(RangeError);
    expect(() => calculateGapAnalysis(base({ lifeExpectancy: 60 }))).toThrow(RangeError);
  });
  it("zero inflation and zero return work", () => {
    const r = calculateGapAnalysis(base({ inflationRate: 0, investmentReturnRate: 0, existingAssets: 240000 }));
    expect(r.summary.uncoveredLifetimeGap).toBe(0);
    expect(r.savingsRequirement.requiredLumpSum).toBe(240000);
  });
  it("no pension sources: the whole wanted income is the gap", () => {
    const r = calculateGapAnalysis(base({ pensionSources: [] }));
    expect(r.summary.monthlyGap).toBe(2000);
  });
  it("is repeatable: the same input gives the same result", () => {
    const a = calculateGapAnalysis(base());
    const b = calculateGapAnalysis(base());
    expect({ ...a, metadata: null }).toEqual({ ...b, metadata: null });
  });
});

describe("quick estimate", () => {
  it("classifies by the share that is missing", () => {
    expect(quickGapEstimate(2000, 2000).status).toBe("SURPLUS");
    expect(quickGapEstimate(2000, 1900).status).toBe("ON_TRACK");
    expect(quickGapEstimate(2000, 1600).status).toBe("AT_RISK");
    expect(quickGapEstimate(2000, 800).status).toBe("CRITICAL");
  });
});
