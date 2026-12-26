/**
 * Retirement gap analysis, in today's money (see gap-types.ts for the convention).
 *
 *  real return  = (1 + nominal return - fees) / (1 + inflation) - 1
 *  capital needed at retirement = sum of the yearly gaps, each discounted at the real return
 *  a pension that is not indexed is worth (1 + inflation)^-(years since it started) of its start value
 *
 * Not modelled: income tax, a pension amount that changes with your retirement age (enter the amount for
 * the age you choose), changing spending in retirement, sequence-of-returns risk (see the Monte Carlo page).
 */

import type {
  GapAnalysisInputs,
  GapAnalysisResult,
  GapStatus,
  GapSummary,
  MonthlyBreakdown,
  PensionSource,
  Recommendation,
  SavingsRequirement,
  Scenario,
  ScenarioParams,
  YearlyProjection,
  RiskLevel,
} from "./gap-types";
import { convertToBase } from "./gap-types";
import { roundTo } from "./utils";

export const DEFAULT_INFLATION_RATE = 0.02;
export const DEFAULT_INVESTMENT_RETURN = 0.05;
export const DEFAULT_FEE_RATE = 0.003;

const ON_TRACK_THRESHOLD = 0.1;
const AT_RISK_THRESHOLD = 0.25;

export function realReturn(nominal: number, fees: number, inflation: number): number {
  return (1 + nominal - fees) / (1 + inflation) - 1;
}

/** At most this many years are projected, whatever the ages say. */
export const MAX_PROJECTION_YEARS = 120;
export const MAX_SOURCES = 30;

function validate(i: GapAnalysisInputs): void {
  const nums = [i.currentAge, i.retirementAge, i.lifeExpectancy, i.desiredMonthlyIncome, i.existingAssets ?? 0, i.monthlyContribution ?? 0, i.inflationRate ?? 0, i.investmentReturnRate ?? 0, i.annualFeeRate ?? 0];
  if (nums.some((n) => !Number.isFinite(n))) throw new RangeError("All inputs must be finite numbers.");
  if (i.lifeExpectancy > 120) throw new RangeError("Life expectancy cannot be above 120.");
  if (i.lifeExpectancy - i.currentAge > MAX_PROJECTION_YEARS) throw new RangeError(`The plan can cover at most ${MAX_PROJECTION_YEARS} years.`);
  if (i.pensionSources.length > MAX_SOURCES) throw new RangeError(`At most ${MAX_SOURCES} income sources.`);
  if (!(i.currentAge >= 0 && i.currentAge < 120)) throw new RangeError("Current age is out of range.");
  if (!(i.retirementAge >= i.currentAge)) throw new RangeError("Retirement age cannot be below the current age.");
  if (!(i.lifeExpectancy > i.retirementAge)) throw new RangeError("Life expectancy must be above the retirement age.");
  if (!(i.desiredMonthlyIncome >= 0)) throw new RangeError("Desired income cannot be negative.");
}

/** Real monthly value (today's money, analysis currency) of a source at `age`. 0 when it is not paid at that age. */
export function sourceMonthlyAt(
  s: PensionSource,
  age: number,
  inflation: number,
  base: GapAnalysisInputs["currency"],
  fxRates: GapAnalysisInputs["fxRates"],
): number {
  if (age < s.startAge) return 0;
  if (s.endAge !== undefined && age >= s.endAge) return 0;
  const amount = convertToBase(s.monthlyAmount, s.currency, base, fxRates) * (Math.min(100, Math.max(0, s.certainty)) / 100);
  if (s.inflationAdjusted) return amount;
  return amount / Math.pow(1 + inflation, age - s.startAge);
}

function totalPensionAt(i: GapAnalysisInputs, age: number, inflation: number): number {
  return i.pensionSources.reduce((sum, s) => sum + sourceMonthlyAt(s, age, inflation, i.currency, i.fxRates), 0);
}

function breakdownAt(i: GapAnalysisInputs, age: number, inflation: number): MonthlyBreakdown {
  const sources = i.pensionSources
    .map((s) => ({ name: s.name, amount: sourceMonthlyAt(s, age, inflation, i.currency, i.fxRates), percentOfTotal: 0 }))
    .filter((s) => s.amount > 0);
  const total = sources.reduce((a, s) => a + s.amount, 0);
  sources.forEach((s) => (s.percentOfTotal = total > 0 ? roundTo((s.amount / total) * 100, 2) : 0));
  const gap = i.desiredMonthlyIncome - total;
  return {
    totalPensionIncome: roundTo(total, 2),
    desiredIncome: i.desiredMonthlyIncome,
    gap: roundTo(gap, 2),
    gapPercent: i.desiredMonthlyIncome > 0 ? roundTo((gap / i.desiredMonthlyIncome) * 100, 2) : 0,
    sources: sources.map((s) => ({ ...s, amount: roundTo(s.amount, 2) })),
  };
}

