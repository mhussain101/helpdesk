import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { takeHandover } from "@/features/auth/handover";
import { currentSite } from "@/features/tenancy/current-site";
import { requestHost } from "@/features/tenancy/site";
import { getAuth } from "@/lib/auth";

// At the workspace's subdomain: the one-time link from /verify-email, which signs the browser that signed up in here
// (#78). Works once, for 60 seconds, in that browser only; anything else gets the sign-in page's invalid-link notice.
export async function GET(request: NextRequest) {
  const site = await currentSite();
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const ok =
    site.kind === "workspace" &&
    (await takeHandover({ auth: await getAuth(), db: await getDb(), headers: request.headers }, { token, subdomain: site.subdomain }));
  // request.nextUrl names the server's own address, not the subdomain the browser asked for: stay on the latter.
  const here = `${request.nextUrl.protocol}//${requestHost(request.headers) ?? request.nextUrl.host}`;
  return NextResponse.redirect(new URL(ok ? "/inbox" : "/sign-in?error=invalid-link", here));
}
