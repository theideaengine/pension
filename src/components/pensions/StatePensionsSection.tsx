"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { jsonInit, messageOf, requestJson } from "@/lib/client-api";
import { formatMoney } from "@/lib/display-currency";

interface GermanRecord {
  id: string;
  name: string;
  calculatedMonthlyPension: string | number | null;
  calculatedEntgeltpunkte: string | number | null;
  plannedRetirementAge: string | number | null;
  lastCalculatedAt: string | null;
}

interface UKRecord {
  id: string;
  qualifyingYears: number;
  statePensionAge: number;
  statePensionAgeMonths: number;
  weeklyEstimate: number | null;
  annualEstimate: number | null;
  lastCalculatedAt: string | null;
}

const money = (v: number, c: string, d = 0) => formatMoney(v, c, d);

/** The German and UK state pension records saved from the calculators. */
export default function StatePensionsSection() {
  const [german, setGerman] = useState<GermanRecord[]>([]);
  const [uk, setUk] = useState<UKRecord[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [de, gb] = await Promise.all([
        requestJson<{ data?: GermanRecord[] }>("/api/pensions/german", undefined, "Could not load the saved German pensions"),
        requestJson<{ data?: UKRecord[] }>("/api/pensions/uk", undefined, "Could not load the saved UK pension"),
      ]);
      setGerman(de.data ?? []);
      setUk(gb.data ?? []);
    } catch (e) {
      setError(messageOf(e, "Could not load the saved state pensions"));
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    void load();
  }, [load]);

  async function recalc(id: string) {
    setBusy(id);
    setError(null);
    try {
      await requestJson(`/api/pensions/german/${id}`, jsonInit("POST"), "The pension was not recalculated");
    } catch (e) {
      setError(messageOf(e, "The pension was not recalculated. Try again."));
    }
    await load();
    setBusy(null);
  }

  async function remove(url: string, id: string) {
    if (!confirm("Delete this record?")) return;
    setBusy(id);
    setError(null);
    try {
      await requestJson(url, jsonInit("DELETE"), "The record was not deleted");
    } catch (e) {
      setError(messageOf(e, "The record was not deleted. Try again."));
    }
    await load();
    setBusy(null);
  }

  return (
    <section className="card mb-6" data-testid="state-pensions">
      <div className="flex justify-between items-baseline gap-2 mb-2">
        <h2 className="text-lg font-semibold">German and UK state pensions</h2>
        <Link href="/calculators" className="text-sm">
          Calculate and save one
        </Link>
      </div>
      {error && (
        <p role="alert" className="note note-error mb-2">
          {error}
        </p>
      )}
      {german.length === 0 && uk.length === 0 && <p className="text-sm text-ink-soft">None saved yet. Use the calculators and press &quot;Save to my pensions&quot;.</p>}
      <ul className="space-y-3">
        {german.map((g) => (
          <li key={g.id} className="flex flex-wrap justify-between gap-2 border-b border-line pb-2">
            <div>
              <p className="font-medium">{g.name}</p>
              <p className="text-sm text-ink-soft">
                {g.calculatedMonthlyPension !== null ? `${money(Number(g.calculatedMonthlyPension), "EUR", 2)} gross a month at today's pension value` : "Not calculated yet"}
                {g.plannedRetirementAge ? `, retiring at ${Number(g.plannedRetirementAge)}` : ""}
                {g.calculatedEntgeltpunkte !== null ? `, ${Number(g.calculatedEntgeltpunkte).toFixed(2)} Entgeltpunkte` : ""}
              </p>
            </div>
            <div className="flex gap-2">
              <button className="btn-ghost" disabled={busy === g.id} onClick={() => recalc(g.id)}>
                Recalculate with current figures
              </button>
              <button className="btn-ghost" disabled={busy === g.id} onClick={() => remove(`/api/pensions/german/${g.id}`, g.id)}>
                Delete
              </button>
            </div>
          </li>
        ))}
        {uk.map((u) => (
          <li key={u.id} className="flex flex-wrap justify-between gap-2">
            <div>
              <p className="font-medium">UK State Pension</p>
              <p className="text-sm text-ink-soft">
                {u.weeklyEstimate !== null ? `${money(u.weeklyEstimate, "GBP", 2)} a week at the rates of the year it was calculated` : "Not calculated yet"}, {u.qualifyingYears} qualifying years, from age {u.statePensionAge}
                {u.statePensionAgeMonths ? ` and ${u.statePensionAgeMonths} months` : ""}
              </p>
            </div>
            <button className="btn-ghost" disabled={busy === u.id} onClick={() => remove("/api/pensions/uk", u.id)}>
              Delete
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
