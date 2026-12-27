import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { getMainDb } from "@/db/client";
import { currentSite } from "@/features/tenancy/current-site";
import { getWorkspaceDirectory } from "./directory";
import { findWorkspace, type OpenWorkspace } from "./workspaces";

/**
 * The workspace whose staff sign in at this request's subdomain (#215). Null on the root site, where nobody is signed
 * in, at an unfinished sign-up's subdomain, which has no staff yet, and at one its workspace has left.
 */
export const staffWorkspaceHere = cache(async (): Promise<OpenWorkspace | null> => {
  // Which site depends on the request: look it up per request, never at build time.
  await connection();
  const site = await currentSite();
  if (site.kind === "root") return null;
  const found = await findWorkspace({ main: await getMainDb(), workspaces: await getWorkspaceDirectory() }, site.subdomain);
  return found?.slug === site.subdomain ? found : null;
});
