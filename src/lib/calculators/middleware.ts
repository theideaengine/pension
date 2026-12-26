/**
 * Calculator API Middleware
 *
 * Shared middleware functions for all calculator endpoints:
 * - Request validation
 * - Error handling
 * - Response formatting
 * - Rate limiting integration
 */

import { NextRequest, NextResponse } from "next/server";
import type { ValidationResult, ValidationError } from "./types";

export interface CalculatorApiResponse<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string; details?: string[] };
  metadata?: { calculatedAt: string; version: string; dataSource: string };
}
import { calculatorRateLimit, rateLimitResponse } from "../rateLimit";
import { FIGURES_CHECKED_ON } from "./constants";

// ============================================================================
// API Version
// ============================================================================

export const CALCULATOR_API_VERSION = "1.0.0";
export const DATA_SOURCE = `Official figures checked ${FIGURES_CHECKED_ON}`;

// ============================================================================
// Response Helpers
// ============================================================================

/**
 * Create successful API response
 */
export function successResponse<T>(
  data: T,
  options?: { status?: number },
): NextResponse<CalculatorApiResponse<T>> {
  return NextResponse.json(
    {
      success: true,
      data,
      metadata: {
        calculatedAt: new Date().toISOString(),
        version: CALCULATOR_API_VERSION,
        dataSource: DATA_SOURCE,
      },
    },
    { status: options?.status || 200 },
  );
}

/**
 * Create error API response
 */
export function errorResponse(
  code: string,
  message: string,
  details?: string[],
  status: number = 400,
): NextResponse<CalculatorApiResponse<never>> {
  return NextResponse.json(
    {
      success: false,
      error: {
        code,
        message,
        details,
      },
      metadata: {
        calculatedAt: new Date().toISOString(),
        version: CALCULATOR_API_VERSION,
        dataSource: DATA_SOURCE,
      },
    },
    { status },
  );
}

/**
 * Create validation error response
 */
export function validationErrorResponse(
  validationResult: ValidationResult,
): NextResponse<CalculatorApiResponse<never>> {
  const details = validationResult.errors.map(
    (e: ValidationError) => `${e.field}: ${e.message}`,
  );

  return errorResponse(
    "VALIDATION_ERROR",
    "Eingabedaten ungültig",
    details,
    400,
  );
}

// ============================================================================
// Request Parsing
// ============================================================================

/**
 * Parse JSON request body with error handling
 */
export async function parseRequestBody<T>(request: Request): Promise<{
  success: boolean;
  data?: T;
  error?: string;
}> {
  try {
    const body = await request.json();
    return { success: true, data: body as T };
  } catch {
    return {
      success: false,
      error: "Invalid JSON in request body",
    };
  }
}

/**
 * Parse and validate date string
 */
export function parseDateInput(value: unknown): Date | null {
  if (!value) return null;

  if (value instanceof Date) {
    return isNaN(value.getTime()) ? null : value;
  }

  if (typeof value === "string") {
    const date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }

  return null;
}

/**
 * Parse numeric input with default
 */
export function parseNumericInput(
  value: unknown,
  defaultValue: number,
): number {
  if (typeof value === "number" && !isNaN(value)) {
    return value;
  }
  if (typeof value === "string") {
    const parsed = parseFloat(value);
    return isNaN(parsed) ? defaultValue : parsed;
  }
  return defaultValue;
}

// ============================================================================
// Error Handling
// ============================================================================

/**
 * Wrap calculator function with error handling
 */
export async function withErrorHandling<T>(
  fn: () => Promise<T> | T,
): Promise<NextResponse<CalculatorApiResponse<T>>> {
  try {
    const result = await fn();
    return successResponse(result);
  } catch (error) {
    

    if (error instanceof CalculatorError) {
      return errorResponse(
        error.code,
        error.message,
        error.details,
        error.status,
      );
    }

    if (error instanceof Error && error.name === "RetirementAgeNotAllowedError") {
      return errorResponse("RETIREMENT_AGE_NOT_ALLOWED", error.message, undefined, 400);
    }
    if (error instanceof RangeError) {
      return errorResponse("OUT_OF_RANGE", error.message, undefined, 400);
    }

    return errorResponse(
      "INTERNAL_ERROR",
      "An internal error occurred",
      undefined,
      500,
    );
  }
}

/**
 * Custom calculator error class
 */
export class CalculatorError extends Error {
  code: string;
  details?: string[];
  status: number;

  constructor(
    code: string,
    message: string,
    details?: string[],
    status: number = 400,
  ) {
    super(message);
    this.name = "CalculatorError";
    this.code = code;
    this.details = details;
    this.status = status;
  }
}

// ============================================================================
// Request Validation
// ============================================================================

/**
 * Validate required fields exist
 */
export function validateRequiredFields(
  data: Record<string, unknown>,
  fields: string[],
): ValidationResult {
  const errors: ValidationError[] = [];

  for (const field of fields) {
    if (data[field] === undefined || data[field] === null) {
      errors.push({
        field,
        code: "REQUIRED",
        message: `Field '${field}' is required`,
      });
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validate numeric range
 */
export function validateRange(
  value: number,
  field: string,
  min?: number,
  max?: number,
): ValidationError | null {
  if (min !== undefined && value < min) {
    return {
      field,
      code: "OUT_OF_RANGE",
      message: `${field} must be at least ${min} sein`,
    };
  }
  if (max !== undefined && value > max) {
    return {
      field,
      code: "OUT_OF_RANGE",
      message: `${field} must be at most ${max} sein`,
    };
  }
  return null;
}

// ============================================================================
// Available Calculators
// ============================================================================

export interface CalculatorInfo {
  id: string;
  name: string;
  nameDe: string;
  description: string;
  descriptionDe: string;
  endpoint: string;
  status: "available";
}

// ============================================================================
// Rate Limiting for Public Calculator Endpoints
// ============================================================================

/**
 * Apply rate limiting to calculator POST requests.
 * Returns null if allowed, or a 429 response if rate limited.
 */
export async function checkCalculatorRateLimit(
  request: NextRequest,
): Promise<NextResponse | null> {
  const result = await calculatorRateLimit(request);
  if (!result.success) {
    return rateLimitResponse(result);
  }
  return null;
}

export const AVAILABLE_CALCULATORS: CalculatorInfo[] = [
  {
    id: "german-pension",
    name: "German State Pension",
    nameDe: "Gesetzliche Rente",
    description: "Expected German state pension from Entgeltpunkte (old-age pension)",
    descriptionDe: "Voraussichtliche gesetzliche Altersrente aus Entgeltpunkten",
    endpoint: "/api/calculators/german-pension",
    status: "available",
  },
  {
    id: "uk-pension",
    name: "UK State Pension",
    nameDe: "Britische Staatsrente",
    description: "UK new State Pension from National Insurance qualifying years",
    descriptionDe: "Britische neue Staatsrente aus Beitragsjahren",
    endpoint: "/api/calculators/uk-pension",
    status: "available",
  },
  {
    id: "gap-analysis",
    name: "Retirement Gap",
    nameDe: "Rentenlücke",
    description: "Gap between expected pension income and the income you want",
    descriptionDe: "Lücke zwischen erwarteter Rente und Wunscheinkommen",
    endpoint: "/api/calculators/gap",
    status: "available",
  },
];
