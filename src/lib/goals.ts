// Goals: the rules for creating and changing one, and the figures derived from the amounts.

import { z } from "zod";
import { splitTotals, totalsByCurrency } from "./display-currency";

export const GOAL_TYPES = ["RETIREMENT", "EMERGENCY_FUND", "HOME_PURCHASE", "EDUCATION", "VACATION", "CAR", "WEDDING", "DEBT_PAYOFF", "INVESTMENT", "CUSTOM"] as const;
export const GOAL_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export const GOAL_STATUSES = ["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"] as const;

const fields = {
  name: z.string().trim().min(1, "Goal name is required").max(200),
  type: z.enum(GOAL_TYPES),
  priority: z.enum(GOAL_PRIORITIES),
  targetAmount: z.number().positive("Target amount must be positive").max(1e13),
  currentAmount: z.number().nonnegative("Current amount cannot be negative").max(1e13),
  currency: z.string().length(3, "Currency code must be 3 letters").toUpperCase(),
  startDate: z.string().datetime("Start date is not a valid date"),
  targetDate: z.string().datetime("Target date is not a valid date"),
  monthlyContribution: z.number().nonnegative("Monthly contribution cannot be negative").max(1e13).nullable(),
  linkedAccountId: z.string().uuid().nullable(),
  color: z.string().max(7).nullable(),
  icon: z.string().max(50).nullable(),
};

/** Creating a goal. The route fills in the currency from the display currency when none is sent. */
export const createGoalSchema = z.object({
  name: fields.name,
  description: z.string().max(1000).optional(),
  type: fields.type,
  priority: fields.priority.default("MEDIUM"),
  targetAmount: fields.targetAmount,
  currentAmount: fields.currentAmount.default(0),
  currency: fields.currency.optional(),
  startDate: fields.startDate.optional(),
  targetDate: fields.targetDate,
  monthlyContribution: fields.monthlyContribution.optional(),
  linkedAccountId: fields.linkedAccountId.optional(),
  color: fields.color.optional(),
  icon: fields.icon.optional(),
  milestones: z
    .array(z.object({ name: z.string().min(1), targetAmount: z.number().positive(), targetDate: z.string().datetime() }))
    .optional(),
});

/** Changing a goal: the same rules for every field, each one optional, plus the status. */
export const updateGoalSchema = z
  .object({
    name: fields.name.optional(),
    description: z.string().max(1000).nullable().optional(),
    type: fields.type.optional(),
    priority: fields.priority.optional(),
    targetAmount: fields.targetAmount.optional(),
    currentAmount: fields.currentAmount.optional(),
    currency: fields.currency.optional(),
    startDate: fields.startDate.optional(),
    targetDate: fields.targetDate.optional(),
    monthlyContribution: fields.monthlyContribution.optional(),
    status: z.enum(GOAL_STATUSES).optional(),
    linkedAccountId: fields.linkedAccountId.optional(),
    color: fields.color.optional(),
    icon: fields.icon.optional(),
  })
  .strict();

export interface ProgressInput {
  targetAmount: number;
  currentAmount: number;
  monthlyContribution: number | null | undefined;
}

export function progressPercent(i: Pick<ProgressInput, "targetAmount" | "currentAmount">): number {
  return i.targetAmount > 0 ? (i.currentAmount / i.targetAmount) * 100 : 0;
}

/** The date the goal is reached at the monthly contribution, or null when it cannot be worked out. */
export function projectedCompletion(i: ProgressInput, today: Date = new Date()): Date | null {
  const contribution = Number(i.monthlyContribution ?? 0);
  const remaining = i.targetAmount - i.currentAmount;
  if (!(contribution > 0) || !(remaining > 0)) return null;
  const date = new Date(today);
  date.setMonth(date.getMonth() + Math.ceil(remaining / contribution));
  return date;
}

export interface GoalForSummary {
  currency: string;
  status: string;
  targetAmount: unknown;
  currentAmount: unknown;
}

/** Totals for the goals page. Only goals in the display currency are added up; the rest are listed per currency. */
export function summarizeGoals(goals: readonly GoalForSummary[], display: string) {
  const target = splitTotals(totalsByCurrency(goals, (g) => g.currency, (g) => Number(g.targetAmount)), display);
  const current = splitTotals(totalsByCurrency(goals, (g) => g.currency, (g) => Number(g.currentAmount)), display);
  return {
    currency: display,
    totalGoals: goals.length,
    activeGoals: goals.filter((g) => g.status === "ACTIVE").length,
    completedGoals: goals.filter((g) => g.status === "COMPLETED").length,
    totalTarget: target.total,
    totalCurrent: current.total,
    overallProgress: progressPercent({ targetAmount: target.total, currentAmount: current.total }),
    otherCurrenciesTarget: target.others,
    otherCurrenciesCurrent: current.others,
  };
}