interface Run {
  projections: YearlyProjection[];
  yearlyGaps: number[]; // retirement years, annual, today's money
  uncovered: number;
  depletedAge: number | null;
  assetsAtRetirement: number;
}

function run(i: GapAnalysisInputs): Run {
  const inflation = i.inflationRate ?? DEFAULT_INFLATION_RATE;
  const rr = realReturn(i.investmentReturnRate ?? DEFAULT_INVESTMENT_RETURN, i.annualFeeRate ?? DEFAULT_FEE_RATE, inflation);
  const startYear = new Date().getFullYear();
  let assets = i.existingAssets ?? 0;
  let cumulative = 0;
  let uncoveredTotal = 0;
  let depletedAge: number | null = null;
  let assetsAtRetirement = assets;
  const projections: YearlyProjection[] = [];
  const yearlyGaps: number[] = [];

  for (let age = i.currentAge; age < i.lifeExpectancy; age++) {
    const t = age - i.currentAge;
    const desired = i.desiredMonthlyIncome * 12;
    let pension = 0;
    let gap = 0;
    let uncovered = 0;

    if (age < i.retirementAge) {
      assets = assets * (1 + rr) + (i.monthlyContribution ?? 0) * 12;
      if (age + 1 === i.retirementAge) assetsAtRetirement = assets;
    } else {
      if (age === i.retirementAge) assetsAtRetirement = assets;
      pension = totalPensionAt(i, age, inflation) * 12;
      gap = Math.max(0, desired - pension);
      yearlyGaps.push(gap);
      const draw = Math.min(assets, gap);
      uncovered = gap - draw;
      if (uncovered > 0.005 && depletedAge === null) depletedAge = age;
      assets = (assets - draw) * (1 + rr);
      uncoveredTotal += uncovered;
      cumulative += gap;
    }

    projections.push({
      year: startYear + t,
      age,
      pensionIncome: roundTo(pension, 2),
      desiredIncome: roundTo(age >= i.retirementAge ? desired : 0, 2),
      gap: roundTo(gap, 2),
      cumulativeGap: roundTo(cumulative, 2),
      existingAssets: roundTo(assets, 2),
      uncoveredGap: roundTo(uncovered, 2),
      inflationFactor: roundTo(Math.pow(1 + inflation, t), 4),
    });
  }
  if (i.retirementAge === i.currentAge) assetsAtRetirement = i.existingAssets ?? 0;
  return { projections, yearlyGaps, uncovered: uncoveredTotal, depletedAge, assetsAtRetirement };
}

function statusFrom(monthlyGap: number, uncovered: number, lifetimeDesired: number): GapStatus {
  if (monthlyGap <= 0) return "SURPLUS";
  if (uncovered <= 0.005) return "ON_TRACK";
  const share = lifetimeDesired > 0 ? uncovered / lifetimeDesired : 1;
  return share <= ON_TRACK_THRESHOLD ? "AT_RISK" : "CRITICAL";
}

function riskFrom(share: number, years: number): RiskLevel {
  if (share > 0.3 || (share > 0.2 && years > 25)) return "HIGH";
  if (share > 0.1 || (share > 0.05 && years > 30)) return "MEDIUM";
  return "LOW";
}

function summarise(i: GapAnalysisInputs, r: Run, breakdown: MonthlyBreakdown): GapSummary {
  const inflation = i.inflationRate ?? DEFAULT_INFLATION_RATE;
  const years = Math.max(0, i.lifeExpectancy - i.retirementAge);
  const monthlyGap = Math.max(0, breakdown.gap);
  const lifetimeGap = r.yearlyGaps.reduce((a, b) => a + b, 0);
  const lifetimeGapNominal = r.yearlyGaps.reduce(
    (a, g, k) => a + g * Math.pow(1 + inflation, i.retirementAge - i.currentAge + k),
    0,
  );
  const lifetimeDesired = i.desiredMonthlyIncome * 12 * years;
  const share = lifetimeDesired > 0 ? r.uncovered / lifetimeDesired : 0;
  return {
    status: statusFrom(monthlyGap, r.uncovered, lifetimeDesired),
    riskLevel: riskFrom(share, years),
    monthlyGap: roundTo(monthlyGap, 2),
    annualGap: roundTo(monthlyGap * 12, 2),
    lifetimeGap: roundTo(lifetimeGap, 2),
    lifetimeGapNominal: roundTo(lifetimeGapNominal, 2),
    uncoveredLifetimeGap: roundTo(r.uncovered, 2),
    savingsLastUntilAge: r.depletedAge,
    coveragePercent:
      i.desiredMonthlyIncome > 0 ? roundTo((breakdown.totalPensionIncome / i.desiredMonthlyIncome) * 100, 2) : 100,
    yearsOfRetirement: years,
  };
}

