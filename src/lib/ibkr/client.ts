/**
 * IBKR REST API Client
 *
 * Reads live portfolio data from the Client Portal Gateway you run yourself (IBKR_GATEWAY_URL).
 *
 * API docs: https://www.interactivebrokers.com/api/doc.html
 */

import { logger } from "@/lib/logger";

// ============================================================================
// Types
// ============================================================================

export interface IBKRAuthStatus {
  authenticated: boolean;
  competing: boolean;
  connected: boolean;
  message: string;
  MAC: string;
  serverInfo: {
    serverName: string;
    serverVersion: string;
  };
}

export interface IBKRAccount {
  id: string;
  accountId: string;
  accountVan: string;
  accountTitle: string;
  displayName: string;
  accountAlias: string;
  accountStatus: number;
  currency: string;
  type: string;
  tradingType: string;
  faclient: boolean;
  clearingStatus: string;
  parent: {
    mmc: string[];
    accountId: string;
    isMParent: boolean;
    isMChild: boolean;
    isMultiplex: boolean;
  };
}

export interface IBKRPosition {
  acctId: string;
  conid: number;
  contractDesc: string;
  position: number;
  mktPrice: number;
  mktValue: number;
  currency: string;
  avgCost: number;
  avgPrice: number;
  realizedPnl: number;
  unrealizedPnl: number;
  exchs: string;
  expiry: string;
  putOrCall: string;
  multiplier: number;
  strike: number;
  exerciseStyle: string;
  conExchMap: string[];
  assetClass: string;
  undConid: number;
  model: string;
  ticker: string;
  fullName: string;
  pageSize: number;
}

export interface IBKRAccountSummary {
  [key: string]: {
    amount: number;
    currency: string;
    isNull: boolean;
    timestamp: number;
    value: string;
    severity: number;
  };
}

export interface IBKROrder {
  acct: string;
  conidex: string;
  conid: number;
  orderId: number;
  cashCcy: string;
  sizeAndFills: string;
  orderDesc: string;
  description1: string;
  ticker: string;
  secType: string;
  listingExchange: string;
  remainingQuantity: number;
  filledQuantity: number;
  companyName: string;
  status: string;
  avgPrice: string;
  origOrderType: string;
  supportsTaxOpt: string;
  lastExecutionTime: string;
  orderType: string;
  side: string;
  timeInForce: string;
  price: number;
  bgColor: string;
  fgColor: string;
}

// ============================================================================
// Client
// ============================================================================

/** Optional. Address of an Interactive Brokers Client Portal Gateway you run yourself. Read-only use: positions and balances only. */
const IB_GATEWAY_URL = process.env.IBKR_GATEWAY_URL || "";

async function ibkrFetch<T>(path: string, options?: RequestInit): Promise<T> {
  if (!IB_GATEWAY_URL) {
    throw new Error("IBKR sync is not set up: IBKR_GATEWAY_URL is empty (it is optional, see the README).");
  }
  const url = `${IB_GATEWAY_URL}/v1/api${path}`;

  const response = await fetch(url, {
    signal: AbortSignal.timeout(20_000),
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "Unknown error");
    throw new Error(`IBKR API error ${response.status}: ${text.slice(0, 200)}`);
  }

  return response.json() as Promise<T>;
}

// ============================================================================
// Auth
// ============================================================================

export async function getAuthStatus(): Promise<IBKRAuthStatus> {
  return ibkrFetch<IBKRAuthStatus>("/iserver/auth/status", { method: "POST" });
}

export async function reauthenticate(): Promise<{ message: string }> {
  return ibkrFetch<{ message: string }>("/iserver/reauthenticate", {
    method: "POST",
  });
}

export async function keepAlive(): Promise<{ session: string }> {
  return ibkrFetch<{ session: string }>("/tickle");
}

// ============================================================================
// Accounts
// ============================================================================

export async function getAccounts(): Promise<IBKRAccount[]> {
  const result = await ibkrFetch<{ accounts: IBKRAccount[] }>(
    "/iserver/accounts",
  );
  return result.accounts || [];
}

export async function getAccountSummary(
  accountId: string,
): Promise<IBKRAccountSummary> {
  return ibkrFetch<IBKRAccountSummary>(`/portfolio/${accountId}/summary`);
}

// ============================================================================
// Positions
// ============================================================================

export async function getPositions(
  accountId: string,
  pageId: number = 0,
): Promise<IBKRPosition[]> {
  return ibkrFetch<IBKRPosition[]>(
    `/portfolio/${accountId}/positions/${pageId}`,
  );
}

export async function getAllPositions(
  accountId: string,
): Promise<IBKRPosition[]> {
  const allPositions: IBKRPosition[] = [];
  let page = 0;
  let hasMore = true;

  while (hasMore) {
    const positions = await getPositions(accountId, page);
    // A list cut short must not pass for the whole one: the sync zeroes what is missing from it.
    if (!Array.isArray(positions)) throw new Error("IBKR API error: the positions answer is not a list");
    if (positions.length === 0) {
      hasMore = false;
    } else {
      allPositions.push(...positions);
      page++;
      // Safety limit
      if (page > 50) throw new Error("IBKR API error: too many pages of positions");
    }
  }

  return allPositions;
}

// ============================================================================
// Orders / Trades
// ============================================================================

export async function getOrders(): Promise<IBKROrder[]> {
  const result = await ibkrFetch<{ orders: IBKROrder[] }>(
    "/iserver/account/orders",
  );
  return result.orders || [];
}

// ============================================================================
// Health Check
// ============================================================================

export async function isIBGatewayHealthy(): Promise<boolean> {
  try {
    const status = await getAuthStatus();
    return status.authenticated && status.connected;
  } catch (error) {
    logger.warn("IB Gateway health check failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

export async function isIBGatewayReachable(): Promise<boolean> {
  try {
    await keepAlive();
    return true;
  } catch {
    return false;
  }
}
