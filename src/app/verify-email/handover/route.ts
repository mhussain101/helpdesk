import { NextResponse, type NextRequest } from "next/server";
import { takeHandover } from "@/features/auth/handover";
import { requestHost } from "@/features/tenancy/site";
import { staffWorkspaceHere } from "@/features/workspaces/staff-workspace";
import { getStaffAuth } from "@/lib/auth";

// At the workspace's subdomain: the one-time link from /verify-email, which signs the browser that signed up in here
// (#78). Works once, for 60 seconds, in that browser only; anything else gets the sign-in page's invalid-link notice.
export async function GET(request: NextRequest) {
  const workspace = await staffWorkspaceHere();
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const ok = workspace && (await takeHandover({ auth: await getStaffAuth(workspace), db: workspace.db, headers: request.headers }, { token }));
  // request.nextUrl names the server's own address, not the subdomain the browser asked for: stay on the latter.
  const here = `${request.nextUrl.protocol}//${requestHost(request.headers) ?? request.nextUrl.host}`;
  return NextResponse.redirect(new URL(ok ? "/inbox" : "/sign-in?error=invalid-link", here));
}
