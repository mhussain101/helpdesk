// Tables of a workspace database (ADR-0002): one Postgres database per workspace, for its name and settings, its
// customers, tickets, messages and history. The accounts database's tables are in schema.ts. After changing this file run
// `npm run db:generate:workspace` and commit the new file in drizzle-workspace/.
// Imports here carry their .ts extension: scripts/migrate.mts loads this file with plain Node.
import { sql, type SQL } from "drizzle-orm";
import { boolean, check, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { IncomingEmail } from "../lib/mailer.ts";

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

// The workspace's name and settings (#214, baseline §1m): exactly one row, written when the database is made, with the
// name and timezone typed at sign-up. The subdomain and the data region are in the shared database, not here.
export const settings = pgTable(
  "settings",
  {
    one: boolean("one").primaryKey().default(true),
    name: text("name").notNull(),
    /**
     * IANA name of a place, e.g. Europe/Berlin, chosen at sign-up (D74); never UTC. Empty for workspaces from before
     * sign-up asked (#8). Business hours will use it (Release 7).
     */
    timezone: text("timezone"),
    /**
     * How many people will answer customers, asked of the owner in onboarding (#77): "1", "2-5", "6-10", "11-25" or
     * "26+". For the operator only; never shown or changeable in the app.
     */
    teamSize: text("team_size"),
    /**
     * The name customers see on the workspace's emails, typed by the owner in Settings, Email (#153). Null while they
     * haven't: then it is "<name> Support", and follows the name.
     */
    senderName: text("sender_name"),
    /** Whether emails to customers end with "Powered by ChatNow" (#153). The customer pages always do. */
    poweredByOnEmails: boolean("powered_by_on_emails").notNull().default(true),
  },
  (t) => [check("settings_one_row", sql`${t.one}`)],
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
    /** At most 101 characters: a first name and a surname of 50 (#144). The forms need one; the email stands in for customers saved before they did. */
    name: text("name"),
    /** International form (E.164, src/lib/phone.ts), or none. */
    phone: text("phone"),
    /** Since when they are suspended (#185), or none: a suspended customer is never emailed a reply. */
    suspendedAt: timestamp("suspended_at", { withTimezone: true }),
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
/** How a ticket came: typed in by a staff member (or ChatNow's sample), or sent by the customer on the web form (#144) or by email (#148). */
export const TICKET_SOURCES = ["staff", "web_form", "email"] as const;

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
// none means ChatNow itself, for the sample ticket (#90), or the customer, for a ticket they sent themselves (#144).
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
    source: text("source", { enum: TICKET_SOURCES }).notNull().default("staff"),
    /** The staff member who made it; none for the sample ticket, which ChatNow made, and for one a customer sent. */
    createdBy: text("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    /** When it was deleted (#92), or none. A deleted ticket shows only in Deleted tickets, for DELETED_DAYS (tickets.ts). */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    check("ticket_status", oneOf(t.status, TICKET_STATUSES)),
    check("ticket_priority", oneOf(t.priority, TICKET_PRIORITIES)),
    check("ticket_source", oneOf(t.source, TICKET_SOURCES)),
    index("ticket_updated_at_idx").on(t.updatedAt),
    index("ticket_customer_id_idx").on(t.customerId),
    index("ticket_subject_words_idx").using("gin", wordsOf(t.subject)),
  ],
);

/** Who a message is from and for (#87): the customer's own, a public reply to them, or an internal note only staff see. */
export const MESSAGE_KINDS = ["customer", "reply", "note"] as const;

// A ticket's messages (#84, #87): plain text, never edited or deleted. The customer's own are typed in by a staff
// member (addedBy) when they make the ticket, or sent by the customer (#144, #149); a reply or a note is by the staff member
// who added it.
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
    /** The staff member who wrote it, or who typed it in for the customer; none for the sample ticket's, added by ChatNow, and for one the customer sent. */
    addedBy: text("added_by"),
    body: text("body").notNull(),
    /** The Message-ID of the email it came in (#148), so the same email delivered twice is kept once; none for any other message. */
    mailMessageId: text("mail_message_id").unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("message_kind", oneOf(t.kind, MESSAGE_KINDS)),
    check("message_customer", sql`(${t.kind} = 'customer') = (${t.customerId} is not null)`),
    index("message_ticket_id_idx").on(t.ticketId),
    index("message_customer_id_idx").on(t.customerId, t.createdAt),
    index("message_body_words_idx").using("gin", wordsOf(t.body)),
  ],
);

/**
 * Why a message is held (EML-04). "unconfirmed": a web form request whose sender hasn't opened the emailed link yet. The
 * rest are an email's (#150), of which it has the first that applies, in this order.
 */
export const HELD_REASONS = ["unconfirmed", "delivery_failure", "automatic_reply", "own_address", "staff", "too_many"] as const;

/** An email as it came in, all that receiving it again needs (#150). */
export type HeldEmail = Omit<IncomingEmail, "to" | "automatic">;

