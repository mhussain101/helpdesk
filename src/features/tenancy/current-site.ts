import "server-only";
import { cookies, headers } from "next/headers";
import type { MainDb } from "@/db/client";
import { checkAddress } from "@/features/auth/workspace-address";
import { helpdeskAt } from "./old-subdomains";
import { deployment, PREVIEW_WORKSPACE_COOKIE, requestHost, siteFor, type Site } from "./site";

/** The site this request is for: the root site, or a workspace's subdomain (on a preview, the remembered one). */
export async function currentSite(): Promise<Site> {
  const previewWorkspace = (await cookies()).get(PREVIEW_WORKSPACE_COOKIE)?.value;
  return siteFor({ ...deployment(), host: requestHost(await headers()), previewWorkspace });
}

/**
 * Whether a helpdesk is at this subdomain: a workspace has it, an unfinished sign-up holds it, or a workspace left it in
 * the last 90 days (#152). Reserved and malformed names never are.
 */
export async function helpdeskExists(main: MainDb, subdomain: string): Promise<boolean> {
  return !checkAddress(subdomain) && (await helpdeskAt(main, subdomain)) !== null;
}

export const NO_HELPDESK = "There's no helpdesk at this address";
