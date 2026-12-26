/**
 * Calculators API Root
 *
 * GET /api/calculators - List all available calculators
 */

import { NextResponse } from "next/server";
import {
  AVAILABLE_CALCULATORS,
  CALCULATOR_API_VERSION,
  DATA_SOURCE,
} from "@/lib/calculators/middleware";

export async function GET() {
  return NextResponse.json({
    success: true,
    data: {
      version: CALCULATOR_API_VERSION,
      dataSource: DATA_SOURCE,
      calculators: AVAILABLE_CALCULATORS,
    },
    metadata: {
      timestamp: new Date().toISOString(),
      totalCalculators: AVAILABLE_CALCULATORS.length,
      availableCount: AVAILABLE_CALCULATORS.filter(
        (c) => c.status === "available",
      ).length,
    },
  });
}
