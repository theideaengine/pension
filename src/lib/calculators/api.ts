/** Shared plumbing of the calculator routes: sign-in check, rate limit, input parsing, error mapping. */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, withAuth } from "@/lib/authorize";
import { errorResponse, checkCalculatorRateLimit, withErrorHandling } from "./middleware";
import type { GermanPensionInputs } from "./types";

const finite = z.number().finite();

export const germanInputSchema = z.object({
  birthDate: z.coerce.date(),
  currentEntgeltpunkte: finite.min(0).max(150).optional(),
  earningsHistory: z
    .array(z.object({ year: z.number().int().min(2002).max(2100), grossIncome: finite.min(0).max(10_000_000) }))
    .max(80)
    .optional(),
  futureAnnualIncome: finite.min(0).max(10_000_000).optional(),
  plannedRetirementAge: finite.min(60).max(75).optional(),
  hasLongInsuredPeriod: z.boolean().optional(),
  hasVeryLongInsuredPeriod: z.boolean().optional(),
  childless: z.boolean().optional(),
  lifeExpectancy: finite.min(60).max(110).optional(),
});

export function toGermanInputs(body: z.infer<typeof germanInputSchema>): GermanPensionInputs {
  return { ...body };
}

/** Run a calculator behind sign-in and the rate limit. `parse` throws a ZodError on bad input. */
export async function calculatorRoute<T>(
  request: NextRequest,
  parse: (body: unknown) => T,
  run: (input: T) => unknown,
): Promise<NextResponse> {
  const [, authError] = await withAuth(requireUser);
  if (authError) return authError;
  const limited = await checkCalculatorRateLimit(request);
  if (limited) return limited;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "The request body is not valid JSON", undefined, 400);
  }

  let input: T;
  try {
    input = parse(body);
  } catch (e) {
    if (e instanceof z.ZodError) {
      return errorResponse(
        "VALIDATION_ERROR",
        "Some inputs are invalid",
        e.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`),
        400,
      );
    }
    throw e;
  }
  return withErrorHandling(() => run(input));
}
