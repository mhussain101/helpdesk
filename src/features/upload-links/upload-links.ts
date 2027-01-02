// Upload links (#505, "Upload link" in CONTEXT.md, docs/requirements/later/portal.md): a link that an agent sends with a public reply, to a
// page where whoever has it sends files for that one ticket, with no sign-in. This area owns the link's table and every rule about when one
// works; the reply, its email and the page only call it. It takes one workspace's database, so a link works only at its own subdomain.
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, lt, or } from "drizzle-orm";
import { customer, ticket, uploadLink } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { isSampleCustomer } from "@/features/customers/sample-customer";
import { STORAGE_MAX_BYTES } from "@/features/files/file-rules";
import { storageUsed } from "@/features/files/storage-used";
import { deployment, workspaceOrigin } from "@/features/tenancy/site";
import { UPLOAD_LINK_DAYS } from "./upload-link-words";

export const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");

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
  const made = { messageId: on.messageId, tokenHash: hashOf(token), madeAt: now, expiresAt: until, usedAt: null };
  await db
    .insert(uploadLink)
    .values({ ticketId: on.ticketId, ...made })
    .onConflictDoUpdate({ target: uploadLink.ticketId, set: made });
  return { link: `${workspaceOrigin(workspace.slug, deployment())}/send-files?token=${token}`, until };
}

/**
 * Nothing was sent by the link that is there now. A mark from before it was made is of the link it replaced: the app's version before #506,
 * which a rollback brings back, doesn't clear it.
 */
const unused = or(isNull(uploadLink.usedAt), lt(uploadLink.usedAt, uploadLink.madeAt));

/** The request that a link is for, and its customer, or null when the link doesn't work, or never existed: the only place that decides it. */
export async function requestOf(db: Pick<WorkspaceDb, "select">, token: string, now: Date) {
  const [found] = await db
    .select({ ticketId: ticket.id, subject: ticket.subject, number: ticket.number, customerId: ticket.customerId })
    .from(uploadLink)
    .innerJoin(ticket, eq(uploadLink.ticketId, ticket.id))
    .innerJoin(customer, eq(ticket.customerId, customer.id))
    .where(and(eq(uploadLink.tokenHash, hashOf(token)), unused, gt(uploadLink.expiresAt, now), isNull(ticket.deletedAt), isNull(customer.suspendedAt)));
  return found ?? null;
}

/**
 * What the page of a link says of its request, and all it may say; null when the link doesn't work, or never existed. Opening it changes
 * nothing. full: the workspace has no room left for files.
 */
export async function openUploadLink(db: Pick<WorkspaceDb, "select">, token: string, now = new Date()): Promise<{ subject: string; number: number; full: boolean } | null> {
  const found = await requestOf(db, token, now);
  return found && { subject: found.subject, number: found.number, full: (await storageUsed(db, now)) >= STORAGE_MAX_BYTES };
}

/** Uses a link up, as it is good for one sending. False when a newer link has taken its place meanwhile. */
export async function useUp(tx: Pick<WorkspaceDb, "update">, token: string, now: Date): Promise<boolean> {
  const used = await tx.update(uploadLink).set({ usedAt: now }).where(and(eq(uploadLink.tokenHash, hashOf(token)), unused)).returning({ ticketId: uploadLink.ticketId });
  return used.length > 0;
}
