// A customer's requests, as the portal shows them to that customer (#518, docs/requirements/later/portal.md). Every function takes who is
// signed in (requireCustomer, ./require-customer.ts) and answers only about requests that are theirs. What isn't theirs, was deleted or never was
// gets one answer, so nothing tells which. Each function exported here has its row in "the wall" in requests.test.ts.
//
// What a customer reads is chosen here, column by column, and never taken from the staff's read of a ticket (getTicket): something
// that staff get later doesn't show to customers unless it is added here too.
import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { customer, message, ticket, ticketCc, ticketFile, user, type LeftOut } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { senderNameOf } from "@/features/customer-email/sender";
import type { SignedInCustomer } from "@/features/customer-logins/customer-logins";
import { customerName, isId } from "@/features/customers/customers";
import { fileLink, filesOn, type FileDeps, type ShownFile } from "@/features/files/files";
import { hasWord, numberIn } from "@/features/search/search";
import { searchWords } from "@/features/search/search-text";
import type { TicketStatus } from "@/features/tickets/labels";
import { statusMovedAt } from "@/features/tickets/ticket-change";
import { settingsOf } from "@/features/workspaces/workspaces";
import { REQUEST_STATUS, type RequestStatus } from "./request-status";
import { AT_A_TIME, type RequestsView } from "./requests-view";

/** The signed-in customer, in the database of the workspace they are signed in at. */
export type PortalCustomer = { db: WorkspaceDb; customer: Pick<SignedInCustomer, "id"> };

/**
 * Whether a request is theirs, in a query of tickets: the only place that decides it. Being copied in doesn't count. Every read goes through
 * it, and so must everything a customer does to a request.
 */
const isTheirs = ({ customer: { id } }: PortalCustomer) => and(eq(ticket.customerId, id), isNull(ticket.deletedAt));

/** The messages a customer can see: never an internal note. Named one by one, so that a new kind isn't shown until it is added. */
const isPublic = inArray(message.kind, ["customer", "reply"]);

/** lastUpdate: of the newest thing they can see on it, a public message or a change of the status they are shown (decision 168). */
export type RequestRow = { number: number; subject: string; status: RequestStatus; lastUpdate: Date };

/** showMore: how many to ask for next, or null when these are all. */
export type MyRequests = { requests: RequestRow[]; showMore: number | null };

const TICKET_STATUSES = Object.keys(REQUEST_STATUS) as TicketStatus[];

/** The requests with this word in their subject or in a message the customer can see (#520). */
const withWord = (db: WorkspaceDb, word: string) =>
  or(
    hasWord(ticket.subject, word),
    inArray(
      ticket.id,
      db
        .select({ id: message.ticketId })
        .from(message)
        .where(and(isPublic, hasWord(message.body, word))),
    ),
  );

/**
 * Their requests, the last updated first: all of them, or those with the status asked for, or that a search finds by the staff search's rules for
 * words (tickets.md, "Search"). The one whose reference is searched for comes before the rest.
 */
export async function myRequests(reader: PortalCustomer, { q, status, show }: RequestsView): Promise<MyRequests> {
  const { db } = reader;
  const words = searchWords(q);
  // Only symbols: nothing has them. Without this, "every word" would be true of every request.
  if (q && !words.length) return { requests: [], showMore: null };
  const number = numberIn(q);
  const hasNumber = number === null ? undefined : eq(ticket.number, number);
  const searched = words.length ? or(hasNumber, and(...words.map((word) => withWord(db, word)))) : undefined;
  const shown = status ? inArray(ticket.status, TICKET_STATUSES.filter((one) => REQUEST_STATUS[one] === status)) : undefined;
  const newestMessage = sql`(select max(${message.createdAt}) from ${message} where ${message.ticketId} = ${ticket.id} and ${isPublic})`;
  const lastUpdate = sql`greatest(${newestMessage}, ${statusMovedAt(REQUEST_STATUS)})`.mapWith(ticket.updatedAt);
  const found = await db
    .select({ number: ticket.number, subject: ticket.subject, status: ticket.status, lastUpdate })
    .from(ticket)
    .where(and(isTheirs(reader), shown, searched))
    .orderBy(...(hasNumber ? [desc(hasNumber)] : []), desc(lastUpdate), desc(ticket.number))
    .limit(show + 1);
  return {
    requests: found.slice(0, show).map((row) => ({ ...row, status: REQUEST_STATUS[row.status] })),
    showMore: found.length > show ? show + AT_A_TIME : null,
  };
}

