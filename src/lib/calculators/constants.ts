/**
 * The one place for every official figure the calculators use.
 *
 * Each figure carries its source, the date it is valid from and a status:
 *   "confirmed"        read on the official page named in `source`
 *   "provisional"      official but still to be replaced by a final value
 *   "not-confirmed"    could not be read on an official page; shown to the user as such
 *
 * Figures were checked on FIGURES_CHECKED_ON. They change every year (German pension value
 * on 1 July, contribution ceilings and average earnings on 1 January, UK rates in April).
 * To update: change the value, `validFrom`, `source` and FIGURES_CHECKED_ON together.
 */

export const FIGURES_CHECKED_ON = "2026-12-29";

export type FigureStatus = "confirmed" | "provisional" | "not-confirmed";

export interface Figure<T> {
  value: T;
  validFrom: string; // ISO date
  source: string;
  status: FigureStatus;
}

/**
 * Age a total is counted to when you enter none. A planning assumption of this app, not a statistic:
 * every screen that uses it has a field for it.
 */
export const DEFAULT_PLANNING_AGE = 85;

// =============================================================================
// GERMANY: gesetzliche Rentenversicherung (SGB VI)
// =============================================================================

/** Aktueller Rentenwert: euro per Entgeltpunkt and month. Same in West and East since 1 July 2023. */
export const AKTUELLER_RENTENWERT: ReadonlyArray<Figure<number>> = [
  {
    value: 40.79,
    validFrom: "2025-07-01",
    source: "https://www.deutsche-rentenversicherung.de/SharedDocs/FAQ/Gesetzesaenderungen/Rentenanpassung/FAQ-Rentenanpassung-2026/Rentenanpassung-2026.html",
    status: "confirmed",
  },
  {
    value: 42.52, // +4.24 %
    validFrom: "2026-07-01",
    source: "https://www.deutsche-rentenversicherung.de/SharedDocs/FAQ/Gesetzesaenderungen/Rentenanpassung/FAQ-Rentenanpassung-2026/Rentenanpassung-2026.html",
    status: "confirmed",
  },
];

/**
 * Durchschnittsentgelt (euro per year): earnings of exactly 1.0 Entgeltpunkt.
 * Source for 2002 to 2024 and the provisional 2026 value: https://www.gesetze-im-internet.de/sgb_6/anlage_1.html
 * 2025 is the final value from the BMAS cabinet release of 7 Oct 2026 (the law text still shows the
 * provisional 50,493). Years before 2002 were in Deutsche Mark and are not supported.
 */
export const DURCHSCHNITTSENTGELT: Record<number, Figure<number>> = Object.fromEntries(
  (
    [
      [2002, 28626], [2003, 28938], [2004, 29060], [2005, 29202], [2006, 29494], [2007, 29951],
      [2008, 30625], [2009, 30506], [2010, 31144], [2011, 32100], [2012, 33002], [2013, 33659],
      [2014, 34514], [2015, 35363], [2016, 36187], [2017, 37077], [2018, 38212], [2019, 39301],
      [2020, 39167], [2021, 40463], [2022, 42053], [2023, 44732], [2024, 47085],
    ] as const
  ).map(([year, value]) => [
    year,
    { value, validFrom: `${year}-01-01`, source: "https://www.gesetze-im-internet.de/sgb_6/anlage_1.html", status: "confirmed" as FigureStatus },
  ]),
) as Record<number, Figure<number>>;
DURCHSCHNITTSENTGELT[2025] = {
  value: 49147,
  validFrom: "2025-01-01",
  source: "https://www.bmas.de/DE/Service/Presse/Pressemitteilungen/2026/bundeskabinett-beschliesst-sozialversicherungsrechengroessen-2027.html",
  status: "confirmed",
};
DURCHSCHNITTSENTGELT[2026] = {
  value: 51944,
  validFrom: "2026-01-01",
  source: "https://www.gesetze-im-internet.de/sgb_6/anlage_1.html",
  status: "provisional",
};
DURCHSCHNITTSENTGELT[2027] = {
  value: 53452,
  validFrom: "2027-01-01",
  source: "https://www.bmas.de/DE/Service/Presse/Pressemitteilungen/2026/bundeskabinett-beschliesst-sozialversicherungsrechengroessen-2027.html",
  status: "provisional",
};

