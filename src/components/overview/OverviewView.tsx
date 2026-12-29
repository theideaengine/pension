"use client";

/**
 * Presentation only: takes the OverviewData contract (src/lib/overview-types.ts) and draws it.
 * A new dashboard design replaces this file (or the page that uses it) and never needs to touch the maths.
 */

import Link from "next/link";
import type { OverviewData } from "@/lib/overview-types";
import { ukRatesName } from "@/lib/calculators/constants";
import { formatMoney, otherCurrencyNote } from "@/lib/display-currency";

const money = formatMoney;

const display = (m: Record<string, number>, shown: string) =>
  Object.entries(m).sort(([a], [b]) => (a === shown ? -1 : b === shown ? 1 : a.localeCompare(b)));

/** One line per currency, the display currency first and large. Different currencies are never added. */
function Amounts({ map, shown }: { map: Record<string, number>; shown: string }) {
  const entries = display(map, shown);
  if (!entries.length) return <p className="text-3xl font-semibold">none yet</p>;
  return (
    <>
      {entries.map(([code, value], i) => (
        <p key={code} className={i === 0 ? "text-3xl font-semibold" : "text-lg font-semibold"}>
          {money(value, code)}
          {i > 0 && <span className="text-sm text-ink-soft font-normal"> in {code}, not added to the amount above</span>}
        </p>
      ))}
    </>
  );
}

/** Amounts in a sentence: each currency under its own sign, never added. */
const inline = (m: Record<string, number>, shown: string) => {
  const entries = display(m, shown);
  return entries.length ? entries.map(([c, v]) => money(v, c)).join(" and ") : "none yet";
};

/** "Covered" says what covers it: the pensions alone, or the savings that pay what the pensions leave open. */
const gapStatusText = (status: string, monthlyGap: number | null) => {
  if (status !== "ON_TRACK" || monthlyGap === null) return STATUS[status];
  return monthlyGap > 0 ? "Your savings cover this to the end of the plan" : "Your pensions cover it";
};

const ageText = (y: number, m: number) => (m ? `${y} years ${m} months` : `${y} years`);
const dateText = (iso: string | null) => (iso ? new Date(iso).toISOString().slice(0, 10) : "not yet");

const STATUS: Record<string, string> = {
  ON_TRACK: "Covered",
  AT_RISK: "Some risk",
  CRITICAL: "Large gap",
  NOT_CALCULATED: "Not calculated",
};

