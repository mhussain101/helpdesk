// Links in emails to a staff member's own workspace (#78): password reset, account locked, "You already have an
// account". They open the person's subdomain, or the root site for someone with no workspace.
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { member, organization, user } from "@/db/schema";
import { deployment, workspaceOrigin } from "./site";

/** pathAndQuery at the workspace of the person with this email (or user id), e.g. /forgot-password. */
export async function staffLink(db: Db, who: { email: string } | { userId: string }, pathAndQuery: string): Promise<string> {
  const [found] = await db
    .select({ slug: organization.slug })
    .from(user)
    .innerJoin(member, eq(member.userId, user.id))
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where("email" in who ? eq(user.email, who.email) : eq(user.id, who.userId))
    .limit(1);
  const here = deployment();
  return `${found ? workspaceOrigin(found.slug, here) : new URL(here.rootUrl).origin}${pathAndQuery}`;
}
