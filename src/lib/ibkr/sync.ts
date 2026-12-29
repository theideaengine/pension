/**
 * IBKR Sync Service
 *
 * Syncs portfolio data from IB Gateway to the Pension database.
 * Maps IBKR positions to PortfolioHolding, transactions to Transaction model.
 */

import { capDecimal } from "@/lib/decimal";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import {
  getAllPositions,
  getAuthStatus,
  getAccountSummary,
  type IBKRPosition,
} from "./client";

// ============================================================================
// Types
// ============================================================================

export interface SyncResult {
  syncType: string;
  status: "success" | "partial" | "failed";
  positionsUpdated: number;
  transactionsAdded: number;
  dividendsAdded: number;
  errors: string[];
  duration: number;
}

// ============================================================================
// Position Sync
// ============================================================================

type AssetType =
  | "STOCK"
  | "ETF"
  | "BOND"
  | "MUTUAL_FUND"
  | "REIT"
  | "CRYPTO"
  | "COMMODITY"
  | "CASH"
  | "OTHER";

function mapAssetClass(ibkrAssetClass: string): AssetType {
  const map: Record<string, AssetType> = {
    STK: "STOCK",
    OPT: "STOCK",
    FUT: "COMMODITY",
    CASH: "CASH",
    BOND: "BOND",
    FUND: "MUTUAL_FUND",
    WAR: "STOCK",
    CFD: "STOCK",
  };
  return map[ibkrAssetClass] || "STOCK";
}

