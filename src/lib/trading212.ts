// =============================================================================
// Trading212 API Client
// =============================================================================
// Handles communication with Trading212 API for portfolio data
// Rate limiting: max 1 request/second enforced via queue
// =============================================================================

import { capDecimal } from "./decimal";
import { logger } from "./logger";

const TRADING212_BASE_URL = "https://live.trading212.com";
const RATE_LIMIT_MS = 1100; // 1.1 seconds between requests for safety margin

let lastRequestTime = 0;

/** GET /equity/positions: both prices are per share, in the currency the share trades in. */
export interface Trading212Position {
  instrument?: { ticker?: string; name?: string; isin?: string; currency?: string };
  quantity: number;
  averagePricePaid: number;
  currentPrice: number;
  createdAt?: string;
}

/** `amount` is in the currency of the account (`currency`). */
export interface Trading212Dividend {
  ticker: string;
  reference: string;
  quantity: number;
  amount: number;
  currency?: string;
  paidOn: string;
  type: string;
}

/** GET /equity/account/summary: every amount is in `currency`, the currency of the account. */
export interface Trading212Summary {
  currency?: string;
  totalValue?: number;
  cash?: { availableToTrade?: number };
  investments?: { currentValue?: number };
}

export interface Trading212Order {
  id: number;
  ticker: string;
  type: string; // MARKET, LIMIT, STOP, STOP_LIMIT
  status: string; // FILLED, CANCELLED, etc
  limitPrice: number | null;
  stopPrice: number | null;
  quantity: number;
  filledQuantity: number;
  filledPrice: number | null;
  dateCreated: string;
  dateModified: string;
  dateExecuted: string | null;
}

export interface SyncResult {
  positions: Trading212Position[];
  dividends: Trading212Dividend[];
  summary: Trading212Summary;
  positionCount: number;
  dividendCount: number;
  syncedAt: Date;
}

/** What is stored (encrypted) and sent: "key:secret". Keys stored before the secret was asked for have no colon and go out as they are. */
export function authHeader(credentials: string): string {
  return credentials.includes(":") ? `Basic ${Buffer.from(credentials).toString("base64")}` : credentials;
}

export interface HoldingFromBroker {
  symbol: string;
  name: string;
  isin: string | null;
  currency: string;
  quantity: number;
  avgCostBasis: number;
  currentPrice: number;
  currentValue: number;
  unrealizedPnL: number;
  unrealizedPnLPercent: number;
  firstPurchaseDate: Date;
}

const cents = (n: number) => Math.round(n * 100) / 100;

/**
 * One position in the currency the share trades in. London prices in pence (GBX) become pounds. Null for a position
 * without a ticker or a currency: guessing a currency would add dollars to euros.
 */
export function holdingFrom(p: Trading212Position, now: Date = new Date()): HoldingFromBroker | null {
  const symbol = p.instrument?.ticker;
  const traded = p.instrument?.currency?.trim();
  if (!symbol || !traded) return null;
  const pence = traded === "GBX" || traded === "GBp";
  const scale = pence ? 0.01 : 1;
  const price = p.currentPrice * scale;
  const paid = p.averagePricePaid * scale;
  const value = p.quantity * price;
  const cost = p.quantity * paid;
  const bought = new Date(p.createdAt ?? "");
  return {
    symbol,
    name: p.instrument?.name || symbol,
    isin: p.instrument?.isin || null,
    currency: pence ? "GBP" : traded.toUpperCase(),
    quantity: p.quantity,
    avgCostBasis: paid,
    currentPrice: price,
    currentValue: cents(value),
    unrealizedPnL: cents(value - cost),
    unrealizedPnLPercent: cost > 0 ? capDecimal(((value - cost) / cost) * 100, 8, 4) : 0,
    firstPurchaseDate: Number.isFinite(bought.getTime()) ? bought : now,
  };
}

/**
 * Rate-limited fetch with auth header
 */
async function fetchWithAuth(
  apiKey: string,
  endpoint: string,
): Promise<Response> {
  // Enforce rate limit
  const now = Date.now();
  const elapsed = now - lastRequestTime;
  if (elapsed < RATE_LIMIT_MS) {
    await new Promise((resolve) =>
      setTimeout(resolve, RATE_LIMIT_MS - elapsed),
    );
  }
  lastRequestTime = Date.now();

  const response = await fetch(`${TRADING212_BASE_URL}${endpoint}`, {
    headers: {
      Authorization: authHeader(apiKey),
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "Unknown error");
    throw new Error(
      `Trading212 API error: ${response.status} ${response.statusText} - ${errorText}`,
    );
  }

  return response;
}

/**
 * Fetch open positions from Trading212
 */
export async function fetchPositions(
  apiKey: string,
): Promise<Trading212Position[]> {
  try {
    const response = await fetchWithAuth(apiKey, "/api/v0/equity/positions");
    const data = await response.json();
    // Anything but a list is no answer: an empty list would read as "everything sold".
    if (!Array.isArray(data)) throw new Error("Trading212 API error: the positions answer is not a list");
    return data;
  } catch (error) {
    logger.error("Trading212 fetchPositions failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

/**
 * Fetch dividend history from Trading212
 */
export async function fetchDividends(
  apiKey: string,
): Promise<Trading212Dividend[]> {
  try {
    const response = await fetchWithAuth(
      apiKey,
      "/api/v0/equity/history/dividends?limit=50",
    );
    const data = await response.json();
    return Array.isArray(data?.items)
      ? data.items
      : Array.isArray(data)
        ? data
        : [];
  } catch (error) {
    logger.error("Trading212 fetchDividends failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

/** Currency, cash and value of the account. */
export async function fetchSummary(apiKey: string): Promise<Trading212Summary> {
  const response = await fetchWithAuth(apiKey, "/api/v0/equity/account/summary");
  return (await response.json()) as Trading212Summary;
}

/**
 * Fetch recent order history from Trading212
 */
export async function fetchOrders(apiKey: string): Promise<Trading212Order[]> {
  try {
    const response = await fetchWithAuth(
      apiKey,
      "/api/v0/equity/history/orders?limit=50",
    );
    const data = await response.json();
    return Array.isArray(data?.items)
      ? data.items
      : Array.isArray(data)
        ? data
        : [];
  } catch (error) {
    logger.error("Trading212 fetchOrders failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

/**
 * Validate API key by attempting to fetch account info
 */
export async function validateApiKey(apiKey: string): Promise<boolean> {
  try {
    const response = await fetch(
      `${TRADING212_BASE_URL}/api/v0/equity/account/summary`,
      {
        headers: {
          Authorization: authHeader(apiKey),
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(20_000),
      },
    );
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Full portfolio sync: account summary + positions + dividends
 */
export async function syncPortfolio(apiKey: string): Promise<SyncResult> {
  const summary = await fetchSummary(apiKey);
  const positions = await fetchPositions(apiKey);
  const dividends = await fetchDividends(apiKey);

  return {
    positions,
    dividends,
    summary,
    positionCount: positions.length,
    dividendCount: dividends.length,
    syncedAt: new Date(),
  };
}
