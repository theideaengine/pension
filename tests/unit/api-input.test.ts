import { describe, expect, it } from "vitest";
import { modelBodySchema } from "@/lib/validation/model-body";
import { agesProblem, createScenarioBody, updateScenarioBody } from "@/lib/validation/scenario";
import { createGapRecordBody, updateGapRecordBody } from "@/lib/validation/gap-record";
import { chatRequestSchema } from "@/lib/validation/schemas";
import { MAX_SIMULATIONS, MAX_YEARS, runMonteCarlo } from "@/lib/calculators/monte-carlo";
import { calculateGapAnalysis, MAX_SOURCES } from "@/lib/calculators/gap-analysis";

const goal = modelBodySchema("FinancialGoal", ["name", "targetAmount", "targetDate", "currency", "status"], { partial: true });

describe("bodies derived from the database model", () => {
  it("a body cannot set the owner, the id or any column the route did not list", () => {
    expect(goal.safeParse({ name: "x", userId: "someone-else" }).success).toBe(false);
    expect(goal.safeParse({ id: "abc" }).success).toBe(false);
    expect(goal.safeParse({ createdAt: "2020-01-01" }).success).toBe(false);
  });
  it("wrong types are refused", () => {
    expect(goal.safeParse({ name: 42 }).success).toBe(false);
    expect(goal.safeParse({ targetAmount: "abc" }).success).toBe(false);
    expect(goal.safeParse({ targetDate: "not a date" }).success).toBe(false);
    expect(goal.safeParse({ status: "NOT_A_STATUS" }).success).toBe(false);
  });
  it("out-of-range and oversized values are refused", () => {
    expect(goal.safeParse({ targetAmount: 1e20 }).success).toBe(false);
    expect(goal.safeParse({ targetAmount: Number.POSITIVE_INFINITY }).success).toBe(false);
    expect(goal.safeParse({ name: "x".repeat(2001) }).success).toBe(false);
  });
  it("sane values pass", () => {
    expect(goal.safeParse({ name: "Roof", targetAmount: 9000, targetDate: "2030-01-01T00:00:00.000Z", status: "ACTIVE" }).success).toBe(true);
    expect(goal.safeParse({ targetAmount: "9000.50" }).success).toBe(true);
  });
  it("required fields are required on create", () => {
    const create = modelBodySchema("HealthcareExpense", ["name", "category", "amount", "date"], { required: ["name", "category", "amount", "date"] });
    expect(create.safeParse({ name: "x" }).success).toBe(false);
    expect(create.safeParse({ name: "x", category: "DENTAL", amount: 10, date: "2026-01-01" }).success).toBe(true);
  });
  it("ages and scores keep to human ranges", () => {
    const dest = modelBodySchema("RetirementDestination", ["climateScore", "ranking"], { partial: true });
    expect(dest.safeParse({ climateScore: 11 }).success).toBe(false);
    expect(dest.safeParse({ climateScore: 7 }).success).toBe(true);
    const pension = modelBodySchema("PensionTracking", ["retirementAge", "payoutStartAge"], { partial: true });
    expect(pension.safeParse({ retirementAge: 200 }).success).toBe(false);
  });
  it("unknown fields in the route lists fail at start, not at run time", () => {
    expect(() => modelBodySchema("FinancialGoal", ["nope"])).toThrow();
  });
});

describe("scenario input", () => {
  const ok = { name: "Plan", currentAge: 45, retirementAge: 67, annualExpenses: 30000 };
  it("create: bounds and age order", () => {
    expect(createScenarioBody.safeParse(ok).success).toBe(true);
    expect(createScenarioBody.safeParse({ ...ok, retirementAge: 30 }).success).toBe(false);
    expect(createScenarioBody.safeParse({ ...ok, lifeExpectancy: 130 }).success).toBe(false);
    expect(createScenarioBody.safeParse({ ...ok, lifeExpectancy: 60, retirementAge: 70 }).success).toBe(false);
    expect(createScenarioBody.safeParse({ ...ok, expectedReturn: 500 }).success).toBe(false);
    expect(createScenarioBody.safeParse({ ...ok, currentPortfolio: -1 }).success).toBe(false);
    expect(createScenarioBody.safeParse({ ...ok, annualExpenses: "30000" }).success).toBe(false);
    expect(createScenarioBody.safeParse({ ...ok, userId: "x" }).success).toBe(false);
  });
  it("update: every field is bounded, partial is allowed, unknown keys are not", () => {
    expect(updateScenarioBody.safeParse({ isBaseline: true }).success).toBe(true);
    expect(updateScenarioBody.safeParse({ currentAge: 500 }).success).toBe(false);
    expect(updateScenarioBody.safeParse({ returnVolatility: -3 }).success).toBe(false);
    expect(updateScenarioBody.safeParse({ name: "x".repeat(300) }).success).toBe(false);
    expect(updateScenarioBody.safeParse({ incomeSources: Array.from({ length: 50 }, () => ({})) }).success).toBe(false);
    expect(updateScenarioBody.safeParse({ userId: "x" }).success).toBe(false);
  });
  it("merged ages are checked", () => {
    expect(agesProblem({ currentAge: 50, retirementAge: 45, lifeExpectancy: 90 })).toMatch(/Retirement age/);
    expect(agesProblem({ currentAge: 50, retirementAge: 90, lifeExpectancy: 90 })).toMatch(/Life expectancy/);
    expect(agesProblem({ currentAge: 50, retirementAge: 67, lifeExpectancy: 90 })).toBeNull();
  });
});

