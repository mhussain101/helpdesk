// Upload links (#505, "Upload link" in CONTEXT.md, docs/requirements/later/portal.md): a link that an agent sends with a public reply, to a
// page where whoever has it sends files for that one ticket, with no sign-in. This area owns the link's table and every rule about when one
// works; the reply, its email and the page only call it. It takes one workspace's database, so a link works only at its own subdomain.
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { ticket, uploadLink, type customer } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { isSampleCustomer } from "@/features/customers/sample-customer";
import { deployment, workspaceOrigin } from "@/features/tenancy/site";
import { UPLOAD_LINK_DAYS } from "./upload-link-words";

const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");

/** Whether a reply to this customer can carry an upload link: not to a suspended or the sample customer, who are emailed nothing. */
export const canBeSentUploadLink = ({ email, suspendedAt }: Pick<typeof customer.$inferSelect, "email" | "suspendedAt">) => suspendedAt === null && !isSampleCustomer(email);

/**
 * Makes the link of a reply that is being emailed now, and ends any other of its ticket. It is only in what this returns: what is kept can't
 * be turned back into it. until: when it stops working.
 */
export async function makeUploadLink(
  { db, workspace }: { db: Pick<WorkspaceDb, "insert">; workspace: { slug: string } },
  on: { ticketId: string; messageId: string },
  now: Date,
): Promise<{ link: string; until: Date }> {
  const token = randomBytes(32).toString("base64url");
  const until = new Date(now.getTime() + UPLOAD_LINK_DAYS * 24 * 60 * 60 * 1000);
  const made = { messageId: on.messageId, tokenHash: hashOf(token), madeAt: now, expiresAt: until };
  await db
    .insert(uploadLink)
    .values({ ticketId: on.ticketId, ...made })
    .onConflictDoUpdate({ target: uploadLink.ticketId, set: made });
  return { link: `${workspaceOrigin(workspace.slug, deployment())}/send-files?token=${token}`, until };
}

/** What the page of a link says of its request, and all it may say; null when the link doesn't work, or never existed. Opening it changes nothing. */
export async function openUploadLink(db: Pick<WorkspaceDb, "select">, token: string, now = new Date()): Promise<{ subject: string; number: number } | null> {
  const [found] = await db
    .select({ subject: ticket.subject, number: ticket.number })
    .from(uploadLink)
    .innerJoin(ticket, eq(uploadLink.ticketId, ticket.id))
    .where(and(eq(uploadLink.tokenHash, hashOf(token)), gt(uploadLink.expiresAt, now)));
  return found ?? null;
}
