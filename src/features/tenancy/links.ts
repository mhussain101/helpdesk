// Links in emails to a staff member's own workspace (#78): password reset and account locked, and an unfinished
// sign-up's "You already have an account". They open the workspace's subdomain of the day.
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { user, workspaceList } from "@/db/schema";
import { deployment, workspaceOrigin } from "./site";

/** The root site when there is no such workspace. */
const linkAt = (slug: string | undefined, pathAndQuery: string) => {
  const here = deployment();
  return `${slug ? workspaceOrigin(slug, here) : new URL(here.rootUrl).origin}${pathAndQuery}`;
};

/** pathAndQuery at this workspace, e.g. /forgot-password. */
export async function workspaceLink(db: Db, workspaceId: string, pathAndQuery: string): Promise<string> {
  const [found] = await db.select({ slug: workspaceList.slug }).from(workspaceList).where(eq(workspaceList.id, workspaceId));
  return linkAt(found?.slug, pathAndQuery);
}

/** pathAndQuery at the workspace held by the unfinished sign-up with this email. */
export async function signUpLink(db: Db, email: string, pathAndQuery: string): Promise<string> {
  const [found] = await db
    .select({ slug: workspaceList.slug })
    .from(user)
    .innerJoin(workspaceList, eq(workspaceList.id, user.workspaceId))
    .where(eq(user.email, email));
  return linkAt(found?.slug, pathAndQuery);
}
