// Tables of a workspace database (ADR-0002): one Postgres database per workspace, for its customers, tickets,
// messages and history. The accounts database's tables are in schema.ts. After changing this file run
// `npm run db:generate:workspace` and commit the new file in drizzle-workspace/.
// Imports here carry their .ts extension: scripts/migrate.mts loads this file with plain Node.
import { sql, type SQL } from "drizzle-orm";
import { boolean, check, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

// Which workspace this database belongs to: exactly one row, written when the database is made. Opening a workspace
// checks it, so a map row pointing at the wrong database is refused instead of showing one business another's data.
export const workspaceIdentity = pgTable(
  "workspace_identity",
  {
    one: boolean("one").primaryKey().default(true),
    workspaceId: text("workspace_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("workspace_identity_one_row", sql`${t.one}`)],
);

// The workspace's customers (#82, baseline §1d): the people who ask for help. Staff are logins in the accounts
// database and are never customers here. The email is stored in lower case and is unique in the workspace ignoring
// case, so two requests adding the same person at once can't both succeed; the same email in another workspace's
// database is another person.
export const customer = pgTable(
  "customer",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    /** At most 100 characters. The forms need one; the email stands in for customers saved before they did. */
    name: text("name"),
    /** International form (E.164, src/lib/phone.ts), or none. */
    phone: text("phone"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("customer_email_unique").on(sql`lower(${t.email})`)],
);

// Ticket numbers (#84, baseline §1d): gapless per workspace from #1. One row holding the last number given; making a
// ticket raises it in the same transaction, so two tickets made at once wait for each other and get consecutive
// numbers, and a create that fails gives its number back. Numbers are never reused.
export const ticketCounter = pgTable(
  "ticket_counter",
  {
    one: boolean("one").primaryKey().default(true),
    lastNumber: integer("last_number").notNull(),
  },
  (t) => [check("ticket_counter_one_row", sql`${t.one}`)],
);

/** The fixed statuses (TKT-01, baseline §1e), in the order the menu and the sort use. */
export const TICKET_STATUSES = ["new", "open", "pending", "on_hold", "solved", "closed"] as const;
export const TICKET_PRIORITIES = ["low", "normal", "high", "urgent"] as const;

const oneOf = (column: unknown, values: readonly string[]) =>
  sql`${column} in (${sql.raw(values.map((value) => `'${value}'`).join(", "))})`;

// Punctuation and symbols (ASCII's, then curly quotes and dashes, currency, arrows and the like, and emoji), as a
// Postgres regular expression. In a search (#91) they only separate words: left alone, Postgres reads "order-1042" as
// ending in the number -1042 and may keep a curly quote or a € on its word, so searching 1042 would miss it.
const SYMBOLS =
  "[\\u0021-\\u002F\\u003A-\\u0040\\u005B-\\u0060\\u007B-\\u007E\\u00A0-\\u00A9\\u00AB-\\u00B1\\u00B4\\u00B6-\\u00B8\\u00BB\\u00BF" +
  "\\u2000-\\u206F\\u20A0-\\u20CF\\u2190-\\u2BFF\\u3000-\\u3004\\u3008-\\u3020\\U0001F000-\\U0001FAFF]+";

/**
 * A text's words, for Postgres's full-text search (#91). "simple": no language's word forms or common words are
 * treated specially. The indexes on a ticket's subject and a message's body are on exactly this, so a search is fast
 * only when it asks through here.
 */
export const wordsOf = (column: unknown): SQL =>
  sql`to_tsvector('simple', regexp_replace(${column}, ${sql.raw(`'${SYMBOLS}'`)}, ' ', 'g'))`;

// A customer's request (#84, baseline §1d). Staff are logins in the accounts database, so the assignee and the staff
// member who made it are user IDs from there, with no foreign key across databases; the app checks they belong to
// this workspace. Where a staff member's ID says who did something (created by, added by, a history line's actor),
// none means ChatNow itself: the sample ticket (#90).
export const ticket = pgTable(
  "ticket",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    number: integer("number").notNull().unique(),
    subject: text("subject").notNull(),
    status: text("status", { enum: TICKET_STATUSES }).notNull().default("new"),
    priority: text("priority", { enum: TICKET_PRIORITIES }).notNull().default("normal"),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customer.id),
    /** A staff member's user ID, or none: Unassigned. */
    assigneeId: text("assignee_id"),
    /** The staff member who made it; none for the sample ticket, which ChatNow made. */
    createdBy: text("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    /** When it was deleted (#92), or none. A deleted ticket shows only in Deleted tickets, for DELETED_DAYS (tickets.ts). */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    check("ticket_status", oneOf(t.status, TICKET_STATUSES)),
    check("ticket_priority", oneOf(t.priority, TICKET_PRIORITIES)),
    index("ticket_updated_at_idx").on(t.updatedAt),
    index("ticket_customer_id_idx").on(t.customerId),
    index("ticket_subject_words_idx").using("gin", wordsOf(t.subject)),
  ],
);

/** Who a message is from and for (#87): the customer's own, a public reply to them, or an internal note only staff see. */
export const MESSAGE_KINDS = ["customer", "reply", "note"] as const;

// A ticket's messages (#84, #87): plain text, never edited or deleted. The customer's own are typed in by a staff
// member (addedBy) when they make the ticket; a reply or a note is by the staff member who added it.
export const message = pgTable(
  "message",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => ticket.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: MESSAGE_KINDS }).notNull().default("customer"),
    /** The customer who wrote it: only on their own messages. */
    customerId: uuid("customer_id").references(() => customer.id),
    /** The staff member who wrote it, or who typed it in for the customer; none for the sample ticket's, added by ChatNow. */
    addedBy: text("added_by"),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("message_kind", oneOf(t.kind, MESSAGE_KINDS)),
    check("message_customer", sql`(${t.kind} = 'customer') = (${t.customerId} is not null)`),
    index("message_ticket_id_idx").on(t.ticketId),
    index("message_body_words_idx").using("gin", wordsOf(t.body)),
  ],
);

