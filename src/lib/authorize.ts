// =============================================================================
// Authorization: every API route needs a signed-in user. There are no plans,
// roles or paywalls in this app; "DEMO" is only a label for the sample household.
// =============================================================================

import { NextResponse } from "next/server";
import { getSession } from "./auth";

export interface AuthorizedSession {
  userId: string;
  user: {
    id: string;
    email: string;
    name: string | null;
    role: string;
  };
}

export class AuthError extends Error {
  public statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "AuthError";
    this.statusCode = statusCode;
  }
}

/** The signed-in user, or an AuthError(401). */
export async function requireUser(): Promise<AuthorizedSession> {
  const session = await getSession();
  if (!session) throw new AuthError("Authentication required", 401);
  return session;
}

export function authErrorResponse(error: unknown): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode });
  }
  throw error;
}

/**
 * Catches AuthError and returns [null, response].
 *
 *   const [session, errorResponse] = await withAuth(requireUser);
 *   if (errorResponse) return errorResponse;
 */
export async function withAuth(
  authFn: () => Promise<AuthorizedSession>,
): Promise<[AuthorizedSession, null] | [null, NextResponse]> {
  try {
    return [await authFn(), null];
  } catch (error) {
    if (error instanceof AuthError) {
      return [null, NextResponse.json({ error: error.message }, { status: error.statusCode })];
    }
    throw error;
  }
}
