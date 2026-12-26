import { NextRequest } from "next/server";
import { calculatorRoute } from "@/lib/calculators/api";
import { calculateGapAnalysis } from "@/lib/calculators/gap-analysis";
import { gapInputSchema } from "@/lib/calculators/gap-schema";

export async function POST(request: NextRequest) {
  return calculatorRoute(request, (b) => gapInputSchema.parse(b), calculateGapAnalysis);
}
