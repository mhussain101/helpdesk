// A region database's tables (#219, ADR-0010): one database in each data region, shared by that region's workspaces. It holds
// their unfinished sign-ups, verified staff emails and limit counts. The workspace list is in the main database
// (main-schema.ts, #218), and staff logins each in their own workspace's (workspace-schema.ts, #215).
// Every region's has the same tables and history. The first region's was the database all workspaces shared before, and what
// is left there from then is kept for the move (#220) to read; #221 drops it. Nothing else reads or writes any of it:
// - from before #218: oldWorkspaceList, oldWorkspaceDatabase and oldSubdomainChange;
// - from before #215: Better Auth's user, session, account, verification, organization, member and invitation, and
//   sign_in_event and sign_in_handover.
import { sql } from "drizzle-orm";
import { boolean, index, integer, pgTable, primaryKey, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { FIRST_REGION } from "../lib/regions.ts";

// From before #215, for the move (#220), like session, account and verification below.
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  // Lockout (#11): wrong passwords in a row, and when a lock ends. Kept by features/auth/lockout.
  failedSignIns: integer("failed_sign_ins").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  // Onboarding (#77, baseline §1e): asked after verifying, kept by features/onboarding. name above becomes
  // "<first name> <surname>" once given. phone: one international form, e.g. +442079460000, or none.
  // phoneAnswered: the phone step was answered or skipped. onboardedAt: the last step was done; until then the
  // app is closed to this person. Accounts from before #77 have none, so they go through it once.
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
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    activeOrganizationId: text("active_organization_id"),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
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

// From before #218, for the move (#220): the workspace list is in the main database (main-schema.ts).
export const oldWorkspaceList = pgTable("workspace", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  dataRegion: text("data_region").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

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

// Workspaces from before #215, for the move (#220): their name, timezone, team size, sender name and "Powered by" switch.
export const organization = pgTable("organization", {
  id: text("id").primaryKey(),
  name: text("name"),
  slug: text("slug").notNull().unique(),
  timezone: text("timezone"),
  /**
   * Where the workspace's own database is made when its email is verified (ADR-0002, #94), chosen at sign-up; no
   * screen changes it. A region's code from src/lib/regions.ts; workspaces from before sign-up asked are in the
   * first.
   */
  dataRegion: text("data_region").notNull().default(FIRST_REGION),
  teamSize: text("team_size"),
  senderName: text("sender_name"),
  poweredByOnEmails: boolean("powered_by_on_emails").notNull().default(true),
  logo: text("logo"),
  metadata: text("metadata"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const member = pgTable(
  "member",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("member"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("member_organization_id_idx").on(t.organizationId),
    index("member_user_id_idx").on(t.userId),
  ],
);

export const invitation = pgTable(
  "invitation",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role"),
    status: text("status").notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    inviterId: text("inviter_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [
    index("invitation_organization_id_idx").on(t.organizationId),
    index("invitation_email_idx").on(t.email),
  ],
);

// From before #218, for the move (#220): where each workspace's own database is, now in the main database's workspace list.
export const oldWorkspaceDatabase = pgTable("workspace_database", {
  workspaceId: text("workspace_id")
    .primaryKey()
    .references(() => oldWorkspaceList.id),
  region: text("region").notNull(),
  databaseName: text("database_name").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// From before #218, for the move (#220): each change of a subdomain, now in the main database.
export const oldSubdomainChange = pgTable(
  "subdomain_change",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => oldWorkspaceList.id, { onDelete: "cascade" }),
    oldSubdomain: text("old_subdomain").notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("subdomain_change_old_subdomain_idx").on(t.oldSubdomain), index("subdomain_change_workspace_id_idx").on(t.workspaceId)],
);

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

// From before #215, for the move (#220): sign-in history is now in each workspace's own database.
// Sign-in audit rows (#43, D8, D9): each sign-in, failed sign-in and sign-out of a staff member. Kept by
// features/auth/sign-in-audit. They belong to the person, not to a workspace (ADR-0001), and are kept until Release 10
// sets a retention period. userAgent is kept as the browser sent it; the page names the browser when it reads it.
// sessionId: the session a sign-in opened or a sign-out ended (none for a failed sign-in). A session ends only once.
export const signInEvent = pgTable(
  "sign_in_event",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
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

// From before #215: hand-overs are now in each workspace's own database.
// The hand-over after email verification (#78): the browser that signed up verifies on the root site, and its sign-in
// moves to the workspace's subdomain through a one-time link. Only the SHA-256 hash of the link's token is kept. It
// works once, for 60 seconds, in the browser it was made for (the same user agent), at that person's own subdomain.
export const signInHandover = pgTable("sign_in_handover", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  userAgent: text("user_agent"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});