describe("saved gap analysis input", () => {
  const ok = { currentAge: 45, retirementAge: 67, desiredMonthlyIncome: 3000, expectedMonthlyPension: 1500 };
  it("create and update are bounded the same way", () => {
    expect(createGapRecordBody.safeParse(ok).success).toBe(true);
    expect(createGapRecordBody.safeParse({ ...ok, currentAge: -1 }).success).toBe(false);
    expect(createGapRecordBody.safeParse({ ...ok, desiredMonthlyIncome: "3000" }).success).toBe(false);
    expect(createGapRecordBody.safeParse({ ...ok, userId: "x" }).success).toBe(false);
    expect(updateGapRecordBody.safeParse({ inflationRate: 900 }).success).toBe(false);
    expect(updateGapRecordBody.safeParse({ lifeExpectancy: 500 }).success).toBe(false);
    expect(updateGapRecordBody.safeParse({ currency: "BTC" }).success).toBe(false);
    expect(updateGapRecordBody.safeParse({ userId: "x" }).success).toBe(false);
    expect(updateGapRecordBody.safeParse({ notes: "y".repeat(2001) }).success).toBe(false);
  });
});

describe("chat input", () => {
  it("is trimmed, bounded and typed", () => {
    expect(chatRequestSchema.safeParse({ message: "  hello  " }).data?.message).toBe("hello");
    expect(chatRequestSchema.safeParse({ message: "   " }).success).toBe(false);
    expect(chatRequestSchema.safeParse({ message: "x".repeat(4001) }).success).toBe(false);
    expect(chatRequestSchema.safeParse({ message: "hi", conversationId: "not-a-uuid" }).success).toBe(false);
    expect(chatRequestSchema.safeParse({ message: "hi", preferredProvider: "gpt-whatever" }).success).toBe(false);
    expect(chatRequestSchema.safeParse({ message: "hi", includeContext: "yes" }).success).toBe(false);
    expect(chatRequestSchema.safeParse({ message: "hi" }).data?.includeContext).toBe(true);
  });
});

describe("hard caps inside the maths", () => {
  const params = { currentPortfolio: 1, monthlyContribution: 1, annualExpenses: 1, inflationRate: 2, expectedReturn: 5, returnVolatility: 10, yearsToRetirement: 10, yearsInRetirement: 10 };
  it("Monte Carlo refuses too many simulations, too many years and non-numbers", () => {
    expect(() => runMonteCarlo(params, MAX_SIMULATIONS + 1)).toThrow(RangeError);
    expect(() => runMonteCarlo({ ...params, yearsToRetirement: MAX_YEARS, yearsInRetirement: 5 }, 10)).toThrow(RangeError);
    expect(() => runMonteCarlo({ ...params, expectedReturn: Number.NaN }, 10)).toThrow(RangeError);
  });
  const gap = { currentAge: 40, retirementAge: 67, lifeExpectancy: 90, desiredMonthlyIncome: 1000, currency: "EUR" as const, pensionSources: [] };
  it("gap analysis refuses absurd age ranges, non-numbers and too many sources", () => {
    expect(() => calculateGapAnalysis({ ...gap, currentAge: -80000, retirementAge: 67 })).toThrow(RangeError);
    expect(() => calculateGapAnalysis({ ...gap, lifeExpectancy: 1e9 })).toThrow(RangeError);
    expect(() => calculateGapAnalysis({ ...gap, desiredMonthlyIncome: Number.NaN })).toThrow(RangeError);
    const source = { name: "s", type: "other" as const, monthlyAmount: 1, currency: "EUR" as const, startAge: 67, inflationAdjusted: true, certainty: 100 };
    expect(() => calculateGapAnalysis({ ...gap, pensionSources: Array.from({ length: MAX_SOURCES + 1 }, () => source) })).toThrow(RangeError);
  });
});
