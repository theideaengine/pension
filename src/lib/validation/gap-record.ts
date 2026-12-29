import { z } from "zod";
import { agesProblem } from "./scenario";
import { gapInputSchema } from "../calculators/gap-schema";

const money = z.number().finite().min(0).max(1_000_000_000);

export const gapRecordFields = {
  name: z.string().trim().min(1).max(200),
  currentAge: z.number().int().min(16).max(100),
  retirementAge: z.number().int().min(40).max(100),
  lifeExpectancy: z.number().int().min(50).max(120),
  desiredMonthlyIncome: money,
  currency: z.enum(["EUR", "GBP", "USD"]),
  expectedMonthlyPension: money,
  germanPensionAmount: money.nullable(),
  privatePensionAmount: money.nullable(),
  otherIncomeAmount: money.nullable(),
  inflationRate: z.number().finite().min(-5).max(20),
  expectedReturnRate: z.number().finite().min(-10).max(30),
  existingAssets: money,
  monthlyContribution: money,
  notes: z.string().max(2000).nullable(),
};

export const createGapRecordBody = z
  .object({
    ...gapRecordFields,
    name: gapRecordFields.name.default("Gap Analysis"),
    lifeExpectancy: gapRecordFields.lifeExpectancy.default(85),
    currency: gapRecordFields.currency.default("EUR"),
    germanPensionAmount: gapRecordFields.germanPensionAmount.optional(),
    privatePensionAmount: gapRecordFields.privatePensionAmount.optional(),
    otherIncomeAmount: gapRecordFields.otherIncomeAmount.optional(),
    inflationRate: gapRecordFields.inflationRate.default(2),
    expectedReturnRate: gapRecordFields.expectedReturnRate.default(5),
    existingAssets: gapRecordFields.existingAssets.default(0),
    monthlyContribution: gapRecordFields.monthlyContribution.default(0),
    notes: gapRecordFields.notes.optional(),
    germanPensionId: z.string().uuid().optional(),
    /** What the calculator page calculated with; kept so the stored result equals the one on screen. */
    calculationInputs: gapInputSchema.optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    const p = agesProblem(d);
    if (p) ctx.addIssue({ code: "custom", message: p, path: ["retirementAge"] });
  });

export const updateGapRecordBody = z
  .object(Object.fromEntries(Object.entries(gapRecordFields).map(([k, v]) => [k, v.optional()])) as {
    [K in keyof typeof gapRecordFields]: z.ZodOptional<(typeof gapRecordFields)[K]>;
  })
  .strict();
