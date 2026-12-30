// How much of its 1 GB a workspace's files use (#201, docs/requirements/files.md). Counted from the sizes in its own database, never
// from the store: so Amazon's raw copies, and uploads that never joined a message, don't count.
//
// scripts/email-totals.mts loads this file with plain Node (#292), so what it imports as it runs carries its .ts extension.
import { and, eq, gt, isNull, or, sql } from "drizzle-orm";
import { heldFile, heldMessage, ticket, ticketFile } from "../../db/workspace-schema.ts";
import type { WorkspaceDb } from "../../db/workspaces.ts";
import { goneIfDeletedBy } from "../tickets/deleted-days.ts";

/**
 * The bytes a workspace's files use: those on tickets, a deleted one's too while it can be restored, and those on messages
 * that are held. Of a held message that became a ticket only the ticket's count.
 */
export async function storageUsed(db: Pick<WorkspaceDb, "select">, now = new Date()): Promise<number> {
  const total = (size: typeof ticketFile.size | typeof heldFile.size) => ({ bytes: sql`coalesce(sum(${size}), 0)`.mapWith(Number) });
  const [onTickets] = await db
    .select(total(ticketFile.size))
    .from(ticketFile)
    .innerJoin(ticket, eq(ticketFile.ticketId, ticket.id))
    .where(or(isNull(ticket.deletedAt), gt(ticket.deletedAt, goneIfDeletedBy(now))));
  const [held] = await db
    .select(total(heldFile.size))
    .from(heldFile)
    .innerJoin(heldMessage, eq(heldFile.heldMessageId, heldMessage.id))
    .where(and(isNull(heldMessage.ticketId), gt(heldMessage.expiresAt, now)));
  return onTickets.bytes + held.bytes;
}
