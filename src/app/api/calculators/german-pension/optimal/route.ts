import { NextRequest } from "next/server";
import { calculatorRoute, germanInputSchema, toGermanInputs } from "@/lib/calculators/api";
import { calculateOptimalRetirement } from "@/lib/calculators/german-pension";

export async function POST(request: NextRequest) {
  return calculatorRoute(request, (b) => toGermanInputs(germanInputSchema.parse(b)), calculateOptimalRetirement);
}
