// =============================================================================
// Estate Planning API - Beneficiaries
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { requireUser, withAuth } from "@/lib/authorize";
import { prisma } from "@/lib/prisma";
import { readModelBody } from "@/lib/validation/model-body";

// GET /api/estate/beneficiaries - Get all beneficiaries
export async function GET() {
  try {
    // Needs a signed-in user
    const [session, authError] = await withAuth(() => requireUser());
    if (authError) return authError;

    const beneficiaries = await prisma.estateBeneficiary.findMany({
      where: { userId: session.user.id },
      include: {
        estatePlan: {
          select: {
            id: true,
            title: true,
            documentType: true,
          },
        },
      },
      orderBy: [{ isPrimary: "desc" }, { name: "asc" }],
      take: 100,
    });

    // Calculate total allocation
    const totalPercentage = beneficiaries.reduce(
      (sum, b) => sum + (b.percentage ? Number(b.percentage) : 0),
      0,
    );

    return NextResponse.json({
      beneficiaries: beneficiaries.map((b) => ({
        ...b,
        percentage: b.percentage ? Number(b.percentage) : null,
      })),
      summary: {
        totalBeneficiaries: beneficiaries.length,
        primaryBeneficiaries: beneficiaries.filter((b) => b.isPrimary).length,
        contingentBeneficiaries: beneficiaries.filter((b) => b.isContingent)
          .length,
        totalPercentageAllocated: totalPercentage,
        remainingPercentage: 100 - totalPercentage,
      },
    });
  } catch (error) {
    logger.error("Error fetching beneficiaries", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch beneficiaries" },
      { status: 500 },
    );
  }
}

// POST /api/estate/beneficiaries - Create beneficiary
export async function POST(request: NextRequest) {
  try {
    // Needs a signed-in user
    const [session, authError] = await withAuth(() => requireUser());
    if (authError) return authError;

    const body = await readModelBody(request, "EstateBeneficiary", ["estatePlanId","name","relationship","contactInfo","percentage","specificAssets","isPrimary","isContingent","isMinor","trustee","ageOfInheritance","notes"], {"required":["name","relationship"]});
    if (body instanceof NextResponse) return body;
    if (body.estatePlanId) {
      const plan = await prisma.estatePlan.findFirst({ where: { id: body.estatePlanId, userId: session.user.id }, select: { id: true } });
      if (!plan) return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }
    const {
      estatePlanId,
      name,
      relationship,
      contactInfo,
      percentage,
      specificAssets,
      isPrimary = true,
      isContingent = false,
      isMinor = false,
      trustee,
      ageOfInheritance,
      notes,
    } = body;

    if (!name || !relationship) {
      return NextResponse.json(
        { error: "Name and relationship are required" },
        { status: 400 },
      );
    }

    const beneficiary = await prisma.estateBeneficiary.create({
      data: {
        userId: session.user.id,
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
      },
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
    logger.error("Error creating beneficiary", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to create beneficiary" },
      { status: 500 },
    );
  }
}
