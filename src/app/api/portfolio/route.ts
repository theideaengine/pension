// =============================================================================
// PENSION - Portfolio Overview API
// =============================================================================

import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError } from "@/lib/api-response";
import { logger } from "@/lib/logger";
import { summarizeHoldings, valueOf } from "@/lib/holdings";
import { getDisplayCurrency } from "@/lib/display-currency-store";
import { totalsByCurrency } from "@/lib/display-currency";

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return apiError("Unauthorized", 401);
    }

    const accounts = await prisma.financialAccount.findMany({
      where: { userId: session.userId, isActive: true },
      include: {
        holdings: {
          orderBy: { currentValue: "desc" },
        },
      },
    });

    // Totals and allocation add up only holdings in the display currency; other currencies are listed apart
    const display = await getDisplayCurrency(session.userId);
    const allHoldings = accounts.flatMap((a) => a.holdings);
    const counted = allHoldings.filter((h) => h.currency === display);
    const summary = summarizeHoldings(allHoldings, display);

    const byTypeMap = new Map<string, number>();
    const bySectorMap = new Map<string, number>();
    for (const holding of counted) {
      const val = valueOf(holding);
      byTypeMap.set(holding.assetType, (byTypeMap.get(holding.assetType) || 0) + val);
      const sector = holding.sector || "Other";
      bySectorMap.set(sector, (bySectorMap.get(sector) || 0) + val);
    }
    const totalValue = summary.totalValue;

    const assetAllocation = Array.from(byTypeMap.entries()).map(
      ([type, value]) => ({
        type,
        value,
        percentage: totalValue > 0 ? (value / totalValue) * 100 : 0,
      }),
    );

    const sectorAllocation = Array.from(bySectorMap.entries()).map(
      ([sector, value]) => ({
        sector,
        value,
        percentage: totalValue > 0 ? (value / totalValue) * 100 : 0,
      }),
    );

    return apiSuccess({
      summary: {
        currency: display,
        totalValue: summary.totalValue,
        totalCost: summary.totalCost,
        totalUnrealizedPnL: summary.totalUnrealizedPnL,
        totalUnrealizedPnLPercent: summary.totalUnrealizedPnLPercent,
        otherCurrencies: summary.otherCurrencies,
        accountCount: accounts.length,
        holdingCount: allHoldings.length,
      },
      accounts: accounts.map((account) => {
        // An account total adds up the holdings in the account's own currency
        const own = totalsByCurrency(account.holdings, (h) => h.currency, valueOf);
        const { [account.currency]: accountTotal = 0, ...others } = own;
        return {
          id: account.id,
          name: account.name,
          type: account.type,
          provider: account.provider,
          currency: account.currency,
          balance: account.balance,
          holdingCount: account.holdings.length,
          totalValue: accountTotal,
          otherCurrencies: others,
        };
      }),
      assetAllocation,
      sectorAllocation,
    });
  } catch (error) {
    logger.error("Portfolio overview error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return apiError("Failed to fetch portfolio", 500);
  }
}
