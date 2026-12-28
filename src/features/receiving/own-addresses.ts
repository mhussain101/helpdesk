// Whose an email address is: the helpdesk's own, or a staff member's. An email from one is held (#150), and neither is ever a CC (#192).
import { eq, sql } from "drizzle-orm";
import type { MainDb } from "@/db/client";
import { user } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { helpdeskAt } from "@/features/tenancy/old-subdomains";
import { subdomainOfAddress } from "@/features/workspace-mail/workspace-mail";

/** Whether an address (in lower case) is one of this workspace's own: its built-in one, or that of a subdomain it left (#152). */
export async function isOwnAddress(main: MainDb, { slug, region }: { slug: string; region: string }, address: string, now = new Date()): Promise<boolean> {
  const subdomain = subdomainOfAddress(address, region);
  return subdomain !== null && (await helpdeskAt(main, subdomain, now)) === slug;
}

/** Whether an address (in lower case) is one that a staff member of this workspace signs in with. */
export async function isStaffAddress(db: Pick<WorkspaceDb, "select">, address: string): Promise<boolean> {
  const [staff] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(sql`lower(${user.email})`, address))
    .limit(1);
  return staff !== undefined;
}
