// =============================================================================
// PENSION - Fetch with Timeout Utility
// =============================================================================
// Provides timeout functionality for external API requests to prevent
// hanging requests and improve reliability.
// =============================================================================

export interface FetchWithTimeoutOptions extends RequestInit {
  timeout?: number;
}

/**
 * Default timeout values for different types of requests (in milliseconds)
 */
export const TIMEOUTS = {
  /** Standard API calls - 30 seconds */
  DEFAULT: 30_000,
  /** AI completion requests - 60 seconds (LLMs can be slow) */
  AI_COMPLETION: 60_000,
  /** AI streaming requests - 120 seconds (for long responses) */
  AI_STREAMING: 120_000,
  /** Banking/Plaid API calls - 30 seconds */
  BANKING: 30_000,
  /** Quick health checks - 5 seconds */
  HEALTH_CHECK: 5_000,
  /** Stripe payment calls - 30 seconds */
  PAYMENT: 30_000,
} as const;

/**
 * Performs a fetch request with a timeout.
 * Throws an error if the request takes longer than the specified timeout.
 *
 * @param url - The URL to fetch
 * @param options - Fetch options including optional timeout (defaults to 30 seconds)
 * @returns Promise resolving to the Response
 * @throws Error if the request times out
 *
 * @example
 * ```typescript
 * // Basic usage with default timeout
 * const response = await fetchWithTimeout('https://api.example.com/data');
 *
 * // With custom timeout
 * const response = await fetchWithTimeout('https://api.example.com/data', {
 *   timeout: 60000, // 60 seconds
 *   method: 'POST',
 *   body: JSON.stringify({ foo: 'bar' })
 * });
 *
 * // Using predefined timeout constants
 * const response = await fetchWithTimeout('https://api.openai.com/v1/completions', {
 *   timeout: TIMEOUTS.AI_COMPLETION,
 *   method: 'POST',
 *   headers: { 'Authorization': 'Bearer ...' },
 *   body: JSON.stringify(request)
 * });
 * ```
 */
export async function fetchWithTimeout(
  url: string | URL,
  options: FetchWithTimeoutOptions = {},
): Promise<Response> {
  const { timeout = TIMEOUTS.DEFAULT, ...fetchOptions } = options;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      signal: controller.signal,
    });
    return response;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`Request to ${url} timed out after ${timeout}ms`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}
