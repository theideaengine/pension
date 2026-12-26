// The one display currency of a household, and the rules for amounts in other currencies.
//
// The app never converts between currencies (there is no exchange-rate service). Amounts are shown in the
// currency they were entered in. Totals only add up amounts in the display currency; anything in another
// currency is listed next to the total under its own code, never added in.

export const DISPLAY_CURRENCIES = ["EUR", "GBP", "USD", "CHF", "CAD", "SEK", "DKK", "CZK", "HUF", "PLN"] as const;
export const DEFAULT_DISPLAY_CURRENCY = "EUR";

export function isDisplayCurrency(value: unknown): value is string {
  return typeof value === "string" && (DISPLAY_CURRENCIES as readonly string[]).includes(value);
}

/** "EUR" for anything that is not a known three-letter code. */
export function safeCurrency(code: unknown): string {
  return typeof code === "string" && /^[A-Z]{3}$/.test(code) ? code : DEFAULT_DISPLAY_CURRENCY;
}

export function formatMoney(value: number, currency: string, decimals = 0): string {
  const code = safeCurrency(currency);
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: code, minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
}

/** The sign for form fields, e.g. "€" or "£". Falls back to the code. */
export function currencySymbol(currency: string): string {
  const code = safeCurrency(currency);
  const part = new Intl.NumberFormat("en-GB", { style: "currency", currency: code, currencyDisplay: "narrowSymbol" })
    .formatToParts(0)
    .find((p) => p.type === "currency");
  return part?.value ?? code;
}

/** Sums by currency code: { EUR: 1200, USD: 300 }. Rows without a usable amount count as 0. */
export function totalsByCurrency<T>(rows: readonly T[], currencyOf: (row: T) => string, amountOf: (row: T) => number | null | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows) {
    const code = safeCurrency(currencyOf(row));
    const amount = Number(amountOf(row));
    out[code] = (out[code] ?? 0) + (Number.isFinite(amount) ? amount : 0);
  }
  return out;
}

/** The total in the display currency, and the other currencies' totals kept apart. */
export function splitTotals(totals: Record<string, number>, display: string): { total: number; others: Record<string, number> } {
  const others: Record<string, number> = {};
  for (const [code, amount] of Object.entries(totals)) if (code !== display) others[code] = amount;
  return { total: totals[display] ?? 0, others };
}

/** "1,200 USD and 300 GBP", or an empty string when there is nothing in another currency. */
export function describeOthers(others: Record<string, number> | undefined): string {
  const entries = Object.entries(others ?? {}).filter(([, v]) => v !== 0);
  return entries.map(([code, amount]) => formatMoney(amount, code)).join(" and ");
}

/** The sentence shown under a total that leaves some amounts out. Empty when nothing was left out. */
export function otherCurrencyNote(others: Record<string, number> | undefined): string {
  const text = describeOthers(others);
  return text ? `Not included in the total, because it is in another currency: ${text}.` : "";
}

/** The rows in the display currency, and the amounts of all the other rows added up per currency. */
export function partitionRows<T>(
  rows: readonly T[],
  display: string,
  currencyOf: (row: T) => string,
  amountOf: (row: T) => number,
): { shown: T[]; others: Record<string, number> } {
  const shown: T[] = [];
  const rest: T[] = [];
  for (const row of rows) (safeCurrency(currencyOf(row)) === display ? shown : rest).push(row);
  return { shown, others: totalsByCurrency(rest, currencyOf, amountOf) };
}
