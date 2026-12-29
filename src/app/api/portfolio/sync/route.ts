// Updates the prices of the signed-in user's holdings from Finnhub (optional, needs FINNHUB_API_KEY).

import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { capDecimal } from "@/lib/decimal";
import { MarketDataOffError, fetchQuotes } from "@/lib/market-data";

export async function POST() {
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const holdings = await prisma.portfolioHolding.findMany({
      where: { userId: session.userId },
      select: { id: true, symbol: true, quantity: true, avgCostBasis: true, currency: true },
    });
    if (holdings.length === 0) return NextResponse.json({ message: "No holdings to sync", updated: 0 });

    const quotes = await fetchQuotes([...new Set(holdings.map((h) => h.symbol))]);

    let updated = 0;
    let skippedCurrency = 0;
    for (const h of holdings) {
      const q = quotes[h.symbol];
      if (!q) continue;
      // A price in another currency than the holding is never written: that would mix currencies.
      if (q.currency !== h.currency) {
        skippedCurrency++;
        continue;
      }
      const quantity = Number(h.quantity);
      const value = q.currentPrice * quantity;
      const cost = Number(h.avgCostBasis) * quantity;
      await prisma.portfolioHolding.update({
        where: { id: h.id },
        data: {
          currentPrice: q.currentPrice,
          currentValue: value,
          unrealizedPnL: value - cost,
          unrealizedPnLPercent: cost > 0 ? capDecimal(((value - cost) / cost) * 100, 8, 4) : 0,
          lastUpdated: new Date(),
        },
      });
      updated++;
    }
    return NextResponse.json({
      message: `Updated ${updated} holding(s)${skippedCurrency ? `, skipped ${skippedCurrency} whose quote currency differs from the holding's` : ""}`,
      updated,
      skippedCurrency,
    });
  } catch (error) {
    if (error instanceof MarketDataOffError) return NextResponse.json({ error: error.message }, { status: 503 });
    logger.error("Portfolio sync error", { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: "Failed to sync portfolio" }, { status: 500 });
  }
}