function Card({ title, href, children, testId, hero }: { title: string; href?: string; children: React.ReactNode; testId?: string; hero?: boolean }) {
  return (
    <section className={hero ? "result-card-hero md:col-span-2" : "card"} data-testid={testId}>
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {href && (
          <Link href={href} className="text-sm">
            Open
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function Empty({ text, href, action }: { text: string; href: string; action: string }) {
  return (
    <p className="text-sm text-ink-soft">
      {text}{" "}
      <Link href={href}>{action}</Link>
    </p>
  );
}

export default function OverviewView({ data }: { data: OverviewData }) {
  const { pensions, gap, portfolio, goals, projection, budget, figures } = data;
  const shown = data.displayCurrency;
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">Overview</h1>
        <p className="text-ink-soft">Where you stand today. Pension amounts are estimates in today&apos;s money. German and UK state pension rules are built in; pensions from other countries you enter by hand.</p>
      </header>

      {data.isDemo && (
        <p className="note note-warning" role="status">
          You are looking at an invented household. Nothing here is real. Create your own login under Settings to start with your own numbers.
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card title="German state pension" href="/calculators" testId="ov-german">
          {pensions.german ? (
            <>
              <p className="text-3xl font-semibold">{pensions.german.monthlyGrossEUR === null ? "not calculated" : money(pensions.german.monthlyGrossEUR, "EUR")}</p>
              <p className="text-sm text-ink-soft">gross a month at today&apos;s pension value, from age {pensions.german.retirementAge ?? "standard"}</p>
              {pensions.german.monthlyAfterHealthCareEUR !== null && (
                <p className="text-sm mt-1">About {money(pensions.german.monthlyAfterHealthCareEUR, "EUR")} after health and care contributions, before income tax.</p>
              )}
            </>
          ) : (
            <Empty text="No German pension saved." href="/pensions" action="Add one" />
          )}
        </Card>

        <Card title="UK State Pension" href="/calculators" testId="ov-uk">
          {pensions.uk ? (
            <>
              <p className="text-3xl font-semibold">{pensions.uk.monthlyGBP === null ? "not calculated" : money(pensions.uk.monthlyGBP, "GBP")}</p>
              <p className="text-sm text-ink-soft">a month at {ukRatesName(figures.ukRatesValidFrom, new Date(data.asOf))}, from age {ageText(pensions.uk.statePensionAge.years, pensions.uk.statePensionAge.months)}</p>
              <p className="text-sm mt-1">{pensions.uk.qualifyingYears} qualifying years.</p>
            </>
          ) : (
            <Empty text="No UK pension saved." href="/pensions" action="Add one" />
          )}
        </Card>

        <Card title="Other pensions" href="/pensions" testId="ov-other">
          {pensions.other.count ? (
            <>
              <Amounts map={pensions.other.currentValue} shown={shown} />
              <p className="text-sm text-ink-soft">saved in {pensions.other.count} pension{pensions.other.count === 1 ? "" : "s"}</p>
              <p className="text-sm mt-1">Expected payout: {inline(pensions.other.expectedMonthlyPayout, shown)} a month.</p>
            </>
          ) : (
            <Empty text="No workplace or private pension saved." href="/pensions" action="Add one" />
          )}
        </Card>

        <Card title="Retirement gap" href="/calculators" testId="ov-gap" hero>
          {gap ? (
            <>
              <p className="text-5xl font-semibold">{gap.monthlyGap === null ? "not calculated" : `${money(gap.monthlyGap, gap.currency)} a month`}</p>
              <p className="text-sm text-ink-soft">
                {gapStatusText(gap.status, gap.monthlyGap)}. You want {money(gap.desiredMonthlyIncome, gap.currency)}; pensions give {money(gap.expectedMonthlyPension, gap.currency)} (today&apos;s money).
              </p>
              {data.isDemo && pensions.uk && <p className="text-sm text-ink-soft mt-1">The UK State Pension is not counted here: no exchange rate is set.</p>}
            </>
          ) : (
            <Empty text="No gap analysis saved yet." href="/calculators" action="Run one" />
          )}
        </Card>

        <Card title="Portfolio" href="/portfolio" testId="ov-portfolio">
          {portfolio.holdingCount ? (
            <>
              <Amounts map={portfolio.valueByCurrency} shown={shown} />
              <p className="text-sm text-ink-soft">
                {portfolio.holdingCount} holdings in {portfolio.accountCount} account{portfolio.accountCount === 1 ? "" : "s"}. Currencies are never added together.
              </p>
              <p className="text-sm mt-1">Unrealised gain or loss: {inline(portfolio.unrealizedPnLByCurrency, shown)}</p>
            </>
          ) : (
            <Empty text="No holdings yet." href="/portfolio" action="Add some" />
          )}
        </Card>

        <Card title="Projection" href="/retirement/monte-carlo" testId="ov-projection">
          {projection && projection.successRatePercent !== null ? (
            <>
              <p className="text-3xl font-semibold">{projection.successRatePercent.toFixed(0)} %</p>
              <p className="text-sm text-ink-soft">
                of simulated futures last to age {projection.lifeExpectancy} when retiring at {projection.retirementAge} (today&apos;s money).
              </p>
              {projection.medianEndingValue !== null && <p className="text-sm mt-1">Median left at the end: {money(projection.medianEndingValue, shown)}</p>}
            </>
          ) : (
            <Empty text="No simulation run yet." href="/retirement/monte-carlo" action="Run one" />
          )}
        </Card>

        <Card title="Goals" href="/goals" testId="ov-goals">
          {goals.activeCount ? (
            <>
              <p className="text-3xl font-semibold">{goals.averageProgressPercent.toFixed(0)} %</p>
              <p className="text-sm text-ink-soft">average progress of {goals.activeCount} active {goals.activeCount === 1 ? "goal" : "goals"}</p>
              <ul className="mt-2 text-sm space-y-1">
                {goals.items.map((g) => (
                  <li key={g.id} className="flex justify-between gap-2">
                    <span>{g.name}</span>
                    <span className="text-ink-soft">{g.progressPercent.toFixed(0)} %</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <Empty text="No goals yet." href="/goals" action="Add one" />
          )}
        </Card>

        <Card title="This month's budget" href="/budget" testId="ov-budget">
          {budget ? (
            <>
              <p className="text-3xl font-semibold">{money(budget.actualIncome - budget.actualExpenses, budget.currency)}</p>
              <p className="text-sm text-ink-soft">left so far (income minus spending)</p>
              <p className="text-sm mt-1">
                Planned spending {money(budget.plannedExpenses, budget.currency)}, actual {money(budget.actualExpenses, budget.currency)}.
              </p>
              {otherCurrencyNote(budget.otherCurrencies) && <p className="text-sm text-ink-soft mt-1">{otherCurrencyNote(budget.otherCurrencies)}</p>}
            </>
          ) : (
            <Empty text="No budget lines for this month." href="/budget" action="Plan the month" />
          )}
        </Card>
      </div>

      <p className="form-hint" data-testid="figures-as-of">
        Figures as of {figures.checkedOn}: German pension value {figures.germanPensionValueEUR.toFixed(2)} euro per point (from {figures.germanPensionValueValidFrom}); UK full new State Pension £{figures.ukFullNewStatePensionWeeklyGBP.toFixed(2)} a week (from {figures.ukRatesValidFrom}). Updated: {dateText(data.asOf)}.
      </p>
    </div>
  );
}
