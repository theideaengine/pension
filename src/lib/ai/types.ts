// =============================================================================
// AI Provider Types
// =============================================================================

export type AIProvider = "ollama" | "claude" | "openai";

/** A failure whose message is written by this app and may be shown to the user. */
export class AIProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AIProviderError";
  }
}

/**
 * The failure of a provider in plain words. Its own text is not passed on: it can repeat parts of
 * the API key or of the question. Only the status and the short error code are used.
 */
export async function providerFailure(name: string, response: Response): Promise<AIProviderError> {
  const body = (await response.json().catch(() => null)) as { error?: { code?: unknown; type?: unknown } } | null;
  const code = [body?.error?.code, body?.error?.type].find((c): c is string => typeof c === "string" && /^[a-z_]{1,60}$/.test(c));
  const hint =
    response.status === 401 || response.status === 403
      ? " Check the API key."
      : response.status === 429
        ? " Its rate limit or credit is used up."
        : response.status >= 500
          ? " The fault is on its side, try again later."
          : "";
  return new AIProviderError(`${name} did not answer (HTTP ${response.status}${code ? `, ${code}` : ""}).${hint}`);
}

export interface AIMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

export interface AIStreamChunk {
  content: string;
  done: boolean;
  provider: AIProvider;
  model?: string;
}

export interface AICompletionRequest {
  messages: AIMessage[];
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  stream?: boolean;
}

export interface AICompletionResponse {
  content: string;
  provider: AIProvider;
  model: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  finishReason?: string;
}

export interface AIProviderConfig {
  provider: AIProvider;
  enabled: boolean;
  priority: number; // Lower = higher priority (1 = primary)
  baseUrl?: string;
  apiKey?: string;
  model: string;
  fallbackModel?: string;
}

export interface AIProviderInterface {
  readonly name: AIProvider;

  isAvailable(): Promise<boolean>;

  complete(request: AICompletionRequest): Promise<AICompletionResponse>;

  stream(request: AICompletionRequest): AsyncGenerator<AIStreamChunk>;
}

// Financial context for AI conversations
export interface FinancialContext {
  // Portfolio
  portfolioValue?: number;
  portfolioOtherCurrencies?: Record<string, number>;
  topHoldings?: Array<{ symbol: string; value: number; allocation: number }>;
  assetAllocation?: Record<string, number>; // e.g. { STOCK: 60, BOND: 20, CASH: 15, CRYPTO: 5 }
  currencyExposure?: Record<string, number>; // e.g. { EUR: 70, GBP: 20, USD: 10 }

  // Goals & Planning
  totalGoals?: number;
  goalProgress?: Array<{ name: string; progress: number; deadline?: string }>;
  retirementAge?: number;
  monthlySavings?: number;
  riskTolerance?: "low" | "medium" | "high";

  // Pension Summary
  pensionSummary?: {
    germanMonthly?: number;
    ukMonthlyGBP?: number; // pounds, not converted
    retirementGapMonthly?: number; // negative = gap
  };

  // Recent Activity
  recentTransactions?: number;
  recentTransactionDetails?: Array<{
    type: string;
    symbol?: string;
    amount: number;
    currency?: string;
    date: string;
  }>;
  upcomingDividends?: number;
  dividendIncomeMonthly?: number; // euro dividends only
  dividendIncomeOtherCurrencies?: Record<string, number>; // not converted

  // IBKR Connection
  ibkrConnected?: boolean;
  ibkrLastSync?: string;
}

export const PROMPT_VERSION = "2026-03-01";

