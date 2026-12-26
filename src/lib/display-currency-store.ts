// Reads and writes the display currency of one user (table currency_preferences, column base_currency).

import { prisma } from "./prisma";
import { DEFAULT_DISPLAY_CURRENCY, isDisplayCurrency } from "./display-currency";

export async function getDisplayCurrency(userId: string): Promise<string> {
  const row = await prisma.currencyPreference.findUnique({ where: { userId }, select: { baseCurrency: true } });
  return row && isDisplayCurrency(row.baseCurrency) ? row.baseCurrency : DEFAULT_DISPLAY_CURRENCY;
}

export async function setDisplayCurrency(userId: string, currency: string): Promise<string> {
  const row = await prisma.currencyPreference.upsert({
    where: { userId },
    create: { userId, baseCurrency: currency },
    update: { baseCurrency: currency },
    select: { baseCurrency: true },
  });
  return row.baseCurrency;
}
