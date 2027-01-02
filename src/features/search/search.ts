// Search (#91, TKT-08, baseline §1d): one box finds tickets, by number or by the words in their subject and messages,
// internal notes included, and customers by name or email. Postgres's own full-text search, no other service. It takes
// the signed-in staff member's own workspace database (requireWorkspace), so nothing from another workspace is found.
// A customer's search of their own requests (#520, src/features/portal/requests.ts) is another query, which shares hasWord and numberIn.
import { and, count, desc, eq, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { customer, message, ticket, wordsOf } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { customerOrder, type CustomerRow } from "@/features/customers/customers";
import type { InboxRow } from "@/features/tickets/inbox-list";
import { excerpt, hasEveryWord, searchText, searchWords, type ExcerptPart } from "./search-text";

/** Each group shows its first 50, and how many there are (owner, 24 Dec 2026). */
export const SHOWN = 50;

/** excerpt: the matching words from a message, when that is why it was found; null when its subject or number says so. */
export type FoundTicket = InboxRow & { excerpt: ExcerptPart[] | null };

export type SearchResults = {
  /** The ticket with the number searched for, then the most recently updated first. */
  tickets: { total: number; rows: FoundTicket[] };
  /** A to Z, as the Customers list. */
  customers: { total: number; rows: CustomerRow[] };
};

/** Text with a word starting like this one. A word is only letters and digits (searchWords), so the quotes hold it. */
const startsWith = (words: string[], join: "&" | "|") => sql`to_tsquery('simple', ${words.map((word) => `'${word}':*`).join(` ${join} `)})`;

/** Whether a text has a word starting like this one. column: a ticket's subject or a message's body, as only those have an index for it. */
export const hasWord = (column: typeof ticket.subject | typeof message.body, word: string): SQL => sql`${wordsOf(column)} @@ ${startsWith([word], "&")}`;

/** The tickets with this word in their subject or any message. */
const ticketsWith = (db: WorkspaceDb, word: string) =>
  inArray(
    ticket.id,
    db
      .select({ id: ticket.id })
      .from(ticket)
      .where(hasWord(ticket.subject, word))
      .union(
        db
          .select({ id: message.ticketId })
          .from(message)
          .where(hasWord(message.body, word)),
      ),
  );

/** The ticket number a search asks for: "12" or "#12". None when it isn't one, or is past what a number can be. */
export function numberIn(text: string): number | null {
  const number = /^#?(\d{1,10})$/.exec(text)?.[1];
  return number && Number(number) <= 2_147_483_647 ? Number(number) : null;
}

/** Customers with this text anywhere in their name or email. LIKE's own symbols count as text. */
function named(part: string): SQL {
  const pattern = `%${part.replace(/[\\%_]/g, "\\$&")}%`;
  return sql`(${customer.name} ilike ${pattern} or ${customer.email} ilike ${pattern})`;
}

/**
 * What a search finds (rules: owner, 24 Dec 2026). A ticket: its number is the one asked for, or every word is
 * somewhere in its subject and messages, in any order, ignoring case; the start of a word is enough. A customer: every
 * part of the search between spaces is somewhere in their name or email. An empty search finds nothing, and no search
 * finds a deleted ticket.
 */
export async function search(db: WorkspaceDb, asked: string): Promise<SearchResults> {
  const text = searchText(asked);
  const words = searchWords(text);
  // No words, only symbols: no ticket. Without this, "every word" would be true of all of them.
  if (!text) return { tickets: { total: 0, rows: [] }, customers: { total: 0, rows: [] } };
  const [tickets, customers] = await Promise.all([words.length ? findTickets(db, words, numberIn(text)) : { total: 0, rows: [] }, findCustomers(db, text)]);
  return { tickets, customers };
}

async function findTickets(db: WorkspaceDb, words: string[], number: number | null): Promise<SearchResults["tickets"]> {
  const hasNumber = number === null ? undefined : eq(ticket.number, number);
  // A deleted ticket is never found, by its number or its words (#92).
  const matches = and(isNull(ticket.deletedAt), or(hasNumber, and(...words.map((word) => ticketsWith(db, word)))));
  const [[{ total }], rows] = await Promise.all([
    db.select({ total: count() }).from(ticket).where(matches),
    db
      .select({
        id: ticket.id,
        number: ticket.number,
        subject: ticket.subject,
        status: ticket.status,
        priority: ticket.priority,
        assigneeId: ticket.assigneeId,
        updatedAt: ticket.updatedAt,
        customer: { name: customer.name, email: customer.email },
      })
      .from(ticket)
      .innerJoin(customer, eq(ticket.customerId, customer.id))
      .where(matches)
      .orderBy(...(hasNumber ? [desc(hasNumber)] : []), desc(ticket.updatedAt), desc(ticket.number))
      .limit(SHOWN),
  ]);
  const byText = rows.filter((row) => row.number !== number && !hasEveryWord(row.subject, words)).map((row) => row.id);
  const messages = await bestMessages(db, byText, words);
  return {
    total,
    rows: rows.map((row) => {
      const body = messages.get(row.id);
      return { ...row, excerpt: body === undefined ? null : excerpt(body, words) };
    }),
  };
}

/** For each of these tickets, the message with the most of the words, the newest if two tie: its text, by ticket ID. */
async function bestMessages(db: WorkspaceDb, ticketIds: string[], words: string[]): Promise<Map<string, string>> {
  if (!ticketIds.length) return new Map();
  const found = wordsOf(message.body);
  const howMany = sql.join(
    words.map((word) => sql`(${found} @@ ${startsWith([word], "&")})::int`),
    sql` + `,
  );
  const rows = await db
    .selectDistinctOn([message.ticketId], { ticketId: message.ticketId, body: message.body })
    .from(message)
    .where(and(inArray(message.ticketId, ticketIds), sql`${found} @@ ${startsWith(words, "|")}`))
    .orderBy(message.ticketId, desc(howMany), desc(message.createdAt), desc(message.id));
  return new Map(rows.map((row) => [row.ticketId, row.body]));
}

async function findCustomers(db: WorkspaceDb, text: string): Promise<SearchResults["customers"]> {
  const matches = and(...text.split(" ").map(named));
  const [[{ total }], rows] = await Promise.all([
    db.select({ total: count() }).from(customer).where(matches),
    db
      .select({ id: customer.id, name: customer.name, email: customer.email, suspendedAt: customer.suspendedAt })
      .from(customer)
      .where(matches)
      .orderBy(...customerOrder)
      .limit(SHOWN),
  ]);
  return { total, rows };
}
