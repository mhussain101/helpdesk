import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { verifyLink, PENDING_COOKIE } from "@/features/auth/verification";
import { deployment, PREVIEW_WORKSPACE_COOKIE, workspaceOrigin } from "@/features/tenancy/site";
import { getWorkspaceDirectory } from "@/features/workspaces/directory";
import { getAuth } from "@/lib/auth";

// The link in the verification email, on the root site. Makes the workspace's database. The browser that signed up
// is handed over to its subdomain, which signs it in (#78); any other browser gets the subdomain's sign-in page.
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const result = await verifyLink(
    { auth: await getAuth(), db: await getDb(), workspaces: await getWorkspaceDirectory(), headers: request.headers },
    { token, secret: request.cookies.get(PENDING_COOKIE)?.value },
  );
  const here = deployment();
  let target: URL;
  if (result.status === "hand-over") {
    target = new URL(`${workspaceOrigin(result.subdomain, here)}/verify-email/handover?token=${encodeURIComponent(result.handover)}`);
  } else if (result.status === "verified" && result.subdomain) {
    target = new URL(`${workspaceOrigin(result.subdomain, here)}/sign-in?verified=1&email=${encodeURIComponent(result.email)}`);
  } else if (result.status === "verified") {
    target = new URL(`/sign-in?verified=1&email=${encodeURIComponent(result.email)}`, request.nextUrl);
  } else {
    target = new URL("/sign-in?error=invalid-link", request.nextUrl);
  }
  const response = NextResponse.redirect(target);
  if (result.status !== "invalid") response.cookies.delete(PENDING_COOKIE);
  // A preview has no subdomains: it remembers the workspace instead, on its own address.
  if (here.preview && result.status !== "invalid" && result.subdomain) {
    response.cookies.set(PREVIEW_WORKSPACE_COOKIE, result.subdomain, { httpOnly: true, sameSite: "lax", secure: true, path: "/" });
  }
  return response;
}
