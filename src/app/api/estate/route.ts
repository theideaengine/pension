// =============================================================================
// Estate Planning API - List and Create estate documents
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { z } from "zod";
import { requireUser, withAuth } from "@/lib/authorize";
import { prisma } from "@/lib/prisma";
import {
  EstateDocumentType,
  EstateDocumentStatus,
  Prisma,
} from "@prisma/client";

const createEstatePlanSchema = z.object({
  documentType: z.enum([
    "WILL",
    "LIVING_WILL",
    "POWER_OF_ATTORNEY",
    "HEALTHCARE_PROXY",
    "TRUST",
    "BENEFICIARY_DESIGNATION",
    "LETTER_OF_INSTRUCTION",
    "GUARDIAN_DESIGNATION",
    "OTHER",
  ]),
  title: z.string().min(1, "Title is required").max(200),
  description: z.string().max(2000).optional(),
  status: z.enum(["DRAFT", "ACTIVE", "SUPERSEDED", "REVOKED"]).default("DRAFT"),
  createdDate: z
    .string()
    .datetime()
    .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  lastReviewDate: z.string().datetime().optional().nullable(),
  nextReviewDate: z.string().datetime().optional().nullable(),
  expiryDate: z.string().datetime().optional().nullable(),
  attorney: z.string().max(200).optional(),
  attorneyContact: z.string().max(500).optional(),
  notarized: z.boolean().default(false),
  notarizedDate: z.string().datetime().optional().nullable(),
  witnesses: z.array(z.any()).default([]),
  documentUrl: z.string().url().max(500).optional(),
  storageLocation: z.string().max(500).optional(),
  notes: z.string().max(2000).optional(),
});

// GET /api/estate - Get estate plans
export async function GET(request: NextRequest) {
  try {
    // Needs a signed-in user
    const [session, authError] = await withAuth(() => requireUser());
    if (authError) return authError;

    const { searchParams } = new URL(request.url);
    const documentType = searchParams.get("type") as EstateDocumentType | null;
    const statusParam = searchParams.get(
      "status",
    ) as EstateDocumentStatus | null;

    const where: Prisma.EstatePlanWhereInput = {
      userId: session.user.id,
      ...(documentType && { documentType }),
      ...(statusParam && { status: statusParam }),
    };

    const [plans, beneficiaries] = await Promise.all([
      prisma.estatePlan.findMany({
        where,
        include: {
          beneficiaries: true,
        },
        orderBy: { createdDate: "desc" },
        take: 100,
      }),
      prisma.estateBeneficiary.findMany({
        where: { userId: session.user.id },
        orderBy: { isPrimary: "desc" },
        take: 100,
      }),
    ]);

    // Group by document type
    const byType = await prisma.estatePlan.groupBy({
      by: ["documentType"],
      where: { userId: session.user.id },
      _count: true,
    });

    // Check for documents needing review
    const needsReview = plans.filter((p) => {
      if (!p.nextReviewDate) return false;
      return new Date(p.nextReviewDate) <= new Date();
    });

    // Check for expired documents
    const expired = plans.filter((p) => {
      if (!p.expiryDate) return false;
      return new Date(p.expiryDate) <= new Date();
    });

    return NextResponse.json({
      plans,
      beneficiaries,
      summary: {
        totalDocuments: plans.length,
        activeDocuments: plans.filter((p) => p.status === "ACTIVE").length,
        needsReviewCount: needsReview.length,
        expiredCount: expired.length,
        byType: byType.map((t) => ({
          type: t.documentType,
          count: t._count,
        })),
      },
      alerts: {
        needsReview: needsReview.map((p) => ({
          id: p.id,
          title: p.title,
          type: p.documentType,
          nextReviewDate: p.nextReviewDate,
        })),
        expired: expired.map((p) => ({
          id: p.id,
          title: p.title,
          type: p.documentType,
          expiryDate: p.expiryDate,
        })),
      },
    });
  } catch (error) {
    logger.error("Error fetching estate plans", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch estate plans" },
      { status: 500 },
    );
  }
}

// POST /api/estate - Create estate plan
export async function POST(request: NextRequest) {
  try {
    // Needs a signed-in user
    const [session, authError] = await withAuth(() => requireUser());
    if (authError) return authError;

    const body = await request.json();
    const parseResult = createEstatePlanSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
      );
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
    } = parseResult.data;

    const plan = await prisma.estatePlan.create({
      data: {
        userId: session.user.id,
        documentType,
        title,
        description,
        status,
        createdDate: new Date(createdDate),
        lastReviewDate: lastReviewDate ? new Date(lastReviewDate) : null,
        nextReviewDate: nextReviewDate ? new Date(nextReviewDate) : null,
        expiryDate: expiryDate ? new Date(expiryDate) : null,
        attorney,
        attorneyContact,
        notarized,
        notarizedDate: notarizedDate ? new Date(notarizedDate) : null,
        witnesses,
        documentUrl,
        storageLocation,
        notes,
      },
    });

    return NextResponse.json({ plan });
  } catch (error) {
    logger.error("Error creating estate plan", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to create estate plan" },
      { status: 500 },
    );
  }
}
