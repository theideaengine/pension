"use client";

import { useState } from "react";
import { NETWORK_MESSAGE } from "@/lib/client-api";
import { useRouter } from "next/navigation";
import AuthCard from "@/components/auth/AuthCard";
import { DEFAULT_DISPLAY_CURRENCY, DISPLAY_CURRENCIES } from "@/lib/display-currency";

export default function SetupForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"choose" | "own">("choose");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [currency, setCurrency] = useState<string>(DEFAULT_DISPLAY_CURRENCY);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(body: object) {
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "That did not work. Please try again.");
        setBusy(false);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError(`That did not work. ${NETWORK_MESSAGE}`);
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title={mode === "choose" ? "Set up" : "Create your login"}
      subtitle={mode === "choose" ? "Plan your retirement. Everything stays on this computer." : "This login is only for this computer."}
    >
      {error && (
        <p role="alert" className="note note-error" style={{ marginBottom: 16 }}>
          {error}
        </p>
      )}
      {mode === "choose" ? (
        <div className="space-y-5">
          <div>
            <button type="button" className="btn-primary w-full" disabled={busy} onClick={() => send({ mode: "demo" })}>
              {busy ? "Preparing the demo..." : "Look around with demo data"}
            </button>
            <p className="form-hint">An invented household with invented numbers. Change anything you like.</p>
          </div>
          <div>
            <button type="button" className="btn-ghost w-full" disabled={busy} onClick={() => setMode("own")}>
              Start with my own numbers
            </button>
            <p className="form-hint">You can do this later from the demo. The demo data is then deleted.</p>
          </div>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send({ mode: "own", email, password, currency });
          }}
        >
          <div>
            <label htmlFor="email" className="form-label">E-mail</label>
            <input id="email" type="email" autoComplete="username" required className="form-input" value={email} onChange={(e) => setEmail(e.target.value)} />
            <p className="form-hint">Only a name for signing in. Nothing is ever sent to it.</p>
          </div>
          <div>
            <label htmlFor="password" className="form-label">Password</label>
            <input id="password" type="password" autoComplete="new-password" minLength={12} required className="form-input" value={password} onChange={(e) => setPassword(e.target.value)} />
            <p className="form-hint">At least 12 characters. Write it down: there is no reset by e-mail.</p>
          </div>
          <div>
            <label htmlFor="currency" className="form-label">Currency</label>
            <select id="currency" className="form-input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {DISPLAY_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <p className="form-hint">The currency you think in. You can change it later in Settings.</p>
          </div>
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? "Creating..." : "Create my login"}
          </button>
          <button type="button" className="btn-ghost w-full" disabled={busy} onClick={() => setMode("choose")}>
            Back
          </button>
        </form>
      )}
    </AuthCard>
  );
}
