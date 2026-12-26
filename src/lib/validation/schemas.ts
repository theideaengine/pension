// =============================================================================
// PENSION - Validation Schemas (Zod)
// =============================================================================

import { z } from "zod";
import { DEFAULT_DISPLAY_CURRENCY, DISPLAY_CURRENCIES } from "../display-currency";

// =============================================================================
// Common Validators
// =============================================================================

/** UUID v4 validator */
export const uuidSchema = z.string().uuid("Invalid ID format");

/** Email validator */
export const emailSchema = z.string().email("Invalid email address");

/** Strong password validator */
export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/[0-9]/, "Password must contain at least one number");

/** Money/currency amount validator */
export const moneySchema = z.number().nonnegative("Amount cannot be negative");

/** Positive money amount */
export const positiveMoneySchema = z
  .number()
  .positive("Amount must be greater than 0");

/** Percentage validator (0-100) */
export const percentageSchema = z
  .number()
  .min(0, "Percentage cannot be less than 0")
  .max(100, "Percentage cannot be greater than 100");

/** Decimal percentage (0-1) */
export const decimalPercentageSchema = z
  .number()
  .min(0, "Rate cannot be less than 0")
  .max(1, "Rate cannot be greater than 1 (100%)");

/** Age validator */
export const ageSchema = z
  .number()
  .int("Age must be a whole number")
  .min(0, "Age cannot be negative")
  .max(150, "Age cannot exceed 150");

/** Year validator */
export const yearSchema = z
  .number()
  .int("Year must be a whole number")
  .min(1900, "Year must be after 1900")
  .max(2100, "Year must be before 2100");

/** Currency code validator (ISO 4217) */
export const currencyCodeSchema = z
  .string()
  .length(3, "Currency code must be 3 characters")
  .toUpperCase();

/** Date string validator (ISO format) */
export const dateStringSchema = z
  .string()
  .datetime({ offset: true })
  .or(
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format"),
  );

// =============================================================================
// Auth Schemas
// =============================================================================

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required"),
});

/** First start: the owner picks a login. 12 characters minimum, no other rules. */
export const setupSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("demo") }),
  z.object({
    mode: z.literal("own"),
    email: emailSchema,
    password: z.string().min(12, "Password must be at least 12 characters").max(200),
    currency: z.enum(DISPLAY_CURRENCIES).default(DEFAULT_DISPLAY_CURRENCY),
  }),
]);

// =============================================================================
// Portfolio Schemas
// =============================================================================

export const assetTypeEnum = z.enum([
  "STOCK",
  "ETF",
  "BOND",
  "MUTUAL_FUND",
  "REIT",
  "CRYPTO",
  "COMMODITY",
  "CASH",
  "OTHER",
]);

export const accountTypeEnum = z.enum([
  "BROKERAGE",
  "RETIREMENT",
  "SAVINGS",
  "CHECKING",
  "CRYPTO",
  "OTHER",
]);

export const createAccountSchema = z.object({
  name: z.string().min(1, "Account name is required").max(100),
  type: accountTypeEnum,
  provider: z.string().max(100).optional(),
  currency: currencyCodeSchema.default("EUR"),
  balance: moneySchema.optional(),
});

export const createHoldingSchema = z.object({
  accountId: uuidSchema,
  symbol: z.string().min(1, "Symbol is required").max(20),
  name: z.string().min(1, "Name is required").max(200),
  isin: z.string().max(12).optional(),
  assetType: assetTypeEnum.default("STOCK"),
  quantity: z.number().positive("Quantity must be positive"),
  avgCostBasis: moneySchema,
  currency: currencyCodeSchema.default("EUR"),
  sector: z.string().max(100).optional(),
  region: z.string().max(100).optional(),
});

export const updateHoldingSchema = createHoldingSchema
  .partial()
  .omit({ accountId: true });

// =============================================================================
// Financial Planning Schemas
// =============================================================================

export const goalPriorityEnum = z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);

export const createGoalSchema = z.object({
  name: z.string().min(1, "Goal name is required").max(200),
  description: z.string().max(1000).optional(),
  targetAmount: positiveMoneySchema,
  currentAmount: moneySchema.default(0),
  targetDate: dateStringSchema.optional(),
  priority: goalPriorityEnum.default("MEDIUM"),
  category: z.string().max(50).optional(),
});

export const budgetCategoryTypeEnum = z.enum(["INCOME", "EXPENSE", "SAVINGS", "INVESTMENT"]);
export const budgetFrequencyEnum = z.enum([
  "DAILY",
  "WEEKLY",
  "BIWEEKLY",
  "MONTHLY",
  "QUARTERLY",
  "YEARLY",
]);

