// =============================================================================
// Estate Planning API - Individual beneficiary operations
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { requireUser, withAuth } from "@/lib/authorize";
import { prisma } from "@/lib/prisma";
import { readModelBody } from "@/lib/validation/model-body";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// PUT /api/estate/beneficiaries/[id] - Update beneficiary
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    // Needs a signed-in user
    const [session, authError] = await withAuth(() => requireUser());
    if (authError) return authError;

    const { id } = await params;
    const body = await readModelBody(request, "EstateBeneficiary", ["estatePlanId","name","relationship","contactInfo","percentage","specificAssets","isPrimary","isContingent","isMinor","trustee","ageOfInheritance","notes"], {"partial":true});
    if (body instanceof NextResponse) return body;
    if (body.estatePlanId) {
      const plan = await prisma.estatePlan.findFirst({ where: { id: body.estatePlanId, userId: session.user.id }, select: { id: true } });
      if (!plan) return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    // Verify ownership
    const existing = await prisma.estateBeneficiary.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Beneficiary not found" },
        { status: 404 },
      );
    }

    const {
      estatePlanId,
      name,
      relationship,
      contactInfo,
      percentage,
      specificAssets,
      isPrimary,
      isContingent,
      isMinor,
      trustee,
      ageOfInheritance,
      notes,
    } = body;

    const updateData: Record<string, unknown> = {};

    if (estatePlanId !== undefined) updateData.estatePlanId = estatePlanId;
    if (name !== undefined) updateData.name = name;
    if (relationship !== undefined) updateData.relationship = relationship;
    if (contactInfo !== undefined) updateData.contactInfo = contactInfo;
    if (percentage !== undefined) updateData.percentage = percentage;
    if (specificAssets !== undefined)
      updateData.specificAssets = specificAssets;
    if (isPrimary !== undefined) updateData.isPrimary = isPrimary;
    if (isContingent !== undefined) updateData.isContingent = isContingent;
    if (isMinor !== undefined) updateData.isMinor = isMinor;
    if (trustee !== undefined) updateData.trustee = trustee;
    if (ageOfInheritance !== undefined)
      updateData.ageOfInheritance = ageOfInheritance;
    if (notes !== undefined) updateData.notes = notes;

    const beneficiary = await prisma.estateBeneficiary.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({
      beneficiary: {
        ...beneficiary,
        percentage: beneficiary.percentage
          ? Number(beneficiary.percentage)
          : null,
      },
    });
  } catch (error) {
    logger.error("Error updating beneficiary", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to update beneficiary" },
      { status: 500 },
    );
  }
}

// DELETE /api/estate/beneficiaries/[id] - Delete beneficiary
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    // Needs a signed-in user
    const [session, authError] = await withAuth(() => requireUser());
    if (authError) return authError;

    const { id } = await params;

    // Verify ownership
    const beneficiary = await prisma.estateBeneficiary.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!beneficiary) {
      return NextResponse.json(
        { error: "Beneficiary not found" },
        { status: 404 },
      );
    }

    await prisma.estateBeneficiary.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Error deleting beneficiary", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to delete beneficiary" },
      { status: 500 },
    );
  }
}
