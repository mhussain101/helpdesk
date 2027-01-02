// Wrong on purpose (#472): tables emptied by a list, each of which the lint rule in eslint.config.mjs has to refuse in a test file. ESLint reports an
// "eslint-disable" line that has nothing to silence as an error here, so a rule that stops working fails npm run check. What has no such line has to
// pass. Nothing uses this file.
import { sql } from "drizzle-orm";
import { ticket } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";

export const emptied = [
  // eslint-disable-next-line no-restricted-syntax -- a table list
  (db: WorkspaceDb) => db.execute(sql`truncate ticket, message cascade`),
  // eslint-disable-next-line no-restricted-syntax -- one table, in capitals, after another statement
  (db: WorkspaceDb) => db.execute(sql`select 1; TRUNCATE TABLE ${ticket}`),
  // eslint-disable-next-line no-restricted-syntax -- as plain text
  (db: WorkspaceDb) => db.execute("truncate ticket"),
  // eslint-disable-next-line no-restricted-syntax -- as plain text made into SQL
  () => sql.raw("truncate ticket"),
  // eslint-disable-next-line no-restricted-syntax -- the same, put together
  (name: string) => sql.raw(`truncate ${name}`),
];

// Free: one table emptied with the query builder, as some tests do in the middle on purpose, and the word where it isn't a statement.
export const free = [(db: WorkspaceDb) => db.delete(ticket), () => sql`select 'truncate ' || ${ticket.subject}`, "truncate text-sm"];
