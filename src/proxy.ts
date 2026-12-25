import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { rollSessionCookie } from "@/features/auth/session-cookie";
import { oldSubdomainRedirect } from "@/features/tenancy/old-subdomain-redirect";

// Runs before every page and server action. Takes a page opened at a workspace's old subdomain to the new one (#152), and
// rolls the session cookie (#13); it decides nothing about access.
export async function proxy(request: NextRequest) {
  const redirect = await oldSubdomainRedirect(getDb, request);
  if (redirect) return redirect;
  const response = NextResponse.next();
  rollSessionCookie(request, response);
  return response;
}

export const config = {
  // Not for static files, images or /api/auth, which sets its own cookies.
  matcher: ["/((?!api/auth|_next/static|_next/image|flags/|favicon.ico).*)"],
};
