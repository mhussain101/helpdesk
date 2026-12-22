// Tables of a workspace database (ADR-0002): one Postgres database per workspace, for its customers, tickets,
// messages and history. The accounts database's tables are in schema.ts. After changing this file run
// `npm run db:generate:workspace` and commit the new file in drizzle-workspace/.
// Imports here carry their .ts extension: scripts/migrate.mts loads this file with plain Node.
import { sql } from "drizzle-orm";
import { boolean, check, pgTable, text, timestamp } from "drizzle-orm/pg-core";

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