/**
 * Beitragsbemessungsgrenze of the general pension insurance (euro per year, West; one value for the
 * whole country from 2025). Earnings above it earn no Entgeltpunkte.
 * Source: https://www.gesetze-im-internet.de/sgb_6/anlage_2.html and the yearly Sozialversicherungs-Rechengrößenverordnung.
 * Years in the former East before 2025 had lower ceilings and conversion factors: not supported, use your statement.
 */
export const BEITRAGSBEMESSUNGSGRENZE: Record<number, Figure<number>> = Object.fromEntries(
  (
    [
      [2002, 54000], [2003, 61200], [2004, 61800], [2005, 62400], [2006, 63000], [2007, 63000],
      [2008, 63600], [2009, 64800], [2010, 66000], [2011, 66000], [2012, 67200], [2013, 69600],
      [2014, 71400], [2015, 72600], [2016, 74400], [2017, 76200], [2018, 78000], [2019, 80400],
      [2020, 82800], [2021, 85200], [2022, 84600], [2023, 87600], [2024, 90600], [2025, 96600],
    ] as const
  ).map(([year, value]) => [
    year,
    { value, validFrom: `${year}-01-01`, source: "https://www.gesetze-im-internet.de/sgb_6/anlage_2.html", status: "confirmed" as FigureStatus },
  ]),
) as Record<number, Figure<number>>;
BEITRAGSBEMESSUNGSGRENZE[2026] = {
  value: 101400,
  validFrom: "2026-01-01",
  source: "https://www.gesetze-im-internet.de/svbezgrv_2026/__4.html",
  status: "confirmed",
};
BEITRAGSBEMESSUNGSGRENZE[2027] = {
  value: 106200, // 8,850 euro a month
  validFrom: "2027-01-01",
  source: "https://www.deutsche-rentenversicherung.de/DRV/DE/Ueber-uns-und-Presse/Presse/Meldungen/2026/261120-sv-rechengroessen-vo-2027",
  status: "confirmed", // the Bundesrat approved the regulation on 20 November 2026
};

/** Contribution rate of the general pension insurance, shared half and half by employee and employer. */
export const BEITRAGSSATZ: Figure<number> = {
  value: 0.186,
  validFrom: "2026-01-01",
  source: "https://www.deutsche-rentenversicherung.de/DRV/DE/Experten/Zahlen-und-Fakten/Werte-der-Rentenversicherung",
  status: "confirmed",
};

/** Zugangsfaktor per month of retirement (SGB VI section 77): minus 0.3 % early, plus 0.5 % late. */
export const ZUGANGSFAKTOR: Figure<{ perMonthEarly: number; perMonthLate: number }> = {
  value: { perMonthEarly: 0.003, perMonthLate: 0.005 },
  validFrom: "2012-01-01",
  source: "https://www.gesetze-im-internet.de/sgb_6/__77.html",
  status: "confirmed",
};

/** Rentenartfaktor for an old-age pension. Other pension types are not modelled. */
export const RENTENARTFAKTOR_ALTERSRENTE: Figure<number> = {
  value: 1.0,
  validFrom: "2001-01-01",
  source: "https://www.deutsche-rentenversicherung.de/DRV/DE/Rente/Allgemeine-Informationen/Wie-wird-meine-Rente-berechnet/wie-wird-meine-rente-berechnet_node.html",
  status: "confirmed",
};

/** Earliest age for the pension for long-term insured (35 years of qualifying time), with deductions. */
export const EARLIEST_AGE_LONG_INSURED: Figure<number> = {
  value: 63,
  validFrom: "2012-01-01",
  source: "https://www.gesetze-im-internet.de/sgb_6/__236.html",
  status: "confirmed",
};

