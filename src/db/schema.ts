// The shared database's tables: the workspace list, unfinished sign-ups, the verified staff emails and the limit counts.
// Staff logins are not here but each in its own workspace's database (workspace-schema.ts, #215, ADR-0010). Until #216 an
// unfinished sign-up is still a person in Better Auth's four tables (user, session, account, verification).
// What logins from before #215 left behind is kept for the move (#220) to read, and #221 drops it: the verified people in
// those four tables, organization, member and invitation (Better Auth's organization plugin, no longer used),
// sign_in_event and sign_in_handover. Nothing else reads or writes any of it.
import { sql } from "drizzle-orm";
import { boolean, index, integer, pgTable, primaryKey, text, timestamp, uniqueIndex, type AnyPgColumn } from "drizzle-orm/pg-core";
import { FIRST_REGION } from "../lib/regions.ts";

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
  /** The workspace an unfinished sign-up holds, whose owner they become (#215). None on a login from before #215. */
  workspaceId: text("workspace_id").references((): AnyPgColumn => workspaceList.id),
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

// The workspace list (#215, ADR-0010): every workspace's ID, subdomain and data region, an unfinished sign-up's too, which
// holds its subdomain. Its name and timezone are here only until its email is verified: they then move into the
// workspace's own database (settings in workspace-schema.ts, #214).
export const workspaceList = pgTable("workspace", {
  id: text("id").primaryKey(),
  /** Its subdomain. */
  slug: text("slug").notNull().unique(),
  /**
   * Where the workspace's own database is made when its email is verified (ADR-0002, #94), chosen at sign-up; no
   * screen changes it. A region's code from src/lib/regions.ts. Where a database actually is, is workspaceDatabase.region.
   */
  dataRegion: text("data_region").notNull(),
  name: text("name"),
  timezone: text("timezone"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// The email of every verified staff login, with its workspace (#215): what "Forgot your subdomain?" looks in. A copy,
// written when a sign-up is finished; the login itself is in the workspace's own database.
export const verifiedStaffEmail = pgTable(
  "verified_staff_email",
  {
    email: text("email").notNull(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaceList.id, { onDelete: "cascade" }),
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
   * first. Where a database actually is, is workspaceDatabase.region.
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

// The workspace directory (ADR-0002, #75): where each workspace's own database is. One row per workspace, written
// once its database is made and migrated, at email verification. Unfinished
// sign-ups have none. region: its code (src/lib/regions.ts). databaseName: its name on that region's Postgres; the connection
// itself comes from the environment, never from this row, so a preview can't reach production.
// No cascade: deleting a workspace that has a database must not leave that database behind unnoticed.
export const workspaceDatabase = pgTable("workspace_database", {
  workspaceId: text("workspace_id")
    .primaryKey()
    .references(() => workspaceList.id),
  region: text("region").notNull(),
  databaseName: text("database_name").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Each change of a workspace's subdomain (#152, baseline §1g, §1k), kept by features/tenancy/old-subdomains. For 90 days
// from changedAt, oldSubdomain takes people to the workspace's subdomain of the day, receives its email and is nobody
// else's to take; then the daily cleanup deletes the row. The rows of the last 30 days are also the count of changes, so
// a switch back leaves the older row where it is.
export const subdomainChange = pgTable(
  "subdomain_change",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaceList.id, { onDelete: "cascade" }),
    oldSubdomain: text("old_subdomain").notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("subdomain_change_old_subdomain_idx").on(t.oldSubdomain), index("subdomain_change_workspace_id_idx").on(t.workspaceId)],
);

// Which browser signed up. The cookie holds a random secret; only its SHA-256 hash is stored here.
// The verification link signs a browser in only if its cookie matches a row for the user in the link.
// existingAccount: this browser signed up with an email that already had an account (#6). It sees the same
// holding page, but its "Send the email again" sends "You already have an account", and no link signs it in.
export const pendingVerification = pgTable(
  "pending_verification",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    secretHash: text("secret_hash").notNull().unique(),
    existingAccount: boolean("existing_account").notNull().default(false),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("pending_verification_user_id_idx").on(t.userId)],
);

// The form of a browser that signed up with an email that already had an account (#44, amends #6). Its workspace
// (workspaceList, with nobody in it yet) holds the chosen address from the first submit, as any sign-up does. The
// password is kept only as a hash. "Change email address" to a new address turns it into an ordinary unfinished
// sign-up and deletes this row; a change to another account's address sets shownEmail. emailChanges: as for
// verificationEmail, at most 3. createdAt: the first submit, from which the 7 days before deletion count (D65): the
// cleanup deletes this row's workspace with it.
export const keptSignUpForm = pgTable("kept_sign_up_form", {
  pendingVerificationId: text("pending_verification_id")
    .primaryKey()
    .references(() => pendingVerification.id, { onDelete: "cascade" }),
  organizationId: text("organization_id")
    .notNull()
    .unique()
    .references(() => workspaceList.id, { onDelete: "cascade" }),
  passwordHash: text("password_hash").notNull(),
  emailChanges: integer("email_changes").notNull().default(0),
  shownEmail: text("shown_email"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// The newest verification link of a person, and their unfinished sign-up's address changes (#5, #42). Better Auth's
// links can't be revoked, so we keep the SHA-256 hash of the newest one and refuse any other (a change sets a value
// that matches no link). emailChanges: changes made from the holding page, at most 3 for the sign-up's life.
// shownEmail: the address the holding page shows when the last change went to an address that already has an
// account (#42); the person's own email stays as it was. Null otherwise.
export const verificationEmail = pgTable("verification_email", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  latestTokenHash: text("latest_token_hash"),
  emailChanges: integer("email_changes").notNull().default(0),
  shownEmail: text("shown_email"),
});

// The holding page's emails to each address in the last 24 hours (#5, #42, D82), whoever they were for: the
// verification email and "You already have an account" alike. Keyed by address, so a new address starts its own
// count of 3 a day, and the one-minute wait follows the address too.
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

// "Forgot your subdomain?" (#79, baseline §1g): its own counts, apart from the holding page's. Kept by
// features/auth/subdomain-reminder. subdomainReminderSent: when reminders went to a staff login's address in the last
// 24 hours; the daily cleanup forgets an address with none. subdomainReminderPressByIp: presses with a well-formed
// email from one IP address in its current hour, which starts at its first press; a row is deleted once its hour has
// passed.
export const subdomainReminderSent = pgTable("subdomain_reminder_sent", {
  email: text("email").primaryKey(),
  sentAt: timestamp("sent_at", { withTimezone: true }).array().notNull().default(sql`'{}'`),
});

export const subdomainReminderPressByIp = pgTable("subdomain_reminder_press_by_ip", {
  ip: text("ip").primaryKey(),
  presses: integer("presses").notNull(),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),
});

// Web form limit per IP (#145, baseline §1k): sends from one IP address, to any workspace's form, in its current minute,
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
