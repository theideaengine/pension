-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'DEMO');

-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('BROKERAGE', 'ISA', 'PENSION', 'BANK', 'CRYPTO', 'OTHER');

-- CreateEnum
CREATE TYPE "AssetType" AS ENUM ('STOCK', 'ETF', 'BOND', 'MUTUAL_FUND', 'REIT', 'CRYPTO', 'COMMODITY', 'CASH', 'OTHER');

-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('BUY', 'SELL', 'DIVIDEND', 'INTEREST', 'DEPOSIT', 'WITHDRAWAL', 'TRANSFER_IN', 'TRANSFER_OUT', 'FEE', 'TAX', 'SPLIT', 'MERGER', 'SPINOFF', 'OTHER');

-- CreateEnum
CREATE TYPE "DividendType" AS ENUM ('REGULAR', 'SPECIAL', 'QUALIFIED', 'RETURN_OF_CAPITAL', 'LIQUIDATING');

-- CreateEnum
CREATE TYPE "DividendStatus" AS ENUM ('PENDING', 'PAID', 'REINVESTED');

-- CreateEnum
CREATE TYPE "GoalType" AS ENUM ('RETIREMENT', 'EMERGENCY_FUND', 'HOME_PURCHASE', 'EDUCATION', 'VACATION', 'CAR', 'WEDDING', 'DEBT_PAYOFF', 'INVESTMENT', 'CUSTOM');

-- CreateEnum
CREATE TYPE "GoalPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "GoalStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BudgetCategoryType" AS ENUM ('INCOME', 'EXPENSE', 'SAVINGS', 'INVESTMENT');

-- CreateEnum
CREATE TYPE "RecurrenceFrequency" AS ENUM ('DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY');

-- CreateEnum
CREATE TYPE "CashFlowType" AS ENUM ('INCOME', 'EXPENSE', 'TRANSFER');

-- CreateEnum
CREATE TYPE "CashFlowCertainty" AS ENUM ('CONFIRMED', 'EXPECTED', 'ESTIMATED', 'POTENTIAL');

-- CreateEnum
CREATE TYPE "PensionType" AS ENUM ('STATE_PENSION', 'OCCUPATIONAL', 'PRIVATE', 'RIESTER', 'RUERUP', 'SIPP', 'ISA_PENSION', 'DEFINED_BENEFIT', 'DEFINED_CONTRIBUTION', 'ANNUITY', 'OTHER');

-- CreateEnum
CREATE TYPE "ContributionSource" AS ENUM ('MANUAL', 'DRV_STATEMENT', 'PAYSLIP', 'TAX_RETURN', 'ESTIMATE');

-- CreateEnum
CREATE TYPE "GapStatus" AS ENUM ('NOT_CALCULATED', 'ON_TRACK', 'AT_RISK', 'CRITICAL');

-- CreateEnum
CREATE TYPE "PensionStatus" AS ENUM ('ACTIVE', 'PAID_UP', 'IN_PAYMENT', 'TRANSFERRED', 'CLOSED');

-- CreateEnum
CREATE TYPE "AIMessageRole" AS ENUM ('USER', 'ASSISTANT', 'SYSTEM');

-- CreateEnum
CREATE TYPE "AIInsightType" AS ENUM ('PORTFOLIO_OPTIMIZATION', 'RISK_ALERT', 'GOAL_PROGRESS', 'TAX_OPPORTUNITY', 'REBALANCING', 'DIVIDEND_FORECAST', 'RETIREMENT_ADJUSTMENT', 'MARKET_UPDATE', 'EXPENSE_ANOMALY', 'SAVINGS_OPPORTUNITY', 'GENERAL');

-- CreateEnum
CREATE TYPE "AIInsightPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "HealthcareCategory" AS ENUM ('INSURANCE_PREMIUM', 'DOCTOR_VISIT', 'SPECIALIST', 'HOSPITAL', 'SURGERY', 'DENTAL', 'VISION', 'MENTAL_HEALTH', 'PRESCRIPTION', 'MEDICAL_EQUIPMENT', 'THERAPY', 'PREVENTIVE', 'EMERGENCY', 'LONG_TERM_CARE', 'OTHER');

-- CreateEnum
CREATE TYPE "EstateDocumentType" AS ENUM ('WILL', 'LIVING_WILL', 'POWER_OF_ATTORNEY', 'HEALTHCARE_PROXY', 'TRUST', 'BENEFICIARY_DESIGNATION', 'LETTER_OF_INSTRUCTION', 'GUARDIAN_DESIGNATION', 'OTHER');

-- CreateEnum
CREATE TYPE "EstateDocumentStatus" AS ENUM ('DRAFT', 'REVIEW', 'ACTIVE', 'SUPERSEDED', 'REVOKED');

