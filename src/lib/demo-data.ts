/**
 * Demo household: an invented person with invented numbers, so every page shows something.
 * Nothing here is real. Pure and repeatable: the same call gives the same data (dates are relative to `today`).
 * Figures that another page shows (age, state pension, savings, mortgage balance) are worked out, not typed twice.
 */

import { calculateGermanPension } from "./calculators/german-pension";
import { calculateAge } from "./calculators/utils";

export interface DemoData {
  birthDate: Date;
  german: {
    name: string;
    currentEntgeltpunkte: number;
    plannedRetirementAge: number;
    futureAnnualIncome: number;
    lifeExpectancy: number;
  };
  uk: { qualifyingYears: number };
  occupational: { name: string; provider: string; currentValue: number; monthlyContribution: number; projectedMonthlyPayout: number };
  account: { name: string; provider: string };
  holdings: Array<{ symbol: string; name: string; assetType: "ETF" | "STOCK" | "BOND"; quantity: number; avgCost: number; price: number; sector: string; region: string }>;
  goals: Array<{ name: string; type: "RETIREMENT" | "EMERGENCY_FUND" | "CUSTOM"; priority: "HIGH" | "MEDIUM" | "LOW"; target: number; current: number; monthly: number; yearsToTarget: number }>;
  budget: Array<{ category: string; type: "INCOME" | "EXPENSE"; items: Array<{ name: string; planned: number; actual: number }> }>;
  cashFlow: Array<{ name: string; type: "INCOME" | "EXPENSE"; amount: number; category: string; certainty: "CONFIRMED" | "ESTIMATED" }>;
  scenario: {
    name: string;
    currentAge: number;
    retirementAge: number;
    lifeExpectancy: number;
    annualExpenses: number;
    currentPortfolio: number;
    monthlyContribution: number;
    statePensionAmount: number;
  };
  gap: {
    name: string;
    desiredMonthlyIncome: number;
    germanPensionAmount: number;
    privatePensionAmount: number;
    existingAssets: number;
    monthlyContribution: number;
  };
  property: { name: string; city: string; purchasePrice: number; currentValue: number; mortgage: { lender: string; balance: number; payment: number; rate: number; originalAmount: number; termMonths: number; remainingMonths: number } };
  healthcare: Array<{ name: string; category: "INSURANCE_PREMIUM" | "DENTAL" | "PRESCRIPTION"; amount: number; covered: number; frequency?: "MONTHLY" }>;
}

/** A repayment mortgage: what is still owed after `months` payments. */
function balanceAfter(amount: number, yearlyRatePercent: number, payment: number, months: number): number {
  const r = yearlyRatePercent / 100 / 12;
  const growth = Math.pow(1 + r, months);
  return Math.round(amount * growth - (payment * (growth - 1)) / r);
}

