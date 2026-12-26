import { z } from "zod";

const money = z.number().finite().min(0).max(1_000_000_000);

/** Free-form but bounded: a short list of small flat objects. */
const incomeSources = z
  .array(z.record(z.string().max(60), z.union([z.string().max(200), z.number().finite(), z.boolean(), z.null()])))
  .max(20)
  .nullable();

/** Every field of a scenario with its bounds. Used by POST (all required fields) and PUT (every field optional). */
export const scenarioFields = {
  name: z.string().trim().min(1, "Scenario name is required").max(200),
  description: z.string().max(1000).nullable(),
  isBaseline: z.boolean(),
  currentAge: z.number().int().min(18).max(100),
  retirementAge: z.number().int().min(40).max(100),
  lifeExpectancy: z.number().int().min(50).max(120),
  annualExpenses: z.number().finite().positive("Annual expenses must be positive").max(1_000_000_000),
  inflationRate: z.number().finite().min(-5).max(20),
  expectedReturn: z.number().finite().min(-10).max(30),
  returnVolatility: z.number().finite().min(0).max(50),
  incomeSources,
  currentPortfolio: money,
  monthlyContribution: money,
  statePensionAge: z.number().int().min(50).max(100).nullable(),
  statePensionAmount: money.nullable(),
};

export interface AgeFields {
  currentAge: number;
  retirementAge: number;
  lifeExpectancy: number;
}

/** currentAge <= retirementAge < lifeExpectancy <= 120, checked on the merged (stored + changed) values. */
export function agesProblem(a: AgeFields): string | null {
  if (!(a.currentAge <= a.retirementAge)) return "Retirement age cannot be below the current age";
  if (!(a.retirementAge < a.lifeExpectancy)) return "Life expectancy must be above the retirement age";
  if (a.lifeExpectancy > 120) return "Life expectancy cannot be above 120";
  return null;
}

export const createScenarioBody = z
  .object({
    ...scenarioFields,
    description: scenarioFields.description.optional(),
    isBaseline: scenarioFields.isBaseline.default(false),
    lifeExpectancy: scenarioFields.lifeExpectancy.default(90),
    inflationRate: scenarioFields.inflationRate.default(2.5),
    expectedReturn: scenarioFields.expectedReturn.default(5),
    returnVolatility: scenarioFields.returnVolatility.default(15),
    incomeSources: scenarioFields.incomeSources.optional(),
    currentPortfolio: scenarioFields.currentPortfolio.default(0),
    monthlyContribution: scenarioFields.monthlyContribution.default(0),
    statePensionAge: scenarioFields.statePensionAge.optional(),
    statePensionAmount: scenarioFields.statePensionAmount.optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    const p = agesProblem(d);
    if (p) ctx.addIssue({ code: "custom", message: p, path: ["retirementAge"] });
  });

export const updateScenarioBody = z
  .object(Object.fromEntries(Object.entries(scenarioFields).map(([k, v]) => [k, v.optional()])) as {
    [K in keyof typeof scenarioFields]: z.ZodOptional<(typeof scenarioFields)[K]>;
  })
  .strict();