/** Pension rate of 48 % (Haltelinie) stays until 1 July 2031 (Rentenpaket 2025, in force 1 Jan 2026). Information only. */
export const HALTELINIE_RENTENNIVEAU: Figure<number> = {
  value: 0.48,
  validFrom: "2026-01-01",
  source: "https://www.deutsche-rentenversicherung.de/SharedDocs/FAQ/Gesetzesaenderungen/Rentenanpassung/FAQ-Rentenanpassung-2026/Rentenanpassung-2026.html",
  status: "confirmed",
};

/**
 * Regelaltersgrenze in months by year of birth (SGB VI section 235):
 * 1947 = 65 years 1 month, then +1 month a year to 1958 = 66, then +2 months a year; 1964 and later = 67.
 * Source: https://www.gesetze-im-internet.de/sgb_6/__235.html
 */
export function regelaltersgrenzeMonths(birthYear: number): number {
  if (birthYear <= 1946) return 65 * 12;
  if (birthYear <= 1958) return 65 * 12 + (birthYear - 1946);
  if (birthYear <= 1963) return 66 * 12 + (birthYear - 1958) * 2;
  return 67 * 12;
}

/**
 * Earliest age (in months) without deductions for the pension for very long-term insured (45 years,
 * SGB VI section 236b): born 1953 = 63 years 2 months ... born 1958 = 64, then +2 months a year; 1964 and later = 65.
 * Source: https://www.gesetze-im-internet.de/sgb_6/__236b.html
 */
export function veryLongInsuredAgeMonths(birthYear: number): number {
  if (birthYear <= 1952) return 63 * 12;
  if (birthYear <= 1958) return 63 * 12 + (birthYear - 1952) * 2;
  if (birthYear <= 1963) return 64 * 12 + (birthYear - 1958) * 2;
  return 65 * 12;
}

/**
 * Share of a new pension that is taxable (Besteuerungsanteil), by the year the pension starts: 82.5 % in 2023,
 * then +0.5 points a year up to 100 % for starts from 2058. Years before 2023 are not shown.
 * Source: https://www.gesetze-im-internet.de/estg/__22.html
 */
export function taxableShare(retirementYear: number): { value: number; status: FigureStatus } | null {
  if (retirementYear < 2023) return null;
  return { value: Math.min(100, 82 + 0.5 * (retirementYear - 2022)) / 100, status: "confirmed" };
}

/**
 * Health and long-term-care contributions of a pensioner (estimate of the share the pensioner pays).
 * Health: 14.6 % general rate, the pension insurance pays half; the average additional contribution of
 * 2.9 % (2026) is also split half and half. Your own health fund sets its real additional rate.
 * Care: 3.6 %, paid in full by the pensioner, plus a surcharge without children (SGB XI section 55 (3):
 * 0.6 points, 0.9 from 2027), except for people born before 1940. Not modelled: the reduction of 0.25 points for each child from the
 * second to the fifth while that child is under 25.
 */
export const KRANKENVERSICHERUNG_RENTNER: Figure<{ general: number; averageAdditional: number }> = {
  value: { general: 0.146, averageAdditional: 0.029 },
  validFrom: "2026-01-01",
  source: "https://www.bundesgesundheitsministerium.de/beitraege",
  status: "confirmed",
};
export const PFLEGEVERSICHERUNG_RENTNER: Figure<{ rate: number; surchargeFromBirthYear: number }> = {
  value: { rate: 0.036, surchargeFromBirthYear: 1940 },
  validFrom: "2025-01-01",
  // The surcharge and the birth year: https://www.gesetze-im-internet.de/sgb_11/__55.html
  source: "https://www.gesetze-im-internet.de/pbav_2025/__1.html",
  status: "confirmed",
};

/**
 * Care surcharge without children. 0.9 from 2027: Pflegeneuordnungsgesetz, article 1 number 47 c and article 15,
 * passed by the Bundestag (Bundesrat document 727/26) and approved by the Bundesrat on 18 December 2026
 * (https://www.bundesregierung.de/breg-de/aktuelles/pflegeneuordnungsgesetz-2454862). The Deutsche
 * Rentenversicherung takes it from pensions from 1 January 2027. The Bundesgesetzblatt entry was not seen.
 */