// Messages that haven't become a ticket (#144, "Held message" in CONTEXT.md): web form requests, and emails (#150). A confirmed
// one keeps its row, naming its ticket, so its link can still say what became of it. The owner reads the waiting ones in
// the Held list, and the daily job deletes each once it expires (#147, src/features/held-messages).
export const heldMessage = pgTable(
  "held_message",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reason: text("reason", { enum: HELD_REASONS }).notNull(),
    /** Empty for an email whose sender gave none. */
    senderName: text("sender_name").notNull(),
    /** In lower case, as customers' are. */
    senderEmail: text("sender_email").notNull(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    /** An email's, whole: "Make a ticket" handles it as if it had never been held. None for a web form request. */
    email: jsonb("email").$type<HeldEmail>(),
    /** An email's Message-ID, as message has it, so the same email delivered twice is held once. */
    mailMessageId: text("mail_message_id").unique(),
    /** For a web form request, SHA-256 of the token in the emailed link; the token itself is only in the email. */
    tokenHash: text("token_hash").unique(),
    /** The same for the link the daily job sent, when the first couldn't go. Both work: the first may have arrived after all. */
    lateTokenHash: text("late_token_hash").unique(),
    /** The ticket it became, or none while it waits. */
    ticketId: uuid("ticket_id").references(() => ticket.id, { onDelete: "cascade" }),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    /** When it is deleted for good, and its link stops working. */
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    check("held_message_reason", oneOf(t.reason, HELD_REASONS)),
    check(
      "held_message_source",
      sql`case ${t.reason}
        when 'unconfirmed' then ${t.tokenHash} is not null and ${t.email} is null and ${t.mailMessageId} is null
        else ${t.tokenHash} is null and ${t.email} is not null and ${t.mailMessageId} is not null end`,
    ),
    index("held_message_ticket_id_idx").on(t.ticketId),
  ],
);

/** What an outgoing email is: a public reply, or one that goes by itself (#144): the web form's confirm email, and the receipt. */
export const EMAIL_KINDS = ["reply", "confirm", "receipt"] as const;

/**
 * What became of an outgoing email: being handed to the mail service, taken by it, refused three times, not tried
 * because a limit was used up, taken and then not delivered (#151), or not tried because the customer was suspended
 * (#185). A reply past its limit (#143) can be sent again, as can one to a suspended customer once that is lifted;
 * a confirm email or receipt past one of theirs (#145) never goes, nor does one that bounced.
 */
export const EMAIL_STATES = ["sending", "sent", "failed", "limit", "bounced", "suspended"] as const;

// The emails sent to customers (#142, EML-03): one row per email, written before anything is sent. A public reply with
// no row was never emailed and never will be: one from before #142, or to the sample customer.
export const outgoingEmail = pgTable(
  "outgoing_email",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind", { enum: EMAIL_KINDS }).notNull().default("reply"),
    /** The ticket it is about: a reply's or a receipt's. */
    ticketId: uuid("ticket_id").references(() => ticket.id, { onDelete: "cascade" }),
    /** The public reply it carries. */
    messageId: uuid("message_id")
      .unique()
      .references(() => message.id, { onDelete: "cascade" }),
    /** The held web form request a confirm email is for; none once that is deleted (#147), as the email still counts towards its limits. */
    heldMessageId: uuid("held_message_id")
      .unique()
      .references(() => heldMessage.id, { onDelete: "set null" }),
    /** The address it was last sent to. */
    to: text("to").notNull(),
    /** The email's own Message-ID header, the same each time it is sent, for matching the customer's answer to it. */
    mailMessageId: text("mail_message_id").notNull().unique(),
    /** The mail service's ID for it, once taken. */
    serviceId: text("service_id"),
    state: text("state", { enum: EMAIL_STATES }).notNull().default("sending"),
    /** 1 for the first send, one more for each later one ("Send again"): only the latest may send it or say what became of it. */
    attempt: integer("attempt").notNull().default(1),
    /** When it was last set to be sent, such as by Send reply or Send again: the day a reply counts towards (#143). */
    attemptedAt: timestamp("attempted_at", { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
    /** When its state last changed: "sending" for over a minute counts as failed (workspace-mail.ts). */
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  },
  (t) => [
    check("outgoing_email_state", oneOf(t.state, EMAIL_STATES)),
    check(
      "outgoing_email_kind",
      sql`case ${t.kind}
        when 'reply' then ${t.ticketId} is not null and ${t.messageId} is not null and ${t.heldMessageId} is null
        when 'receipt' then ${t.ticketId} is not null and ${t.messageId} is null and ${t.heldMessageId} is null
        when 'confirm' then ${t.ticketId} is null and ${t.messageId} is null
        else false end`,
    ),
    index("outgoing_email_ticket_id_idx").on(t.ticketId),
    index("outgoing_email_attempted_at_idx").on(t.attemptedAt),
    index("outgoing_email_service_id_idx").on(t.serviceId),
  ],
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
    /** The staff member's user ID; none for the sample ticket's "created" line, which names ChatNow, and for a customer's line. */
    actorId: text("actor_id"),
    /**
     * The customer who did it: on the "created" line of a ticket they sent (#144), its "in_reply_to" line, and a "changed"
     * line their reply caused (#149). It stays theirs if the ticket is moved.
     */
    customerId: uuid("customer_id").references(() => customer.id),
    /** The order lines were written in: two changes in the same instant (a clock that ticks in milliseconds) keep their order. */
    seq: integer("seq").generatedAlwaysAsIdentity().notNull(),
    /**
     * let_through: a staff member made the ticket from a held message (#147). in_reply_to: the customer's email answered
     * another ticket, which it couldn't join (#149); toValue is that one's number, which stays when that ticket is erased.
     * undelivered: a reply couldn't be delivered, which changed the status (#151). Nobody did it: it has no actor.
     */
    kind: text("kind", { enum: ["created", "changed", "deleted", "restored", "let_through", "in_reply_to", "undelivered"] }).notNull(),
    /** A "changed" or "undelivered" line's field, and its value before and after as stored on the ticket: an assignee is a user ID, none is Unassigned; a customer is their ID. */
    field: text("field", { enum: TICKET_FIELDS }),
    fromValue: text("from_value"),
    toValue: text("to_value"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ticket_event_ticket_id_idx").on(t.ticketId)],
);