function savingsRequirement(i: GapAnalysisInputs, r: Run): SavingsRequirement {
  const inflation = i.inflationRate ?? DEFAULT_INFLATION_RATE;
  const rr = realReturn(i.investmentReturnRate ?? DEFAULT_INVESTMENT_RETURN, i.annualFeeRate ?? DEFAULT_FEE_RATE, inflation);
  const years = i.retirementAge - i.currentAge;

  // Capital at retirement that pays every yearly gap, withdrawn at the start of each year.
  const required = r.yearlyGaps.reduce((a, g, k) => a + g / Math.pow(1 + rr, k), 0);

  const shortfall = Math.max(0, required - r.assetsAtRetirement);
  const months = years * 12;
  let monthlyNeeded = 0;
  if (shortfall > 0 && months > 0) {
    // Contributions are in today's money and grow with the real return only (they rise with inflation).
    // A saving at the end of each year; see run(). Solve for the yearly amount, then divide by 12.
    const factor = rr === 0 ? years : (Math.pow(1 + rr, years) - 1) / rr;
    monthlyNeeded = shortfall / factor / 12;
  }
  const current = i.monthlyContribution ?? 0;
  return {
    requiredLumpSum: roundTo(required, 2),
    requiredMonthlySavings: roundTo(current + monthlyNeeded, 2),
    currentMonthlySavings: current,
    savingsGap: roundTo(monthlyNeeded, 2),
    yearsToRetirement: Math.max(0, years),
    projectedAssets: roundTo(r.assetsAtRetirement, 2),
    willMeetGoal: r.assetsAtRetirement >= required - 0.005,
    shortfall: roundTo(shortfall, 2),
  };
}

export function calculateGapAnalysis(inputs: GapAnalysisInputs): GapAnalysisResult {
  validate(inputs);
  const inflation = inputs.inflationRate ?? DEFAULT_INFLATION_RATE;
  const nominal = inputs.investmentReturnRate ?? DEFAULT_INVESTMENT_RETURN;
  const fees = inputs.annualFeeRate ?? DEFAULT_FEE_RATE;

  const breakdown = breakdownAt(inputs, inputs.retirementAge, inflation);
  const r = run(inputs);
  const summary = summarise(inputs, r, breakdown);
  const savings = savingsRequirement(inputs, r);

  return {
    summary,
    monthlyBreakdown: breakdown,
    savingsRequirement: savings,
    yearlyProjections: r.projections,
    scenarios: generateScenarios(inputs),
    recommendations: generateRecommendations(summary, savings, inputs),
    assumptions: {
      inflationRate: inflation,
      investmentReturnRate: nominal,
      annualFeeRate: fees,
      realReturnRate: roundTo(realReturn(nominal, fees, inflation), 6),
      currency: inputs.currency,
      moneyBasis: "today's money (real)",
    },
    metadata: {
      calculatedAt: new Date().toISOString(),
      pensionSourcesCount: inputs.pensionSources.length,
      yearsProjected: inputs.lifeExpectancy - inputs.currentAge,
    },
  };
}

function scenarioOf(name: string, description: string, i: GapAnalysisInputs, notes: string[] = []): Scenario {
  const inflation = i.inflationRate ?? DEFAULT_INFLATION_RATE;
  const breakdown = breakdownAt(i, i.retirementAge, inflation);
  const r = run(i);
  const s = summarise(i, r, breakdown);
  return {
    name,
    description,
    retirementAge: i.retirementAge,
    monthlyContribution: i.monthlyContribution ?? 0,
    gapAtRetirement: s.monthlyGap,
    lifetimeGap: s.lifetimeGap,
    uncoveredLifetimeGap: s.uncoveredLifetimeGap,
    status: s.status,
    notes: [`${s.coveragePercent} % of the wanted income comes from pensions`, ...notes],
  };
}

function generateScenarios(i: GapAnalysisInputs): Scenario[] {
  const out: Scenario[] = [scenarioOf("Current plan", "As entered", i)];
  if (i.retirementAge + 2 < i.lifeExpectancy - 5) {
    out.push(
      scenarioOf("Retire 2 years later", `Retire at ${i.retirementAge + 2}`, { ...i, retirementAge: i.retirementAge + 2 }, [
        "Pension amounts stay as you entered them; check the calculators for the amount at the later age",
      ]),
    );
  }
  const more = (i.monthlyContribution ?? 0) + 250;
  out.push(scenarioOf("Save 250 more a month", `Save ${more} a month (today's money)`, { ...i, monthlyContribution: more }));
  out.push(
    scenarioOf("Spend 20 % less", "Wanted income reduced by 20 %", { ...i, desiredMonthlyIncome: i.desiredMonthlyIncome * 0.8 }),
  );
  return out;
}

