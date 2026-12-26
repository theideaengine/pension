// =============================================================================
// PENSION - Financial Accounts API
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createAccountSchema } from "@/lib/accounts";
import { getDisplayCurrency } from "@/lib/display-currency-store";

// GET - List all accounts
export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accounts = await prisma.financialAccount.findMany({
      where: { userId: session.userId },
      include: {
        _count: {
          select: { holdings: true, transactions: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ accounts });
  } catch (error) {
    logger.error("List accounts error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to fetch accounts" },
      { status: 500 },
    );
  }
}

// POST - Create new account
export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const data = createAccountSchema.parse(body);
    const currency = data.currency ?? (await getDisplayCurrency(session.userId));

    const account = await prisma.financialAccount.create({
      data: {
        userId: session.userId,
        name: data.name,
        type: data.type,
        provider: data.provider,
        accountNumber: data.accountNumber,
        currency,
        balance: data.balance,
      },
    });

    return NextResponse.json({ account }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message },
        { status: 400 },
      );
    }

    logger.error("Create account error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Failed to create account" },
      { status: 500 },
    );
  }
}
