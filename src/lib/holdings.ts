// Holdings: the rules for adding and changing one, and the figures derived from quantity, cost and price.

import { z } from "zod";
import { capDecimal } from "./decimal";
import { splitTotals, totalsByCurrency } from "./display-currency";

export const ASSET_TYPES = ["STOCK", "ETF", "BOND", "MUTUAL_FUND", "REIT", "CRYPTO", "COMMODITY", "CASH", "OTHER"] as const;

const text = (max: number) => z.string().trim().max(max);

const fields = {
  name: text(200).min(1, "Name is required"),
  isin: text(20).nullable(),
  assetType: z.enum(ASSET_TYPES),
  quantity: z.number().positive("Quantity must be greater than 0").max(1e12),
  avgCostBasis: z.number().nonnegative("Average cost cannot be negative").max(1e12),
  currency: z.string().length(3, "Currency code must be 3 letters").toUpperCase(),
  currentPrice: z.number().nonnegative("Price cannot be negative").max(1e12).nullable(),
  sector: text(100).nullable(),
  region: text(100).nullable(),
};

export const createHoldingSchema = z.object({
  accountId: z.string().uuid("Choose an account"),
  symbol: text(20).min(1, "Symbol is required"),
  name: fields.name,
  isin: fields.isin.optional(),
  assetType: fields.assetType.default("STOCK"),
  quantity: fields.quantity,
  avgCostBasis: fields.avgCostBasis,
  currency: fields.currency.optional(),
  currentPrice: fields.currentPrice.optional(),
  sector: fields.sector.optional(),
  region: fields.region.optional(),
});

/** Changing a holding: the same rules as adding one. The symbol and the account stay as they are. */
export const updateHoldingSchema = z
  .object({
    name: fields.name.optional(),
    isin: fields.isin.optional(),
    assetType: fields.assetType.optional(),
    quantity: fields.quantity.optional(),
    avgCostBasis: fields.avgCostBasis.optional(),
    currency: fields.currency.optional(),
    currentPrice: fields.currentPrice.optional(),
    sector: fields.sector.optional(),
    region: fields.region.optional(),
  })
  .strict();

export interface HoldingFigures {
  currentValue: number;
  unrealizedPnL: number;
  unrealizedPnLPercent: number;
}

/** Value and profit or loss from a price. Null when there is no price to value it with. */
export function valueHolding(h: { quantity: number; avgCostBasis: number; currentPrice: number | null | undefined }): HoldingFigures | null {
  if (h.currentPrice === null || h.currentPrice === undefined) return null;
  const cost = h.quantity * h.avgCostBasis;
  const currentValue = h.quantity * h.currentPrice;
  return {
    currentValue,
    unrealizedPnL: currentValue - cost,
    unrealizedPnLPercent: cost > 0 ? capDecimal(((currentValue - cost) / cost) * 100, 8, 4) : 0,
  };
}

export interface HoldingForTotals {
  currency: string;
  quantity: unknown;
  avgCostBasis: unknown;
  currentValue: unknown;
  unrealizedPnL: unknown;
}

const cost = (h: HoldingForTotals) => Number(h.avgCostBasis) * Number(h.quantity);
/** The value of a holding; its cost when it has no value yet (a value of 0 is a real value). */
export const valueOf = (h: HoldingForTotals) => (h.currentValue !== null && h.currentValue !== undefined ? Number(h.currentValue) : cost(h));
const pnlOf = (h: HoldingForTotals) => (h.unrealizedPnL !== null && h.unrealizedPnL !== undefined ? Number(h.unrealizedPnL) : valueOf(h) - cost(h));

/** Totals for a list of holdings. Only holdings in the display currency are added up. */
export function summarizeHoldings(holdings: readonly HoldingForTotals[], display: string) {
  const value = splitTotals(totalsByCurrency(holdings, (h) => h.currency, valueOf), display);
  const costs = splitTotals(totalsByCurrency(holdings, (h) => h.currency, cost), display);
  const pnl = splitTotals(totalsByCurrency(holdings, (h) => h.currency, pnlOf), display);
  return {
    currency: display,
    count: holdings.length,
    totalValue: value.total,
    totalCost: costs.total,
    totalUnrealizedPnL: pnl.total,
    totalUnrealizedPnLPercent: costs.total > 0 ? ((value.total - costs.total) / costs.total) * 100 : 0,
    otherCurrencies: value.others,
  };
}
