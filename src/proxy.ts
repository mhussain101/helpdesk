import { NextResponse, type NextRequest } from "next/server";
import { getMainDb } from "@/db/client";
import { rollSessionCookie } from "@/features/auth/session-cookie";
import { rollCustomerSessionCookie } from "@/features/customer-logins/session-cookie";
import { oldSubdomainRedirect } from "@/features/tenancy/old-subdomain-redirect";

// Runs before every page and server action. Takes a page opened at a workspace's old subdomain to the new one (#152), and
// rolls the session cookies of staff (#13) and customers (#480); it decides nothing about access.
export async function proxy(request: NextRequest) {
  const redirect = await oldSubdomainRedirect(getMainDb, request);
  if (redirect) return redirect;
  const response = NextResponse.next();
  rollSessionCookie(request, response);
  rollCustomerSessionCookie(request, response);
  return response;
}

export const config = {
  // Not for static files, images, /api/auth, which sets its own cookies, or /api/file-store, whose uploads are bigger than
  // what a proxy lets through.
  matcher: ["/((?!api/auth|api/file-store|_next/static|_next/image|flags/|favicon.ico).*)"],
};