export const CHILDLESS_CARE_SURCHARGE: ReadonlyArray<Figure<number>> = [
  { value: 0.006, validFrom: "2023-07-01", source: "https://www.gesetze-im-internet.de/sgb_11/__55.html", status: "confirmed" },
  { value: 0.009, validFrom: "2027-01-01", source: "https://dserver.bundestag.de/brd/2026/0727-26.pdf", status: "confirmed" },
];

/** The surcharge in force on `date`. */
export function childlessSurcharge(date: Date): number {
  const iso = date.toISOString().slice(0, 10);
  let found = CHILDLESS_CARE_SURCHARGE[0];
  for (const f of CHILDLESS_CARE_SURCHARGE) if (f.validFrom <= iso) found = f;
  return found.value;
}

// =============================================================================
// UNITED KINGDOM: State Pension
// =============================================================================

/**
 * Full new State Pension, pounds a week, tax year 2026 to 2027.
 *
 * For 2027 to 2028 GOV.UK published PROPOSED rates on 11 November 2026 (full new State Pension 250.70 a week,
 * basic 192.10, from April 2027). Not used in any calculation until they are confirmed:
 * https://www.gov.uk/government/publications/benefit-and-pension-rates-2027-to-2028/proposed-benefit-and-pension-rates-2027-to-2028
 */
export const UK_NEW_STATE_PENSION_WEEKLY: Figure<number> = {
  value: 241.3,
  validFrom: "2026-04-06",
  source: "https://www.gov.uk/government/news/over-12-million-pensioners-to-receive-575-state-pension-boost",
  status: "confirmed",
};

/** Full basic State Pension (people who reached State Pension age before 6 April 2016), pounds a week. */
export const UK_BASIC_STATE_PENSION_WEEKLY: Figure<number> = {
  value: 184.9,
  validFrom: "2026-04-06",
  source: "https://www.gov.uk/government/news/over-12-million-pensioners-to-receive-575-state-pension-boost",
  status: "confirmed",
};

/** Qualifying years: at least 10 for any new State Pension, 35 for the full amount. */
export const UK_QUALIFYING_YEARS: Figure<{ minimum: number; full: number }> = {
  value: { minimum: 10, full: 35 },
  validFrom: "2016-04-06",
  source: "https://www.gov.uk/new-state-pension/eligibility",
  status: "confirmed",
};

/** Deferral: 1 % for every 9 weeks, just under 5.8 % a year (new State Pension, reached age on or after 6 April 2016). */
export const UK_DEFERRAL_RATE_PER_9_WEEKS: Figure<number> = {
  value: 0.01,
  validFrom: "2016-04-06",
  source: "https://www.gov.uk/deferring-state-pension/if-you-reach-state-pension-age-on-or-after-6-april-2016",
  status: "confirmed",
};

/**
 * Voluntary (Class 3) National Insurance, pounds a week, tax year 2026 to 2027.
 * For 2027 to 2028 the Budget 2026 tables show 19.05; not used until it is law:
 * https://www.gov.uk/government/publications/budget-2026-overview-of-tax-legislation-and-rates-ootlar/annex-a-rates-and-allowances
 */
export const UK_CLASS_3_WEEKLY: Figure<number> = {
  value: 18.4,
  validFrom: "2026-04-06",
  source: "https://www.gov.uk/voluntary-national-insurance-contributions/rates",
  status: "confirmed",
};

/** The pension rises by the highest of earnings growth, inflation (CPI) and 2.5 % (triple lock). The April 2026 rise was 4.8 %. */
export const UK_TRIPLE_LOCK: Figure<{ floor: number; lastRise: number }> = {
  value: { floor: 0.025, lastRise: 0.048 },
  validFrom: "2026-04-06",
  source: "https://www.gov.uk/government/news/over-12-million-pensioners-to-receive-575-state-pension-boost",
  status: "confirmed",
};

