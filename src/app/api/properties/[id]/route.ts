// =============================================================================
// Properties API - Individual property operations
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readModelBody } from "@/lib/validation/model-body";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET /api/properties/[id] - Get single property
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const property = await prisma.property.findFirst({
      where: {
        id,
        userId: session.user.id,
      },
      include: {
        mortgages: true,
      },
    });

    if (!property) {
      return NextResponse.json(
        { error: "Property not found" },
        { status: 404 },
      );
    }

    const mortgageBalance = property.mortgages.reduce(
      (sum, m) => sum + Number(m.currentBalance),
      0,
    );

    return NextResponse.json({
      property: {
        ...property,
        purchasePrice: Number(property.purchasePrice),
        currentValue: Number(property.currentValue),
        ownershipPercent: Number(property.ownershipPercent),
        squareMeters: property.squareMeters
          ? Number(property.squareMeters)
          : null,
        lotSize: property.lotSize ? Number(property.lotSize) : null,
        rentalIncome: property.rentalIncome
          ? Number(property.rentalIncome)
          : null,
        monthlyExpenses: property.monthlyExpenses
          ? Number(property.monthlyExpenses)
          : null,
        annualTaxes: property.annualTaxes ? Number(property.annualTaxes) : null,
        annualInsurance: property.annualInsurance
          ? Number(property.annualInsurance)
          : null,
        hoaFees: property.hoaFees ? Number(property.hoaFees) : null,
        salePrice: property.salePrice ? Number(property.salePrice) : null,
        mortgageBalance,
        equity: Number(property.currentValue) - mortgageBalance,
        mortgages: property.mortgages.map((m) => ({
          ...m,
          originalAmount: Number(m.originalAmount),
          currentBalance: Number(m.currentBalance),
          monthlyPayment: Number(m.monthlyPayment),
          interestRate: Number(m.interestRate),
          extraPrincipal: Number(m.extraPrincipal),
          escrowAmount: m.escrowAmount ? Number(m.escrowAmount) : null,
        })),
      },
    });
  } catch (error) {
    logger.error("Error fetching property", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch property" },
      { status: 500 },
    );
  }
}

// PUT /api/properties/[id] - Update property
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await readModelBody(request, "Property", ["name","propertyType","address","city","state","country","postalCode","purchasePrice","currentValue","currency","ownershipPercent","coOwners","squareMeters","bedrooms","bathrooms","yearBuilt","lotSize","rentalIncome","monthlyExpenses","annualTaxes","annualInsurance","hoaFees","isRental","isPrimaryResidence","isVacationHome","status","notes","purchaseDate","lastValuationDate","soldDate","salePrice"], {"partial":true});
    if (body instanceof NextResponse) return body;

    // Verify ownership
    const existing = await prisma.property.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Property not found" },
        { status: 404 },
      );
    }

    const updateData: Record<string, unknown> = {};

    // Copy all allowed fields
    const allowedFields = [
      "name",
      "propertyType",
      "address",
      "city",
      "state",
      "country",
      "postalCode",
      "purchasePrice",
      "currentValue",
      "currency",
      "ownershipPercent",
      "coOwners",
      "squareMeters",
      "bedrooms",
      "bathrooms",
      "yearBuilt",
      "lotSize",
      "rentalIncome",
      "monthlyExpenses",
      "annualTaxes",
      "annualInsurance",
      "hoaFees",
      "isRental",
      "isPrimaryResidence",
      "isVacationHome",
      "status",
      "notes",
    ];

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        updateData[field] = body[field];
      }
    }

    if (body.purchaseDate !== undefined) {
      updateData.purchaseDate = new Date(body.purchaseDate);
    }
    if (body.lastValuationDate !== undefined) {
      updateData.lastValuationDate = new Date(body.lastValuationDate);
    }
    if (body.soldDate !== undefined) {
      updateData.soldDate = body.soldDate ? new Date(body.soldDate) : null;
    }
    if (body.salePrice !== undefined) {
      updateData.salePrice = body.salePrice;
    }

    // If currentValue changed, update valuation date
    if (body.currentValue !== undefined) {
      updateData.lastValuationDate = new Date();
    }

    const property = await prisma.property.update({
      where: { id },
      data: updateData,
      include: { mortgages: true },
    });

    return NextResponse.json({
      property: {
        ...property,
        purchasePrice: Number(property.purchasePrice),
        currentValue: Number(property.currentValue),
        ownershipPercent: Number(property.ownershipPercent),
      },
    });
  } catch (error) {
    logger.error("Error updating property", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to update property" },
      { status: 500 },
    );
  }
}

// DELETE /api/properties/[id] - Delete property
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    // Verify ownership
    const property = await prisma.property.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!property) {
      return NextResponse.json(
        { error: "Property not found" },
        { status: 404 },
      );
    }

    await prisma.property.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Error deleting property", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to delete property" },
      { status: 500 },
    );
  }
}
