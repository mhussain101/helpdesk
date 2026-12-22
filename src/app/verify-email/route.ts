import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { verifyLink, PENDING_COOKIE } from "@/features/auth/verification";
import { getWorkspaceDirectory } from "@/features/workspaces/directory";
import { getAuth } from "@/lib/auth";

// The link in the verification email. Signs in only the browser that signed up, and makes the workspace's database.
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const result = await verifyLink(
    { auth: await getAuth(), db: await getDb(), workspaces: await getWorkspaceDirectory(), headers: request.headers },
    { token, secret: request.cookies.get(PENDING_COOKIE)?.value },
  );
  const target =
    result.status === "signed-in"
      ? new URL("/inbox", request.nextUrl)
      : result.status === "verified"
        ? new URL(`/sign-in?verified=1&email=${encodeURIComponent(result.email)}`, request.nextUrl)
        : new URL("/sign-in?error=invalid-link", request.nextUrl);
  const response = NextResponse.redirect(target);
  if (result.status !== "invalid") response.cookies.delete(PENDING_COOKIE);
  return response;
}