function generateRecommendations(summary: GapSummary, savings: SavingsRequirement, i: GapAnalysisInputs): Recommendation[] {
  const out: Recommendation[] = [];
  if (summary.status === "SURPLUS" || summary.status === "ON_TRACK") {
    out.push({
      priority: "LOW",
      category: "REDUCE_GOAL",
      title: summary.status === "SURPLUS" ? "Pensions cover the wanted income" : "Savings cover the gap",
      description:
        summary.status === "SURPLUS"
          ? "On these inputs your pension income reaches the income you want."
          : "Pensions leave a gap, and your savings pay it until the end of the plan.",
      impact: "No change needed on these inputs",
      actionItems: ["Check the plan once a year", "Test other return and inflation assumptions on the Monte Carlo page"],
    });
    return out;
  }

  if (savings.savingsGap > 0 && savings.yearsToRetirement > 0) {
    out.push({
      priority: summary.status === "CRITICAL" ? "HIGH" : "MEDIUM",
      category: "INCREASE_SAVINGS",
      title: `Save about ${Math.ceil(savings.savingsGap)} more a month`,
      description: `To pay every gap you need ${Math.round(savings.requiredLumpSum)} at retirement (today's money); you are on track for ${Math.round(savings.projectedAssets)}.`,
      impact: `Closes the shortfall of ${Math.round(savings.shortfall)}`,
      actionItems: ["Amounts are in today's money: the monthly saving rises with inflation", "Compare with the real saving you can afford"],
    });
  }
  out.push({
    priority: "MEDIUM",
    category: "DELAY_RETIREMENT",
    title: "Test a later retirement age",
    description: "A later start adds saving years, removes years of withdrawal and raises state pensions.",
    impact: "See the scenario table",
    actionItems: ["Enter the pension amounts for the later age in the pension calculators"],
  });
  if (summary.coveragePercent < 80) {
    out.push({
      priority: summary.status === "CRITICAL" ? "MEDIUM" : "LOW",
      category: "REDUCE_GOAL",
      title: "Review the income you want",
      description: `Pensions cover ${summary.coveragePercent} % of the wanted income.`,
      impact: "See the scenario with 20 % less spending",
      actionItems: ["List fixed and flexible spending separately"],
    });
  }
  if (i.pensionSources.length < 2) {
    out.push({
      priority: "LOW",
      category: "ADD_INCOME_SOURCE",
      title: "Add every income source",
      description: "Only one pension source is listed. Occupational, private and rental income reduce the gap.",
      impact: "Lower gap",
      actionItems: ["Add each source with its start age"],
    });
  }
  return out;
}

export function quickGapEstimate(
  desiredMonthlyIncome: number,
  expectedPensionIncome: number,
  yearsOfRetirement: number = 20,
): {
  monthlyGap: number;
  annualGap: number;
  lifetimeGap: number;
  coveragePercent: number;
  status: GapStatus;
} {
  const monthlyGap = Math.max(0, desiredMonthlyIncome - expectedPensionIncome);
  const ratio = desiredMonthlyIncome > 0 ? monthlyGap / desiredMonthlyIncome : 0;
  const status: GapStatus =
    ratio <= 0 ? "SURPLUS" : ratio <= ON_TRACK_THRESHOLD ? "ON_TRACK" : ratio <= AT_RISK_THRESHOLD ? "AT_RISK" : "CRITICAL";
  return {
    monthlyGap: roundTo(monthlyGap, 2),
    annualGap: roundTo(monthlyGap * 12, 2),
    lifetimeGap: roundTo(monthlyGap * 12 * yearsOfRetirement, 2),
    coveragePercent: desiredMonthlyIncome > 0 ? roundTo((expectedPensionIncome / desiredMonthlyIncome) * 100, 2) : 100,
    status,
  };
}

export function buildCustomScenario(base: GapAnalysisInputs, params: ScenarioParams): Scenario {
  const modified: GapAnalysisInputs = {
    ...base,
    retirementAge: base.retirementAge + (params.retirementAgeAdjustment ?? 0),
    monthlyContribution: (base.monthlyContribution ?? 0) + (params.monthlyContributionAdjustment ?? 0),
    desiredMonthlyIncome: base.desiredMonthlyIncome + (params.desiredIncomeAdjustment ?? 0),
    pensionSources: params.additionalPensionSource ? [...base.pensionSources, params.additionalPensionSource] : base.pensionSources,
  };
  validate(modified);
  return scenarioOf(params.name, `Custom scenario: ${params.name}`, modified);
}