/**
 * What became of an outgoing email: being handed to the mail service, taken by it, refused three times, or not tried
 * because the day's limit was used up (#143).
 */
export const EMAIL_STATES = ["sending", "sent", "failed", "limit"] as const;

// The emails sent to customers (#142, EML-03): one row per public reply, written with the reply before anything is
// sent. A reply with no row was never emailed and never will be: one from before #142, or to the sample customer.
export const outgoingEmail = pgTable(
  "outgoing_email",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => ticket.id, { onDelete: "cascade" }),
    /** The public reply it carries. */
    messageId: uuid("message_id")
      .notNull()
      .unique()
      .references(() => message.id, { onDelete: "cascade" }),
    /** The address it was last sent to. */
    to: text("to").notNull(),
    /** The email's own Message-ID header, the same each time it is sent, for matching the customer's answer to it. */
    mailMessageId: text("mail_message_id").notNull().unique(),
    /** The mail service's ID for it, once taken. */
    serviceId: text("service_id"),
    state: text("state", { enum: EMAIL_STATES }).notNull().default("sending"),
    /** 1 for the reply itself, one more for each "Send again": only the latest may send it or say what became of it. */
    attempt: integer("attempt").notNull().default(1),
    /** When Send reply or, later, Send again was last pressed for it: the day it counts towards (#143). */
    attemptedAt: timestamp("attempted_at", { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
    /** When its state last changed: "sending" for over a minute counts as failed (workspace-mail.ts). */
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  },
  (t) => [check("outgoing_email_state", oneOf(t.state, EMAIL_STATES)), index("outgoing_email_ticket_id_idx").on(t.ticketId), index("outgoing_email_attempted_at_idx").on(t.attemptedAt)],
);

/** What a "changed" history line can be about (#86, #88). */
export const TICKET_FIELDS = ["status", "priority", "assignee", "subject", "customer"] as const;

// A ticket's history (TKT-02): who did what, and when. Insert-only: nothing in the app changes or deletes a line.
export const ticketEvent = pgTable(
  "ticket_event",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => ticket.id, { onDelete: "cascade" }),
    /** The staff member's user ID; none for the sample ticket's "created" line, which names ChatNow. */
    actorId: text("actor_id"),
    /** The order lines were written in: two changes in the same instant (a clock that ticks in milliseconds) keep their order. */
    seq: integer("seq").generatedAlwaysAsIdentity().notNull(),
    kind: text("kind", { enum: ["created", "changed", "deleted", "restored"] }).notNull(),
    /** A "changed" line's field, and its value before and after as stored on the ticket: an assignee is a user ID, none is Unassigned; a customer is their ID. */
    field: text("field", { enum: TICKET_FIELDS }),
    fromValue: text("from_value"),
    toValue: text("to_value"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ticket_event_ticket_id_idx").on(t.ticketId)],
);
