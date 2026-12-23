import { NextResponse, type NextRequest } from "next/server";
import { rollSessionCookie } from "@/features/auth/session-cookie";

// Runs before every page and server action. Only rolls the session cookie (#13); it decides nothing about access.
export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  rollSessionCookie(request, response);
  return response;
}

export const config = {
  // Not for static files, images or /api/auth, which sets its own cookies.
  matcher: ["/((?!api/auth|_next/static|_next/image|flags/|favicon.ico).*)"],
};