/** The 2027 to 2028 rates are on gov.uk as proposed (see above), not as confirmed, so they are not used. */
export const UK_2027_RATES_STATUS: FigureStatus = "not-confirmed";

export const UK_STATE_PENSION_AGE_SOURCE = "https://www.gov.uk/government/publications/state-pension-age-timetable/state-pension-age-timetable";

/** How the screens name the UK rate: "this year's" only until the next tax year starts, a year after `validFrom`. */
export function ukRatesName(validFrom: string, today: Date = new Date()): string {
  const next = `${Number(validFrom.slice(0, 4)) + 1}${validFrom.slice(4)}`;
  return today.toISOString().slice(0, 10) < next ? "this year's rates" : `the rates from ${validFrom}`;
}

/** Everything the screens print under "figures as of". */
export function figuresSummary(today: Date = new Date()) {
  const rw = currentRentenwert(today);
  const year = latestFigureYear(today);
  const average = getDurchschnittsentgelt(year);
  const ceiling = getBeitragsbemessungsgrenze(year);
  return {
    checkedOn: FIGURES_CHECKED_ON,
    germany: {
      aktuellerRentenwert: rw.value,
      validFrom: rw.validFrom,
      year,
      durchschnittsentgelt: average.value,
      durchschnittsentgeltProvisional: average.status === "provisional",
      beitragsbemessungsgrenze: ceiling.value,
      beitragssatz: BEITRAGSSATZ.value,
    },
    uk: {
      newStatePensionWeekly: UK_NEW_STATE_PENSION_WEEKLY.value,
      validFrom: UK_NEW_STATE_PENSION_WEEKLY.validFrom,
    },
  };
}

// =============================================================================
// Lookups
// =============================================================================

/** The Rentenwert in force on `date` (it changes on 1 July). Before the first listed date the first value is used. */
export function currentRentenwert(date: Date): Figure<number> {
  const iso = date.toISOString().slice(0, 10);
  let found = AKTUELLER_RENTENWERT[0];
  for (const f of AKTUELLER_RENTENWERT) if (f.validFrom <= iso) found = f;
  return found;
}

/** Average earnings of a year; for years after the last known one the last known value is returned and flagged. */
export function getDurchschnittsentgelt(year: number): Figure<number> & { extrapolated: boolean } {
  const exact = DURCHSCHNITTSENTGELT[year];
  if (exact) return { ...exact, extrapolated: false };
  const years = Object.keys(DURCHSCHNITTSENTGELT).map(Number);
  if (year < Math.min(...years)) {
    throw new RangeError(`No official average earnings for ${year} (supported from ${Math.min(...years)}).`);
  }
  const last = DURCHSCHNITTSENTGELT[Math.max(...years)];
  return { ...last, extrapolated: true };
}

export function getBeitragsbemessungsgrenze(year: number): Figure<number> & { extrapolated: boolean } {
  const exact = BEITRAGSBEMESSUNGSGRENZE[year];
  if (exact) return { ...exact, extrapolated: false };
  const years = Object.keys(BEITRAGSBEMESSUNGSGRENZE).map(Number);
  if (year < Math.min(...years)) {
    throw new RangeError(`No official contribution ceiling for ${year} (supported from ${Math.min(...years)}).`);
  }
  const last = BEITRAGSBEMESSUNGSGRENZE[Math.max(...years)];
  return { ...last, extrapolated: true };
}

/**
 * The year whose figures count as "today's money": the calendar year of `today` when the average earnings and the
 * contribution ceiling of that year are both in the tables above, otherwise the latest year for which they are.
 * A fixed year went stale every 1 January: future points were then divided by last year's average.
 */
export function latestFigureYear(today: Date = new Date()): number {
  const years = Object.keys(DURCHSCHNITTSENTGELT).map(Number).filter((y) => BEITRAGSBEMESSUNGSGRENZE[y] !== undefined);
  return Math.min(Math.max(today.getUTCFullYear(), Math.min(...years)), Math.max(...years));
}
