import { NextResponse, type NextRequest } from "next/server";
import { getCustomerAuth } from "@/features/customer-logins/auth";
import { WAITING_COOKIE } from "@/features/customer-logins/current-customer";
import { openSignUpLink } from "@/features/customer-logins/customer-logins";
import { requestHost } from "@/features/tenancy/site";
import { requirePublicWorkspace } from "@/features/workspaces/public-workspace";

// The link in a customer's confirm email (#479): makes their login, signs in the browser that signed up, and goes on to the business's
// page. Any other browser, and any browser that opens it again, gets the sign-in page with the email filled in, not signed in (#480).
export async function GET(request: NextRequest) {
  const { db } = await requirePublicWorkspace();
  const opened = await openSignUpLink(
    { db, auth: getCustomerAuth(db), headers: request.headers },
    { token: request.nextUrl.searchParams.get("token") ?? "", waiting: request.cookies.get(WAITING_COOKIE)?.value },
  );
  // request.nextUrl names the server's own address, not the subdomain the browser asked for: stay on the latter.
  const here = `${request.nextUrl.protocol}//${requestHost(request.headers) ?? request.nextUrl.host}`;
  const to =
    opened.outcome === "gone"
      ? "/portal/confirm/gone"
      : opened.outcome === "confirmed"
        ? `/portal/sign-in?verified=1&email=${encodeURIComponent(opened.email)}`
        : "/";
  const response = NextResponse.redirect(new URL(to, here));
  // Only when this link was what the browser waited for: it may still wait on another sign-up.
  if (opened.outcome === "signed-in") response.cookies.delete({ name: WAITING_COOKIE, path: "/portal" });
  return response;
}
