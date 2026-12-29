// =============================================================================
// PENSION - Single Goal API Route
// =============================================================================
// GET: Get goal by ID
// PUT: Update goal
// DELETE: Delete goal
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { capDecimal } from "@/lib/decimal";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { progressPercent, projectedCompletion, updateGoalSchema } from "@/lib/goals";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const goal = await prisma.financialGoal.findFirst({
      where: {
        id,
        userId: payload.userId,
      },
      include: {
        linkedAccount: {
          select: { id: true, name: true, type: true, balance: true },
        },
        milestones: {
          orderBy: { targetDate: "asc" },
        },
      },
    });

    if (!goal) {
      return NextResponse.json({ error: "Goal not found" }, { status: 404 });
    }

    return NextResponse.json({ goal });
  } catch (error) {
    logger.error("Goal fetch error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch goal" },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const raw = await request.json().catch(() => null);
    const parsed = updateGoalSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
      );
    }
    const body = parsed.data;

    // Verify ownership
    const existing = await prisma.financialGoal.findFirst({
      where: { id, userId: payload.userId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Goal not found" }, { status: 404 });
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
      status,
      linkedAccountId,
      color,
      icon,
    } = body;

    if (linkedAccountId) {
      const own = await prisma.financialAccount.findFirst({ where: { id: linkedAccountId, userId: payload.userId }, select: { id: true } });
      if (!own) return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    // Progress and the projected date follow the amounts as they are after this change
    const newTarget = targetAmount ?? Number(existing.targetAmount);
    const newCurrent = currentAmount ?? Number(existing.currentAmount);
    const newContribution =
      monthlyContribution !== undefined
        ? monthlyContribution
        : existing.monthlyContribution === null
          ? null
          : Number(existing.monthlyContribution);
    const progress = progressPercent({ targetAmount: newTarget, currentAmount: newCurrent });
    const projected = projectedCompletion({
      targetAmount: newTarget,
      currentAmount: newCurrent,
      monthlyContribution: newContribution,
    });

    // Handle status changes: the completion date is set when a goal becomes completed and cleared when it stops being so
    let completedAt = existing.completedAt;
    if (status === "COMPLETED" && existing.status !== "COMPLETED") {
      completedAt = new Date();
    } else if (status !== undefined && status !== "COMPLETED") {
      completedAt = null;
    }

    const goal = await prisma.financialGoal.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(type !== undefined && { type }),
        ...(priority !== undefined && { priority }),
        ...(targetAmount !== undefined && { targetAmount }),
        ...(currentAmount !== undefined && { currentAmount }),
        ...(currency !== undefined && { currency }),
        ...(startDate !== undefined && { startDate: new Date(startDate) }),
        ...(targetDate !== undefined && { targetDate: new Date(targetDate) }),
        ...(monthlyContribution !== undefined && { monthlyContribution }),
        ...(status !== undefined && { status }),
        ...(linkedAccountId !== undefined && { linkedAccountId }),
        ...(color !== undefined && { color }),
        ...(icon !== undefined && { icon }),
        progressPercent: capDecimal(progress, 5, 2),
        projectedCompletion: projected,
        completedAt,
      },
      include: {
        linkedAccount: {
          select: { id: true, name: true, type: true },
        },
        milestones: true,
      },
    });

    return NextResponse.json({ goal });
  } catch (error) {
    logger.error("Goal update error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to update goal" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    // Verify ownership
    const existing = await prisma.financialGoal.findFirst({
      where: { id, userId: payload.userId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Goal not found" }, { status: 404 });
    }

    await prisma.financialGoal.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Goal delete error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to delete goal" },
      { status: 500 },
    );
  }
}
