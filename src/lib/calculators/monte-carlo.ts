/**
 * Monte Carlo retirement simulation, in today's money.
 *
 *  - Yearly market returns are log-normal: 1 + R = exp(m + s z), z standard normal, with m and s chosen so
 *    that the average of R is the expected return and its standard deviation is the volatility. A return
 *    below -100 % cannot happen.
 *  - Fees come off the return. Inflation is divided out, so every amount in and out is in today's money:
 *    contributions, spending and indexed pensions stay constant, portfolio values are real values.
 *  - The random numbers come from a seeded generator: the same seed and inputs give the same result.
 *  - "Success" = the portfolio is still above zero at the end of the planning period.
 *
 * Not modelled: taxes, changing spending, one-off costs, return correlation between years.
 */

/** Hard limits so no request can make the server work for long or use much memory. */
export const MAX_SIMULATIONS = 20000;
export const MAX_YEARS = 120;

export interface SimulationParams {
  currentPortfolio: number;
  /** Per month, today's money; it is saved until retirement. */
  monthlyContribution: number;
  /** Per year, today's money. */
  annualExpenses: number;
  /** Percent a year, e.g. 2. */
  inflationRate: number;
  /** Percent a year before fees, e.g. 5.5. */
  expectedReturn: number;
  /** Percent a year, e.g. 14. */
  returnVolatility: number;
  /** Percent a year of the portfolio, default 0. */
  feeRate?: number;
  yearsToRetirement: number;
  yearsInRetirement: number;
  /** Per month, today's money. */
  statePensionAmount?: number;
  /** Years from now until it starts. */
  statePensionStartYear?: number;
  /** false = a fixed amount that loses value to inflation after it starts. Default true. */
  statePensionIndexed?: boolean;
}

export interface SimulationResult {
  seed: number;
  numSimulations: number;
  moneyBasis: "today's money (real)";
  successRate: number;
  failureRate: number;
  percentiles: { p5: number; p10: number; p25: number; p50: number; p75: number; p90: number; p95: number };
  mean: number;
  standardDeviation: number;
  /** First retirement-year spending that the portfolio must pay, divided by the median portfolio at retirement. Percent. */
  withdrawalRateAtRetirement: number;
  medianAtRetirement: number;
  yearlyProjections: Array<{ year: number; p10: number; p25: number; p50: number; p75: number; p90: number }>;
}

/** Small, fast, seedable generator (mulberry32). */
export function createRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.floor(sorted.length * (p / 100));
  return sorted[Math.min(index, sorted.length - 1)];
}

/** Log-normal parameters so that E[R] = mean and SD[R] = sd (both as fractions). */
export function logNormalParams(mean: number, sd: number): { m: number; s: number } {
  const s2 = Math.log(1 + (sd * sd) / ((1 + mean) * (1 + mean)));
  return { m: Math.log(1 + mean) - s2 / 2, s: Math.sqrt(s2) };
}

/**
 * Each year: the money grows (or shrinks) first, then the year's saving is added or the year's withdrawal is taken,
 * both at the end of the year. A withdrawal at the start of the year would leave a little less to grow, so the
 * success rate is slightly optimistic. A path that reaches zero in retirement stays at zero; "success" means the
 * money is still above zero at the end of the plan.
 */
