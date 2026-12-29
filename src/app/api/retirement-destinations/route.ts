// =============================================================================
// PENSION - Retirement Destinations API Route
// =============================================================================
// GET: List all retirement destinations for user
// POST: Create new retirement destination
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { createRetirementDestinationSchema } from "@/lib/validation/schemas";

export async function GET(request: NextRequest) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const country = searchParams.get("country");
    const shortlistedOnly = searchParams.get("shortlisted") === "true";

    const destinations = await prisma.retirementDestination.findMany({
      where: {
        userId: payload.userId,
        ...(country && { country }),
        ...(shortlistedOnly && { isShortlisted: true }),
      },
      orderBy: [
        { isShortlisted: "desc" },
        { ranking: "asc" },
        { totalMonthlyCost: "asc" },
      ],
    });

    // Calculate comparison stats
    const stats = {
      count: destinations.length,
      shortlistedCount: destinations.filter((d) => d.isShortlisted).length,
      avgMonthlyCost:
        destinations.length > 0
          ? destinations.reduce(
              (sum, d) => sum + Number(d.totalMonthlyCost),
              0,
            ) / destinations.length
          : 0,
      minMonthlyCost:
        destinations.length > 0
          ? Math.min(...destinations.map((d) => Number(d.totalMonthlyCost)))
          : 0,
      maxMonthlyCost:
        destinations.length > 0
          ? Math.max(...destinations.map((d) => Number(d.totalMonthlyCost)))
          : 0,
      countries: [...new Set(destinations.map((d) => d.country))],
    };

    return NextResponse.json({ destinations, stats });
  } catch (error) {
    logger.error("Retirement destinations fetch error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch retirement destinations" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const parseResult = createRetirementDestinationSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
      );
    }

    const data = parseResult.data;

    // Calculate total monthly cost
    const totalMonthlyCost =
      data.housingCost +
      data.healthcareCost +
      data.foodCost +
      data.transportCost +
      data.utilitiesCost +
      data.otherCosts;

    const destination = await prisma.retirementDestination.create({
      data: {
        userId: payload.userId,
        country: data.country,
        city: data.city,
        region: data.region,
        costOfLivingIndex: data.costOfLivingIndex,
        housingCost: data.housingCost,
        healthcareCost: data.healthcareCost,
        foodCost: data.foodCost,
        transportCost: data.transportCost,
        utilitiesCost: data.utilitiesCost,
        otherCosts: data.otherCosts,
        totalMonthlyCost,
        climateScore: data.climateScore,
        healthcareScore: data.healthcareScore,
        safetyScore: data.safetyScore,
        infrastructureScore: data.infrastructureScore,
        taxRate: data.taxRate,
        taxNotes: data.taxNotes,
        visaRequired: data.visaRequired,
        visaNotes: data.visaNotes,
        localCurrency: data.localCurrency,
        exchangeRate: data.exchangeRate,
        isShortlisted: data.isShortlisted,
        notes: data.notes,
        ranking: data.ranking,
      },
    });

    return NextResponse.json({ destination }, { status: 201 });
  } catch (error) {
    logger.error("Retirement destination creation error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to create retirement destination" },
      { status: 500 },
    );
  }
}
