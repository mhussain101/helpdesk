// Tables of a workspace database (ADR-0002): one Postgres database per workspace, for its name and settings, its
// staff's logins, its customers, tickets, messages and history. A region database's tables are in schema.ts, the main one's in main-schema.ts. After changing this file run
// `npm run db:generate:workspace` and commit the new file in drizzle-workspace/.
// Imports here carry their .ts extension: scripts/migrate.mts loads this file with plain Node.
import { sql, type SQL } from "drizzle-orm";
import { boolean, check, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { IncomingEmail, Person } from "../lib/mailer.ts";

// Which workspace this database belongs to: exactly one row, written when the database is made. Opening a workspace
// checks it, so a row of the workspace list pointing at the wrong database is refused instead of showing one business another's data.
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
// name and timezone typed at sign-up. The subdomain and the data region are in the main database, not here.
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

// Staff logins (#215, ADR-0010): user, session, account and verification follow the layout Better Auth expects. A login
// belongs to this workspace alone; the same email at another workspace is another login, in that one's database. Each is
// written once its email is verified, so everyone here is verified.
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull(),
  image: text("image"),
  /** "owner"; admins and agents come in Release 4. */
  role: text("role").notNull(),
  // Lockout (#11): wrong passwords in a row, and when a lock ends. Kept by features/auth/lockout.
  failedSignIns: integer("failed_sign_ins").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  /** When their last password reset email went, for the minute between two (#343). Kept by features/auth/password-reset. */
  resetEmailSentAt: timestamp("reset_email_sent_at", { withTimezone: true }),
  // Onboarding (#77, baseline §1e): asked after verifying, kept by features/onboarding. name above becomes
  // "<first name> <surname>" once given. phone: one international form, e.g. +442079460000, or none.
  // phoneAnswered: the phone step was answered or skipped. onboardedAt: the last step was done; until then the
  // app is closed to this person.
  firstName: text("first_name"),
  surname: text("surname"),
  phone: text("phone"),
  phoneAnswered: boolean("phone_answered").notNull().default(false),
  onboardedAt: timestamp("onboarded_at", { withTimezone: true }),
  /** The switch in "Your details" (#154): whether they are emailed about new tickets, customers' replies and bounces. */
  ticketEmails: boolean("ticket_emails").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

const staffId = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: staffId(),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: staffId(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

// Sign-in audit rows (#43, D8, D9): each sign-in, failed sign-in and sign-out of a staff member. Kept by
// features/auth/sign-in-audit, until Release 10 sets a retention period. userAgent is kept as the browser sent it; the
// page names the browser when it reads it.
// sessionId: the session a sign-in opened or a sign-out ended (none for a failed sign-in). A session ends only once.
export const signInEvent = pgTable(
  "sign_in_event",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    userId: staffId(),
    event: text("event").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    sessionId: text("session_id"),
  },
  (t) => [
    index("sign_in_event_user_id_at_idx").on(t.userId, t.at),
    uniqueIndex("sign_in_event_one_end_per_session").on(t.sessionId).where(sql`event <> 'signed-in'`),
  ],
);

// The hand-over after email verification (#78): the browser that signed up verifies on the root site, and its sign-in
// moves to the workspace's subdomain through a one-time link. Only the SHA-256 hash of the link's token is kept. It
// works once, for 60 seconds, in the browser it was made for (the same user agent), at this workspace's subdomain.
export const signInHandover = pgTable("sign_in_handover", {
  tokenHash: text("token_hash").primaryKey(),
  userId: staffId(),
  userAgent: text("user_agent"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

// The workspace's customers (#82, baseline §1d): the people who ask for help. Staff are the logins above and
// are never customers here. The email is stored in lower case and is unique in the workspace ignoring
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
    /**
     * The address we know is theirs, in lower case: an email came from it, or a web form link sent to it was opened (#202).
     * None for one a staff member typed in who has never written. It counts only while it is still their email above.
     */
    knownEmail: text("known_email"),
    /** Since when they are suspended (#185), or none: a suspended customer is never emailed a reply. */
    suspendedAt: timestamp("suspended_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("customer_email_unique").on(sql`lower(${t.email})`)],
);

// Customers' logins (#479, ADR 0015): these four follow the layout Better Auth expects, for its second setup
// (src/features/customer-logins), which shares nothing with the staff logins above: the same email can have one of each. A login is
// written once its emailed link is opened, so everyone here is confirmed.
export const customerLogin = pgTable("customer_login", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** The customer whose login this is, who has one at most. */
  customerId: uuid("customer_id")
    .notNull()
    .unique()
    .references(() => customer.id, { onDelete: "cascade" }),
  /** As it was typed at sign-up, for Better Auth, which needs one. What is shown is the customer's own name. */
  name: text("name").notNull(),
  /** In lower case. */
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull(),
  /** Better Auth's: always empty. */
  image: text("image"),
  /** SHA-256 of the token of the sign-up link that made this login, and when that link is too old: opening it again says so (#480). */
  signUpLinkHash: text("sign_up_link_hash"),
  signUpLinkExpiresAt: timestamp("sign_up_link_expires_at", { withTimezone: true }),
  /** When its last password reset email went, or started to (#483): the next may go a minute later. Null: none, or the last couldn't be sent. */
  resetEmailSentAt: timestamp("reset_email_sent_at", { withTimezone: true }),
  /** Wrong passwords in a row (#485), and until when the fifth locks the login. A time that has passed is no lock. */
  wrongPasswords: integer("wrong_passwords").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  /** The time zone they chose in Profile (#528), an IANA name that is a place. Null: none yet, and the portal goes by their browser's. */
  timezone: text("timezone"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

const customerLoginId = () =>
  uuid("user_id")
    .notNull()
    .references(() => customerLogin.id, { onDelete: "cascade" });

export const customerSession = pgTable(
  "customer_session",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: customerLoginId(),
  },
  (t) => [index("customer_session_user_id_idx").on(t.userId)],
);

/** A login's password. The other columns are Better Auth's, for signing in with another service, which customers don't. */
export const customerAccount = pgTable(
  "customer_account",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: customerLoginId(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("customer_account_user_id_idx").on(t.userId)],
);

export const customerVerification = pgTable(
  "customer_verification",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("customer_verification_identifier_idx").on(t.identifier)],
);

// Customers' unfinished sign-ups (#479, decision 151): everything before the emailed link is opened. Better Auth has no part in it.
// Each stands alone: two for one address are two rows, each with its own password and link, and the first one opened deletes both.
export const customerSignUp = pgTable(
  "customer_sign_up",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    firstName: text("first_name").notNull(),
    surname: text("surname").notNull(),
    /** In lower case. */
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    /** SHA-256 of its link's token, which is only in the email; none until that is sent, and for good when none goes. */
    linkHash: text("link_hash"),
    linkExpiresAt: timestamp("link_expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("customer_sign_up_email_idx").on(t.email)],
);

// The browsers that wait for a sign-up's link, which signs them in. secretHash: SHA-256 of the secret in the browser's cookie.
export const customerSignUpBrowser = pgTable(
  "customer_sign_up_browser",
  {
    secretHash: text("secret_hash").primaryKey(),
    signUpId: uuid("sign_up_id")
      .notNull()
      .references(() => customerSignUp.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("customer_sign_up_browser_sign_up_id_idx").on(t.signUpId)],
);

// Limit per IP address on customers' sign-in (#484, ADR 0007): failed sign-ins here from one IP address in its current 15-minute window,
// which starts at its first. Kept by features/customer-logins/ip-limit; the next failed sign-in here after a
// row's window has passed deletes it, or the daily job.
export const customerSignInFailureByIp = pgTable("customer_sign_in_failure_by_ip", {
  ip: text("ip").primaryKey(),
  failures: integer("failures").notNull(),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),
});

// When the sign-up page's emails went to each address in the last 24 hours (#486), whichever sign-up they were for. One that was asked for and
// kept back (a suspended customer's, one past the day's 200) is here too, as the page mustn't tell. Kept by
// features/customer-logins/sign-up-emails; the next such email, or the daily job, deletes an address with none in the last 24 hours.
export const customerSignUpEmails = pgTable("customer_sign_up_emails", {
  /** In lower case. */
  email: text("email").primaryKey(),
  sentAt: timestamp("sent_at", { withTimezone: true }).array().notNull(),
});

// Limit per IP address on a customer's "Send the email again" (#486, ADR 0007): presses here from one IP address in its current hour, which
// starts at its first. Kept by features/customer-logins/ip-limit; the next press here after a row's hour has passed deletes it, or the daily job.
export const customerResendPressByIp = pgTable("customer_resend_press_by_ip", {
  ip: text("ip").primaryKey(),
  presses: integer("presses").notNull(),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),
});

// Limits per IP address on "Forgot password?" (#555): presses here with a valid email from one IP address in its current hour, which starts
// at its first. The customer page and the staff page count apart (ADR 0015), so each has its table. Kept by
// features/customer-logins/ip-limit and features/auth/password-reset; the next press on that page after a row's hour has passed deletes it.
// The daily job deletes such rows of the customers' table, and not of the staff one.
export const customerResetPressByIp = pgTable("customer_reset_press_by_ip", {
  ip: text("ip").primaryKey(),
  presses: integer("presses").notNull(),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),
});
export const staffResetPressByIp = pgTable("staff_reset_press_by_ip", {
  ip: text("ip").primaryKey(),
  presses: integer("presses").notNull(),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),
});

// The business's own addresses that forward to the built-in one (#203, "Support address" in CONTEXT.md). Kept by
// features/settings/support-addresses, as is forwarding_test.
export const supportAddress = pgTable("support_address", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** In lower case. */
  address: text("address").notNull().unique(),
  /** When its latest test was sent, or none. It is being watched for, or didn't arrive, while this is later than testedAt. */
  testSentAt: timestamp("test_sent_at", { withTimezone: true }),
  /** When a test last arrived, or none. */
  testedAt: timestamp("tested_at", { withTimezone: true }),
  /** The code and link of Google's latest confirmation email for it (#204), until a test passes. Both or neither. */
  googleCode: text("google_code"),
  googleLink: text("google_link"),
  /** The order they are shown in. */
  seq: integer("seq").generatedAlwaysAsIdentity().notNull(),
});

/** A DNS record that shows the domain is theirs, always a CNAME. found: whether our own look-up last found it. */
export type OwnDomainRecord = { name: string; value: string; found: boolean };

// The business's own domain (#205, "Own domain" in CONTEXT.md): one row at most, from when it is added until it is removed. Kept by
// features/settings/own-domain.
export const ownDomain = pgTable(
  "own_domain",
  {
    one: boolean("one").primaryKey().default(true),
    /** In lower case. */
    domain: text("domain").notNull(),
    /** The 3 records the mail service asks for. */
    records: jsonb("records").$type<OwnDomainRecord[]>().notNull(),
    /** Whether it had a DMARC record when that was last looked up; none while nobody could say. */
    hasDmarc: boolean("has_dmarc"),
    /** Whether the mail service last took it as theirs. */
    verified: boolean("verified").notNull().default(false),
    /** Until when it may be proven, or none once it has been: then it stays, also when it is no longer verified. The daily job removes it after. */
    proveBy: timestamp("prove_by", { withTimezone: true }),
    /** When it was last checked, or none. */
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    /** The reply address (#206): the tested support address at it that emails to customers come from while it is verified, or none. Kept by features/customer-email/reply-address. */
    replyAddress: text("reply_address"),
  },
  (t) => [check("own_domain_one_row", sql`${t.one}`)],
);

// Each domain that was removed before it was proven (#205), so that adding it again doesn't start its 7 days again. It goes when the domain is
// added again. Kept by features/settings/own-domain.
export const unprovenDomain = pgTable("unproven_domain", {
  /** In lower case. */
  domain: text("domain").primaryKey(),
  /** Until when it could be proven, or when the daily job removed it, if later. */
  proveBy: timestamp("prove_by", { withTimezone: true }).notNull(),
});

// Each forwarding test sent (#203), for 30 days: to know one that arrives, however late, and to count the day's. It outlives
// its support address, so that taking one off and adding it again doesn't start the count again.
export const forwardingTest = pgTable("forwarding_test", {
  /** The random half of the code in the email. The other half is made from it with the app's secret, so this alone passes no test. */
  id: text("id").primaryKey(),
  address: text("address").notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
  /** When it first arrived, or none. Only that time counts. */
  arrivedAt: timestamp("arrived_at", { withTimezone: true }),
});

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
/** How a ticket came: typed in by a staff member (or ChatNow's sample), or sent by the customer on the web form (#144), by email (#148) or from the customer portal (#521). */
export const TICKET_SOURCES = ["staff", "web_form", "email", "portal"] as const;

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

// A customer's request (#84, baseline §1d). The assignee and the staff member who made it are IDs of staff logins (user),
// with no foreign key: they were made when logins were in another database (before #215). The app checks that they belong
// to this workspace. Where a staff member's ID says who did something (created by, added by, a history line's actor),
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
    /** When it was deleted (#92), or none. A deleted ticket shows only in Deleted tickets, for DELETED_DAYS (deleted-days.ts). */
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

/** How many CCs a ticket can have (#192, baseline §1k). */
export const CCS_MAX = 10;

// The people copied on a ticket (#192, "CC" in CONTEXT.md), each a customer and never the ticket's own: a reply goes to them
// too. Who added or removed one, and when, is in the ticket's history.
export const ticketCc = pgTable(
  "ticket_cc",
  {
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => ticket.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customer.id),
    /** The order they are shown in. */
    seq: integer("seq").generatedAlwaysAsIdentity().notNull(),
  },
  (t) => [primaryKey({ columns: [t.ticketId, t.customerId] }), index("ticket_cc_customer_id_idx").on(t.customerId)],
);

