import type { NextRequest, NextResponse } from "next/server";

/** Customers are signed out after 30 days without a visit (#480, baseline §1g). */
export const CUSTOMER_SESSION_SECONDS = 30 * 24 * 60 * 60;

// The customers' session cookie (./auth.ts, cookiePrefix "portal"): the __Secure- name on https, the plain one on http://localhost.
const SESSION_COOKIES = ["portal.session_token", "__Secure-portal.session_token"];

/**
 * As the staff cookie is rolled (src/features/auth/session-cookie.ts), for 30 days: pages can't set cookies, so without this a
 * customer would be signed out 30 days after signing in however often they came. Page views only (GET), and not the sign-up link,
 * which sets a new cookie that the old one must not win over.
 */
export function rollCustomerSessionCookie(request: NextRequest, response: NextResponse): void {
  if (request.method !== "GET" || request.nextUrl.pathname === "/portal/confirm") return;
  for (const name of SESSION_COOKIES) {
    const value = request.cookies.get(name)?.value;
    if (!value) continue;
    response.cookies.set(name, value, {
      maxAge: CUSTOMER_SESSION_SECONDS,
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: name.startsWith("__Secure-"),
    });
  }
}
