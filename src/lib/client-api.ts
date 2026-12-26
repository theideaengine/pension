// Calls to the app's own API from the browser, with a plain-language message when something goes wrong.

/** Thrown for any failed call. `message` is safe to show to the user as it is. */
export class ApiRequestError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
  }
}

export const NETWORK_MESSAGE = "The app could not be reached. Check that it is still running, then try again.";
export const SESSION_MESSAGE = "You are signed out. Sign in again, then repeat this.";

/** The message the API sent, in either of the two shapes the routes use, or the fallback. */
export function messageFromBody(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const error = (body as { error?: unknown }).error;
    if (typeof error === "string" && error.trim()) return error;
    if (error && typeof error === "object") {
      const message = (error as { message?: unknown }).message;
      if (typeof message === "string" && message.trim()) return message;
    }
  }
  return fallback;
}

/** Turns anything that was thrown into text for the screen. */
export function messageOf(error: unknown, fallback: string): string {
  if (error instanceof ApiRequestError) return error.message;
  return fallback;
}

/**
 * Sends one request and returns the parsed JSON body.
 * On a network failure or a non-2xx answer it throws an ApiRequestError whose message says what went wrong
 * and what the person can do; `failure` names the action ("Could not save the goal").
 */
export async function requestJson<T = unknown>(url: string, init: RequestInit | undefined, failure: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiRequestError(`${failure}. ${NETWORK_MESSAGE}`);
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401) throw new ApiRequestError(`${failure}. ${SESSION_MESSAGE}`, 401);
    // A 4xx answer says what to fix; a 5xx answer is the app's own fault and its text ("Failed to ...") only repeats the action.
    const reason = res.status >= 500 ? "The app had a problem. Try again in a moment." : messageFromBody(body, "The request was not accepted.");
    throw new ApiRequestError(`${failure}. ${reason}`, res.status);
  }
  return body as T;
}

/** JSON request options for POST, PUT, PATCH. */
export function jsonInit(method: "POST" | "PUT" | "PATCH" | "DELETE", body?: unknown): RequestInit {
  return body === undefined ? { method } : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}
