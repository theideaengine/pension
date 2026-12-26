"use client";

import { useState } from "react";
import { NETWORK_MESSAGE } from "@/lib/client-api";
import { useRouter } from "next/navigation";
import AuthCard from "@/components/auth/AuthCard";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Sign-in failed");
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof TypeError ? `Sign-in failed. ${NETWORK_MESSAGE}` : err instanceof Error ? err.message : "Sign-in failed");
      setBusy(false);
    }
  }

  return (
    <AuthCard title="Sign in" subtitle="Use the login you created on first start.">
      {error && (
        <p role="alert" className="note note-error" style={{ marginBottom: 16 }}>
          {error}
        </p>
      )}
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="email" className="form-label">E-mail</label>
          <input id="email" type="email" autoComplete="username" required className="form-input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label htmlFor="password" className="form-label">Password</label>
          <input id="password" type="password" autoComplete="current-password" required className="form-input" value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="form-hint">There is no reset by e-mail. Nothing is ever sent to the address.</p>
        </div>
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </AuthCard>
  );
}
