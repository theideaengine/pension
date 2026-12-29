"use client";

import { useState } from "react";
import type { OptimalRetirementAnalysis, PensionCalculationResult } from "@/lib/calculators/types";
import { childlessSurcharge } from "@/lib/calculators/constants";
import { regelaltersgrenze } from "@/lib/calculators/german-pension";
import { jsonInit, requestJson } from "@/lib/client-api";
import { Check, ErrorNote, SaveButton, NumberField, Field, Row, ageText, money, post, type ApiFailure } from "./ui";
import FiguresNote from "./FiguresNote";

type Source = "statement" | "future";

export function GermanPensionCalculator() {
  const [birthDate, setBirthDate] = useState("");
  const [source, setSource] = useState<Source>("statement");
  const [ep, setEp] = useState("");
  const [futureIncome, setFutureIncome] = useState("");
  const [retirementAge, setRetirementAge] = useState("");
  const [long35, setLong35] = useState(false);
  const [long45, setLong45] = useState(false);
  const [childless, setChildless] = useState(false);
  const [lifeExpectancy, setLifeExpectancy] = useState("85");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [result, setResult] = useState<PensionCalculationResult | null>(null);
  const [optimal, setOptimal] = useState<OptimalRetirementAnalysis | null>(null);
  const [optimalFailed, setOptimalFailed] = useState(false);

  const birthYear = Number(birthDate.slice(0, 4));
  const standardAge = birthYear >= 1930 && birthYear <= 2010 ? regelaltersgrenze(birthYear) : null;

  async function calculate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setOptimal(null);
    setOptimalFailed(false);
    const body = {
      birthDate,
      currentEntgeltpunkte: source === "statement" && ep !== "" ? Number(ep) : undefined,
      futureAnnualIncome: futureIncome !== "" ? Number(futureIncome) : undefined,
      plannedRetirementAge: retirementAge !== "" ? Number(retirementAge) : undefined,
      hasLongInsuredPeriod: long35 || long45,
      hasVeryLongInsuredPeriod: long45,
      childless,
      lifeExpectancy: lifeExpectancy !== "" ? Number(lifeExpectancy) : undefined,
    };
    try {
      const r = await post<PensionCalculationResult>("/api/calculators/german-pension", body);
      setResult(r);
      try {
        setOptimal(await post<OptimalRetirementAnalysis>("/api/calculators/german-pension/optimal", body));
      } catch {
        setOptimal(null);
        setOptimalFailed(true);
      }
    } catch (err) {
      setResult(null);
      setError(err as ApiFailure);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={calculate} className="form-section space-y-4" aria-label="German pension inputs">
        <h2 className="text-lg font-semibold">German statutory pension</h2>
        <Field label="Date of birth">
          {(id) => <input id={id} type="date" required className="form-input" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />}
        </Field>
        {standardAge && <p className="form-hint">Standard retirement age for your birth year: {ageText(standardAge.years, standardAge.months)}.</p>}

        <Field label="What do you know?">
          {(id) => (
            <select id={id} className="form-input" value={source} onChange={(e) => setSource(e.target.value as Source)}>
              <option value="statement">Entgeltpunkte from my Renteninformation (recommended)</option>
              <option value="future">Only my expected future earnings</option>
            </select>
          )}
        </Field>
        {source === "statement" && (
          <NumberField label="Entgeltpunkte so far" value={ep} onChange={setEp} min={0} max={150} hint="The number of Entgeltpunkte on your yearly Renteninformation." />
        )}
        <NumberField
          label="Expected gross earnings per year until retirement (euro)"
          value={futureIncome}
          onChange={setFutureIncome}
          min={0}
          hint="In today's money. Leave empty if you will pay no more contributions. Earnings above the contribution ceiling count only up to the ceiling."
        />
        <NumberField label="Planned retirement age (years, 63.5 = 63 years 6 months)" value={retirementAge} onChange={setRetirementAge} min={60} max={75} hint="Empty = standard retirement age." />
        <Check label="I have 35 years of qualifying time (retirement from 63, with deductions)" checked={long35} onChange={setLong35} />
        <Check label="I have 45 years of qualifying time (earlier retirement without deductions from a set age)" checked={long45} onChange={setLong45} />
        <Check label={`I have no children (care insurance costs ${(childlessSurcharge(new Date()) * 100).toFixed(1)} points more)`} checked={childless} onChange={setChildless} />
        <NumberField label="Planning until age" value={lifeExpectancy} onChange={setLifeExpectancy} min={60} max={110} />
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? "Calculating..." : "Calculate"}
        </button>
        <FiguresNote country="germany" />
      </form>

      <div className="space-y-4" aria-live="polite">
        {error && <ErrorNote message={error.message} details={error.details} />}
        {result && (
          <div className="result-card-hero" data-testid="german-result">
            <p className="text-sm text-ink-soft">Gross monthly pension, at today&apos;s pension value</p>
            <p className="text-4xl font-semibold">{money(result.monthlyPension, "EUR", 2)}</p>
            <p className="text-sm text-ink-soft mt-1">
              {money(result.annualPension, "EUR", 0)} a year. Retiring at {result.retirementAge}.
            </p>
          </div>
        )}
        {result && (
          <SaveButton
            onSave={async () => {
              const created = await requestJson<{ data: { id: string } }>(
                "/api/pensions/german",
                jsonInit("POST", {
                  name: "Statutory pension",
                  birthDate,
                  currentEntgeltpunkte: source === "statement" && ep !== "" ? Number(ep) : undefined,
                  plannedRetirementAge: retirementAge !== "" ? Number(retirementAge) : undefined,
                  lifeExpectancy: lifeExpectancy !== "" ? Number(lifeExpectancy) : undefined,
                  futureAnnualIncome: futureIncome !== "" ? Number(futureIncome) : undefined,
                  hasLongInsuredPeriod: long35 || long45,
                  hasVeryLongInsuredPeriod: long45,
                  childless,
                }),
                "Saving failed",
              );
              await requestJson(`/api/pensions/german/${created.data.id}`, jsonInit("POST"), "The pension was saved but not calculated");
            }}
          />
        )}
        {result && (
          <div className="result-card">
            <h3 className="font-semibold mb-2">How it is calculated</h3>
            <Row label="Entgeltpunkte (total)" value={result.totalEntgeltpunkte.toFixed(4)} />
            {result.entgeltpunkteFromFuture > 0 && <Row label="of which from future years" value={result.entgeltpunkteFromFuture.toFixed(4)} />}
            <Row label="Zugangsfaktor" value={result.zugangsfaktor.toFixed(3)} />
            <Row label="Rentenartfaktor" value={result.rentenartfaktor.toFixed(1)} />
            <Row label={`Pension value (from ${result.aktuellerRentenwertValidFrom})`} value={`${result.aktuellerRentenwert.toFixed(2)} euro`} />
            <Row label="Standard retirement age" value={ageText(result.regelaltersgrenze.years, result.regelaltersgrenze.months)} />
            {result.earlyRetirementReduction > 0 && <Row label="Deduction for early retirement" value={`${result.earlyRetirementReduction.toFixed(1)} %`} />}
            {result.delayedRetirementIncrease > 0 && <Row label="Supplement for late retirement" value={`${result.delayedRetirementIncrease.toFixed(1)} %`} />}
            <Row label="Total until planning age (no later increases)" value={money(result.lifetimePension)} />
          </div>
        )}
        {result && (
          <div className="result-card">
            <h3 className="font-semibold mb-2">After health and care contributions</h3>
            <Row label="Estimated health and care contributions" value={`- ${money(result.healthAndCareDeduction, "EUR", 2)}`} />
            <Row label="Monthly amount before income tax" value={money(result.estimatedNetMonthlyBeforeTax, "EUR", 2)} strong />
            {result.taxablePercentage !== null && (
              <Row label="Taxable share of the pension (for your retirement year)" value={`${(result.taxablePercentage * 100).toFixed(1)} %`} />
            )}
            <p className="form-hint">
              Income tax depends on all your other income and is not calculated. The contribution rates are averages: your health fund sets its own additional rate. Not modelled: lower care contributions with two or more children under 25, Grundrente, credits for child-raising or study, years in the former East before 2025.
            </p>
          </div>
        )}
        {result?.notes.map((n) => (
          <p key={n} className="note">
            {n}
          </p>
        ))}
        {optimalFailed && (
          <p role="alert" className="note note-error">
            The comparison of retirement ages could not be calculated. The pension above is still correct; calculate again to retry the comparison.
          </p>
        )}
        {optimal && (
          <div className="result-card">
            <h3 className="font-semibold mb-2">Which retirement age pays the most in total?</h3>
            <p className="text-sm">{optimal.reasoning}</p>
            <div className="scroll-x mt-2">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-ink-soft">
                    <th className="py-1 pr-2">Age</th>
                    <th className="pr-2">Monthly</th>
                    <th className="pr-2">Factor</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {optimal.scenarios.map((s) => (
                    <tr key={s.retirementAge} className={s.retirementAge === optimal.optimalAge ? "font-semibold" : ""}>
                      <td className="py-1 pr-2">{s.retirementAge}</td>
                      <td className="pr-2">{money(s.monthlyPension)}</td>
                      <td className="pr-2">{s.zugangsfaktor.toFixed(3)}</td>
                      <td>{money(s.lifetimePension)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
