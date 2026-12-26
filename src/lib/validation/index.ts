// =============================================================================
// PENSION - Validation Utilities
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

// Re-export all schemas
export * from "./schemas";

// =============================================================================
// Types
// =============================================================================

export interface ValidationResult<T> {
  success: boolean;
  data?: T;
  error?: string;
  errors?: z.core.$ZodIssue[];
}

// =============================================================================
// Validation Helpers
// =============================================================================

/**
 * Validate data against a Zod schema
 */
export function validate<T>(
  schema: z.ZodType<T>,
  data: unknown,
): ValidationResult<T> {
  try {
    const parsed = schema.parse(data);
    return { success: true, data: parsed };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        success: false,
        error: error.issues[0]?.message || "Validation failed",
        errors: error.issues,
      };
    }
    return { success: false, error: "Validation failed" };
  }
}

/**
 * Safe parse that returns null on failure
 */
export function safeParse<T>(schema: z.ZodType<T>, data: unknown): T | null {
  const result = schema.safeParse(data);
  return result.success ? result.data : null;
}

/**
 * Format Zod errors for API response
 */
export function formatZodError(error: z.ZodError): string {
  const issues = error.issues.map((issue) => {
    const path = issue.path.join(".");
    return path ? `${path}: ${issue.message}` : issue.message;
  });
  return issues[0] || "Validation failed";
}

/**
 * Validate request body against schema and return error response if invalid
 */
export async function validateRequestBody<T>(
  request: NextRequest,
  schema: z.ZodType<T>,
): Promise<{ data: T } | { error: NextResponse }> {
  try {
    const body = await request.json();
    const result = schema.safeParse(body);

    if (!result.success) {
      return {
        error: NextResponse.json(
          { error: formatZodError(result.error) },
          { status: 400 },
        ),
      };
    }

    return { data: result.data };
  } catch {
    return {
      error: NextResponse.json({ error: "Invalid JSON body" }, { status: 400 }),
    };
  }
}

/**
 * Validate query parameters against schema
 */
export function validateQueryParams<T>(
  request: NextRequest,
  schema: z.ZodType<T>,
): ValidationResult<T> {
  const { searchParams } = new URL(request.url);
  const params: Record<string, string | string[]> = {};

  searchParams.forEach((value, key) => {
    const existing = params[key];
    if (existing) {
      params[key] = Array.isArray(existing)
        ? [...existing, value]
        : [existing, value];
    } else {
      params[key] = value;
    }
  });

  return validate(schema, params);
}

/**
 * Middleware wrapper for validated routes
 */
export function withValidation<T>(
  schema: z.ZodType<T>,
  handler: (request: NextRequest, data: T) => Promise<NextResponse>,
) {
  return async (request: NextRequest): Promise<NextResponse> => {
    const result = await validateRequestBody(request, schema);

    if ("error" in result) {
      return result.error;
    }

    return handler(request, result.data);
  };
}

// =============================================================================
// Input Sanitization
// =============================================================================

/**
 * Sanitize string input to prevent XSS
 */
export function sanitizeString(input: string): string {
  return input
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;");
}

/**
 * Sanitize object values recursively
 */
export function sanitizeObject<T extends Record<string, unknown>>(obj: T): T {
  const sanitized: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === "string") {
      sanitized[key] = sanitizeString(value);
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      sanitized[key] = sanitizeObject(value as Record<string, unknown>);
    } else if (Array.isArray(value)) {
      sanitized[key] = value.map((item) =>
        typeof item === "string"
          ? sanitizeString(item)
          : item && typeof item === "object"
            ? sanitizeObject(item as Record<string, unknown>)
            : item,
      );
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized as T;
}

// =============================================================================
// Common Validation Patterns
// =============================================================================

/** Check if string is a valid UUID v4 */
export function isValidUUID(str: string): boolean {
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(str);
}

/** Check if string is a valid email */
export function isValidEmail(str: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(str);
}

/** Check if string is a valid ISO date */
export function isValidDate(str: string): boolean {
  const date = new Date(str);
  return !isNaN(date.getTime());
}

/** Check if string is a valid currency code */
export function isValidCurrencyCode(str: string): boolean {
  const currencyRegex = /^[A-Z]{3}$/;
  return currencyRegex.test(str.toUpperCase());
}

// =============================================================================
// Export default
// =============================================================================

export default {
  validate,
  safeParse,
  formatZodError,
  validateRequestBody,
  validateQueryParams,
  withValidation,
  sanitizeString,
  sanitizeObject,
  isValidUUID,
  isValidEmail,
  isValidDate,
  isValidCurrencyCode,
};
