import { z } from "zod";

const currency = z.enum(["EUR", "GBP", "USD"]);

const gapObject = z.object({
  currentAge: z.number().min(16).max(100),
  retirementAge: z.number().min(40).max(100),
  lifeExpectancy: z.number().min(50).max(120).default(90),
  desiredMonthlyIncome: z.number().finite().min(0).max(1_000_000),
  currency,
  fxRates: z.partialRecord(currency, z.number().positive().max(1000)).optional(),
  pensionSources: z
    .array(
      z.object({
        name: z.string().min(1).max(100),
        type: z.enum(["german", "uk", "private", "company", "other"]).default("other"),
        monthlyAmount: z.number().finite().min(0).max(1_000_000),
        currency: currency.optional(),
        startAge: z.number().min(40).max(110),
        endAge: z.number().min(40).max(120).optional(),
        inflationAdjusted: z.boolean().default(false),
        certainty: z.number().min(0).max(100).default(100),
      }),
    )
    .max(30),
  existingAssets: z.number().finite().min(0).optional(),
  monthlyContribution: z.number().finite().min(0).optional(),
  inflationRate: z.number().min(-0.05).max(0.3).optional(),
  investmentReturnRate: z.number().min(-0.2).max(0.3).optional(),
  annualFeeRate: z.number().min(0).max(0.1).optional(),
  germanPensionId: z.string().optional(),
  ukPensionId: z.string().optional(),
});

/** A source without its own currency uses the currency of the analysis. */
export const gapInputSchema = gapObject.transform((v) => ({
  ...v,
  pensionSources: v.pensionSources.map((s) => ({ ...s, currency: s.currency ?? v.currency })),
}));
