import { NextRequest } from "next/server";
import { z } from "zod";
import { calculatorRoute } from "@/lib/calculators/api";
import { calculateUKPension, calculateVoluntaryNI } from "@/lib/calculators/uk-pension";

const schema = z.object({
  birthDate: z.coerce.date(),
  qualifyingYears: z.number().min(0).max(60),
  deferralWeeks: z.number().min(0).max(1500).optional(),
  gbpToEur: z.number().positive().max(10).optional(),
  lifeExpectancy: z.number().min(60).max(110).optional(),
  voluntaryYearsToBuy: z.number().int().min(0).max(35).optional(),
});

export async function POST(request: NextRequest) {
  return calculatorRoute(
    request,
    (b) => schema.parse(b),
    ({ voluntaryYearsToBuy, ...inputs }) => ({
      ...calculateUKPension(inputs),
      voluntaryNI:
        voluntaryYearsToBuy !== undefined
          ? calculateVoluntaryNI(inputs.qualifyingYears, voluntaryYearsToBuy)
          : null,
    }),
  );
}
