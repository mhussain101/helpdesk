// The old subdomain takes everyone to the same page at the new one (#152, baseline §1g, §1k). src/proxy.ts asks this
// before every page, so emailed links and bookmarks keep working whatever page they open.
import { NextResponse, type NextRequest } from "next/server";
import type { MainDb } from "@/db/client";
import { at } from "@/db/workspace-list";
import { deployment, PREVIEW_WORKSPACE_COOKIE, previewWorkspaceCookie, requestHost, siteFor, workspaceOrigin } from "./site";

/**
 * The redirect for a page opened at a subdomain its workspace left in the last 90 days, or null. Not for a form being
 * sent (a POST), which a browser can't take along to another address: its action still finds the workspace. A temporary
 * redirect, since the owner can switch back. main: opened only at a workspace's subdomain.
 */
export async function oldSubdomainRedirect(main: () => Promise<MainDb>, request: NextRequest): Promise<NextResponse | null> {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const here = deployment();
  const host = requestHost(request.headers);
  const site = siteFor({ ...here, host, previewWorkspace: request.cookies.get(PREVIEW_WORKSPACE_COOKIE)?.value });
  if (site.kind === "root") return null;
  const found = await at(await main(), site.subdomain);
  if (!found?.movedFrom) return null;
  const { subdomain } = found.workspace;
  const { pathname, search, protocol } = request.nextUrl;
  // A preview is all one address: it remembers the new subdomain, and opens the page again.
  const origin = here.preview && host ? `${protocol}//${host}` : workspaceOrigin(subdomain, here);
  const response = NextResponse.redirect(`${origin}${pathname}${search}`);
  if (here.preview) response.cookies.set(previewWorkspaceCookie(subdomain));
  return response;
}
