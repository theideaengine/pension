/**
 * Share prices from Finnhub. OPTIONAL: it only works when FINNHUB_API_KEY is set, and then the symbols you hold
 * are sent to finnhub.io. Without a key nothing is fetched and no price is invented.
 */

import { logger } from "@/lib/logger";

export interface Quote {
  symbol: string;
  name: string;
  currentPrice: number;
  currency: string;
}

export class MarketDataOffError extends Error {
  constructor() {
    super("Price updates are off. Set FINNHUB_API_KEY (see the README) to turn them on, or edit prices by hand.");
    this.name = "MarketDataOffError";
  }
}

export function marketDataEnabled(): boolean {
  return Boolean(process.env.FINNHUB_API_KEY);
}

export async function fetchQuotes(symbols: string[]): Promise<Record<string, Quote>> {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) throw new MarketDataOffError();

  const out: Record<string, Quote> = {};
  for (const symbol of symbols) {
    try {
      const [quoteRes, profileRes] = await Promise.all([
        fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}&token=${key}`, { signal: AbortSignal.timeout(10_000) }),
        fetch(`https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(symbol)}&token=${key}`, { signal: AbortSignal.timeout(10_000) }),
      ]);
      const quote = await quoteRes.json();
      const profile = await profileRes.json();
      if (quote.c && profile.currency) {
        out[symbol] = { symbol, name: profile.name || symbol, currentPrice: quote.c, currency: profile.currency };
      }
    } catch (error) {
      logger.error("Price lookup failed", { symbol, error: error instanceof Error ? error.message : String(error) });
    }
    await new Promise((r) => setTimeout(r, 100)); // stay under the free rate limit
  }
  return out;
}
