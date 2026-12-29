"use client";

import { useState } from "react";
import type { UKPensionResult, VoluntaryNIAnalysis } from "@/lib/calculators/uk-pension";
import { jsonInit, requestJson } from "@/lib/client-api";
import { ErrorNote, Field, SaveButton, NumberField, Row, ageText, money, post, type ApiFailure } from "./ui";
import FiguresNote from "./FiguresNote";
import { ukRatesName } from "@/lib/calculators/constants";

type UKResult = UKPensionResult & { voluntaryNI: VoluntaryNIAnalysis | null };

export function UKPensionCalculator() {
  const [birthDate, setBirthDate] = useState("");
  const [years, setYears] = useState("");
  const [deferral, setDeferral] = useState("0");
  const [buy, setBuy] = useState("");
  const [rate, setRate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [result, setResult] = useState<UKResult | null>(null);

  async function calculate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setResult(
        await post<UKResult>("/api/calculators/uk-pension", {
          birthDate,
          qualifyingYears: Number(years) || 0,
          deferralWeeks: Number(deferral) || 0,
          voluntaryYearsToBuy: buy !== "" ? Number(buy) : undefined,
          gbpToEur: rate !== "" ? Number(rate) : undefined,
        }),
      );
    } catch (err) {
      setResult(null);
      setError(err as ApiFailure);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={calculate} className="form-section space-y-4" aria-label="UK State Pension inputs">
        <h2 className="text-lg font-semibold">UK new State Pension</h2>
        <Field label="Date of birth" hint="Born 6 October 1954 or later.">
          {(id) => <input id={id} type="date" required className="form-input" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />}
        </Field>
        <NumberField label="Qualifying National Insurance years so far" value={years} onChange={setYears} min={0} max={60} hint="Your State Pension forecast on gov.uk shows this number. 35 years give the full amount if your record started after April 2016; an older, contracted-out record usually needs more." />
        <NumberField label="Weeks you would defer claiming after State Pension age" value={deferral} onChange={setDeferral} min={0} hint="1 % more for every 9 weeks." />
        <NumberField label="Voluntary years you could still buy (optional)" value={buy} onChange={setBuy} min={0} max={35} />
        <NumberField label="Pounds to euro rate (optional)" value={rate} onChange={setRate} hint="Only used to show euro amounts. No rate is built in: enter today's." />
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? "Calculating..." : "Calculate"}
        </button>
        <FiguresNote country="uk" />
      </form>

      <div className="space-y-4" aria-live="polite">
        {error && <ErrorNote message={error.message} details={error.details} />}
        {result && (
          <div className="result-card-hero" data-testid="uk-result">
            <p className="text-sm text-ink-soft">State Pension, at {ukRatesName(result.ratesValidFrom)}</p>
            <p className="text-4xl font-semibold">{money(result.weeklyPension, "GBP", 2)} a week</p>
            <p className="text-sm text-ink-soft mt-1">
              {money(result.monthlyPension, "GBP", 2)} a month, {money(result.annualPension, "GBP", 0)} a year
              {result.monthlyPensionEUR !== null && <> (about {money(result.monthlyPensionEUR, "EUR", 0)} a month)</>}
            </p>
          </div>
        )}
        {result && (
          <SaveButton
            onSave={async () => {
              await requestJson("/api/pensions/uk", jsonInit("POST", { birthDate, qualifyingYears: Number(years) || 0 }), "Saving failed");
            }}
          />
        )}
        {result && (
          <div className="result-card">
            <Row label="State Pension age" value={ageText(result.statePensionAge.years, result.statePensionAge.months)} />
            <Row label="Pension starts" value={result.statePensionAge.date} />
            <Row label="Qualifying years" value={`${result.qualifyingYears} of ${result.yearsNeededForFull} (${result.percentOfFull} %)`} />
            <Row label="Years missing for the full amount" value={result.gapToFull} />
            <Row label={`Full new State Pension (from ${result.ratesValidFrom})`} value={`${money(result.fullWeeklyRate, "GBP", 2)} a week`} />
            {result.deferral.weeks >= 9 && <Row label="Increase from deferral" value={`${result.deferral.increasePercent} %`} />}
            <Row label="Total from the start until planning age (today's rates)" value={money(result.lifetimeEstimate, "GBP", 0)} />
            <p className="form-hint">
              Rates are fixed each April; the pension rises by the highest of earnings growth, inflation and 2.5 %. Future rises are not guessed here. Not modelled: contracted-out deductions, protected payments, living abroad.
            </p>
          </div>
        )}
        {result?.notes.map((n) => (
          <p key={n} className="note note-warning">
            {n}
          </p>
        ))}
        {result?.voluntaryNI && (
          <div className="result-card">
            <h3 className="font-semibold mb-2">Buying voluntary years (Class 3)</h3>
            <Row label="Years bought" value={result.voluntaryNI.yearsToFill} />
            <Row label="Cost per year" value={money(result.voluntaryNI.costPerYear, "GBP", 2)} />
            <Row label="Total cost" value={money(result.voluntaryNI.totalCost, "GBP", 2)} />
            <Row label="Extra pension a year" value={money(result.voluntaryNI.additionalAnnualPension, "GBP", 2)} />
            <Row label="Years of drawing it to get the cost back" value={result.voluntaryNI.breakEvenYears ?? "never"} />
            <p className="form-hint">{result.voluntaryNI.note}</p>
          </div>
        )}
      </div>
    </div>
  );
}
