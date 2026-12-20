import type { NextRequest, NextResponse } from "next/server";

/** Staff are signed out after 12 hours without activity (#13, D65). */
export const IDLE_SIGN_OUT_SECONDS = 12 * 60 * 60;

// Better Auth's session cookie: the __Secure- name on https, the plain one on http://localhost.
const SESSION_COOKIES = ["better-auth.session_token", "__Secure-better-auth.session_token"];

/**
 * Gives the browser its session cookie back with a fresh 12-hour lifetime. Pages read the session in server
 * components, which can't set cookies, so without this the cookie would run out 12 hours after sign-in however
 * active the person was. Whether the session is still valid stays the server's decision: an expired one is refused.
 * Page views only (GET): a server action such as sign-out sets the cookie itself, and the old one must not win.
 */
export function rollSessionCookie(request: NextRequest, response: NextResponse): void {
  if (request.method !== "GET") return;
  for (const name of SESSION_COOKIES) {
    const value = request.cookies.get(name)?.value;
    if (!value) continue;
    response.cookies.set(name, value, {
      maxAge: IDLE_SIGN_OUT_SECONDS,
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: name.startsWith("__Secure-"),
    });
  }
}