export const createBudgetCategorySchema = z.object({
  name: z.string().min(1, "Category name is required").max(100),
  type: budgetCategoryTypeEnum,
  icon: z.string().max(50).optional(),
  color: z.string().max(7).optional(),
  monthlyLimit: moneySchema.optional(),
  yearlyLimit: moneySchema.optional(),
});

export const createBudgetItemSchema = z.object({
  categoryId: uuidSchema,
  name: z.string().min(1, "Item name is required").max(200),
  plannedAmount: positiveMoneySchema,
  frequency: budgetFrequencyEnum.default("MONTHLY"),
  startDate: dateStringSchema.optional(),
  endDate: dateStringSchema.optional(),
});

// =============================================================================
// Retirement Schemas
// =============================================================================

export const monteCarloSchema = z
  .object({
    currentAge: ageSchema,
    retirementAge: ageSchema,
    lifeExpectancy: ageSchema.optional().default(90),
    currentSavings: moneySchema,
    monthlyContribution: moneySchema,
    expectedReturn: decimalPercentageSchema.optional().default(0.07),
    inflationRate: decimalPercentageSchema.optional().default(0.02),
    withdrawalRate: decimalPercentageSchema.optional().default(0.04),
    volatility: decimalPercentageSchema.optional().default(0.15),
    simulations: z.number().int().min(100).max(10000).optional().default(1000),
  })
  .refine((data) => data.retirementAge > data.currentAge, {
    message: "Retirement age must be greater than current age",
    path: ["retirementAge"],
  });

export const pensionTypeEnum = z.enum([
  "STATE_PENSION",
  "OCCUPATIONAL",
  "PRIVATE",
  "RIESTER",
  "RUERUP",
  "SIPP",
  "ISA_PENSION",
  "DEFINED_BENEFIT",
  "DEFINED_CONTRIBUTION",
  "ANNUITY",
  "OTHER",
]);

export const createPensionSchema = z.object({
  name: z.string().min(1, "Pension name is required").max(200),
  type: pensionTypeEnum,
  provider: z.string().max(200).optional(),
  estimatedMonthlyBenefit: moneySchema,
  startAge: ageSchema,
  currency: currencyCodeSchema.default("EUR"),
  isInflationAdjusted: z.boolean().default(false),
  survivorBenefit: percentageSchema.optional(),
});

export const createScenarioSchema = z.object({
  name: z.string().min(1, "Scenario name is required").max(200),
  description: z.string().max(1000).optional(),
  retirementAge: ageSchema,
  monthlyExpenses: positiveMoneySchema,
  socialSecurityStart: ageSchema.optional(),
  pensionIncome: moneySchema.optional(),
  partTimeIncome: moneySchema.optional(),
  partTimeUntilAge: ageSchema.optional(),
});

// =============================================================================
// AI Schemas
// =============================================================================

export const aiMessageRoleEnum = z.enum(["user", "assistant", "system"]);

export const createConversationSchema = z.object({
  title: z.string().max(200).optional(),
});

export const sendMessageSchema = z.object({
  content: z
    .string()
    .min(1, "Message cannot be empty")
    .max(100000, "Message too long"),
  role: aiMessageRoleEnum.default("user"),
});

export const aiProviderNameEnum = z.enum(["ollama", "claude", "openai"]);

/** One body schema for both chat routes (plain and streaming). */
export const chatRequestSchema = z.object({
  message: z.string().trim().min(1, "Message cannot be empty").max(4000, "Message too long (4000 characters at most)"),
  conversationId: uuidSchema.optional(),
  preferredProvider: aiProviderNameEnum.optional(),
  includeContext: z.boolean().default(true),
});

// =============================================================================
// Settings Schemas
// =============================================================================

export const dashboardThemeEnum = z.enum(["dark", "light", "system"]);

export const dashboardSettingsSchema = z.object({
  theme: dashboardThemeEnum.optional(),
  widgets: z.array(z.string()).optional(),
  defaultChartType: z.string().optional(),
  showTips: z.boolean().optional(),
  refreshInterval: z.number().int().min(0).max(3600).optional(),
});

export const aiProviderEnum = z.enum(["OLLAMA", "CLAUDE", "OPENAI"]);
export const aiStyleEnum = z.enum(["CASUAL", "PROFESSIONAL", "EDUCATIONAL"]);
export const riskToleranceEnum = z.enum([
  "CONSERVATIVE",
  "MODERATE",
  "AGGRESSIVE",
]);

