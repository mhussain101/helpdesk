// The main database's tables (#218, ADR-0010), in London, reached with DATABASE_URL: the workspace list, the subdomains
// workspaces have left, and one limit count. It never holds a person's details: no name, email or readable IP address
// (features/auth/main-database.test.ts reads every table and checks). What names people is in the region databases
// (schema.ts) and in each workspace's own (workspace-schema.ts).
import { index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

// Every workspace: its ID, subdomain, data region and database. An unfinished sign-up holds its subdomain with a row of its
// own, under the ID its workspace will have, whose databaseName is empty until its email is verified. One unique
// constraint for both, so of two people who race for a subdomain one wins.
export const workspaceList = pgTable("workspace", {
  id: text("id").primaryKey(),
  /** Its subdomain. */
  slug: text("subdomain").notNull().unique(),
  /** Where its own database is made (ADR-0002, #94): a region's code from src/lib/regions.ts, chosen at sign-up. No screen changes it. */
  dataRegion: text("data_region").notNull(),
  /**
   * Its database's name on that region's Postgres, written once the database is made, migrated and filled. The connection
   * itself comes from the environment, never from this row, so a preview can't reach production.
   */
  databaseName: text("database_name").unique(),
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

// "Forgot your subdomain?" per IP (#79, baseline §1g, §1m): presses with a well-formed email from one IP address in its
// current hour, which starts at its first press. Kept by features/auth/subdomain-reminder, which scrambles the address
// first and deletes rows whose hour has passed.
export const reminderPressByIp = pgTable("reminder_press_by_ip", {
  /** Scrambled with the app's secret (scramble() in src/lib/secret.ts), never as it is. */
  ip: text("scrambled_ip").primaryKey(),
  presses: integer("presses").notNull(),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),
});
