"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { DEFAULT_DISPLAY_CURRENCY, currencySymbol, formatMoney, isDisplayCurrency } from "@/lib/display-currency";

interface CurrencyContextValue {
  currency: string;
  /** False until the saved choice has been read for this page. */
  ready: boolean;
  /** True when the saved choice could not be read, so the amounts below use the default. */
  failed: boolean;
  setCurrency: (code: string) => void;
}

const CurrencyContext = createContext<CurrencyContextValue>({ currency: DEFAULT_DISPLAY_CURRENCY, ready: false, failed: false, setCurrency: () => undefined });

const NO_LOGIN_PAGES = ["/login", "/setup"];

/** Reads the signed-in person's display currency once per page and hands it to every page below. */
export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [currency, setCurrency] = useState(DEFAULT_DISPLAY_CURRENCY);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (NO_LOGIN_PAGES.includes(pathname)) return;
    let live = true;
    setFailed(false);
    fetch("/api/currency")
      .then(async (r) => {
        // 401 is handled by the page itself (it sends the person to sign in); anything else is shown as a note.
        if (r.status === 401) return;
        const j = r.ok ? await r.json() : null;
        if (!live) return;
        if (j?.data && isDisplayCurrency(j.data.currency)) setCurrency(j.data.currency);
        else setFailed(true);
      })
      .catch(() => live && setFailed(true))
      .finally(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, [pathname]);

  const value = useMemo(() => ({ currency, ready, failed, setCurrency }), [currency, ready, failed]);
  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

/** The display currency plus formatters bound to it. */
export function useMoney() {
  const { currency, ready, failed, setCurrency } = useContext(CurrencyContext);
  const format = useCallback((value: number, code: string = currency, decimals = 0) => formatMoney(value, code, decimals), [currency]);
  return { currency, ready, failed, setCurrency, format, symbol: currencySymbol(currency), symbolOf: currencySymbol };
}
