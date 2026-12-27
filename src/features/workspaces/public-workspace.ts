import "server-only";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { getMainDb } from "@/db/client";
import { currentSite } from "@/features/tenancy/current-site";
import { getWorkspaceDirectory } from "./directory";
import { findPublicWorkspace, type PublicWorkspace } from "./workspaces";

/** The workspace at this request's subdomain, for its page's title and content alike. Null if there is none. */
export const publicWorkspace = cache(async (): Promise<PublicWorkspace | null> => {
  // Which site depends on the request: look it up per request, never at build time.
  await connection();
  const site = await currentSite();
  if (site.kind === "root") return null;
  return findPublicWorkspace({ main: await getMainDb(), workspaces: await getWorkspaceDirectory() }, site.subdomain);
});

/**
 * As publicWorkspace, for a customer's page or action: the only way one reaches a workspace (#141). Answers "There's no
 * helpdesk at this address" at a subdomain without one, and "not found" on the root site, which has no customer pages.
 */
export async function requirePublicWorkspace(): Promise<PublicWorkspace> {
  const found = await publicWorkspace();
  if (found) return found;
  if ((await currentSite()).kind === "root") notFound();
  redirect("/no-helpdesk");
}
