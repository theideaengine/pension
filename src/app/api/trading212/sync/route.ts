// =============================================================================
// Trading212 Sync API - Fetch positions + dividends from Trading212
// =============================================================================
// Maps Trading212 data to Pension's PortfolioHolding and Dividend schemas
// =============================================================================

import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { decryptSensitiveData } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { holdingFrom, syncPortfolio } from "@/lib/trading212";
import { getDisplayCurrency } from "@/lib/display-currency-store";

// POST /api/trading212/sync - Trigger manual sync
export async function POST() {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const config = await prisma.trading212Config.findUnique({
      where: { userId: session.userId },
    });

    if (!config) {
      return NextResponse.json(
        { error: "Trading212 not configured. Please add your API key first." },
        { status: 400 },
      );
    }

    const apiKey = decryptSensitiveData(config.apiKeyEncrypted);
    const startTime = Date.now();

    const result = await syncPortfolio(apiKey);
    const duration = Date.now() - startTime;

    // Find or create a Trading212 financial account
    let account = await prisma.financialAccount.findFirst({
      where: {
        userId: session.userId,
        provider: "Trading212",
      },
    });

    const accountCurrency = result.summary.currency?.toUpperCase() || account?.currency || (await getDisplayCurrency(session.userId));

    if (!account) {
      account = await prisma.financialAccount.create({
        data: {
          userId: session.userId,
          name: "Trading212",
          type: "BROKERAGE",
          provider: "Trading212",
          currency: accountCurrency,
          isActive: true,
        },
      });
    }

    // Upsert holdings from Trading212 positions
    let positionsUpdated = 0;
    for (const position of result.positions) {
      const holding = holdingFrom(position);
      if (!holding) {
        logger.warn("Skipping position - no ticker or currency", { userId: session.userId });
        continue;
      }
      const { symbol, firstPurchaseDate, ...values } = holding;

      await prisma.portfolioHolding.upsert({
        where: {
          accountId_symbol: {
            accountId: account.id,
            symbol,
          },
        },
        create: {
          userId: session.userId,
          accountId: account.id,
          symbol,
          assetType: "STOCK",
          ...values,
          firstPurchaseDate,
          lastUpdated: new Date(),
        },
        // The currency too: a holding synced before it was read from the broker says EUR.
        update: { ...values, lastUpdated: new Date() },
      });
      positionsUpdated++;
    }

    // What is no longer among the positions was sold. An empty list only counts when the summary also says
    // that nothing is invested, and a position without a ticker makes the list too unsure to zero anything.
    const held = result.positions.map((p) => p.instrument?.ticker);
    const allSold = held.length === 0 && result.summary.investments?.currentValue === 0;
    if (held.every(Boolean) && (held.length > 0 || allSold)) {
      await prisma.portfolioHolding.updateMany({
        where: { userId: session.userId, accountId: account.id, symbol: { notIn: held as string[] }, quantity: { not: 0 } },
        data: { quantity: 0, currentValue: 0, unrealizedPnL: 0, unrealizedPnLPercent: 0, lastUpdated: new Date() },
      });
    }

    // Process dividends - find matching holding for each dividend
    let dividendsAdded = 0;
    for (const dividend of result.dividends) {
      // Find the matching holding
      const holding = await prisma.portfolioHolding.findFirst({
        where: {
          userId: session.userId,
          accountId: account.id,
          symbol: dividend.ticker,
        },
      });

      if (!holding) {
        // Skip dividend if no matching holding found
        logger.warn("Skipping dividend - no matching holding", {
          ticker: dividend.ticker,
          userId: session.userId,
        });
        continue;
      }

      // Check for duplicate using symbol + payDate
      const payDate = new Date(dividend.paidOn);
      const existingDiv = await prisma.dividend.findFirst({
        where: {
          userId: session.userId,
          holdingId: holding.id,
          symbol: dividend.ticker,
          payDate: payDate,
        },
      });

      if (!existingDiv) {
        // Per share in the account's currency, like the amount (the broker's own per-share figure is in the share's).
        const amountPerShare = dividend.quantity > 0 ? dividend.amount / dividend.quantity : 0;

        await prisma.dividend.create({
          data: {
            userId: session.userId,
            holdingId: holding.id,
            symbol: dividend.ticker,
            exDate: payDate, // Trading212 doesn't provide ex-date separately
            payDate: payDate,
            amountPerShare: amountPerShare,
            totalAmount: dividend.amount,
            shares: dividend.quantity,
            currency: dividend.currency?.toUpperCase() || accountCurrency,
            withholdingTax: 0,
            netAmount: dividend.amount,
            dividendType: dividend.type === "SPECIAL" ? "SPECIAL" : "REGULAR",
            status: "PAID",
          },
        });
        dividendsAdded++;
      }
    }

    // Free cash and the currency it is in
    await prisma.financialAccount.update({
      where: { id: account.id },
      data: {
        currency: accountCurrency,
        balance: result.summary.cash?.availableToTrade ?? account.balance,
        lastSyncAt: new Date(),
      },
    });

    // Update config with sync status
    await prisma.trading212Config.update({
      where: { userId: session.userId },
      data: {
        lastSyncAt: new Date(),
        lastSyncStatus: "success",
        lastSyncError: null,
        positionsSynced: positionsUpdated,
        dividendsSynced: dividendsAdded,
      },
    });

    logger.info("Trading212 sync completed", {
      userId: session.userId,
      positionsUpdated,
      dividendsAdded,
      duration,
    });

    return NextResponse.json({
      success: true,
      positionsUpdated,
      dividendsAdded,
      totalPositions: result.positionCount,
      totalDividends: result.dividendCount,
      cashBalance: {
        currency: accountCurrency,
        free: result.summary.cash?.availableToTrade ?? null,
        total: result.summary.totalValue ?? null,
        invested: result.summary.investments?.currentValue ?? null,
      },
      duration,
      syncedAt: result.syncedAt,
    });
  } catch (error) {
    const session = await getSession().catch(() => null);

    // Update config with error
    if (session?.userId) {
      await prisma.trading212Config
        .update({
          where: { userId: session.userId },
          data: {
            lastSyncAt: new Date(),
            lastSyncStatus: "failed",
            lastSyncError:
              error instanceof Error ? error.message : String(error),
          },
        })
        .catch((e) => console.error("Failed to update sync status:", e));
    }

    logger.error("Trading212 sync failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Sync failed. Please check your API key and try again." },
      { status: 500 },
    );
  }
}
