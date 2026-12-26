// Gatekeeper for every request (Next.js 16 request proxy): host check (DNS-rebinding guard), CSRF origin check,
// sign-in check, security headers.

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { jwtSecretKey } from "@/lib/jwtSecret";

// Scripts need the nonce of this request; Next.js puts it on its own scripts, which it reads off the REQUEST's CSP
// header. That only works for pages rendered per request, so the root layout opts every page into that.
// style-src keeps 'unsafe-inline': MUI/emotion inserts <style> tags at runtime.
// The check below reads the cookie signature only. After a sign-out the page shell can still load; every data
// call checks the session row and answers 401.
function buildCsp(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

function newNonce(): string {
  const buf = new Uint8Array(16);
  crypto.getRandomValues(buf);
  return btoa(String.fromCharCode(...buf));
}

const PUBLIC_ROUTES = ["/login", "/setup", "/api/auth/login", "/api/setup", "/api/health"];
const SESSION_COOKIE = "pension_session";

const DEFAULT_PORT = process.env.PORT_PUBLISHED || "3174";
function allowedHosts(): string[] {
  const env = (process.env.ALLOWED_HOSTS ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  return env.length ? env : [`127.0.0.1:${DEFAULT_PORT}`, `localhost:${DEFAULT_PORT}`, "127.0.0.1:3000", "localhost:3000"];
}

function withHeaders(response: NextResponse, csp: string): NextResponse {
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "same-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");

  const host = request.headers.get("host")?.toLowerCase() ?? "";
  if (!allowedHosts().includes(host)) {
    return new NextResponse("Misdirected request", { status: 421, headers: { "Content-Type": "text/plain" } });
  }

  const nonce = newNonce();
  const csp = buildCsp(nonce);
  const secured = (response: NextResponse) => withHeaders(response, csp);
  // Pass the request on with the policy on it (for Next.js) and on the response (for the browser). Both
  // request headers are always overwritten, so a client cannot choose the nonce.
  const pass = () => {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-nonce", nonce);
    requestHeaders.set("Content-Security-Policy", csp);
    return secured(NextResponse.next({ request: { headers: requestHeaders } }));
  };

  // Static files. Never for /api/*: an API path that merely ends in ".js" or ".png" must still pass the CSRF
  // check and the sign-in check below.
  if (!isApi && (pathname.startsWith("/_next/") || /\.(ico|png|jpg|jpeg|svg|gif|webp|css|js|woff2?)$/.test(pathname))) {
    return pass();
  }

  // CSRF: a browser always sends Origin on cross-site writes; it must match this host.
  if (isApi && ["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
    const origin = request.headers.get("origin");
    if (!origin) {
      return secured(NextResponse.json({ error: "Missing Origin header" }, { status: 403 }));
    }
    try {
      if (new URL(origin).host !== host) throw new Error("origin mismatch");
    } catch {
      return secured(NextResponse.json({ error: "CSRF validation failed" }, { status: 403 }));
    }
  }

  if (PUBLIC_ROUTES.includes(pathname)) return pass();

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  let secret: Uint8Array;
  try {
    secret = jwtSecretKey();
  } catch {
    return secured(NextResponse.json({ error: "Server configuration error" }, { status: 500 }));
  }

  let valid = false;
  if (token) {
    try {
      await jwtVerify(token, secret, { algorithms: ["HS256"] });
      valid = true;
    } catch {
      valid = false;
    }
  }

  if (!valid) {
    if (isApi) {
      return secured(NextResponse.json({ error: "Unauthorized", authenticated: false }, { status: 401 }));
    }
    // "/" decides between /setup and /login itself.
    if (pathname === "/") return pass();
    const response = NextResponse.redirect(new URL("/login", request.url));
    if (token) response.cookies.delete(SESSION_COOKIE);
    return secured(response);
  }

  return pass();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