export function buildDemo(today: Date = new Date()): DemoData {
  const year = today.getUTCFullYear();
  const birthDate = new Date(Date.UTC(year - 45, 2, 3));
  const age = calculateAge(birthDate, today);
  const german = {
    name: "Statutory pension (sample)",
    currentEntgeltpunkte: 24.3,
    plannedRetirementAge: 67,
    futureAnnualIncome: 58000,
    lifeExpectancy: 88,
  };
  const germanMonthly = calculateGermanPension({ birthDate, ...german, asOf: today }).monthlyPension;
  const occupational = {
    name: "Workplace pension (sample)",
    provider: "Sample Pension Fund",
    currentValue: 38500,
    monthlyContribution: 220,
    projectedMonthlyPayout: 410,
  };
  const holdings: DemoData["holdings"] = [
    { symbol: "SAMPLE-WLD", name: "Sample Global Equity ETF", assetType: "ETF", quantity: 310, avgCost: 71.2, price: 84.5, sector: "Diversified", region: "World" },
    { symbol: "SAMPLE-EUR", name: "Sample Euro Equity ETF", assetType: "ETF", quantity: 140, avgCost: 38.9, price: 44.1, sector: "Diversified", region: "Europe" },
    { symbol: "SAMPLE-BND", name: "Sample Euro Bond ETF", assetType: "BOND", quantity: 220, avgCost: 52.3, price: 50.8, sector: "Government bonds", region: "Europe" },
    { symbol: "SAMPLE-A", name: "Sample Industrial Corp", assetType: "STOCK", quantity: 40, avgCost: 112.0, price: 131.4, sector: "Industrials", region: "Europe" },
  ];
  const savings = Math.round(holdings.reduce((sum, h) => sum + h.quantity * h.price, 0) * 100) / 100;
  const desiredMonthlyIncome = 3000;
  const retirementAge = german.plannedRetirementAge;
  // The mortgage started on 1 April eight years ago.
  const mortgage = { lender: "Sample Bank", payment: 1150, rate: 2.4, originalAmount: 259250, termMonths: 300 };
  const paidMonths = 8 * 12 + today.getUTCMonth() - 3;
  return {
    birthDate,
    german,
    uk: { qualifyingYears: 12 },
    occupational,
    account: { name: "Sample brokerage account", provider: "Sample Broker" },
    holdings,
    goals: [
      { name: "Emergency fund", type: "EMERGENCY_FUND", priority: "HIGH", target: 15000, current: 11200, monthly: 250, yearsToTarget: 2 },
      { name: "Retirement savings", type: "RETIREMENT", priority: "HIGH", target: 400000, current: savings, monthly: 800, yearsToTarget: retirementAge - age },
      { name: "Home repairs", type: "CUSTOM", priority: "LOW", target: 9000, current: 2400, monthly: 200, yearsToTarget: 3 },
    ],
    budget: [
      { category: "Salary", type: "INCOME", items: [{ name: "Net salary", planned: 3900, actual: 3900 }] },
      { category: "Housing", type: "EXPENSE", items: [{ name: "Mortgage", planned: 1150, actual: 1150 }, { name: "Utilities", planned: 210, actual: 226 }] },
      { category: "Food", type: "EXPENSE", items: [{ name: "Groceries", planned: 520, actual: 548 }] },
      { category: "Transport", type: "EXPENSE", items: [{ name: "Fuel and tickets", planned: 180, actual: 164 }] },
    ],
    cashFlow: [
      { name: "Net salary", type: "INCOME", amount: 3900, category: "Salary", certainty: "CONFIRMED" },
      { name: "Mortgage payment", type: "EXPENSE", amount: 1150, category: "Housing", certainty: "CONFIRMED" },
      { name: "Insurance premiums", type: "EXPENSE", amount: 160, category: "Insurance", certainty: "CONFIRMED" },
      { name: "Holiday", type: "EXPENSE", amount: 250, category: "Leisure", certainty: "ESTIMATED" },
    ],
    scenario: {
      name: "Base plan (sample)",
      currentAge: age,
      retirementAge,
      lifeExpectancy: 90,
      annualExpenses: desiredMonthlyIncome * 12,
      currentPortfolio: savings,
      monthlyContribution: 800,
      statePensionAmount: germanMonthly,
    },
    gap: {
      name: "Sample gap analysis",
      desiredMonthlyIncome,
      germanPensionAmount: germanMonthly,
      privatePensionAmount: occupational.projectedMonthlyPayout,
      existingAssets: savings,
      monthlyContribution: 800,
    },
    property: {
      name: "Family home (sample)",
      city: "Sampletown",
      purchasePrice: 310000,
      currentValue: 365000,
      mortgage: {
        ...mortgage,
        balance: balanceAfter(mortgage.originalAmount, mortgage.rate, mortgage.payment, paidMonths),
        remainingMonths: mortgage.termMonths - paidMonths,
      },
    },
    healthcare: [
      { name: "Health insurance contribution", category: "INSURANCE_PREMIUM", amount: 160, covered: 0, frequency: "MONTHLY" },
      { name: "Dental check", category: "DENTAL", amount: 120, covered: 90 },
      { name: "Prescription", category: "PRESCRIPTION", amount: 35, covered: 25 },
    ],
  };
}
