// Links in emails to a staff member's own workspace (#78): password reset and account locked. They open the workspace's
// subdomain of the day.
import { eq } from "drizzle-orm";
import type { MainDb } from "@/db/client";
import { workspaceList } from "@/db/main-schema";
import { deployment, workspaceOrigin } from "./site";

/** pathAndQuery at this workspace, e.g. /forgot-password. On the root site when there is no such workspace. */
export async function workspaceLink(main: MainDb, workspaceId: string, pathAndQuery: string): Promise<string> {
  const [found] = await main.select({ slug: workspaceList.slug }).from(workspaceList).where(eq(workspaceList.id, workspaceId));
  const here = deployment();
  return `${found ? workspaceOrigin(found.slug, here) : new URL(here.rootUrl).origin}${pathAndQuery}`;
}