/**
 * by: the customer themselves, a staff member, or anyone else: a CC, now or before, or the customer it belonged to before, if they were kept as
 * a CC (else their messages became the new customer's: tickets.md, "Change customer"). name: what heads it. files: those on it, in order, each
 * opened by openFile. leftOut: those sent with it that weren't kept.
 */
export type RequestMessage = { id: string; by: "you" | "staff" | "cc"; name: string; body: string; at: Date; files: ShownFile[]; leftOut: LeftOut[] };

/** copiedIn: its CCs' addresses, in the order they were added. messages: the oldest first. */
export type OpenRequest = { number: number; subject: string; status: RequestStatus; copiedIn: string[]; messages: RequestMessage[] };

/** One of their requests, by its reference as the page's address has it, or null: "We can't find that request". */
export async function openRequest(reader: PortalCustomer, reference: string): Promise<OpenRequest | null> {
  // A longer number is no ticket's, and too big for the database to compare.
  if (!/^[1-9]\d{0,8}$/.test(reference)) return null;
  const { db } = reader;
  const [found] = await db
    .select({ id: ticket.id, number: ticket.number, subject: ticket.subject, status: ticket.status })
    .from(ticket)
    .where(and(eq(ticket.number, Number(reference)), isTheirs(reader)));
  if (!found) return null;
  const { id, ...request } = found;
  const [written, ccs, settings, files] = await Promise.all([
    db
      .select({
        id: message.id,
        kind: message.kind,
        body: message.body,
        at: message.createdAt,
        leftOut: message.leftOut,
        writer: { id: customer.id, name: customer.name, email: customer.email },
        agent: { firstName: user.firstName },
      })
      .from(message)
      .leftJoin(customer, eq(customer.id, message.customerId))
      .leftJoin(user, eq(user.id, message.addedBy))
      .where(and(eq(message.ticketId, id), isPublic))
      .orderBy(asc(message.createdAt), asc(message.id)),
    db
      .select({ email: customer.email })
      .from(ticketCc)
      .innerJoin(customer, eq(customer.id, ticketCc.customerId))
      .where(eq(ticketCc.ticketId, id))
      .orderBy(asc(ticketCc.seq)),
    settingsOf(db),
    filesOn(db, id),
  ]);
  const messages = written.map(({ kind, writer, agent, leftOut, ...shown }): RequestMessage => {
    // By its message, so a file on an internal note is never among them.
    const common = { ...shown, files: files.get(shown.id) ?? [], leftOut: leftOut ?? [] };
    // As their emails are signed: the first name alone, and only the business for someone who has left.
    if (kind === "reply" || !writer) return { ...common, by: "staff", name: [agent?.firstName, senderNameOf(settings)].filter(Boolean).join(" · ") };
    return writer.id === reader.customer.id ? { ...common, by: "you", name: "You" } : { ...common, by: "cc", name: customerName(writer) };
  });
  return { ...request, status: REQUEST_STATUS[request.status], copiedIn: ccs.map(({ email }) => email), messages };
}

/**
 * An address that opens this file for 5 minutes, or null when it isn't on a message they can see of a request that is theirs. However old it is:
 * the 30 days are only for the links in emails.
 */
export async function openFile(reader: PortalCustomer, files: FileDeps, id: string): Promise<string | null> {
  if (!isId(id)) return null;
  const [theirs] = await reader.db
    .select({ id: ticketFile.id })
    .from(ticketFile)
    .innerJoin(ticket, eq(ticket.id, ticketFile.ticketId))
    .innerJoin(message, eq(message.id, ticketFile.messageId))
    .where(and(eq(ticketFile.id, id), isTheirs(reader), isPublic));
  return theirs ? fileLink(reader.db, files, id) : null;
}
