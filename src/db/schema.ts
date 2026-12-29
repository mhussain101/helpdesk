// A region database's tables (#219, ADR-0010): one database in each data region, shared by that region's workspaces. It holds
// their unfinished sign-ups, verified staff emails and limit counts. The workspace list is in the main database
// (main-schema.ts, #218), and staff logins each in their own workspace's (workspace-schema.ts, #215).
// Every region's has the same tables and history.
import { sql } from "drizzle-orm";
import { index, integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

// The email of every verified staff login, with its workspace (#215): what "Forgot your subdomain?" looks in. A copy,
// written when a sign-up is finished; the login itself is in the workspace's own database. workspaceId: in the main
// database's list, so no foreign key can check it.
export const verifiedStaffEmail = pgTable(
  "verified_staff_email",
  {
    email: text("email").notNull(),
    workspaceId: text("workspace_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.email, t.workspaceId] })],
);

// The support addresses that have passed their forwarding test (#203), each with the one workspace of this region that has it:
// what "Another helpdesk already uses that address" looks in, in every region. One that nobody has shown to be theirs isn't
// here, so it keeps nobody else out (owner, 28 Dec 2026). Kept by features/settings/support-addresses; the rest about an
// address is in its workspace's own database.
export const provenSupportAddress = pgTable("proven_support_address", {
  /** In lower case. */
  address: text("address").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
});

// The own domains that workspaces of this region have added (#205), each with the one workspace that has it, from the moment it is
// added: what "Another helpdesk already uses that domain" looks in, in every region. Kept by features/settings/own-domain; the rest
// about a domain is in its workspace's own database.
export const claimedDomain = pgTable("claimed_domain", {
  /** In lower case. */
  domain: text("domain").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  /** When it was last asked for: an old one whose workspace doesn't have the domain is left over from an "Add domain" that broke off. */
  claimedAt: timestamp("claimed_at", { withTimezone: true }).notNull(),
});

// An unfinished sign-up (#216, baseline §1m): someone who has signed up and not verified their email yet. Kept by
// features/auth/unfinished-sign-ups until the emailed link finishes it, or for 7 days (D65). Two with one email are two
// sign-ups, so the email is not unique. id: the ID its workspace gets, and its owner's login; the main database's
// workspace list holds its subdomain and data region under it.
export const unfinishedSignUp = pgTable(
  "unfinished_sign_up",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    /** Made with the function Better Auth uses, so it becomes the login's password as it is. */
    passwordHash: text("password_hash").notNull(),
    workspaceName: text("workspace_name").notNull(),
    timezone: text("timezone").notNull(),
    /** The SHA-256 hash of the newest link's token, the only one that works, and when it stops. None: no link works. */
    linkHash: text("link_hash"),
    linkExpiresAt: timestamp("link_expires_at", { withTimezone: true }),
    /** The mail service's ID for the newest email to its present address, and when we heard that it bounced (#274). */
    emailServiceId: text("email_service_id"),
    emailBouncedAt: timestamp("email_bounced_at", { withTimezone: true }),
    /** Address changes made from the holding page (#42), at most 3 for the sign-up's life. */
    emailChanges: integer("email_changes").notNull().default(0),
    firstSubmittedAt: timestamp("first_submitted_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("unfinished_sign_up_email_idx").on(t.email), index("unfinished_sign_up_first_submitted_at_idx").on(t.firstSubmittedAt)],
);

// The browsers waiting on an unfinished sign-up: the one that signed up, and any that signed in to it since. Each holds a
// random secret in a cookie; only its SHA-256 hash is here. They get the holding page, and the link signs them in.
export const signingUpBrowser = pgTable(
  "signing_up_browser",
  {
    secretHash: text("secret_hash").primaryKey(),
    signUpId: text("sign_up_id")
      .notNull()
      .references(() => unfinishedSignUp.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("signing_up_browser_sign_up_id_idx").on(t.signUpId)],
);

// The holding page's emails to each address in the last 24 hours (#5, #42, D82), whichever sign-up they
// were for. Keyed by address, so a new address starts its own count of 3 a day, two sign-ups with one address share it, and
// the one-minute wait follows the address too.
export const emailsSentToAddress = pgTable("emails_sent_to_address", {
  email: text("email").primaryKey(),
  sentAt: timestamp("sent_at", { withTimezone: true }).array().notNull().default(sql`'{}'`),
});

// Per-IP sign-in limit (#12): failed sign-ins from one IP address in its current 15-minute window, which starts at
// its first failure. Kept by features/auth/ip-limit; a row is deleted once its window has passed.
export const signInFailureByIp = pgTable("sign_in_failure_by_ip", {
  ip: text("ip").primaryKey(),
  failures: integer("failures").notNull(),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),
});

// Holding-page limit per IP (#45, D87): presses that sent an email ("Send the email again", a new address) from one IP
// address in its current hour, which starts at its first counted press. Kept by features/auth/holding-page-ip-limit;
// a row is deleted once its hour has passed.
export const holdingPagePressByIp = pgTable("holding_page_press_by_ip", {
  ip: text("ip").primaryKey(),
  presses: integer("presses").notNull(),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),
});

// "Forgot your subdomain?" (#79, baseline §1g): when reminders went to a staff login's address in the last 24 hours, apart
// from the holding page's emails. Kept by features/auth/subdomain-reminder; the daily cleanup forgets an address with none.
// Its limit per IP is counted in the main database.
export const subdomainReminderSent = pgTable("subdomain_reminder_sent", {
  email: text("email").primaryKey(),
  sentAt: timestamp("sent_at", { withTimezone: true }).array().notNull().default(sql`'{}'`),
});

// Web form limit per IP (#145, baseline §1k, §1m): sends from one IP address, to any form of the region's workspaces, in its current minute,
// which starts at its first. Kept by features/web-form/ip-limit; a row is deleted once its minute has passed.
export const webFormSendByIp = pgTable("web_form_send_by_ip", {
  ip: text("ip").primaryKey(),
  sends: integer("sends").notNull(),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),
});

// The emails ChatNow itself sent for a workspace (#287): to staff about tickets, for their accounts, and forwarding tests. Only
// to tell whose one was that bounced, so it holds no address. Kept by features/email-counts/staff-emails, until it bounces or
// for 30 days.
export const sentStaffEmail = pgTable(
  "sent_staff_email",
  {
    /** The mail service's ID for it. */
    serviceId: text("service_id").primaryKey(),
    workspaceId: text("workspace_id").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("sent_staff_email_sent_at_idx").on(t.sentAt)],
);
