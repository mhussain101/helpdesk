// Prints how many emails each workspace sent, received and had bounce in a month (#287), and the size of its files now (#292), by
// workspace ID, until the operator dashboard shows it. It only reads. How to run it on production: docs/runbooks/287-email-totals.md.
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import type { MainDb } from "../src/db/client.ts";
import * as mainSchema from "../src/db/main-schema.ts";
import { SENT_EMAILS } from "../src/db/workspace-schema.ts";
import { createWorkspaceDirectory, serversFromEnv } from "../src/db/workspaces.ts";
import { monthlyTotals } from "../src/features/email-counts/email-counts.ts";
import { storageShown } from "../src/features/files/file-rules.ts";

const month = process.argv[2] ?? "";
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. See docs/runbooks/287-email-totals.md.");
  process.exit(1);
}

const servers = serversFromEnv(process.env);
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
let failed = 0;
try {
  const main = drizzle({ client: pool, schema: mainSchema }) as unknown as MainDb;
  const totals = await monthlyTotals({ workspaces: createWorkspaceDirectory({ main, servers }), servers }, month);
  console.log(`Emails in ${month} (UTC), ${totals.length} workspace(s). Each address counts as one. "files" is what is stored now, of 1 GB.`);
  console.table(
    Object.fromEntries(
      totals.flatMap((total) => {
        if ("error" in total) return [];
        const { workspaceId, region, sent, received, bounced, kinds, fileBytes } = total;
        return [[workspaceId, { region, files: storageShown(fileBytes).used, sent, received, bounced, ...Object.fromEntries(SENT_EMAILS.map((kind) => [kind, kinds[kind] ?? 0])) }]];
      }),
    ),
  );
  for (const total of totals) {
    if (!("error" in total)) continue;
    failed += 1;
    console.error(`Workspace ${total.workspaceId} (${total.region}) could not be read: ${total.error}`);
  }
} catch (error) {
  console.error((error as Error).message);
  failed += 1;
} finally {
  await pool.end();
}
// The workspaces' own connections would keep it open for a few seconds more.
process.exit(failed > 0 ? 1 : 0);