export function runMonteCarlo(params: SimulationParams, numSimulations = 10000, seed = 1): SimulationResult {
  const {
    currentPortfolio,
    monthlyContribution,
    annualExpenses,
    yearsToRetirement,
    yearsInRetirement,
    statePensionAmount = 0,
    statePensionStartYear = yearsToRetirement,
    statePensionIndexed = true,
  } = params;
  if (!(yearsToRetirement >= 0) || !(yearsInRetirement > 0)) throw new RangeError("Check the ages: retirement must be before the end of the plan.");
  if (!(numSimulations >= 1) || numSimulations > MAX_SIMULATIONS) throw new RangeError(`Between 1 and ${MAX_SIMULATIONS} simulations.`);
  if (yearsToRetirement + yearsInRetirement > MAX_YEARS) throw new RangeError(`The plan can cover at most ${MAX_YEARS} years.`);
  for (const v of [currentPortfolio, monthlyContribution, annualExpenses, params.inflationRate, params.expectedReturn, params.returnVolatility, params.feeRate ?? 0, statePensionAmount]) {
    if (!Number.isFinite(v)) throw new RangeError("All inputs must be finite numbers.");
  }

  const inflation = params.inflationRate / 100;
  const fee = (params.feeRate ?? 0) / 100;
  const { m, s } = logNormalParams(params.expectedReturn / 100, params.returnVolatility / 100);
  const totalYears = yearsToRetirement + yearsInRetirement;
  const annualContribution = monthlyContribution * 12;
  const rnd = createRandom(seed);

  /** State pension paid in plan year `year` (today's money). One helper for the simulation and the withdrawal-rate figure. */
  const pensionInYear = (year: number): number => {
    if (!(statePensionAmount > 0) || year < statePensionStartYear) return 0;
    const yearly = statePensionAmount * 12;
    return statePensionIndexed ? yearly : yearly / Math.pow(1 + inflation, year - statePensionStartYear);
  };

  const ending: number[] = new Array(numSimulations);
  const yearly: Float64Array[] = Array.from({ length: totalYears }, () => new Float64Array(numSimulations));

  for (let sim = 0; sim < numSimulations; sim++) {
    let portfolio = currentPortfolio;
    let failed = false;
    for (let year = 0; year < totalYears; year++) {
      const u1 = Math.max(rnd(), Number.MIN_VALUE);
      const u2 = rnd();
      const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      const nominalGrowth = Math.exp(m + s * z) - fee; // 1 + R - fees
      const realGrowth = nominalGrowth / (1 + inflation);

      if (year < yearsToRetirement) {
        portfolio = portfolio * realGrowth + annualContribution;
      } else {
        const withdrawal = Math.max(0, annualExpenses - pensionInYear(year));
        portfolio = portfolio * realGrowth - withdrawal;
        if (portfolio <= 0) {
          portfolio = 0;
          failed = true;
        }
      }
      if (failed) portfolio = 0;
      yearly[year][sim] = portfolio;
    }
    ending[sim] = portfolio;
  }

  ending.sort((a, b) => a - b);
  const success = ending.filter((v) => v > 0).length;
  const mean = ending.reduce((a, b) => a + b, 0) / numSimulations;
  const variance = ending.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / numSimulations;

  const sortedYear = (y: number) => Array.from(yearly[y]).sort((a, b) => a - b);
  const retirementIndex = Math.max(0, yearsToRetirement - 1);
  const medianAtRetirement = yearsToRetirement === 0 ? currentPortfolio : percentile(sortedYear(retirementIndex), 50);
  const firstYearPension = pensionInYear(yearsToRetirement);
  const firstYearNeed = Math.max(0, annualExpenses - firstYearPension);

  // One point per year, from today (year 0) to the end of the plan.
  const projections: SimulationResult["yearlyProjections"] = [
    { year: 0, p10: currentPortfolio, p25: currentPortfolio, p50: currentPortfolio, p75: currentPortfolio, p90: currentPortfolio },
  ];
  const addYear = (y: number) => {
    const sorted = sortedYear(y);
    projections.push({
      year: y + 1,
      p10: percentile(sorted, 10),
      p25: percentile(sorted, 25),
      p50: percentile(sorted, 50),
      p75: percentile(sorted, 75),
      p90: percentile(sorted, 90),
    });
  };
  for (let y = 0; y < totalYears; y++) addYear(y);

  return {
    seed,
    numSimulations,
    moneyBasis: "today's money (real)",
    successRate: (success / numSimulations) * 100,
    failureRate: 100 - (success / numSimulations) * 100,
    percentiles: {
      p5: percentile(ending, 5),
      p10: percentile(ending, 10),
      p25: percentile(ending, 25),
      p50: percentile(ending, 50),
      p75: percentile(ending, 75),
      p90: percentile(ending, 90),
      p95: percentile(ending, 95),
    },
    mean,
    standardDeviation: Math.sqrt(variance),
    withdrawalRateAtRetirement: medianAtRetirement > 0 ? (firstYearNeed / medianAtRetirement) * 100 : 0,
    medianAtRetirement,
    yearlyProjections: projections,
  };
}
