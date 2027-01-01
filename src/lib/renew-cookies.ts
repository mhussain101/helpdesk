// Gives a browser the session cookies it sent back with a fresh lifetime, for the proxy: pages can't set cookies. Staff and customers each
// have their own names and lifetime (ADR 0015); the flags are the same for both.
import type { NextRequest, NextResponse } from "next/server";

export function renewCookies(request: NextRequest, response: NextResponse, names: string[], maxAge: number): void {
  for (const name of names) {
    const value = request.cookies.get(name)?.value;
    if (!value) continue;
    response.cookies.set(name, value, { maxAge, path: "/", httpOnly: true, sameSite: "lax", secure: name.startsWith("__Secure-") });
  }
}