export async function syncPositions(
  userId: string,
  accountId: string,
  ibkrAccountId: string,
): Promise<{ updated: number; errors: string[] }> {
  const errors: string[] = [];
  let updated = 0;

  try {
    const positions = await getAllPositions(ibkrAccountId);

    for (const pos of positions) {
      try {
        await upsertHolding(userId, accountId, pos);
        updated++;
      } catch (error) {
        const msg = `Failed to sync ${pos.ticker}: ${error instanceof Error ? error.message : String(error)}`;
        errors.push(msg);
        logger.warn(msg);
      }
    }

    // Mark holdings not in IBKR as zero quantity (position closed). The gateway can answer with an empty list
    // before it has loaded the account, so an empty one only counts when the summary says nothing is held.
    const ibkrSymbols = positions.map(symbolOf);
    let allSold = false;
    if (positions.length === 0) {
      const gross = (await getAccountSummary(ibkrAccountId))["grosspositionvalue"];
      allSold = !!gross && !gross.isNull && gross.amount === 0;
    }
    if (ibkrSymbols.every(Boolean) && (ibkrSymbols.length > 0 || allSold)) {
      await prisma.portfolioHolding.updateMany({
        where: {
          userId,
          accountId,
          symbol: { notIn: ibkrSymbols },
          quantity: { not: 0 },
        },
        data: {
          quantity: 0,
          currentValue: 0,
          unrealizedPnL: 0,
          unrealizedPnLPercent: 0,
          lastUpdated: new Date(),
        },
      });
    }
  } catch (error) {
    errors.push(
      `Position sync failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  return { updated, errors };
}

/** The gain as a share of what was paid (value minus gain). The gateway's average cost is not per unit for every asset. */
function gainPercent(value: number, gain: number): number {
  const paid = Math.abs(value - gain);
  return paid > 0 ? capDecimal((gain / paid) * 100, 8, 4) : 0;
}

/** The symbol a position is stored under. */
function symbolOf(pos: IBKRPosition): string {
  return pos.ticker?.toUpperCase() || pos.contractDesc;
}

async function upsertHolding(
  userId: string,
  accountId: string,
  pos: IBKRPosition,
): Promise<void> {
  const symbol = symbolOf(pos);
  if (!symbol) return;

  const data = {
    name: pos.fullName || pos.contractDesc || symbol,
    assetType: mapAssetClass(pos.assetClass),
    quantity: pos.position,
    avgCostBasis: pos.avgCost,
    currentPrice: pos.mktPrice,
    currentValue: pos.mktValue,
    unrealizedPnL: pos.unrealizedPnl,
    unrealizedPnLPercent: gainPercent(pos.mktValue, pos.unrealizedPnl),
    currency: pos.currency || "USD",
    lastUpdated: new Date(),
  };

  // Try to find existing holding
  const existing = await prisma.portfolioHolding.findFirst({
    where: { userId, accountId, symbol },
  });

  if (existing) {
    await prisma.portfolioHolding.update({
      where: { id: existing.id },
      data,
    });
  } else {
    await prisma.portfolioHolding.create({
      data: {
        userId,
        accountId,
        symbol,
        ...data,
      },
    });
  }
}

// ============================================================================
// Full Sync
// ============================================================================

export async function performFullSync(
  userId: string,
  connectionId: string,
): Promise<SyncResult> {
  const startTime = Date.now();
  const errors: string[] = [];
  let positionsUpdated = 0;

  try {
    // Verify IB Gateway is authenticated
    const authStatus = await getAuthStatus();
    if (!authStatus.authenticated) {
      return {
        syncType: "full",
        status: "failed",
        positionsUpdated: 0,
        transactionsAdded: 0,
        dividendsAdded: 0,
        errors: ["IB Gateway not authenticated"],
        duration: Date.now() - startTime,
      };
    }

    // Get IBKR connection details
    const connection = await prisma.iBKRConnection.findUnique({
      where: { id: connectionId },
    });

    if (!connection) {
      return {
        syncType: "full",
        status: "failed",
        positionsUpdated: 0,
        transactionsAdded: 0,
        dividendsAdded: 0,
        errors: ["IBKR connection not found"],
        duration: Date.now() - startTime,
      };
    }

    // Find the user's IBKR-linked financial account
    let financialAccount = await prisma.financialAccount.findFirst({
      where: {
        userId,
        provider: "Interactive Brokers",
      },
    });

    // Create one if it doesn't exist
    if (!financialAccount) {
      financialAccount = await prisma.financialAccount.create({
        data: {
          userId,
          name: `IBKR ${connection.accountId}`,
          type: "BROKERAGE",
          provider: "Interactive Brokers",
          currency: "USD",
          isActive: true,
        },
      });
    }

    // Sync positions
    const posResult = await syncPositions(
      userId,
      financialAccount.id,
      connection.accountId,
    );
    positionsUpdated = posResult.updated;
    errors.push(...posResult.errors);

    // Update account balance from summary
    try {
      const summary = await getAccountSummary(connection.accountId);
      const nav = summary["netliquidation"] || summary["NetLiquidation"];
      if (nav && !nav.isNull) {
        await prisma.financialAccount.update({
          where: { id: financialAccount.id },
          data: {
            balance: nav.amount,
            ...(/^[A-Z]{3}$/.test(nav.currency ?? "") ? { currency: nav.currency } : {}),
            lastSyncAt: new Date(),
          },
        });
      }
    } catch (error) {
      errors.push(
        `Account summary failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    // Update connection status
    const status = errors.length === 0 ? "connected" : "connected";
    await prisma.iBKRConnection.update({
      where: { id: connectionId },
      data: {
        status,
        lastSync: new Date(),
        syncErrors: errors.length,
      },
    });

    // Log sync
    const syncStatus = errors.length === 0 ? "success" : "partial";
    await prisma.iBKRSyncLog.create({
      data: {
        connectionId,
        syncType: "full",
        status: syncStatus,
        positionsUpdated,
        transactionsAdded: 0,
        dividendsAdded: 0,
        errors: errors.length > 0 ? errors.join("; ") : null,
        duration: Date.now() - startTime,
      },
    });

    logger.info("IBKR sync completed", {
      userId,
      positionsUpdated,
      errors: errors.length,
      duration: Date.now() - startTime,
    });

    return {
      syncType: "full",
      status: syncStatus,
      positionsUpdated,
      transactionsAdded: 0,
      dividendsAdded: 0,
      errors,
      duration: Date.now() - startTime,
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    errors.push(errorMsg);

    // Update connection to error state
    try {
      await prisma.iBKRConnection.update({
        where: { id: connectionId },
        data: {
          status: "error",
          syncErrors: { increment: 1 },
        },
      });

      await prisma.iBKRSyncLog.create({
        data: {
          connectionId,
          syncType: "full",
          status: "failed",
          errors: errorMsg,
          duration: Date.now() - startTime,
        },
      });
    } catch {
      // Log failure but don't throw
    }

    logger.error("IBKR sync failed", { userId, error: errorMsg });

    return {
      syncType: "full",
      status: "failed",
      positionsUpdated: 0,
      transactionsAdded: 0,
      dividendsAdded: 0,
      errors,
      duration: Date.now() - startTime,
    };
  }
}