/** A file a customer sent that wasn't kept, and why (#198): its size, its type, or that the workspace's storage is full (#201). */
export type LeftOut = { name: string; reason: "size" | "type" | "storage" };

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
    /** Which of the workspace's addresses that email was written to (#203): a support address, or the built-in one. None for one from before #203. */
    writtenTo: text("written_to"),
    /** The customer's files that weren't kept (#198), if any. */
    leftOut: jsonb("left_out").$type<LeftOut[]>(),
    /** A public reply whose email carries an upload link (#505). Kept here, as the link's own row (upload_link) goes. */
    withUploadLink: boolean("with_upload_link").notNull().default(false),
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

// A ticket's upload link (#505, "Upload link" in CONTEXT.md): at most one row a ticket, its newest link's, as making one ends any other.
// The link itself is only in the email. Only features/upload-links reads and writes it.
export const uploadLink = pgTable("upload_link", {
  ticketId: uuid("ticket_id")
    .primaryKey()
    .references(() => ticket.id, { onDelete: "cascade" }),
  /** The public reply whose email carried it. */
  messageId: uuid("message_id")
    .notNull()
    .references(() => message.id, { onDelete: "cascade" }),
  /** SHA-256 of the token in the link. */
  tokenHash: text("token_hash").notNull().unique(),
  madeAt: timestamp("made_at", { withTimezone: true }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  /** When files were sent through it (#506), which it is good for once. Before madeAt: through the link it replaced. */
  usedAt: timestamp("used_at", { withTimezone: true }),
});

// The files attached to a ticket's messages (#195, TKT-04). The files themselves are in the private store of the workspace's
// data region (src/lib/file-store.ts), in their ticket's own folder; features/files says where. A row is written only once
// the stored file has been checked, and the daily job deletes the file before the ticket's rows go.
export const ticketFile = pgTable(
  "ticket_file",
  {
    id: uuid("id").primaryKey(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => ticket.id, { onDelete: "cascade" }),
    messageId: uuid("message_id")
      .notNull()
      .references(() => message.id, { onDelete: "cascade" }),
    /** As its sender named it, such as lid-photo.jpg. */
    name: text("name").notNull(),
    /** Its content type, one of those allowed (features/files/file-rules.ts). */
    type: text("type").notNull(),
    /** In bytes, as the store has it. */
    size: integer("size").notNull(),
    /** The order they are shown in. */
    seq: integer("seq").generatedAlwaysAsIdentity().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ticket_file_ticket_id_idx").on(t.ticketId), index("ticket_file_message_id_idx").on(t.messageId)],
);

/**
 * Why a message is held (EML-04). "unconfirmed": a web form request whose sender hasn't opened the emailed link yet. The
 * rest are an email's (#150), of which it has the first that applies, in this order; a request has "suspended_customer" too
 * (#186). "virus" and "spam" are the mail service's own judgement of it (#189).
 */
export const HELD_REASONS = ["unconfirmed", "virus", "spam", "delivery_failure", "automatic_reply", "own_address", "staff", "suspended_customer", "too_many"] as const;

/** An email as it came in, all that receiving it again needs (#150). copied: who else it was to (#193); leftOut: its files that weren't kept (#198), the others being in held_file; writtenTo: as message has it (#203). None of them on one held before that. */
export type HeldEmail = Omit<IncomingEmail, "to" | "toList" | "ccList" | "files" | "automatic" | "verdict"> & { copied?: Person[]; leftOut?: LeftOut[]; writtenTo?: string };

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
    /** An email's, whole: "Make a ticket" handles it as if it had never been held. None for a web form request or anything from the portal. */
    email: jsonb("email").$type<HeldEmail>(),
    /** An email's Message-ID, as message has it, so the same email delivered twice is held once. */
    mailMessageId: text("mail_message_id").unique(),
    /** For a web form request, SHA-256 of the token in the emailed link; the token itself is only in the email. */
    tokenHash: text("token_hash").unique(),
    /** The same for the link the daily job sent, when the first couldn't go. Both work: the first may have arrived after all. */
    lateTokenHash: text("late_token_hash").unique(),
    /** The suspended customer it is from (#186): lifting their suspension lets it through, even if their address has changed. */
    suspendedCustomerId: uuid("suspended_customer_id").references(() => customer.id),
    /** The files on a web form request that weren't kept (#201), if any. An email's are in email. */
    leftOut: jsonb("left_out").$type<LeftOut[]>(),
    /** For a reply from the customer portal (#521), the ticket it answers. That ticket outlasts it: a deleted one is kept for longer than a held message. */
    answersTicketId: uuid("answers_ticket_id").references(() => ticket.id, { onDelete: "cascade" }),
    /** Whether it is a new request from the customer portal (#522). A reply from there says so by answersTicketId. */
    portalRequest: boolean("portal_request").notNull().default(false),
    /** The addresses in such a request's CC field (#524), in lower case, for when it is let through; none for anything else. */
    copied: jsonb("copied").$type<string[]>(),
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
        when 'suspended_customer' then (${t.email} is null) = (${t.mailMessageId} is null) and (${t.tokenHash} is null or ${t.email} is null)
        else ${t.tokenHash} is null and ${t.email} is not null and ${t.mailMessageId} is not null end`,
    ),
    check("held_message_suspended", sql`(${t.reason} = 'suspended_customer') = (${t.suspendedCustomerId} is not null)`),
    index("held_message_ticket_id_idx").on(t.ticketId),
    index("held_message_suspended_customer_id_idx").on(t.suspendedCustomerId),
    index("held_message_answers_ticket_id_idx").on(t.answersTicketId),
  ],
);

// The files on a held email (#198), as ticket_file has a ticket's: in the store in a folder of their own, until the held message
// is deleted. "Make a ticket" copies them to the ticket.
export const heldFile = pgTable(
  "held_file",
  {
    id: uuid("id").primaryKey(),
    heldMessageId: uuid("held_message_id")
      .notNull()
      .references(() => heldMessage.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: text("type").notNull(),
    size: integer("size").notNull(),
    seq: integer("seq").generatedAlwaysAsIdentity().notNull(),
  },
  (t) => [index("held_file_held_message_id_idx").on(t.heldMessageId)],
);

/** The emails about a customer's login (#479): confirm your address, you already have a login, choose a new password, your login was locked. They share a daily limit (#481): a new kind joins it here. */
export const LOGIN_EMAIL_KINDS = ["login_confirm", "login_exists", "login_reset", "login_locked"] as const;

/**
 * What an outgoing email is: a public reply, "Ask for details" (#202), or one that goes by itself (#144): the web form's confirm email,
 * the receipt, and those about a login.
 */
export const EMAIL_KINDS = ["reply", "confirm", "receipt", "details", ...LOGIN_EMAIL_KINDS] as const;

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
    /** The customer a "details" email asks for their details (#202). */
    customerId: uuid("customer_id").references(() => customer.id),
    /** SHA-256 of the token in that email's link, which is only in the email; none once their details are saved, which ends every link they have. */
    detailsTokenHash: text("details_token_hash").unique(),
    /** The address it was last sent to. */
    to: text("to").notNull(),
    /** The addresses on its Cc line then (#192). Each counts as one more of the day's emails. */
    cc: text("cc").array().notNull().default(sql`'{}'`),
    /** How many of the day's emails were left, when that was too few for it: only in the state "limit". None for one from before #192, and then none were. */
    left: integer("left"),
    /** The day's limit then (#206), also only in the state "limit". None for one from before #206: it was 100. */
    dayLimit: integer("day_limit"),
    /**
     * The Message-ID we give the email, the same each time it is sent, for matching the customer's answer to it. A mail
     * service that writes its own instead (#188) is matched by serviceId.
     */
    mailMessageId: text("mail_message_id").notNull().unique(),
    /** The mail service's ID for it, once taken. */
    serviceId: text("service_id"),
    /** The address it was sent from (#313), once taken. None for one from before #313. */
    sentFrom: text("sent_from"),
    /** Each address it couldn't be delivered to (#190), once it has bounced. */
    failed: text("failed").array().notNull().default(sql`'{}'`),
    /** Each address whose mail server took it (#250). One that then bounced is in failed too, which counts. */
    delivered: text("delivered").array().notNull().default(sql`'{}'`),
    state: text("state", { enum: EMAIL_STATES }).notNull().default("sending"),
    /** 1 for the first send, one more for each later one ("Send again"): only the latest may send it or say what became of it. */
    attempt: integer("attempt").notNull().default(1),
    /** When it was last set to be sent, such as by Send reply or Send again: the day a reply counts towards (#143). */
    attemptedAt: timestamp("attempted_at", { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
    /** When its state last changed: "sending" for over a minute counts as failed (src/features/customer-email). */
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
        when 'details' then ${t.ticketId} is null and ${t.messageId} is null and ${t.heldMessageId} is null
        else ${oneOf(t.kind, LOGIN_EMAIL_KINDS)} and ${t.ticketId} is null and ${t.messageId} is null and ${t.heldMessageId} is null end`,
    ),
    check("outgoing_email_details", sql`(${t.kind} = 'details') = (${t.customerId} is not null) and (${t.kind} = 'details' or ${t.detailsTokenHash} is null)`),
    index("outgoing_email_ticket_id_idx").on(t.ticketId),
    index("outgoing_email_attempted_at_idx").on(t.attemptedAt),
    index("outgoing_email_service_id_idx").on(t.serviceId),
    index("outgoing_email_customer_id_idx").on(t.customerId),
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
     * The customer who did it: on the "created" line of a ticket they sent (#144), its "in_reply_to" line, a "changed"
     * line their reply caused (#149), a "copied_in" line (#193), a "solved_by_customer" line (#525) and an "upload_link_used" line (#506). It stays theirs if the ticket is moved.
     */
    customerId: uuid("customer_id").references(() => customer.id),
    /** The order lines were written in: two changes in the same instant (a clock that ticks in milliseconds) keep their order. */
    seq: integer("seq").generatedAlwaysAsIdentity().notNull(),
    /**
     * let_through: a staff member made the ticket from a held message (#147). in_reply_to: the customer's email answered
     * another ticket, which it couldn't join (#149); toValue is that one's number, which stays when that ticket is erased.
     * undelivered: a reply couldn't be delivered, which changed the status (#151). Nobody did it: it has no actor.
     * marked_as_spam: deleted by "Mark as spam" (#187), in place of a "deleted" line.
     * cc_added, cc_removed: a staff member did that (#192); toValue is the ID of the customer who was the CC.
     * copied_in: a customer's email made these people CCs (#193); toValue is their customer IDs, with commas between them.
     * cc_left_out: an email copied in this person, but the ticket had CCS_MAX; fromValue is their address, toValue what they were called.
     * solved_by_customer: the customer pressed "Mark as solved" in the portal (#525): a change of the status, with its field and values as a "changed" line has them.
     * upload_link_sent: a staff member's reply asked for an upload link (#505).
     * upload_link_used: the customer's files came by it (#506); toValue is how many.
     */
    kind: text("kind", { enum: ["created", "changed", "deleted", "marked_as_spam", "restored", "let_through", "in_reply_to", "undelivered", "cc_added", "cc_removed", "copied_in", "cc_left_out", "solved_by_customer", "upload_link_sent", "upload_link_used"] }).notNull(),
    /** A "changed", "undelivered" or "solved_by_customer" line's field, and its value before and after as stored on the ticket: an assignee is a user ID, none is Unassigned; a customer is their ID. */
    field: text("field", { enum: TICKET_FIELDS }),
    fromValue: text("from_value"),
    toValue: text("to_value"),
    /** On a "changed customer" line (#194): whether the staff member kept the old customer as a CC; null when they had no choice, or before there was one. */
    keptAsCc: boolean("kept_as_cc"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ticket_event_ticket_id_idx").on(t.ticketId)],
);

/** The emails a workspace sends, as they are counted (#287): those to customers, those to staff, and the owner's forwarding tests (#203). */
export const SENT_EMAILS = [...EMAIL_KINDS, "staff", "account", "forwarding_test"] as const;
/** What a day's emails are counted by: those, what came in, and what couldn't be delivered. */
export const COUNTED_EMAILS = [...SENT_EMAILS, "received", "bounced"] as const;

// How many emails the workspace sent, received and had bounce each day (#287, EML-01, EML-03): numbers only, and tied to
// nothing, so they stay when tickets and emails are deleted. No row: none that day, or from before this was counted.
export const emailCount = pgTable(
  "email_count",
  {
    /** The day in UTC, as the daily limits have it. */
    day: date("day").notNull(),
    kind: text("kind", { enum: COUNTED_EMAILS }).notNull(),
    /** Each address is one, but an email received is one however many it was to. */
    emails: integer("emails").notNull(),
  },
  (t) => [primaryKey({ columns: [t.day, t.kind] }), check("email_count_kind", oneOf(t.kind, COUNTED_EMAILS))],
);
