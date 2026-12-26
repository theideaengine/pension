"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppLayout from "@/components/AppLayout";
import BrokerSync from "@/components/portfolio/BrokerSync";
import { useMoney } from "@/components/CurrencyProvider";
import { jsonInit, messageOf, requestJson } from "@/lib/client-api";
import { DISPLAY_CURRENCIES } from "@/lib/display-currency";

interface Features {
  aiOllama: boolean;
  aiClaude: boolean;
  aiOpenAI: boolean;
  priceUpdates: boolean;
  ibkrConfigured: boolean;
  trading212Connected: boolean;
  isDemo: boolean;
}

function Status({ on, onText, offText }: { on: boolean; onText: string; offText: string }) {
  return <span className={on ? "text-positive" : "text-ink-soft"}>{on ? onText : offText}</span>;
}

export default function SettingsPage() {
  const router = useRouter();
  const [features, setFeatures] = useState<Features | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [deleteMsg, setDeleteMsg] = useState<string | null>(null);
  const [featuresError, setFeaturesError] = useState<string | null>(null);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [currencyMsg, setCurrencyMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [savingCurrency, setSavingCurrency] = useState(false);
  const money = useMoney();

  const loadFeatures = () =>
    requestJson<{ data: Features }>("/api/features", undefined, "Could not read the optional features")
      .then((j) => {
        setFeatures(j.data);
        setFeaturesError(null);
      })
      .catch((error) => {
        setFeatures(null);
        setFeaturesError(messageOf(error, "Could not read the optional features. Reload the page to try again."));
      });

  async function changeCurrency(code: string) {
    setCurrencyMsg(null);
    setSavingCurrency(true);
    try {
      await requestJson("/api/currency", jsonInit("PUT", { currency: code }), "Could not save the currency");
      money.setCurrency(code);
      setCurrencyMsg({ ok: true, text: `Saved. Amounts are now shown in ${code}.` });
    } catch (error) {
      setCurrencyMsg({ ok: false, text: messageOf(error, "Could not save the currency. Try again.") });
    } finally {
      setSavingCurrency(false);
    }
  }

  useEffect(() => {
    void loadFeatures();
  }, []);

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      await requestJson("/api/auth/change-password", jsonInit("POST", { currentPassword: current, newPassword: next }), "The password was not changed");
      setMsg({ ok: true, text: "Password changed. Please sign in again." });
      setTimeout(() => router.push("/login"), 1200);
    } catch (error) {
      setMsg({ ok: false, text: messageOf(error, "The password was not changed. Try again.") });
    }
  }

  async function deleteAll(e: React.FormEvent) {
    e.preventDefault();
    setDeleteMsg(null);
    try {
      await requestJson("/api/data", jsonInit("DELETE", { confirmEmail }), "Your data was not deleted");
      router.push("/");
      router.refresh();
    } catch (error) {
      setDeleteMsg(messageOf(error, "Your data was not deleted. Try again."));
    }
  }

  return (
    <AppLayout>
      <h1 className="text-3xl font-semibold mb-4">Settings</h1>

      <section className="card mb-6" data-testid="currency">
        <h2 className="text-lg font-semibold mb-2">Currency</h2>
        <p className="text-sm text-ink-soft mb-2">The currency amounts are shown in. Pick the one you think in.</p>
        <label htmlFor="display-currency" className="form-label">Display currency</label>
        <select id="display-currency" className="form-input max-w-xs" value={money.currency} disabled={savingCurrency || !money.ready} onChange={(e) => void changeCurrency(e.target.value)}>
          {DISPLAY_CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <p className="form-hint">
          Nothing is converted: the app has no exchange rates. Amounts that were entered in another currency stay in that currency and are listed next to the totals, not added to them. Figures that have no currency of their own (scenarios, places to retire) are read in the display currency, so changing it changes their label, not their value.
        </p>
        {currencyMsg && (
          <p role={currencyMsg.ok ? "status" : "alert"} className={currencyMsg.ok ? "note mt-2" : "note note-error mt-2"}>
            {currencyMsg.text}
          </p>
        )}
      </section>

      <section className="card mb-6" data-testid="features">
        <h2 className="text-lg font-semibold mb-2">Optional features</h2>
        {features ? (
          <ul className="text-sm space-y-2">
            <li>
              AI adviser (local Ollama): <Status on={features.aiOllama} onText="running" offText="off: Ollama is not running" />
            </li>
            <li>
              AI adviser (Anthropic key): <Status on={features.aiClaude} onText="key set" offText="off" />
            </li>
            <li>
              AI adviser (OpenAI key): <Status on={features.aiOpenAI} onText="key set" offText="off" />
            </li>
            <li>
              Share price updates: <Status on={features.priceUpdates} onText="on" offText="off: set FINNHUB_API_KEY, or type prices by hand" />
            </li>
            <li>
              Interactive Brokers sync (read-only): <Status on={features.ibkrConfigured} onText="gateway address set" offText="off: set IBKR_GATEWAY_URL" />
            </li>
            <li>
              Trading 212 sync (read-only): <Status on={features.trading212Connected} onText="connected" offText="not connected: add a read-only key below" />
            </li>
          </ul>
        ) : featuresError ? (
          <p role="alert" className="note note-error">
            {featuresError}
          </p>
        ) : (
          <p className="text-sm text-ink-soft">Loading</p>
        )}
        <p className="form-hint">Turning a feature on sends the data it needs to that service (see the README). Broker keys are only ever used to read positions and balances.</p>
      </section>

      {features && !features.isDemo && <BrokerSync trading212Connected={features.trading212Connected} ibkrConfigured={features.ibkrConfigured} onChange={loadFeatures} />}
      {features?.isDemo && (
        <section className="card mb-6" data-testid="broker-sync">
          <h2 className="text-lg font-semibold mb-2">Broker sync</h2>
          <p className="text-sm text-ink-soft">Broker sync is off in the demo. Sign in with your own login to connect a broker.</p>
        </section>
      )}

      {features?.isDemo ? (
        <section className="card mb-6">
          <h2 className="text-lg font-semibold mb-2">Start with your own numbers</h2>
          <p className="text-sm text-ink-soft mb-2">You are in the demo. Sign out, then choose &quot;Start with my own numbers&quot;. The demo data is deleted when you do.</p>
          <button
            className="btn-primary"
            onClick={async () => {
              setSignOutError(null);
              try {
                await requestJson("/api/auth/logout", jsonInit("POST"), "Could not sign out");
              } catch (error) {
                setSignOutError(messageOf(error, "Could not sign out. Try again."));
                return;
              }
              // replace without refresh: a refresh would redraw this page signed out and log failed requests.
              router.replace("/setup");
            }}
          >
            Sign out and set up my login
          </button>
          {signOutError && (
            <p role="alert" className="note note-error mt-2">
              {signOutError}
            </p>
          )}
        </section>
      ) : (
        <>
          <section className="card mb-6">
            <h2 className="text-lg font-semibold mb-2">Change password</h2>
            <form onSubmit={changePassword} className="space-y-3 max-w-md">
              <div>
                <label htmlFor="cur" className="form-label">Current password</label>
                <input id="cur" type="password" autoComplete="current-password" required className="form-input" value={current} onChange={(e) => setCurrent(e.target.value)} />
              </div>
              <div>
                <label htmlFor="new" className="form-label">New password (12 characters or more)</label>
                <input id="new" type="password" autoComplete="new-password" minLength={12} required className="form-input" value={next} onChange={(e) => setNext(e.target.value)} />
              </div>
              {msg && (
                <p role="status" className={msg.ok ? "note" : "note note-error"}>
                  {msg.text}
                </p>
              )}
              <button type="submit" className="btn-primary">Change password</button>
            </form>
          </section>

          <section className="card mb-6">
            <h2 className="text-lg font-semibold mb-2">Your data</h2>
            <p className="text-sm text-ink-soft mb-2">Everything is stored in the database on this computer.</p>
            <a href="/api/data" download className="btn-ghost inline-block">
              Export my data (one JSON file)
            </a>
            <p className="form-hint">Stored broker keys are not part of the export.</p>
            <form onSubmit={deleteAll} className="mt-6 space-y-3 max-w-md">
              <h3 className="font-semibold">Delete my data</h3>
              <p className="text-sm text-ink-soft">Removes your login and everything you entered. This cannot be undone. Type your e-mail address to confirm.</p>
              <label htmlFor="confirm" className="form-label">E-mail address</label>
              <input id="confirm" type="email" required className="form-input" value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} />
              {deleteMsg && (
                <p role="alert" className="note note-error">
                  {deleteMsg}
                </p>
              )}
              <button type="submit" className="btn-ghost">Delete everything</button>
            </form>
          </section>
        </>
      )}
    </AppLayout>
  );
}
