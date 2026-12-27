import { NextResponse, type NextRequest } from "next/server";
import { getMainDb, getRegionDb } from "@/db/client";
import { verifyLink, PENDING_COOKIE } from "@/features/auth/verification";
import { deployment, previewWorkspaceCookie, workspaceOrigin } from "@/features/tenancy/site";
import { getWorkspaceDirectory } from "@/features/workspaces/directory";

// The link in the verification email, on the root site. Makes the workspace's database, with the person's login in it
// (#215). The browser that signed up is handed over to its subdomain, which signs it in (#78); any other browser gets the
// subdomain's sign-in page. When the database can't be made, the root sign-in page says so and the link works again later.
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const result = await verifyLink(
    { regionDbs: getRegionDb, main: await getMainDb(), workspaces: await getWorkspaceDirectory(), headers: request.headers },
    { region: searchParams.get("region"), token: searchParams.get("token") ?? "", cookie: request.cookies.get(PENDING_COOKIE)?.value },
  );
  const here = deployment();
  let target: URL;
  if (result.status === "hand-over") {
    target = new URL(`${workspaceOrigin(result.subdomain, here)}/verify-email/handover?token=${encodeURIComponent(result.handover)}`);
  } else if (result.status === "verified") {
    target = new URL(`${workspaceOrigin(result.subdomain, here)}/sign-in?verified=1&email=${encodeURIComponent(result.email)}`);
  } else {
    target = new URL(`/sign-in?error=${result.status === "invalid" ? "invalid-link" : result.status}`, request.nextUrl);
  }
  const response = NextResponse.redirect(target);
  if ("subdomain" in result) {
    // Only when this link was what the browser waited for: it may still wait on another sign-up (#216).
    if (result.status === "hand-over") response.cookies.delete(PENDING_COOKIE);
    // A preview has no subdomains: it remembers the workspace instead, on its own address.
    if (here.preview) response.cookies.set(previewWorkspaceCookie(result.subdomain));
  }
  return response;
}
