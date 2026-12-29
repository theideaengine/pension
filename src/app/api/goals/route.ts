// =============================================================================
// PENSION - Goals API Route
// =============================================================================
// GET: List all goals for user
// POST: Create new goal
// =============================================================================

import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { apiSuccess, apiError } from "@/lib/api-response";
import { logger } from "@/lib/logger";
import { capDecimal } from "@/lib/decimal";
import { GOAL_STATUSES, GOAL_TYPES, createGoalSchema, progressPercent, projectedCompletion, summarizeGoals } from "@/lib/goals";
import { getDisplayCurrency } from "@/lib/display-currency-store";

export async function GET(request: NextRequest) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return apiError("Unauthorized", 401);
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");
    const status = searchParams.get("status");

    // Validate filter params to avoid passing arbitrary strings to Prisma
    const goalTypeEnum = z.enum(GOAL_TYPES);
    const goalStatusEnum = z.enum(GOAL_STATUSES);
    const parsedType = type ? goalTypeEnum.safeParse(type) : null;
    const parsedStatus = status ? goalStatusEnum.safeParse(status) : null;

    const goals = await prisma.financialGoal.findMany({
      where: {
        userId: payload.userId,
        ...(parsedType?.success && { type: parsedType.data }),
        ...(parsedStatus?.success && { status: parsedStatus.data }),
      },
      include: {
        linkedAccount: {
          select: { id: true, name: true, type: true },
        },
        milestones: {
          orderBy: { targetDate: "asc" },
        },
      },
      orderBy: [{ priority: "desc" }, { targetDate: "asc" }],
      take: 100,
    });

    const display = await getDisplayCurrency(payload.userId);

    return apiSuccess({
      goals,
      summary: summarizeGoals(goals, display),
    });
  } catch (error) {
    logger.error("Goals fetch error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return apiError("Failed to fetch goals", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return apiError("Unauthorized", 401);
    }

    const body = await request.json().catch(() => null);
    const parseResult = createGoalSchema.safeParse(body);

    if (!parseResult.success) {
      return apiError(
        parseResult.error.issues[0]?.message || "Invalid request",
        400,
      );
    }

    const {
      name,
      description,
      type,
      priority,
      targetAmount,
      currentAmount,
      currency,
      startDate,
      targetDate,
      monthlyContribution,
      linkedAccountId,
      color,
      icon,
      milestones,
    } = parseResult.data;

    if (linkedAccountId) {
      const own = await prisma.financialAccount.findFirst({ where: { id: linkedAccountId, userId: payload.userId }, select: { id: true } });
      if (!own) return apiError("Account not found", 404);
    }

    const progress = progressPercent({ targetAmount, currentAmount });
    const projected = projectedCompletion({ targetAmount, currentAmount, monthlyContribution });
    const goalCurrency = currency ?? (await getDisplayCurrency(payload.userId));

    const goal = await prisma.financialGoal.create({
      data: {
        userId: payload.userId,
        name,
        description,
        type,
        priority: priority || "MEDIUM",
        targetAmount,
        currentAmount,
        currency: goalCurrency,
        startDate: startDate ? new Date(startDate) : new Date(),
        targetDate: new Date(targetDate),
        progressPercent: capDecimal(progress, 5, 2),
        monthlyContribution,
        projectedCompletion: projected,
        linkedAccountId,
        color,
        icon,
        milestones: milestones?.length
          ? {
              create: milestones.map((m) => ({
                name: m.name,
                targetAmount: m.targetAmount,
                targetDate: new Date(m.targetDate),
              })),
            }
          : undefined,
      },
      include: {
        linkedAccount: {
          select: { id: true, name: true, type: true },
        },
        milestones: true,
      },
    });

    return apiSuccess({ goal }, 201);
  } catch (error) {
    logger.error("Goal creation error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return apiError("Failed to create goal", 500);
  }
}
