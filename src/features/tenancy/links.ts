// Links in emails to a staff member's own workspace (#78): password reset and account locked. They open the workspace's
// subdomain of the day.
import type { MainDb } from "@/db/client";
import { workspace } from "@/db/workspace-list";
import { deployment, workspaceOrigin } from "./site";

/** pathAndQuery at this workspace, e.g. /forgot-password. On the root site when there is no such workspace. */
export async function workspaceLink(main: MainDb, workspaceId: string, pathAndQuery: string): Promise<string> {
  const found = await workspace(main, workspaceId);
  const here = deployment();
  return `${found ? workspaceOrigin(found.subdomain, here) : new URL(here.rootUrl).origin}${pathAndQuery}`;
}