-- CreateEnum
CREATE TYPE "PropertyType" AS ENUM ('HOUSE', 'APARTMENT', 'CONDO', 'TOWNHOUSE', 'DUPLEX', 'MULTI_FAMILY', 'COMMERCIAL', 'LAND', 'OTHER');

-- CreateEnum
CREATE TYPE "PropertyStatus" AS ENUM ('OWNED', 'SOLD', 'IN_ESCROW', 'LISTED');

-- CreateEnum
CREATE TYPE "MortgageType" AS ENUM ('FIXED', 'VARIABLE', 'INTEREST_ONLY', 'BALLOON', 'FHA', 'VA', 'JUMBO', 'OTHER');

-- CreateEnum
CREATE TYPE "MortgageStatus" AS ENUM ('ACTIVE', 'PAID_OFF', 'REFINANCED', 'FORECLOSED', 'SOLD');

-- CreateEnum
CREATE TYPE "AdvisorStyle" AS ENUM ('CONSERVATIVE', 'BALANCED', 'AGGRESSIVE', 'EDUCATIONAL');

-- CreateEnum
CREATE TYPE "DetailLevel" AS ENUM ('BRIEF', 'MEDIUM', 'COMPREHENSIVE');

-- CreateEnum
CREATE TYPE "RiskTolerance" AS ENUM ('VERY_LOW', 'LOW', 'MODERATE', 'HIGH', 'VERY_HIGH');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "name" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "last_login_at" TIMESTAMP(3),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "user_agent" TEXT,
    "ip_address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_accounts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "AccountType" NOT NULL,
    "provider" TEXT,
    "account_number" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_sync_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "financial_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "portfolio_holdings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isin" TEXT,
    "asset_type" "AssetType" NOT NULL DEFAULT 'STOCK',
    "quantity" DECIMAL(18,8) NOT NULL,
    "avg_cost_basis" DECIMAL(18,4) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "current_price" DECIMAL(18,4),
    "current_value" DECIMAL(18,2),
    "unrealized_pnl" DECIMAL(18,2),
    "unrealized_pnl_percent" DECIMAL(8,4),
    "sector" TEXT,
    "region" TEXT,
    "first_purchase_date" TIMESTAMP(3),
    "last_updated" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "portfolio_holdings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transactions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "holding_id" TEXT,
    "type" "TransactionType" NOT NULL,
    "symbol" TEXT,
    "name" TEXT,
    "quantity" DECIMAL(18,8),
    "price" DECIMAL(18,4),
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "fees" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "taxes" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "exchange_rate" DECIMAL(12,6),
    "transaction_date" TIMESTAMP(3) NOT NULL,
    "settled_date" TIMESTAMP(3),
    "reference" TEXT,
    "notes" TEXT,
    "import_source" TEXT,
    "external_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dividends" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "holding_id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "ex_date" TIMESTAMP(3) NOT NULL,
    "pay_date" TIMESTAMP(3),
    "record_date" TIMESTAMP(3),
    "amount_per_share" DECIMAL(18,6) NOT NULL,
    "total_amount" DECIMAL(18,2) NOT NULL,
    "shares" DECIMAL(18,8) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "withholding_tax" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "withholding_tax_rate" DECIMAL(5,4),
    "net_amount" DECIMAL(18,2) NOT NULL,
    "dividend_type" "DividendType" NOT NULL DEFAULT 'REGULAR',
    "status" "DividendStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dividends_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_goals" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "type" "GoalType" NOT NULL,
    "priority" "GoalPriority" NOT NULL DEFAULT 'MEDIUM',
    "target_amount" DECIMAL(18,2) NOT NULL,
    "current_amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "start_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "target_date" TIMESTAMP(3) NOT NULL,
    "progress_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "monthly_contribution" DECIMAL(18,2),
    "projected_completion" TIMESTAMP(3),
    "status" "GoalStatus" NOT NULL DEFAULT 'ACTIVE',
    "completed_at" TIMESTAMP(3),
    "linked_account_id" TEXT,
    "color" TEXT,
    "icon" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "financial_goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goal_milestones" (
    "id" TEXT NOT NULL,
    "goal_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "target_amount" DECIMAL(18,2) NOT NULL,
    "target_date" TIMESTAMP(3) NOT NULL,
    "is_completed" BOOLEAN NOT NULL DEFAULT false,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "goal_milestones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budget_categories" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "BudgetCategoryType" NOT NULL,
    "color" TEXT,
    "icon" TEXT,
    "monthly_limit" DECIMAL(18,2),
    "yearly_limit" DECIMAL(18,2),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "budget_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budget_items" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "is_recurring" BOOLEAN NOT NULL DEFAULT false,
    "frequency" "RecurrenceFrequency",
    "next_occurrence" TIMESTAMP(3),
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "is_actual" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "budget_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_flow_items" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "type" "CashFlowType" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "date" TIMESTAMP(3) NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "is_recurring" BOOLEAN NOT NULL DEFAULT false,
    "frequency" "RecurrenceFrequency",
    "category" TEXT,
    "source" TEXT,
    "destination" TEXT,
    "certainty" "CashFlowCertainty" NOT NULL DEFAULT 'CONFIRMED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cash_flow_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scenarios" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_baseline" BOOLEAN NOT NULL DEFAULT false,
    "retirement_age" INTEGER NOT NULL,
    "life_expectancy" INTEGER NOT NULL DEFAULT 90,
    "current_age" INTEGER NOT NULL,
    "annual_expenses" DECIMAL(18,2) NOT NULL,
    "inflation_rate" DECIMAL(5,2) NOT NULL DEFAULT 2.5,
    "expected_return" DECIMAL(5,2) NOT NULL DEFAULT 7.0,
    "return_volatility" DECIMAL(5,2) NOT NULL DEFAULT 15.0,
    "income_sources" JSONB,
    "current_portfolio" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "monthly_contribution" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "state_pension_age" INTEGER,
    "state_pension_amount" DECIMAL(18,2),
    "success_rate" DECIMAL(5,2),
    "median_ending_value" DECIMAL(18,2),
    "last_simulated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scenarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "monte_carlo_simulations" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "scenario_id" TEXT NOT NULL,
    "num_simulations" INTEGER NOT NULL DEFAULT 10000,
    "seed" INTEGER NOT NULL DEFAULT 1,
    "years_to_project" INTEGER NOT NULL,
    "success_rate" DECIMAL(5,2) NOT NULL,
    "failure_rate" DECIMAL(5,2) NOT NULL,
    "percentile_5" DECIMAL(18,2) NOT NULL,
    "percentile_10" DECIMAL(18,2) NOT NULL,
    "percentile_25" DECIMAL(18,2) NOT NULL,
    "percentile_50" DECIMAL(18,2) NOT NULL,
    "percentile_75" DECIMAL(18,2) NOT NULL,
    "percentile_90" DECIMAL(18,2) NOT NULL,
    "percentile_95" DECIMAL(18,2) NOT NULL,
    "mean_ending_value" DECIMAL(18,2) NOT NULL,
    "standard_deviation" DECIMAL(18,2) NOT NULL,
    "safe_withdrawal_rate" DECIMAL(5,2),
    "yearly_projections" JSONB,
    "execution_time_ms" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "monte_carlo_simulations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pension_tracking" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "PensionType" NOT NULL,
    "provider" TEXT,
    "policy_number" TEXT,
    "country" TEXT NOT NULL DEFAULT 'DE',
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "current_value" DECIMAL(18,2) NOT NULL,
    "total_contributions" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "employer_contributions" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "monthly_contribution" DECIMAL(18,2),
    "projected_value" DECIMAL(18,2),
    "projected_monthly_payout" DECIMAL(18,2),
    "start_date" TIMESTAMP(3) NOT NULL,
    "vesting_date" TIMESTAMP(3),
    "retirement_age" INTEGER,
    "payout_start_age" INTEGER,
    "status" "PensionStatus" NOT NULL DEFAULT 'ACTIVE',
    "is_vested" BOOLEAN NOT NULL DEFAULT false,
    "allocation" JSONB,
    "last_sync_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pension_tracking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "german_pensions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'DRV Pension',
    "birth_date" TIMESTAMP(3) NOT NULL,
    "current_entgeltpunkte" DECIMAL(10,4),
    "statement_date" TIMESTAMP(3),
    "statement_monthly_pension" DECIMAL(18,2),
    "planned_retirement_age" DECIMAL(4,1),
    "life_expectancy" INTEGER NOT NULL DEFAULT 85,
    "has_long_insured_period" BOOLEAN NOT NULL DEFAULT false,
    "has_very_long_insured_period" BOOLEAN NOT NULL DEFAULT false,
    "future_annual_income" DECIMAL(18,2),
    "calculated_entgeltpunkte" DECIMAL(10,4),
    "calculated_monthly_pension" DECIMAL(18,2),
    "calculated_annual_pension" DECIMAL(18,2),
    "calculated_lifetime_pension" DECIMAL(18,2),
    "zugangsfaktor" DECIMAL(6,4),
    "regelaltersgrenze" DECIMAL(4,1),
    "estimated_net_monthly" DECIMAL(18,2),
    "last_calculated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "german_pensions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "german_pension_contributions" (
    "id" TEXT NOT NULL,
    "german_pension_id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "gross_income" DECIMAL(18,2) NOT NULL,
    "durchschnittsentgelt" DECIMAL(18,2) NOT NULL,
    "entgeltpunkte" DECIMAL(10,4) NOT NULL,
    "capped_at_ceiling" BOOLEAN NOT NULL DEFAULT false,
    "source" "ContributionSource" NOT NULL DEFAULT 'MANUAL',
    "imported_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "german_pension_contributions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pension_gap_analyses" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Gap Analysis',
    "german_pension_id" TEXT,
    "current_age" INTEGER NOT NULL,
    "retirement_age" INTEGER NOT NULL,
    "life_expectancy" INTEGER NOT NULL DEFAULT 85,
    "desired_monthly_income" DECIMAL(18,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "expected_monthly_pension" DECIMAL(18,2) NOT NULL,
    "german_pension_amount" DECIMAL(18,2),
    "private_pension_amount" DECIMAL(18,2),
    "other_income_amount" DECIMAL(18,2),
    "inflation_rate" DECIMAL(5,2) NOT NULL DEFAULT 2.0,
    "expected_return_rate" DECIMAL(5,2) NOT NULL DEFAULT 5.0,
    "existing_assets" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "monthly_contribution" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "monthly_gap" DECIMAL(18,2),
    "annual_gap" DECIMAL(18,2),
    "total_lifetime_gap" DECIMAL(18,2),
    "inflation_adjusted_gap" DECIMAL(18,2),
    "required_savings" DECIMAL(18,2),
    "required_monthly_contribution" DECIMAL(18,2),
    "year_by_year_projection" JSONB,
    "gap_status" "GapStatus" NOT NULL DEFAULT 'NOT_CALCULATED',
    "last_calculated_at" TIMESTAMP(3),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pension_gap_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retirement_destinations" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "city" TEXT,
    "region" TEXT,
    "cost_of_living_index" INTEGER NOT NULL DEFAULT 100,
    "housing_cost" DECIMAL(18,2) NOT NULL,
    "healthcare_cost" DECIMAL(18,2) NOT NULL,
    "food_cost" DECIMAL(18,2) NOT NULL,
    "transport_cost" DECIMAL(18,2) NOT NULL,
    "utilities_cost" DECIMAL(18,2) NOT NULL,
    "other_costs" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "total_monthly_cost" DECIMAL(18,2) NOT NULL,
    "climate_score" INTEGER,
    "healthcare_score" INTEGER,
    "safety_score" INTEGER,
    "infrastructure_score" INTEGER,
    "tax_rate" DECIMAL(5,2),
    "tax_notes" TEXT,
    "visa_required" BOOLEAN NOT NULL DEFAULT false,
    "visa_notes" TEXT,
    "local_currency" TEXT NOT NULL,
    "exchange_rate" DECIMAL(12,6),
    "is_shortlisted" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "ranking" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retirement_destinations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_conversations" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "title" TEXT,
    "summary" TEXT,
    "context" JSONB,
    "primary_provider" TEXT NOT NULL DEFAULT 'ollama',
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "last_message_at" TIMESTAMP(3),

    CONSTRAINT "ai_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_messages" (
    "id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "role" "AIMessageRole" NOT NULL,
    "content" TEXT NOT NULL,
    "provider" TEXT,
    "model" TEXT,
    "prompt_tokens" INTEGER,
    "completion_tokens" INTEGER,
    "total_tokens" INTEGER,
    "metadata" JSONB,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_insights" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "conversation_id" TEXT,
    "type" "AIInsightType" NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "details" TEXT,
    "priority" "AIInsightPriority" NOT NULL DEFAULT 'MEDIUM',
    "related_data" JSONB,
    "suggested_action" TEXT,
    "action_taken" BOOLEAN NOT NULL DEFAULT false,
    "action_taken_at" TIMESTAMP(3),
    "is_dismissed" BOOLEAN NOT NULL DEFAULT false,
    "dismissed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3),

    CONSTRAINT "ai_insights_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "currency_preferences" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "base_currency" TEXT NOT NULL DEFAULT 'EUR',
    "tracked_currencies" TEXT[] DEFAULT ARRAY['EUR', 'USD', 'GBP']::TEXT[],
    "show_conversions" BOOLEAN NOT NULL DEFAULT true,
    "decimal_places" INTEGER NOT NULL DEFAULT 2,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "currency_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exchange_rate_cache" (
    "id" TEXT NOT NULL,
    "base_currency" TEXT NOT NULL,
    "target_currency" TEXT NOT NULL,
    "rate" DECIMAL(18,8) NOT NULL,
    "inverse_rate" DECIMAL(18,8) NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'ecb',
    "fetched_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exchange_rate_cache_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "historical_exchange_rates" (
    "id" TEXT NOT NULL,
    "base_currency" TEXT NOT NULL,
    "target_currency" TEXT NOT NULL,
    "rate" DECIMAL(18,8) NOT NULL,
    "date" DATE NOT NULL,

    CONSTRAINT "historical_exchange_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "healthcare_expenses" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" "HealthcareCategory" NOT NULL,
    "provider" TEXT,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "insurance_covered" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "out_of_pocket" DECIMAL(18,2) NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "is_recurring" BOOLEAN NOT NULL DEFAULT false,
    "frequency" "RecurrenceFrequency",
    "is_tax_deductible" BOOLEAN NOT NULL DEFAULT false,
    "receipt_url" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "healthcare_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estate_plans" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "document_type" "EstateDocumentType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "EstateDocumentStatus" NOT NULL DEFAULT 'DRAFT',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_date" TIMESTAMP(3) NOT NULL,
    "last_review_date" TIMESTAMP(3),
    "next_review_date" TIMESTAMP(3),
    "expiry_date" TIMESTAMP(3),
    "attorney" TEXT,
    "attorney_contact" TEXT,
    "notarized" BOOLEAN NOT NULL DEFAULT false,
    "notarized_date" TIMESTAMP(3),
    "witnesses" TEXT[],
    "document_url" TEXT,
    "storage_location" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "estate_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estate_beneficiaries" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "estate_plan_id" TEXT,
    "name" TEXT NOT NULL,
    "relationship" TEXT NOT NULL,
    "contact_info" TEXT,
    "percentage" DECIMAL(5,2),
    "specific_assets" TEXT,
    "is_primary" BOOLEAN NOT NULL DEFAULT true,
    "is_contingent" BOOLEAN NOT NULL DEFAULT false,
    "is_minor" BOOLEAN NOT NULL DEFAULT false,
    "trustee" TEXT,
    "age_of_inheritance" INTEGER,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "estate_beneficiaries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "properties" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "property_type" "PropertyType" NOT NULL,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "country" TEXT NOT NULL DEFAULT 'DE',
    "postal_code" TEXT,
    "purchase_price" DECIMAL(18,2) NOT NULL,
    "purchase_date" TIMESTAMP(3) NOT NULL,
    "current_value" DECIMAL(18,2) NOT NULL,
    "last_valuation_date" TIMESTAMP(3),
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "ownership_percent" DECIMAL(5,2) NOT NULL DEFAULT 100,
    "co_owners" TEXT[],
    "square_meters" DECIMAL(10,2),
    "bedrooms" INTEGER,
    "bathrooms" INTEGER,
    "year_built" INTEGER,
    "lot_size" DECIMAL(10,2),
    "rental_income" DECIMAL(18,2),
    "monthly_expenses" DECIMAL(18,2),
    "annual_taxes" DECIMAL(18,2),
    "annual_insurance" DECIMAL(18,2),
    "hoa_fees" DECIMAL(18,2),
    "is_rental" BOOLEAN NOT NULL DEFAULT false,
    "is_primary_residence" BOOLEAN NOT NULL DEFAULT false,
    "is_vacation_home" BOOLEAN NOT NULL DEFAULT false,
    "status" "PropertyStatus" NOT NULL DEFAULT 'OWNED',
    "sold_date" TIMESTAMP(3),
    "sale_price" DECIMAL(18,2),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "properties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mortgages" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "property_id" TEXT NOT NULL,
    "lender" TEXT NOT NULL,
    "loan_number" TEXT,
    "loan_type" "MortgageType" NOT NULL,
    "original_amount" DECIMAL(18,2) NOT NULL,
    "current_balance" DECIMAL(18,2) NOT NULL,
    "monthly_payment" DECIMAL(18,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "interest_rate" DECIMAL(6,4) NOT NULL,
    "is_fixed_rate" BOOLEAN NOT NULL DEFAULT true,
    "rate_expiry_date" TIMESTAMP(3),
    "term_months" INTEGER NOT NULL,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3) NOT NULL,
    "remaining_months" INTEGER NOT NULL,
    "includes_escrow" BOOLEAN NOT NULL DEFAULT false,
    "escrow_amount" DECIMAL(18,2),
    "extra_principal" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "status" "MortgageStatus" NOT NULL DEFAULT 'ACTIVE',
    "paid_off_date" TIMESTAMP(3),
    "previous_mortgage_id" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mortgages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "advisor_settings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "preferred_provider" TEXT NOT NULL DEFAULT 'ollama',
    "preferred_model" TEXT NOT NULL DEFAULT 'llama3.2',
    "response_style" "AdvisorStyle" NOT NULL DEFAULT 'BALANCED',
    "detail_level" "DetailLevel" NOT NULL DEFAULT 'MEDIUM',
    "language" TEXT NOT NULL DEFAULT 'en',
    "risk_tolerance" "RiskTolerance" NOT NULL DEFAULT 'MODERATE',
    "investment_horizon" INTEGER NOT NULL DEFAULT 20,
    "focus_areas" TEXT[] DEFAULT ARRAY['retirement', 'portfolio', 'tax']::TEXT[],
    "auto_insights" BOOLEAN NOT NULL DEFAULT true,
    "insight_frequency" TEXT NOT NULL DEFAULT 'weekly',
    "share_data_for_improvement" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "advisor_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ibkr_connections" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'disconnected',
    "last_sync" TIMESTAMP(3),
    "sync_errors" INTEGER NOT NULL DEFAULT 0,
    "auto_sync" BOOLEAN NOT NULL DEFAULT true,
    "sync_interval" INTEGER NOT NULL DEFAULT 600,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ibkr_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ibkr_sync_logs" (
    "id" TEXT NOT NULL,
    "connection_id" TEXT NOT NULL,
    "sync_type" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "positions_updated" INTEGER NOT NULL DEFAULT 0,
    "transactions_added" INTEGER NOT NULL DEFAULT 0,
    "dividends_added" INTEGER NOT NULL DEFAULT 0,
    "errors" TEXT,
    "duration" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ibkr_sync_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "uk_pensions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "birth_date" TIMESTAMP(3) NOT NULL,
    "state_pension_age_months" INTEGER NOT NULL DEFAULT 0,
    "qualifying_years" INTEGER NOT NULL,
    "years_to_spa" INTEGER,
    "state_pension_age" INTEGER NOT NULL DEFAULT 67,
    "voluntary_ni_planned" INTEGER NOT NULL DEFAULT 0,
    "weekly_estimate" DOUBLE PRECISION,
    "annual_estimate" DOUBLE PRECISION,
    "forecast_date" TIMESTAMP(3),
    "notes" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'GBP',
    "last_calculated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "uk_pensions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trading212_configs" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "api_key_encrypted" TEXT NOT NULL,
    "account_id" TEXT,
    "sync_interval" INTEGER NOT NULL DEFAULT 3600,
    "auto_sync" BOOLEAN NOT NULL DEFAULT false,
    "last_sync_at" TIMESTAMP(3),
    "last_sync_status" TEXT,
    "last_sync_error" TEXT,
    "positions_synced" INTEGER NOT NULL DEFAULT 0,
    "dividends_synced" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trading212_configs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_key" ON "sessions"("token");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_token_idx" ON "sessions"("token");

-- CreateIndex
CREATE INDEX "financial_accounts_user_id_idx" ON "financial_accounts"("user_id");

-- CreateIndex
CREATE INDEX "portfolio_holdings_user_id_idx" ON "portfolio_holdings"("user_id");

-- CreateIndex
CREATE INDEX "portfolio_holdings_symbol_idx" ON "portfolio_holdings"("symbol");

-- CreateIndex
CREATE UNIQUE INDEX "portfolio_holdings_account_id_symbol_key" ON "portfolio_holdings"("account_id", "symbol");

-- CreateIndex
CREATE INDEX "transactions_user_id_idx" ON "transactions"("user_id");

-- CreateIndex
CREATE INDEX "transactions_account_id_idx" ON "transactions"("account_id");

-- CreateIndex
CREATE INDEX "transactions_symbol_idx" ON "transactions"("symbol");

-- CreateIndex
CREATE INDEX "transactions_transaction_date_idx" ON "transactions"("transaction_date");

-- CreateIndex
CREATE INDEX "transactions_type_idx" ON "transactions"("type");

-- CreateIndex
CREATE INDEX "dividends_user_id_idx" ON "dividends"("user_id");

-- CreateIndex
CREATE INDEX "dividends_holding_id_idx" ON "dividends"("holding_id");

-- CreateIndex
CREATE INDEX "dividends_ex_date_idx" ON "dividends"("ex_date");

-- CreateIndex
CREATE INDEX "dividends_symbol_idx" ON "dividends"("symbol");

-- CreateIndex
CREATE INDEX "financial_goals_user_id_idx" ON "financial_goals"("user_id");

-- CreateIndex
CREATE INDEX "financial_goals_type_idx" ON "financial_goals"("type");

-- CreateIndex
CREATE INDEX "financial_goals_status_idx" ON "financial_goals"("status");

-- CreateIndex
CREATE INDEX "goal_milestones_goal_id_idx" ON "goal_milestones"("goal_id");

-- CreateIndex
CREATE INDEX "budget_categories_user_id_idx" ON "budget_categories"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "budget_categories_user_id_name_key" ON "budget_categories"("user_id", "name");

-- CreateIndex
CREATE INDEX "budget_items_user_id_idx" ON "budget_items"("user_id");

-- CreateIndex
CREATE INDEX "budget_items_category_id_idx" ON "budget_items"("category_id");

-- CreateIndex
CREATE INDEX "budget_items_month_year_idx" ON "budget_items"("month", "year");

-- CreateIndex
CREATE INDEX "cash_flow_items_user_id_idx" ON "cash_flow_items"("user_id");

-- CreateIndex
CREATE INDEX "cash_flow_items_date_idx" ON "cash_flow_items"("date");

-- CreateIndex
CREATE INDEX "cash_flow_items_month_year_idx" ON "cash_flow_items"("month", "year");

-- CreateIndex
CREATE INDEX "cash_flow_items_type_idx" ON "cash_flow_items"("type");

-- CreateIndex
CREATE INDEX "scenarios_user_id_idx" ON "scenarios"("user_id");

-- CreateIndex
CREATE INDEX "monte_carlo_simulations_user_id_idx" ON "monte_carlo_simulations"("user_id");

-- CreateIndex
CREATE INDEX "monte_carlo_simulations_scenario_id_idx" ON "monte_carlo_simulations"("scenario_id");

-- CreateIndex
CREATE INDEX "monte_carlo_simulations_created_at_idx" ON "monte_carlo_simulations"("created_at");

-- CreateIndex
CREATE INDEX "pension_tracking_user_id_idx" ON "pension_tracking"("user_id");

-- CreateIndex
CREATE INDEX "pension_tracking_type_idx" ON "pension_tracking"("type");

-- CreateIndex
CREATE INDEX "german_pensions_user_id_idx" ON "german_pensions"("user_id");

-- CreateIndex
CREATE INDEX "german_pension_contributions_german_pension_id_idx" ON "german_pension_contributions"("german_pension_id");

-- CreateIndex
CREATE INDEX "german_pension_contributions_year_idx" ON "german_pension_contributions"("year");

-- CreateIndex
CREATE UNIQUE INDEX "german_pension_contributions_german_pension_id_year_key" ON "german_pension_contributions"("german_pension_id", "year");

-- CreateIndex
CREATE INDEX "pension_gap_analyses_user_id_idx" ON "pension_gap_analyses"("user_id");

-- CreateIndex
CREATE INDEX "pension_gap_analyses_german_pension_id_idx" ON "pension_gap_analyses"("german_pension_id");

-- CreateIndex
CREATE INDEX "retirement_destinations_user_id_idx" ON "retirement_destinations"("user_id");

-- CreateIndex
CREATE INDEX "retirement_destinations_country_idx" ON "retirement_destinations"("country");

-- CreateIndex
CREATE INDEX "ai_conversations_user_id_idx" ON "ai_conversations"("user_id");

-- CreateIndex
CREATE INDEX "ai_conversations_created_at_idx" ON "ai_conversations"("created_at");

-- CreateIndex
CREATE INDEX "ai_conversations_last_message_at_idx" ON "ai_conversations"("last_message_at");

-- CreateIndex
CREATE INDEX "ai_messages_conversation_id_idx" ON "ai_messages"("conversation_id");

-- CreateIndex
CREATE INDEX "ai_messages_created_at_idx" ON "ai_messages"("created_at");

-- CreateIndex
CREATE INDEX "ai_insights_user_id_idx" ON "ai_insights"("user_id");

-- CreateIndex
CREATE INDEX "ai_insights_type_idx" ON "ai_insights"("type");

-- CreateIndex
CREATE INDEX "ai_insights_created_at_idx" ON "ai_insights"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "currency_preferences_user_id_key" ON "currency_preferences"("user_id");

-- CreateIndex
CREATE INDEX "exchange_rate_cache_base_currency_idx" ON "exchange_rate_cache"("base_currency");

-- CreateIndex
CREATE INDEX "exchange_rate_cache_expires_at_idx" ON "exchange_rate_cache"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "exchange_rate_cache_base_currency_target_currency_key" ON "exchange_rate_cache"("base_currency", "target_currency");

-- CreateIndex
CREATE INDEX "historical_exchange_rates_base_currency_target_currency_idx" ON "historical_exchange_rates"("base_currency", "target_currency");

-- CreateIndex
CREATE INDEX "historical_exchange_rates_date_idx" ON "historical_exchange_rates"("date");

-- CreateIndex
CREATE UNIQUE INDEX "historical_exchange_rates_base_currency_target_currency_dat_key" ON "historical_exchange_rates"("base_currency", "target_currency", "date");

-- CreateIndex
CREATE INDEX "healthcare_expenses_user_id_idx" ON "healthcare_expenses"("user_id");

-- CreateIndex
CREATE INDEX "healthcare_expenses_date_idx" ON "healthcare_expenses"("date");

-- CreateIndex
CREATE INDEX "healthcare_expenses_category_idx" ON "healthcare_expenses"("category");

-- CreateIndex
CREATE INDEX "estate_plans_user_id_idx" ON "estate_plans"("user_id");

-- CreateIndex
CREATE INDEX "estate_plans_document_type_idx" ON "estate_plans"("document_type");

-- CreateIndex
CREATE INDEX "estate_beneficiaries_user_id_idx" ON "estate_beneficiaries"("user_id");

-- CreateIndex
CREATE INDEX "estate_beneficiaries_estate_plan_id_idx" ON "estate_beneficiaries"("estate_plan_id");

-- CreateIndex
CREATE INDEX "properties_user_id_idx" ON "properties"("user_id");

-- CreateIndex
CREATE INDEX "properties_property_type_idx" ON "properties"("property_type");

-- CreateIndex
CREATE INDEX "mortgages_user_id_idx" ON "mortgages"("user_id");

-- CreateIndex
CREATE INDEX "mortgages_property_id_idx" ON "mortgages"("property_id");

-- CreateIndex
CREATE UNIQUE INDEX "advisor_settings_user_id_key" ON "advisor_settings"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "ibkr_connections_user_id_key" ON "ibkr_connections"("user_id");

-- CreateIndex
CREATE INDEX "ibkr_sync_logs_connection_id_idx" ON "ibkr_sync_logs"("connection_id");

-- CreateIndex
CREATE INDEX "ibkr_sync_logs_created_at_idx" ON "ibkr_sync_logs"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "uk_pensions_user_id_key" ON "uk_pensions"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "trading212_configs_user_id_key" ON "trading212_configs"("user_id");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_accounts" ADD CONSTRAINT "financial_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portfolio_holdings" ADD CONSTRAINT "portfolio_holdings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portfolio_holdings" ADD CONSTRAINT "portfolio_holdings_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "financial_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "financial_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_holding_id_fkey" FOREIGN KEY ("holding_id") REFERENCES "portfolio_holdings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dividends" ADD CONSTRAINT "dividends_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dividends" ADD CONSTRAINT "dividends_holding_id_fkey" FOREIGN KEY ("holding_id") REFERENCES "portfolio_holdings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_goals" ADD CONSTRAINT "financial_goals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_goals" ADD CONSTRAINT "financial_goals_linked_account_id_fkey" FOREIGN KEY ("linked_account_id") REFERENCES "financial_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_milestones" ADD CONSTRAINT "goal_milestones_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "financial_goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_categories" ADD CONSTRAINT "budget_categories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_items" ADD CONSTRAINT "budget_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_items" ADD CONSTRAINT "budget_items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "budget_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_flow_items" ADD CONSTRAINT "cash_flow_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monte_carlo_simulations" ADD CONSTRAINT "monte_carlo_simulations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monte_carlo_simulations" ADD CONSTRAINT "monte_carlo_simulations_scenario_id_fkey" FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pension_tracking" ADD CONSTRAINT "pension_tracking_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "german_pensions" ADD CONSTRAINT "german_pensions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "german_pension_contributions" ADD CONSTRAINT "german_pension_contributions_german_pension_id_fkey" FOREIGN KEY ("german_pension_id") REFERENCES "german_pensions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pension_gap_analyses" ADD CONSTRAINT "pension_gap_analyses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pension_gap_analyses" ADD CONSTRAINT "pension_gap_analyses_german_pension_id_fkey" FOREIGN KEY ("german_pension_id") REFERENCES "german_pensions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retirement_destinations" ADD CONSTRAINT "retirement_destinations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_conversations" ADD CONSTRAINT "ai_conversations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_messages" ADD CONSTRAINT "ai_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "ai_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_insights" ADD CONSTRAINT "ai_insights_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_insights" ADD CONSTRAINT "ai_insights_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "ai_conversations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "currency_preferences" ADD CONSTRAINT "currency_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "healthcare_expenses" ADD CONSTRAINT "healthcare_expenses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estate_plans" ADD CONSTRAINT "estate_plans_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estate_beneficiaries" ADD CONSTRAINT "estate_beneficiaries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estate_beneficiaries" ADD CONSTRAINT "estate_beneficiaries_estate_plan_id_fkey" FOREIGN KEY ("estate_plan_id") REFERENCES "estate_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "properties" ADD CONSTRAINT "properties_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mortgages" ADD CONSTRAINT "mortgages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mortgages" ADD CONSTRAINT "mortgages_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "advisor_settings" ADD CONSTRAINT "advisor_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ibkr_connections" ADD CONSTRAINT "ibkr_connections_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ibkr_sync_logs" ADD CONSTRAINT "ibkr_sync_logs_connection_id_fkey" FOREIGN KEY ("connection_id") REFERENCES "ibkr_connections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "uk_pensions" ADD CONSTRAINT "uk_pensions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trading212_configs" ADD CONSTRAINT "trading212_configs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

