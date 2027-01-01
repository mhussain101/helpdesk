import { NextResponse, type NextRequest } from "next/server";
import { getCustomerAuth } from "@/features/customer-logins/auth";
import { WAITING_COOKIE } from "@/features/customer-logins/current-customer";
import { openSignUpLink } from "@/features/customer-logins/customer-logins";
import { requestHost } from "@/features/tenancy/site";
import { requirePublicWorkspace } from "@/features/workspaces/public-workspace";

// The link in a customer's confirm email (#479): makes their login, signs in the browser that signed up, and goes on to the business's
// page. Any other browser sees that page too, not signed in, until the customers' sign-in page is there (#480).
export async function GET(request: NextRequest) {
  const { db } = await requirePublicWorkspace();
  const opened = await openSignUpLink(
    { db, auth: getCustomerAuth(db), headers: request.headers },
    { token: request.nextUrl.searchParams.get("token") ?? "", waiting: request.cookies.get(WAITING_COOKIE)?.value },
  );
  // request.nextUrl names the server's own address, not the subdomain the browser asked for: stay on the latter.
  const here = `${request.nextUrl.protocol}//${requestHost(request.headers) ?? request.nextUrl.host}`;
  const response = NextResponse.redirect(new URL(opened === "gone" ? "/portal/confirm/gone" : "/", here));
  // Only when this link was what the browser waited for: it may still wait on another sign-up.
  if (opened === "signed-in") response.cookies.delete({ name: WAITING_COOKIE, path: "/portal" });
  return response;
}
