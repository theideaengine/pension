// =============================================================================
// Estate Planning API - Individual document operations
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { requireUser, withAuth } from "@/lib/authorize";
import { prisma } from "@/lib/prisma";
import { readModelBody } from "@/lib/validation/model-body";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET /api/estate/[id] - Get single estate plan
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    // Needs a signed-in user
    const [session, authError] = await withAuth(() => requireUser());
    if (authError) return authError;

    const { id } = await params;

    const plan = await prisma.estatePlan.findFirst({
      where: {
        id,
        userId: session.user.id,
      },
      include: {
        beneficiaries: true,
      },
    });

    if (!plan) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    return NextResponse.json({ plan });
  } catch (error) {
    logger.error("Error fetching estate plan", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch estate plan" },
      { status: 500 },
    );
  }
}

// PUT /api/estate/[id] - Update estate plan
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    // Needs a signed-in user
    const [session, authError] = await withAuth(() => requireUser());
    if (authError) return authError;

    const { id } = await params;
    const body = await readModelBody(request, "EstatePlan", ["documentType","title","description","status","createdDate","lastReviewDate","nextReviewDate","expiryDate","attorney","attorneyContact","notarized","notarizedDate","witnesses","documentUrl","storageLocation","notes","isActive"], {"partial":true});
    if (body instanceof NextResponse) return body;

    // Verify ownership
    const existing = await prisma.estatePlan.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    const {
      documentType,
      title,
      description,
      status,
      createdDate,
      lastReviewDate,
      nextReviewDate,
      expiryDate,
      attorney,
      attorneyContact,
      notarized,
      notarizedDate,
      witnesses,
      documentUrl,
      storageLocation,
      notes,
      isActive,
    } = body;

    const updateData: Record<string, unknown> = {};

    if (documentType !== undefined) updateData.documentType = documentType;
    if (title !== undefined) updateData.title = title;
    if (description !== undefined) updateData.description = description;
    if (status !== undefined) updateData.status = status;
    if (createdDate !== undefined)
      updateData.createdDate = new Date(createdDate);
    if (lastReviewDate !== undefined)
      updateData.lastReviewDate = lastReviewDate
        ? new Date(lastReviewDate)
        : null;
    if (nextReviewDate !== undefined)
      updateData.nextReviewDate = nextReviewDate
        ? new Date(nextReviewDate)
        : null;
    if (expiryDate !== undefined)
      updateData.expiryDate = expiryDate ? new Date(expiryDate) : null;
    if (attorney !== undefined) updateData.attorney = attorney;
    if (attorneyContact !== undefined)
      updateData.attorneyContact = attorneyContact;
    if (notarized !== undefined) updateData.notarized = notarized;
    if (notarizedDate !== undefined)
      updateData.notarizedDate = notarizedDate ? new Date(notarizedDate) : null;
    if (witnesses !== undefined) updateData.witnesses = witnesses;
    if (documentUrl !== undefined) updateData.documentUrl = documentUrl;
    if (storageLocation !== undefined)
      updateData.storageLocation = storageLocation;
    if (notes !== undefined) updateData.notes = notes;
    if (isActive !== undefined) updateData.isActive = isActive;

    const plan = await prisma.estatePlan.update({
      where: { id },
      data: updateData,
      include: { beneficiaries: true },
    });

    return NextResponse.json({ plan });
  } catch (error) {
    logger.error("Error updating estate plan", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to update estate plan" },
      { status: 500 },
    );
  }
}

// DELETE /api/estate/[id] - Delete estate plan
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    // Needs a signed-in user
    const [session, authError] = await withAuth(() => requireUser());
    if (authError) return authError;

    const { id } = await params;

    // Verify ownership
    const plan = await prisma.estatePlan.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!plan) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    await prisma.estatePlan.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Error deleting estate plan", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to delete estate plan" },
      { status: 500 },
    );
  }
}