export const advisorSettingsSchema = z.object({
  provider: aiProviderEnum.optional(),
  style: aiStyleEnum.optional(),
  riskTolerance: riskToleranceEnum.optional(),
  insightFrequency: z.enum(["DAILY", "WEEKLY", "MONTHLY", "NEVER"]).optional(),
  enableAutoInsights: z.boolean().optional(),
});

// =============================================================================
// Banking Schemas
// =============================================================================

export const currencyConvertSchema = z.object({
  from: currencyCodeSchema,
  to: currencyCodeSchema,
  amount: positiveMoneySchema,
});

export const currencyPreferencesSchema = z.object({
  baseCurrency: currencyCodeSchema,
  displayCurrencies: z.array(currencyCodeSchema).optional(),
  showConversions: z.boolean().optional(),
});

// =============================================================================
// Advanced Features Schemas
// =============================================================================

export const healthcareTypeEnum = z.enum([
  "EXPENSE",
  "INSURANCE",
  "PREMIUM",
  "OTHER",
]);

export const createHealthcareSchema = z.object({
  type: healthcareTypeEnum,
  description: z.string().min(1, "Description is required").max(500),
  amount: positiveMoneySchema,
  date: dateStringSchema,
  provider: z.string().max(200).optional(),
  isRecurring: z.boolean().default(false),
  frequency: budgetFrequencyEnum.optional(),
});

export const estateAssetTypeEnum = z.enum([
  "REAL_ESTATE",
  "VEHICLE",
  "INVESTMENT",
  "INSURANCE",
  "PERSONAL_PROPERTY",
  "BUSINESS",
  "OTHER",
]);

export const createEstateAssetSchema = z.object({
  name: z.string().min(1, "Asset name is required").max(200),
  type: estateAssetTypeEnum,
  estimatedValue: positiveMoneySchema,
  description: z.string().max(1000).optional(),
  location: z.string().max(500).optional(),
});

export const beneficiaryRelationshipEnum = z.enum([
  "SPOUSE",
  "CHILD",
  "PARENT",
  "SIBLING",
  "OTHER_RELATIVE",
  "FRIEND",
  "CHARITY",
  "OTHER",
]);

export const createBeneficiarySchema = z.object({
  name: z.string().min(1, "Beneficiary name is required").max(200),
  relationship: beneficiaryRelationshipEnum,
  percentage: percentageSchema,
  email: emailSchema.optional(),
  phone: z.string().max(20).optional(),
  notes: z.string().max(1000).optional(),
});

export const propertyTypeEnum = z.enum([
  "HOUSE",
  "APARTMENT",
  "CONDO",
  "TOWNHOUSE",
  "DUPLEX",
  "MULTI_FAMILY",
  "COMMERCIAL",
  "LAND",
  "OTHER",
]);

export const createPropertySchema = z.object({
  name: z.string().min(1, "Property name is required").max(200),
  type: propertyTypeEnum,
  address: z.string().max(500).optional(),
  purchasePrice: positiveMoneySchema,
  currentValue: positiveMoneySchema,
  purchaseDate: dateStringSchema.optional(),
  currency: currencyCodeSchema.default("EUR"),
});

export const createMortgageSchema = z.object({
  lender: z.string().min(1, "Lender is required").max(200),
  principal: positiveMoneySchema,
  currentBalance: moneySchema.optional(),
  interestRate: decimalPercentageSchema,
  term: z.number().int().positive("Term must be positive"),
  startDate: dateStringSchema.optional(),
  monthlyPayment: positiveMoneySchema.optional(),
});

// =============================================================================
// Budget Item Schemas
// =============================================================================

export const createBudgetItemFullSchema = z.object({
  categoryId: uuidSchema,
  name: z.string().min(1, "Item name is required").max(200),
  description: z.string().max(1000).optional(),
  amount: z.number({ error: "Amount is required" }),
  currency: currencyCodeSchema.default("EUR"),
  isRecurring: z.boolean().default(false),
  frequency: budgetFrequencyEnum.optional(),
  month: z
    .number()
    .int()
    .min(1, "Month must be 1-12")
    .max(12, "Month must be 1-12"),
  year: yearSchema,
  isActual: z.boolean().default(false),
});

// =============================================================================
// Cash Flow Schemas
// =============================================================================

export const cashFlowTypeEnum = z.enum(["INCOME", "EXPENSE", "TRANSFER"]);
export const cashFlowCertaintyEnum = z.enum([
  "CONFIRMED",
  "EXPECTED",
  "ESTIMATED",
  "POTENTIAL",
]);

