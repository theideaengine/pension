"use client";

import { useEffect, useState } from "react";
import { germanPrefill, type SavedGermanPension } from "@/lib/calculators/gap-prefill";
import type { Currency, GapAnalysisResult } from "@/lib/calculators/gap-types";
import { jsonInit, messageOf, requestJson } from "@/lib/client-api";
import { useMoney } from "@/components/CurrencyProvider";
import { Check, ErrorNote, SaveButton, Field, NumberField, Row, money, post, type ApiFailure } from "./ui";

interface SourceForm {
  name: string;
  type: "german" | "uk" | "private" | "company" | "other";
  amount: string;
  currency: Currency | "";
  startAge: string;
  indexed: boolean;
  certainty: string;
}

const CURRENCIES: Currency[] = ["EUR", "GBP", "USD"];

const emptySource = (): SourceForm => ({ name: "", type: "other", amount: "", currency: "", startAge: "65", indexed: false, certainty: "100" });

const STATUS_TEXT: Record<string, string> = {
  SURPLUS: "Pensions cover the wanted income",
  ON_TRACK: "A gap exists, and your savings cover it",
  AT_RISK: "Not covered: up to a tenth of the income you want",
  CRITICAL: "A large part of the gap is not covered",
};

export function GapAnalysisCalculator() {
  const display = useMoney();
  const [currentAge, setCurrentAge] = useState("");
  const [retirementAge, setRetirementAge] = useState("65");
  const [lifeExpectancy, setLifeExpectancy] = useState("90");
  const [desired, setDesired] = useState("");
  const [currency, setCurrency] = useState<Currency | "">("");
  const [sources, setSources] = useState<SourceForm[]>([
    emptySource(),
  ]);
  const [fx, setFx] = useState<Record<string, string>>({});
  const [assets, setAssets] = useState("0");
  const [saving, setSaving] = useState("0");
  const [inflation, setInflation] = useState("2");
  const [ret, setRet] = useState("5");
  const [fees, setFees] = useState("0.3");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [result, setResult] = useState<GapAnalysisResult | null>(null);
  // What the shown result was calculated with: saving sends this, not what the form says by then.
  const [calculated, setCalculated] = useState<Record<string, unknown> | null>(null);

  // The amounts start in the display currency when the calculator knows it (it works in EUR, GBP and USD)
  useEffect(() => {
    if (display.ready && (CURRENCIES as string[]).includes(display.currency)) setCurrency((c) => c || (display.currency as Currency));
  }, [display.ready, display.currency]);

  const foreign = Array.from(new Set(sources.map((s) => s.currency).filter((c): c is Currency => c !== "" && c !== currency)));

  function update(i: number, patch: Partial<SourceForm>) {
    setSources((list) => list.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  }

  async function prefill() {
    setError(null);
    try {
      const de = await requestJson<{ data?: SavedGermanPension[] }>(
        "/api/pensions/german",
        undefined,
        "Could not load your saved German pensions",
      );
      const next: SourceForm[] = [];
      const german = germanPrefill(de.data ?? []);
      if (german) next.push({ ...german, type: "german", currency: "EUR", indexed: true, certainty: "100" });
      const ukRes = await requestJson<{ data?: Array<{ annualEstimate: unknown; statePensionAge: unknown }> }>(
        "/api/pensions/uk",
        undefined,
        "Could not load your saved UK pension",
      );
      for (const p of ukRes?.data ?? []) {
        if (p.annualEstimate) {
          next.push({ name: "UK State Pension", type: "uk", amount: String(Math.round((Number(p.annualEstimate) / 12) * 100) / 100), currency: "GBP", startAge: String(p.statePensionAge), indexed: true, certainty: "100" });
        }
      }
      if (next.length === 0) throw { message: "No calculated pensions found yet. Save one on the My pensions page first." } as ApiFailure;
      setSources(next);
    } catch (e) {
      setError(e && typeof e === "object" && "details" in e ? (e as ApiFailure) : { message: messageOf(e, (e as ApiFailure)?.message ?? "Could not load your saved pensions.") });
    }
  }

  async function calculate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const fxRates: Record<string, number> = {};
    for (const c of foreign) if (fx[c]) fxRates[c] = Number(fx[c]);
    const inputs = {
      currentAge: Number(currentAge),
      retirementAge: Number(retirementAge),
      lifeExpectancy: Number(lifeExpectancy),
      desiredMonthlyIncome: Number(desired),
      currency: currency || undefined,
      fxRates,
      pensionSources: sources
        .filter((s) => s.amount !== "")
        .map((s) => ({
          name: s.name || "Income source",
          type: s.type,
          monthlyAmount: Number(s.amount),
          currency: s.currency || currency || undefined,
          startAge: Number(s.startAge),
          inflationAdjusted: s.indexed,
          certainty: Number(s.certainty),
        })),
      existingAssets: Number(assets) || 0,
      monthlyContribution: Number(saving) || 0,
      inflationRate: Number(inflation) / 100,
      investmentReturnRate: Number(ret) / 100,
      annualFeeRate: Number(fees) / 100,
    };
    try {
      setResult(await post<GapAnalysisResult>("/api/calculators/gap", inputs));
      setCalculated(inputs);
    } catch (err) {
      setResult(null);
      setError(err as ApiFailure);
    } finally {
      setBusy(false);
    }
  }

  const m = (v: number) => money(v, result?.assumptions.currency ?? (currency || "EUR"));

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={calculate} className="form-section space-y-4" aria-label="Gap analysis inputs">
        <h2 className="text-lg font-semibold">Retirement gap</h2>
        <p className="note">
          Enter every amount in <strong>today&apos;s money</strong>. The result is in today&apos;s money too: inflation is taken out of your returns, so numbers are comparable with what you spend now.
        </p>
        <div className="grid grid-cols-3 gap-3">
          <NumberField label="Age now" value={currentAge} onChange={setCurrentAge} min={16} max={100} />
          <NumberField label="Retire at" value={retirementAge} onChange={setRetirementAge} min={40} max={100} />
          <NumberField label="Plan until" value={lifeExpectancy} onChange={setLifeExpectancy} min={50} max={120} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Income you want per month" value={desired} onChange={setDesired} min={0} />
          <Field label="Currency of this analysis">
            {(id) => (
              <select id={id} className="form-input" required value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
                <option value="" disabled>
                  Choose
                </option>
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            )}
          </Field>
        </div>

        <fieldset className="space-y-3">
          <legend className="form-label">Pensions and other income</legend>
          {sources.map((s, i) => (
            <div key={i} className="note space-y-2" data-testid="gap-source">
              <div className="grid grid-cols-2 gap-2">
                <Field label="Name">{(id) => <input id={id} className="form-input" value={s.name} onChange={(e) => update(i, { name: e.target.value })} />}</Field>
                <NumberField label="Per month" value={s.amount} onChange={(v) => update(i, { amount: v })} min={0} />
                <Field label="Currency">
                  {(id) => (
                    <select id={id} className="form-input" value={s.currency} onChange={(e) => update(i, { currency: e.target.value as Currency | "" })}>
                      <option value="">Same as analysis</option>
                      {CURRENCIES.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  )}
                </Field>
                <NumberField label="Starts at age" value={s.startAge} onChange={(v) => update(i, { startAge: v })} min={40} max={110} />
                <NumberField label="How sure (%)" value={s.certainty} onChange={(v) => update(i, { certainty: v })} min={0} max={100} />
              </div>
              <Check label="Rises with inflation (indexed)" checked={s.indexed} onChange={(v) => update(i, { indexed: v })} hint="Not ticked: a fixed amount that loses value to inflation." />
              <button type="button" className="btn-ghost" onClick={() => setSources((l) => l.filter((_, k) => k !== i))}>
                Remove
              </button>
            </div>
          ))}
          <div className="flex gap-2 flex-wrap">
            <button type="button" className="btn-ghost" onClick={() => setSources((l) => [...l, emptySource()])}>
              Add a source
            </button>
            <button type="button" className="btn-ghost" onClick={prefill}>
              Fill from my saved pensions
            </button>
          </div>
        </fieldset>

        {foreign.map((c) => (
          <NumberField key={c} label={`1 ${c} = ? ${currency}`} value={fx[c] ?? ""} onChange={(v) => setFx((o) => ({ ...o, [c]: v }))} hint="Enter today's rate. None is built in." />
        ))}

        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Savings today" value={assets} onChange={setAssets} min={0} />
          <NumberField label="Saved per month until retirement" value={saving} onChange={setSaving} min={0} hint="Today's money; it rises with inflation." />
          <NumberField label="Inflation per year (%)" value={inflation} onChange={setInflation} step="0.1" />
          <NumberField label="Return before fees (%)" value={ret} onChange={setRet} step="0.1" />
          <NumberField label="Fees per year (%)" value={fees} onChange={setFees} step="0.1" />
        </div>
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? "Calculating..." : "Calculate the gap"}
        </button>
        <p className="form-hint">Income tax is not calculated: enter amounts the same way (all before tax, or all after).</p>
      </form>

      <div className="space-y-4" aria-live="polite">
        {error && <ErrorNote message={error.message} details={error.details} />}
        {result && (
          <>
            <div className="result-card-hero" data-testid="gap-result">
              <p className="text-sm text-ink-soft">{STATUS_TEXT[result.summary.status]}</p>
              <p className="text-4xl font-semibold">{m(result.summary.monthlyGap)} a month</p>
              <p className="text-sm text-ink-soft mt-1">missing when you retire at {retirementAge}, in today&apos;s money. Pensions cover {result.summary.coveragePercent} % of the wanted income.</p>
            </div>
            <div className="result-card">
              <Row label="Gap over all retirement years (today's money)" value={m(result.summary.lifetimeGap)} />
              <Row label="The same gap in future money (Nominal)" value={m(result.summary.lifetimeGapNominal)} />
              <Row label="Part your savings do not cover (today's money)" value={m(result.summary.uncoveredLifetimeGap)} />
              <Row label="Savings last until age" value={result.summary.savingsLastUntilAge ?? "the end of the plan"} />
              <Row label="Capital needed at retirement (today's money)" value={m(result.savingsRequirement.requiredLumpSum)} />
              <Row label="Your savings at retirement (today's money)" value={m(result.savingsRequirement.projectedAssets)} />
              <Row label="Extra monthly saving needed (today's money)" value={m(result.savingsRequirement.savingsGap)} strong />
              <p className="form-hint">
                Real return used: {(result.assumptions.realReturnRate * 100).toFixed(2)} % a year ((1 + {ret} % - {fees} %) / (1 + {inflation} %) - 1).
              </p>
            </div>
            <SaveButton
              key={result.metadata.calculatedAt}
              label="Save this analysis"
              doneText="Saved. It shows on the Overview."
              onSave={async () => {
                await requestJson(
                  "/api/pensions/gap-analysis",
                  jsonInit("POST", {
                    name: "Gap analysis",
                    currentAge: calculated?.currentAge,
                    retirementAge: calculated?.retirementAge,
                    lifeExpectancy: calculated?.lifeExpectancy,
                    desiredMonthlyIncome: calculated?.desiredMonthlyIncome,
                    currency: result.assumptions.currency,
                    expectedMonthlyPension: result.monthlyBreakdown.totalPensionIncome,
                    inflationRate: result.assumptions.inflationRate * 100,
                    expectedReturnRate: result.assumptions.investmentReturnRate * 100,
                    existingAssets: calculated?.existingAssets,
                    monthlyContribution: calculated?.monthlyContribution,
                    calculationInputs: calculated,
                  }),
                  "Saving failed",
                );
              }}
            />
            <div className="result-card">
              <h3 className="font-semibold mb-2">What if...</h3>
              <div className="scroll-x">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-ink-soft">
                      <th className="py-1 pr-2">Scenario</th>
                      <th className="pr-2">Gap per month</th>
                      <th>Not covered</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.scenarios.map((s) => (
                      <tr key={s.name}>
                        <td className="py-1 pr-2">{s.name}</td>
                        <td className="pr-2">{m(s.gapAtRetirement)}</td>
                        <td>{m(s.uncoveredLifetimeGap)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="result-card">
              <h3 className="font-semibold mb-2">Notes</h3>
              <ul className="list-disc ml-5 text-sm space-y-1">
                {result.recommendations.map((r) => (
                  <li key={r.title}>
                    <strong>{r.title}.</strong> {r.description}
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
