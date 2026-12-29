import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import OverviewView from "@/components/overview/OverviewView";
import { calculateGapAnalysis } from "@/lib/calculators/gap-analysis";
import { calculateGermanPension } from "@/lib/calculators/german-pension";
import { calculateAge } from "@/lib/calculators/utils";
import { buildDemo } from "@/lib/demo-data";
import type { OverviewData } from "@/lib/overview-types";

// Before and after the birthday of the invented person, and on both sides of a new year.
const DAYS = ["2026-12-29", "2027-01-02", "2027-03-03", "2027-07-15", "2030-02-01"].map((d) => new Date(`${d}T12:00:00Z`));

describe.each(DAYS)("the demo household on %s", (today) => {
  const d = buildDemo(today);
  const savings = d.holdings.reduce((sum, h) => sum + h.quantity * h.price, 0);

  it("has one age, the one its birth date gives", () => {
    const age = calculateAge(d.birthDate, today);
    expect(d.scenario.currentAge).toBe(age);
    expect(d.goals.find((g) => g.type === "RETIREMENT")?.yearsToTarget).toBe(d.scenario.retirementAge - age);
    expect(d.scenario.retirementAge).toBe(d.german.plannedRetirementAge);
  });

  it("uses the state pension of the German card in the gap and the projection", () => {
    const card = calculateGermanPension({ birthDate: d.birthDate, ...d.german, asOf: today }).monthlyPension;
    expect(d.gap.germanPensionAmount).toBe(card);
    expect(d.scenario.statePensionAmount).toBe(card);
    expect(d.gap.privatePensionAmount).toBe(d.occupational.projectedMonthlyPayout);
  });

  it("has the savings of its portfolio", () => {
    expect(d.gap.existingAssets).toBeCloseTo(savings, 2);
    expect(d.scenario.currentPortfolio).toBeCloseTo(savings, 2);
    expect(d.goals.find((g) => g.type === "RETIREMENT")?.current).toBeCloseTo(savings, 2);
    expect(d.scenario.annualExpenses).toBe(d.gap.desiredMonthlyIncome * 12);
  });

  it("has a mortgage whose balance, rate, payment and months left agree", () => {
    const m = d.property.mortgage;
    const r = m.rate / 100 / 12;
    expect((m.balance * r) / (1 - Math.pow(1 + r, -m.remainingMonths))).toBeCloseTo(m.payment, 0);
    const start = { year: today.getUTCFullYear() - 8, month: 3 };
    const elapsed = (today.getUTCFullYear() - start.year) * 12 + today.getUTCMonth() - start.month;
    expect(m.remainingMonths).toBe(m.termMonths - elapsed);
    expect(d.budget.flatMap((c) => c.items).find((i) => i.name === "Mortgage")?.planned).toBe(m.payment);
  });
});

describe("the retirement gap card", () => {
  const data = (status: "ON_TRACK" | "CRITICAL", monthlyGap: number, isDemo = false): OverviewData => ({
    asOf: "2026-12-29T12:00:00Z",
    isDemo,
    displayCurrency: "EUR",
    figures: { checkedOn: "2026-12-29", germanPensionValueEUR: 42.52, germanPensionValueValidFrom: "2026-07-01", ukFullNewStatePensionWeeklyGBP: 241.3, ukRatesValidFrom: "2026-04-06" },
    pensions: {
      german: null,
      uk: { weeklyGBP: 82.73, monthlyGBP: 358.5, statePensionAge: { years: 68, months: 0 }, qualifyingYears: 12, calculatedAt: null },
      other: { count: 0, currentValue: {}, expectedMonthlyPayout: {} },
    },
    gap: { name: "g", currency: "EUR", status, desiredMonthlyIncome: 3000, expectedMonthlyPension: 3000 - monthlyGap, monthlyGap, requiredCapital: null, calculatedAt: null },
    portfolio: { holdingCount: 0, accountCount: 0, valueByCurrency: {}, costByCurrency: {}, unrealizedPnLByCurrency: {}, lastUpdated: null },
    goals: { activeCount: 0, averageProgressPercent: 0, items: [] },
    projection: null,
    budget: null,
  });
  const html = (d: OverviewData) => renderToStaticMarkup(createElement(OverviewView, { data: d }));

  it("says what covers a gap", () => {
    expect(html(data("ON_TRACK", 548))).toContain("Your savings cover this to the end of the plan. You want");
    expect(html(data("ON_TRACK", 0))).toContain("Your pensions cover it. You want");
    expect(html(data("CRITICAL", 548))).toContain("Large gap. You want");
  });

  it("says in the demo that the UK pension is left out", () => {
    expect(html(data("ON_TRACK", 548, true))).toContain("The UK State Pension is not counted here");
    expect(html(data("ON_TRACK", 548))).not.toContain("not counted here");
  });

  it("is covered by savings in the demo itself", () => {
    const today = new Date("2026-12-29T12:00:00Z");
    const d = buildDemo(today);
    const source = { currency: "EUR" as const, startAge: d.scenario.retirementAge, certainty: 100 };
    const r = calculateGapAnalysis({
      currentAge: d.scenario.currentAge,
      retirementAge: d.scenario.retirementAge,
      lifeExpectancy: d.scenario.lifeExpectancy,
      desiredMonthlyIncome: d.gap.desiredMonthlyIncome,
      currency: "EUR",
      pensionSources: [
        { ...source, name: "State", type: "german", monthlyAmount: d.gap.germanPensionAmount, inflationAdjusted: true },
        { ...source, name: "Work", type: "company", monthlyAmount: d.gap.privatePensionAmount, inflationAdjusted: false },
      ],
      existingAssets: d.gap.existingAssets,
      monthlyContribution: d.gap.monthlyContribution,
    });
    expect(r.summary).toMatchObject({ status: "ON_TRACK", monthlyGap: 547.87, uncoveredLifetimeGap: 0 });
  });
});