export const createCashFlowItemSchema = z.object({
  name: z.string().min(1, "Name is required").max(200),
  description: z.string().max(1000).optional(),
  type: cashFlowTypeEnum,
  amount: z.number({ error: "Amount is required" }),
  currency: currencyCodeSchema.default("EUR"),
  date: dateStringSchema,
  isRecurring: z.boolean().default(false),
  frequency: budgetFrequencyEnum.optional(),
  category: z.string().max(100).optional(),
  source: z.string().max(200).optional(),
  destination: z.string().max(200).optional(),
  certainty: cashFlowCertaintyEnum.default("CONFIRMED"),
});

// =============================================================================
// Retirement Destination Schemas
// =============================================================================

export const createRetirementDestinationSchema = z.object({
  country: z.string().min(1, "Country is required").max(100),
  city: z.string().max(100).optional(),
  region: z.string().max(100).optional(),
  costOfLivingIndex: z.number().nonnegative().default(100),
  housingCost: z.number({ error: "Housing cost is required" }).nonnegative(),
  healthcareCost: z
    .number({ error: "Healthcare cost is required" })
    .nonnegative(),
  foodCost: z.number({ error: "Food cost is required" }).nonnegative(),
  transportCost: z
    .number({ error: "Transport cost is required" })
    .nonnegative(),
  utilitiesCost: z
    .number({ error: "Utilities cost is required" })
    .nonnegative(),
  otherCosts: z.number().nonnegative().default(0),
  climateScore: z.number().min(0).max(100).optional(),
  healthcareScore: z.number().min(0).max(100).optional(),
  safetyScore: z.number().min(0).max(100).optional(),
  infrastructureScore: z.number().min(0).max(100).optional(),
  taxRate: z.number().min(0).max(100).optional(),
  taxNotes: z.string().max(1000).optional(),
  visaRequired: z.boolean().default(false),
  visaNotes: z.string().max(1000).optional(),
  localCurrency: currencyCodeSchema,
  exchangeRate: z.number().positive().optional(),
  isShortlisted: z.boolean().default(false),
  notes: z.string().max(2000).optional(),
  ranking: z.number().int().positive().optional(),
});

// =============================================================================
// Goal Milestone Schemas
// =============================================================================

export const createGoalMilestoneSchema = z.object({
  name: z.string().min(1, "Milestone name is required").max(200),
  targetAmount: positiveMoneySchema,
  targetDate: dateStringSchema,
});

// =============================================================================
// Monte Carlo Request Schemas
// =============================================================================

export const runMonteCarloSchema = z.object({
  scenarioId: uuidSchema,
  numSimulations: z
    .number()
    .int()
    .min(100, "Minimum 100 simulations")
    .max(10000, "Maximum 10,000 simulations")
    .default(10000),
  /** Same seed and inputs give the same result. */
  seed: z.number().int().min(0).max(2147483647).default(1),
  /** Yearly fees in percent of the portfolio. */
  feeRate: z.number().min(0).max(5).default(0),
});

// =============================================================================
// Subscription Schemas
// =============================================================================

// =============================================================================
// Export all schemas
// =============================================================================

export default {
  // Common
  uuidSchema,
  emailSchema,
  passwordSchema,
  moneySchema,
  positiveMoneySchema,
  percentageSchema,
  decimalPercentageSchema,
  ageSchema,
  yearSchema,
  currencyCodeSchema,
  dateStringSchema,
  // Auth
  loginSchema,
  setupSchema,
  // Portfolio
  createAccountSchema,
  createHoldingSchema,
  updateHoldingSchema,
  // Financial Planning
  createGoalSchema,
  createBudgetCategorySchema,
  createBudgetItemSchema,
  // Retirement
  monteCarloSchema,
  createPensionSchema,
  createScenarioSchema,
  // AI
  createConversationSchema,
  sendMessageSchema,
  chatRequestSchema,
  // Settings
  dashboardSettingsSchema,
  advisorSettingsSchema,
  // Banking
  currencyConvertSchema,
  currencyPreferencesSchema,
  // Advanced
  createHealthcareSchema,
  createEstateAssetSchema,
  createBeneficiarySchema,
  createPropertySchema,
  createMortgageSchema,
  // Budget Items
  createBudgetItemFullSchema,
  // Cash Flow
  cashFlowTypeEnum,
  cashFlowCertaintyEnum,
  createCashFlowItemSchema,
  // Retirement Destinations
  createRetirementDestinationSchema,
  // Goal Milestones
  createGoalMilestoneSchema,
  // Monte Carlo
  runMonteCarloSchema,
};