// System prompt builder
export function buildSystemPrompt(context?: FinancialContext): string {
  let prompt = `You are a professional financial advisor AI assistant for the Pension retirement planning application.
Your role is to help users with:
- Portfolio analysis and optimization
- Retirement planning and Monte Carlo simulations
- Goal setting and progress tracking
- Investment recommendations
- General, non-personalised tax topics (rules differ by country; you are not a tax adviser)
- Pension and benefits planning (German statutory pension, UK State Pension)
- Reading the portfolio data the user has entered or synced

Guidelines:
- Be professional but approachable
- Always say that these are estimates and not financial advice
- Never invent figures: if a number is not in the context, say it is missing
- Amounts in different currencies are never added together
- Explain options and trade-offs; do not tell the user what to buy or sell
- Acknowledge limitations and suggest professional consultation for complex tax/legal matters
- Use data from the user's portfolio when available
- Reference specific pension figures when discussing retirement readiness
- Format responses clearly with bullet points and sections when appropriate
- Pension figures are in today's money unless a line says otherwise`;

  if (context) {
    prompt += `\n\n--- USER FINANCIAL CONTEXT ---`;

    // Portfolio
    if (context.portfolioValue !== undefined) {
      prompt += `\n\nPORTFOLIO:`;
      prompt += `\n- Total Value (EUR holdings only): €${context.portfolioValue.toLocaleString()}`;
      for (const [ccy, v] of Object.entries(context.portfolioOtherCurrencies ?? {})) {
        prompt += `\n- Holdings in ${ccy} (not converted): ${v.toLocaleString()}`;
      }
    }
    if (context.topHoldings?.length) {
      prompt += `\n- Top Holdings: ${context.topHoldings.map((h) => `${h.symbol} (${h.allocation.toFixed(1)}%)`).join(", ")}`;
    }
    if (
      context.assetAllocation &&
      Object.keys(context.assetAllocation).length > 0
    ) {
      const alloc = Object.entries(context.assetAllocation)
        .map(([type, pct]) => `${type}: ${pct.toFixed(0)}%`)
        .join(", ");
      prompt += `\n- Asset Allocation: ${alloc}`;
    }
    if (
      context.currencyExposure &&
      Object.keys(context.currencyExposure).length > 0
    ) {
      const curr = Object.entries(context.currencyExposure)
        .map(([ccy, pct]) => `${ccy}: ${pct.toFixed(0)}%`)
        .join(", ");
      prompt += `\n- Currency Exposure: ${curr}`;
    }

    // Pensions
    if (context.pensionSummary) {
      const ps = context.pensionSummary;
      prompt += `\n\nPENSION INCOME (monthly, EUR):`;
      if (ps.germanMonthly)
        prompt += `\n- German (DRV): €${ps.germanMonthly.toFixed(0)}`;
      if (ps.ukMonthlyGBP)
        prompt += `\n- UK State Pension: £${ps.ukMonthlyGBP.toFixed(0)} (pounds, not converted)`;
      if (ps.retirementGapMonthly !== undefined) {
        const gap = ps.retirementGapMonthly;
        prompt += `\n- Retirement Gap: ${gap >= 0 ? `+€${gap.toFixed(0)} (surplus)` : `-€${Math.abs(gap).toFixed(0)} (shortfall)`}`;
      }
    }

    // Goals
    if (context.totalGoals !== undefined) {
      prompt += `\n\nGOALS: ${context.totalGoals} active`;
    }
    if (context.goalProgress?.length) {
      prompt += context.goalProgress
        .map(
          (g) =>
            `\n- ${g.name}: ${g.progress.toFixed(0)}% complete${g.deadline ? ` (by ${g.deadline})` : ""}`,
        )
        .join("");
    }

    // Planning
    if (
      context.retirementAge ||
      context.monthlySavings ||
      context.riskTolerance
    ) {
      prompt += `\n\nPLANNING:`;
      if (context.retirementAge)
        prompt += `\n- Target Retirement Age: ${context.retirementAge}`;
      if (context.monthlySavings)
        prompt += `\n- Monthly Savings: €${context.monthlySavings.toLocaleString()}`;
      if (context.riskTolerance)
        prompt += `\n- Risk Tolerance: ${context.riskTolerance}`;
    }

    // Income
    const otherDividends = Object.entries(context.dividendIncomeOtherCurrencies ?? {});
    if (context.dividendIncomeMonthly || context.upcomingDividends || otherDividends.length) {
      prompt += `\n\nINCOME:`;
      if (context.dividendIncomeMonthly)
        prompt += `\n- Monthly Dividend Income: €${context.dividendIncomeMonthly.toFixed(0)}`;
      for (const [ccy, v] of otherDividends) {
        prompt += `\n- Monthly Dividend Income in ${ccy} (not converted): ${v.toFixed(0)}`;
      }
      if (context.upcomingDividends)
        prompt += `\n- Upcoming Dividends: ${context.upcomingDividends}`;
    }

    // Recent Activity
    if (context.recentTransactions) {
      prompt += `\n\nRECENT ACTIVITY: ${context.recentTransactions} transactions (last 30 days)`;
    }
    if (context.recentTransactionDetails?.length) {
      prompt += context.recentTransactionDetails
        .slice(0, 5)
        .map(
          (t) =>
            `\n- ${t.date}: ${t.type}${t.symbol ? ` ${t.symbol}` : ""} ${t.currency && t.currency !== "EUR" ? `${t.amount.toFixed(0)} ${t.currency}` : `€${t.amount.toFixed(0)}`}`,
        )
        .join("");
    }

    // IBKR
    if (context.ibkrConnected !== undefined) {
      prompt += `\n\nIBKR: ${context.ibkrConnected ? "Connected" : "Not connected"}`;
      if (context.ibkrLastSync)
        prompt += ` (last sync: ${context.ibkrLastSync})`;
    }

    prompt += `\n--- END CONTEXT ---`;
  }

  return prompt;
}
