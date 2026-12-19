import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { member, organization } from "@/db/schema";
import { getAuth } from "@/lib/auth";

export type CurrentUser = {
  id: string;
  email: string;
  workspace: { id: string; name: string; slug: string; role: string } | null;
};

/** The signed-in user and their workspace, or a redirect to sign-in. */
export async function requireUser(): Promise<CurrentUser> {
  // Read the request first: that marks the page as per-request, so the build never opens a database.
  const requestHeaders = await headers();
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) redirect("/sign-in");

  const db = await getDb();
  const [workspace] = await db
    .select({ id: organization.id, name: organization.name, slug: organization.slug, role: member.role })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(eq(member.userId, session.user.id))
    .limit(1);

  return { id: session.user.id, email: session.user.email, workspace: workspace ?? null };
}
