// A customer's tickets: all of them, for their page (#85), and the others beside an open one (#88).
import { and, desc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { ticket, ticketCc } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import type { InboxRow } from "./inbox-list";
import type { OpenTicket } from "./open-ticket";

export type CustomerTicket = Pick<InboxRow, "id" | "number" | "subject" | "status" | "updatedAt">;

const customerTicketColumns = { id: ticket.id, number: ticket.number, subject: ticket.subject, status: ticket.status, updatedAt: ticket.updatedAt };

/** All of a customer's tickets, and those they are a CC on (cc, #192), but deleted ones, whatever their status, for their page (#85): the newest first, by number (owner, 23 Dec 2026). */
export async function customerTickets(db: WorkspaceDb, customerId: string): Promise<(CustomerTicket & { cc: boolean })[]> {
  const copiedOn = db.select({ id: ticketCc.ticketId }).from(ticketCc).where(eq(ticketCc.customerId, customerId));
  return db
    .select({ ...customerTicketColumns, cc: sql<boolean>`${ticket.customerId} <> ${customerId}` })
    .from(ticket)
    .where(and(or(eq(ticket.customerId, customerId), inArray(ticket.id, copiedOn)), isNull(ticket.deletedAt)))
    .orderBy(desc(ticket.number));
}

/** The open ticket's customer's other tickets but deleted ones, whatever their status, most recently updated first (#88). */
export async function otherTickets(db: WorkspaceDb, open: Pick<OpenTicket, "id" | "customerId">): Promise<CustomerTicket[]> {
  return db
    .select(customerTicketColumns)
    .from(ticket)
    .where(and(eq(ticket.customerId, open.customerId), ne(ticket.id, open.id), isNull(ticket.deletedAt)))
    .orderBy(desc(ticket.updatedAt), desc(ticket.number));
}
