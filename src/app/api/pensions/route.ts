// =============================================================================
// PENSION - Pensions Tracking API Route
// =============================================================================
// GET: List all pensions for user
// POST: Create new pension
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getDisplayCurrency } from "@/lib/display-currency-store";
import { verifyAuth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { createPensionSchema, pensionTypeEnum } from "@/lib/validation/schemas";

/** Allowed pension status values for GET filtering */
const pensionStatusEnum = z.enum([
  "ACTIVE",
  "PAID_UP",
  "IN_PAYMENT",
  "TRANSFERRED",
  "CLOSED",
]);

export async function GET(request: NextRequest) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");
    const status = searchParams.get("status");
    const country = searchParams.get("country");

    // Validate filter params against known enums to avoid passing arbitrary strings to Prisma
    const parsedType = type ? pensionTypeEnum.safeParse(type) : null;
    const parsedStatus = status ? pensionStatusEnum.safeParse(status) : null;

    const pensions = await prisma.pensionTracking.findMany({
      where: {
        userId: payload.userId,
        ...(parsedType?.success && { type: parsedType.data }),
        ...(parsedStatus?.success && { status: parsedStatus.data }),
        ...(country && { country }),
      },
      orderBy: [{ status: "asc" }, { currentValue: "desc" }],
      take: 100,
    });

    // Totals are never summed across currencies: they are for one currency (?currency=, default the display currency).
    const counts: Record<string, number> = {};
    for (const x of pensions) counts[x.currency] = (counts[x.currency] ?? 0) + 1;
    const currencies = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    const requested = searchParams.get("currency");
    const currency = requested && counts[requested] ? requested : await getDisplayCurrency(payload.userId);
    const allPensions = pensions;
    const inCurrency = allPensions.filter((x) => x.currency === currency);
    const totals = {
      currency,
      currencies,
      totalCurrentValue: inCurrency.reduce(
        (sum, p) => sum + Number(p.currentValue),
        0,
      ),
      totalContributions: inCurrency.reduce(
        (sum, p) => sum + Number(p.totalContributions),
        0,
      ),
      totalEmployerContributions: inCurrency.reduce(
        (sum, p) => sum + Number(p.employerContributions),
        0,
      ),
      totalProjectedValue: inCurrency
        .filter((p) => p.projectedValue)
        .reduce((sum, p) => sum + Number(p.projectedValue), 0),
      totalProjectedMonthlyPayout: inCurrency
        .filter((p) => p.projectedMonthlyPayout)
        .reduce((sum, p) => sum + Number(p.projectedMonthlyPayout), 0),
      count: inCurrency.length,
      byType: {} as Record<string, number>,
      byStatus: {} as Record<string, number>,
    };

    // Group by type and status
    inCurrency.forEach((p) => {
      totals.byType[p.type] =
        (totals.byType[p.type] || 0) + Number(p.currentValue);
      totals.byStatus[p.status] =
        (totals.byStatus[p.status] || 0) + Number(p.currentValue);
    });

    return NextResponse.json({ pensions, totals });
  } catch (error) {
    logger.error("Pensions fetch error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch pensions" },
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

    // Extended schema for pension tracking (the shared createPensionSchema covers the
    // core fields; we extend it with additional fields used by the tracking model)
    const pensionTrackingSchema = z.object({
      name: z.string().min(1, "Pension name is required").max(200),
      type: pensionTypeEnum,
      provider: z.string().max(200).optional(),
      policyNumber: z.string().max(100).optional(),
      country: z.string().max(5).default("DE"),
      currency: z.string().length(3).toUpperCase().default("EUR"),
      currentValue: z.number().nonnegative("Current value cannot be negative"),
      totalContributions: z.number().nonnegative().default(0),
      employerContributions: z.number().nonnegative().default(0),
      monthlyContribution: z.number().nonnegative().optional(),
      projectedValue: z.number().nonnegative().optional(),
      projectedMonthlyPayout: z.number().nonnegative().optional(),
      startDate: z.string().min(1, "Start date is required"),
      vestingDate: z.string().optional().nullable(),
      retirementAge: z.number().int().min(0).max(150).optional(),
      payoutStartAge: z.number().int().min(0).max(150).optional(),
      status: pensionStatusEnum.default("ACTIVE"),
      isVested: z.boolean().default(false),
      allocation: z.any().optional(),
    });

    const parseResult = pensionTrackingSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
      );
    }

    const data = parseResult.data;

    const pension = await prisma.pensionTracking.create({
      data: {
        userId: payload.userId,
        name: data.name,
        type: data.type,
        provider: data.provider,
        policyNumber: data.policyNumber,
        country: data.country,
        currency: data.currency,
        currentValue: data.currentValue,
        totalContributions: data.totalContributions,
        employerContributions: data.employerContributions,
        monthlyContribution: data.monthlyContribution,
        projectedValue: data.projectedValue,
        projectedMonthlyPayout: data.projectedMonthlyPayout,
        startDate: new Date(data.startDate),
        vestingDate: data.vestingDate ? new Date(data.vestingDate) : null,
        retirementAge: data.retirementAge,
        payoutStartAge: data.payoutStartAge,
        status: data.status,
        isVested: data.isVested,
        allocation: data.allocation,
      },
    });

    return NextResponse.json({ pension }, { status: 201 });
  } catch (error) {
    logger.error("Pension creation error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to create pension" },
      { status: 500 },
    );
  }
}
