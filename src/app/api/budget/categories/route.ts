// =============================================================================
// PENSION - Budget Categories API Route
// =============================================================================
// GET: List all budget categories for user
// POST: Create new category
// PUT: Update category
// DELETE: Delete category
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";
import { createBudgetCategorySchema } from "@/lib/validation/schemas";
import { updateSchemaFrom } from "@/lib/update-schema";

const updateBudgetCategorySchema = updateSchemaFrom(createBudgetCategorySchema).extend({
  id: z.string().uuid("Invalid ID format"),
  isActive: z.boolean().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");
    const includeItems = searchParams.get("includeItems") === "true";

    // Validate the type filter to avoid passing arbitrary strings to Prisma
    const budgetTypeEnum = z.enum(["INCOME", "EXPENSE"]);
    const parsedType = type ? budgetTypeEnum.safeParse(type) : null;

    const categories = await prisma.budgetCategory.findMany({
      where: {
        userId: payload.userId,
        ...(parsedType?.success && { type: parsedType.data }),
        isActive: true,
      },
      include: includeItems
        ? {
            items: {
              orderBy: { createdAt: "desc" },
              take: 10,
            },
          }
        : undefined,
      orderBy: { name: "asc" },
      take: 100,
    });

    return NextResponse.json({ categories });
  } catch (error) {
    logger.error("Budget categories fetch error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch categories" },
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
    const parseResult = createBudgetCategorySchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
      );
    }

    const { name, type, color, icon, monthlyLimit, yearlyLimit } =
      parseResult.data;

    // Check for duplicate name
    const existing = await prisma.budgetCategory.findUnique({
      where: {
        userId_name: {
          userId: payload.userId,
          name,
        },
      },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Category with this name already exists" },
        { status: 409 },
      );
    }

    const category = await prisma.budgetCategory.create({
      data: {
        userId: payload.userId,
        name,
        type,
        color,
        icon,
        monthlyLimit,
        yearlyLimit,
      },
    });

    return NextResponse.json({ category }, { status: 201 });
  } catch (error) {
    logger.error("Budget category creation error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to create category" },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const raw = await request.json().catch(() => null);
    const parsed = updateBudgetCategorySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
      );
    }
    const body = parsed.data;
    const { id, name, type, color, icon, monthlyLimit, yearlyLimit, isActive } =
      body;

    if (!id) {
      return NextResponse.json(
        { error: "Missing category id" },
        { status: 400 },
      );
    }

    // Verify ownership
    const existing = await prisma.budgetCategory.findFirst({
      where: { id, userId: payload.userId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Category not found" },
        { status: 404 },
      );
    }

    // Check for duplicate name if changing name
    if (name && name !== existing.name) {
      const duplicate = await prisma.budgetCategory.findUnique({
        where: {
          userId_name: {
            userId: payload.userId,
            name,
          },
        },
      });
      if (duplicate) {
        return NextResponse.json(
          { error: "Category with this name already exists" },
          { status: 409 },
        );
      }
    }

    const category = await prisma.budgetCategory.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(type !== undefined && { type }),
        ...(color !== undefined && { color }),
        ...(icon !== undefined && { icon }),
        ...(monthlyLimit !== undefined && { monthlyLimit }),
        ...(yearlyLimit !== undefined && { yearlyLimit }),
        ...(isActive !== undefined && { isActive }),
      },
    });

    return NextResponse.json({ category });
  } catch (error) {
    logger.error("Budget category update error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to update category" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const payload = await verifyAuth(request);
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { error: "Missing category id" },
        { status: 400 },
      );
    }

    // Verify ownership
    const existing = await prisma.budgetCategory.findFirst({
      where: { id, userId: payload.userId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Category not found" },
        { status: 404 },
      );
    }

    // Soft delete by setting isActive to false (preserves history)
    await prisma.budgetCategory.update({
      where: { id },
      data: { isActive: false },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Budget category delete error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to delete category" },
      { status: 500 },
    );
  }
}
