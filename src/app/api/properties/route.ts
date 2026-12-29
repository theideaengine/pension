// =============================================================================
// Properties API - Real estate management
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { totalsByCurrency } from "@/lib/display-currency";
import { getDisplayCurrency } from "@/lib/display-currency-store";

// An empty number box of the form arrives as null.
const createPropertySchema = z.object({
  name: z.string().min(1, "Property name is required").max(200),
  propertyType: z.enum([
    "HOUSE",
    "APARTMENT",
    "CONDO",
    "TOWNHOUSE",
    "DUPLEX",
    "MULTI_FAMILY",
    "COMMERCIAL",
    "LAND",
    "OTHER",
  ]),
  address: z.string().max(500).optional(),
  city: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  country: z.string().length(2).default("DE"),
  postalCode: z.string().max(20).optional(),
  purchasePrice: z.number().positive("Purchase price must be positive"),
  purchaseDate: z
    .string()
    .datetime()
    .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  currentValue: z.number().positive("Current value must be positive"),
  currency: z.string().length(3).default("EUR"),
  ownershipPercent: z.number().min(0).max(100).default(100),
  coOwners: z.array(z.any()).default([]),
  squareMeters: z.number().positive().nullish(),
  bedrooms: z.number().int().nonnegative().nullish(),
  bathrooms: z.number().nonnegative().nullish(),
  yearBuilt: z.number().int().min(1800).max(2100).nullish(),
  lotSize: z.number().positive().nullish(),
  rentalIncome: z.number().nonnegative().nullish(),
  monthlyExpenses: z.number().nonnegative().nullish(),
  annualTaxes: z.number().nonnegative().nullish(),
  annualInsurance: z.number().nonnegative().nullish(),
  hoaFees: z.number().nonnegative().nullish(),
  isRental: z.boolean().default(false),
  isPrimaryResidence: z.boolean().default(false),
  isVacationHome: z.boolean().default(false),
  notes: z.string().max(2000).optional(),
});

// GET /api/properties - Get all properties
export async function GET() {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const properties = await prisma.property.findMany({
      where: { userId: session.user.id },
      include: {
        mortgages: {
          where: { status: "ACTIVE" },
        },
      },
      orderBy: { currentValue: "desc" },
    });

    // Totals add up only properties in the display currency; the rest are listed per currency.
    // A property's mortgage balance counts the mortgages in the property's own currency.
    // Value, balance and equity totals are your ownership share; wholeValue and wholeEquity are the whole properties.
    const display = await getDisplayCurrency(session.user.id);
    let totalValue = 0;
    let totalEquity = 0;
    let totalMortgageBalance = 0;
    let wholeValue = 0;
    let wholeEquity = 0;
    let monthlyRentalIncome = 0;
    let monthlyExpenses = 0;

    const formattedProperties = properties.map((p) => {
      const mortgageBalance = p.mortgages
        .filter((m) => m.currency === p.currency)
        .reduce((sum, m) => sum + Number(m.currentBalance), 0);
      const equity = Number(p.currentValue) - mortgageBalance;
      const share = Number(p.ownershipPercent) / 100;

      if (p.currency === display) {
        totalValue += Number(p.currentValue) * share;
        totalMortgageBalance += mortgageBalance * share;
        totalEquity += equity * share;
        wholeValue += Number(p.currentValue);
        wholeEquity += equity;
        monthlyRentalIncome += Number(p.rentalIncome || 0);
        monthlyExpenses += Number(p.monthlyExpenses || 0);
      }

      return {
        ...p,
        purchasePrice: Number(p.purchasePrice),
        currentValue: Number(p.currentValue),
        ownershipPercent: Number(p.ownershipPercent),
        squareMeters: p.squareMeters ? Number(p.squareMeters) : null,
        lotSize: p.lotSize ? Number(p.lotSize) : null,
        rentalIncome: p.rentalIncome ? Number(p.rentalIncome) : null,
        monthlyExpenses: p.monthlyExpenses ? Number(p.monthlyExpenses) : null,
        annualTaxes: p.annualTaxes ? Number(p.annualTaxes) : null,
        annualInsurance: p.annualInsurance ? Number(p.annualInsurance) : null,
        hoaFees: p.hoaFees ? Number(p.hoaFees) : null,
        salePrice: p.salePrice ? Number(p.salePrice) : null,
        mortgageBalance,
        equity,
        mortgages: p.mortgages.map((m) => ({
          ...m,
          originalAmount: Number(m.originalAmount),
          currentBalance: Number(m.currentBalance),
          monthlyPayment: Number(m.monthlyPayment),
          interestRate: Number(m.interestRate),
          extraPrincipal: Number(m.extraPrincipal),
          escrowAmount: m.escrowAmount ? Number(m.escrowAmount) : null,
        })),
      };
    });

    return NextResponse.json({
      properties: formattedProperties,
      summary: {
        currency: display,
        otherCurrencies: totalsByCurrency(
          properties.filter((p) => p.currency !== display),
          (p) => p.currency,
          (p) => (Number(p.currentValue) * Number(p.ownershipPercent)) / 100,
        ),
        totalProperties: properties.length,
        totalValue,
        totalMortgageBalance,
        totalEquity,
        wholeValue,
        wholeEquity,
        monthlyRentalIncome,
        monthlyExpenses,
        netMonthlyIncome: monthlyRentalIncome - monthlyExpenses,
        byType: await prisma.property.groupBy({
          by: ["propertyType"],
          where: { userId: session.user.id, currency: display },
          _count: true,
          _sum: { currentValue: true },
        }),
      },
    });
  } catch (error) {
    logger.error("Error fetching properties", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch properties" },
      { status: 500 },
    );
  }
}

// POST /api/properties - Create property
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const parseResult = createPropertySchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
      );
    }

    const {
      name,
      propertyType,
      address,
      city,
      state,
      country,
      postalCode,
      purchasePrice,
      purchaseDate,
      currentValue,
      currency,
      ownershipPercent,
      coOwners,
      squareMeters,
      bedrooms,
      bathrooms,
      yearBuilt,
      lotSize,
      rentalIncome,
      monthlyExpenses,
      annualTaxes,
      annualInsurance,
      hoaFees,
      isRental,
      isPrimaryResidence,
      isVacationHome,
      notes,
    } = parseResult.data;

    const property = await prisma.property.create({
      data: {
        userId: session.user.id,
        name,
        propertyType,
        address,
        city,
        state,
        country,
        postalCode,
        purchasePrice,
        purchaseDate: new Date(purchaseDate),
        currentValue,
        lastValuationDate: new Date(),
        currency,
        ownershipPercent,
        coOwners,
        squareMeters,
        bedrooms,
        bathrooms,
        yearBuilt,
        lotSize,
        rentalIncome,
        monthlyExpenses,
        annualTaxes,
        annualInsurance,
        hoaFees,
        isRental,
        isPrimaryResidence,
        isVacationHome,
        notes,
      },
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
    logger.error("Error creating property", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to create property" },
      { status: 500 },
    );
  }
}
