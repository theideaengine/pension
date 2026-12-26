"use client";

import { useState } from "react";
import { NETWORK_MESSAGE } from "@/lib/client-api";

interface Props {
  trading212Connected: boolean;
  ibkrConfigured: boolean;
  onChange: () => void;
}

async function call(url: string, method: string, body?: unknown): Promise<string> {
  let res: Response;
  try {
    res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error(NETWORK_MESSAGE);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error?.message ?? (typeof json.error === "string" ? json.error : "That did not work"));
  return json.message ?? json.data?.message ?? "Done.";
}

/** Read-only broker sync: the key you enter should only have the permission to read. */
export default function BrokerSync({ trading212Connected, ibkrConfigured, onChange }: Props) {
  const [key, setKey] = useState("");
  const [secret, setSecret] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<string>) {
    setBusy(true);
    setMsg(null);
    try {
      setMsg({ ok: true, text: await fn() });
      onChange();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "That did not work" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card mb-6" data-testid="broker-sync">
      <h2 className="text-lg font-semibold mb-2">Broker sync (read-only)</h2>
      <p className="text-sm text-ink-soft mb-3">
        Reads positions, balances and dividends into the Portfolio page. The app never places orders. Create the key at your broker with the read permissions only.
      </p>

      <h3 className="font-medium">Trading 212</h3>
      {trading212Connected ? (
        <div className="flex gap-2 flex-wrap my-2">
          <button className="btn-primary" disabled={busy} onClick={() => run(() => call("/api/trading212/sync", "POST"))}>
            Sync now
          </button>
          <button className="btn-ghost" disabled={busy} onClick={() => run(() => call("/api/trading212/config", "DELETE").then(() => "Disconnected and the stored key deleted."))}>
            Disconnect
          </button>
        </div>
      ) : (
        <form
          className="flex gap-2 flex-wrap items-end my-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => call("/api/trading212/config", "POST", { apiKey: key, apiSecret: secret }).then(() => { setKey(""); setSecret(""); return "Key checked and stored encrypted."; }));
          }}
        >
          <div className="grow max-w-md">
            <label htmlFor="t212key" className="form-label">API key (read-only)</label>
            <input id="t212key" type="password" autoComplete="off" required minLength={10} className="form-input" value={key} onChange={(e) => setKey(e.target.value)} />
          </div>
          <div className="grow max-w-md">
            <label htmlFor="t212secret" className="form-label">API secret</label>
            <input id="t212secret" type="password" autoComplete="off" required minLength={10} className="form-input" value={secret} onChange={(e) => setSecret(e.target.value)} />
          </div>
          <button type="submit" className="btn-primary" disabled={busy}>
            Connect
          </button>
        </form>
      )}

      <h3 className="font-medium mt-4">Interactive Brokers</h3>
      {ibkrConfigured ? (
        <div className="flex gap-2 flex-wrap my-2">
          <button className="btn-ghost" disabled={busy} onClick={() => run(() => call("/api/ibkr/connect", "POST").then(() => "Connected to the gateway."))}>
            Connect
          </button>
          <button className="btn-primary" disabled={busy} onClick={() => run(() => call("/api/ibkr/sync", "POST"))}>
            Sync now
          </button>
        </div>
      ) : (
        <p className="text-sm text-ink-soft">Off. Set IBKR_GATEWAY_URL to the address of a Client Portal Gateway you run yourself (see the README).</p>
      )}

      {msg && (
        <p role="status" className={msg.ok ? "form-hint" : "note note-error mt-2"}>
          {msg.text}
        </p>
      )}
    </section>
  );
}
