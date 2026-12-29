// Prints how many emails each workspace sent, received and had bounce in a month (#287), by workspace ID, until the operator
// dashboard shows it. It only reads. How to run it on production: docs/runbooks/287-email-totals.md.
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import type { MainDb } from "../src/db/client.ts";
import * as mainSchema from "../src/db/main-schema.ts";
import { COUNTED_EMAILS } from "../src/db/workspace-schema.ts";
import { createWorkspaceDirectory, serversFromEnv } from "../src/db/workspaces.ts";
import { monthlyEmails } from "../src/features/email-counts/email-counts.ts";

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
  const totals = await monthlyEmails({ workspaces: createWorkspaceDirectory({ main, servers }), servers }, month);
  console.log(`Emails in ${month} (UTC), ${totals.length} workspace(s). Each address counts as one.`);
  console.table(
    Object.fromEntries(
      totals.flatMap((total) => {
        if ("error" in total) return [];
        const { workspaceId, region, sent, received, bounced, kinds } = total;
        const sentKinds = COUNTED_EMAILS.filter((kind) => kind !== "received" && kind !== "bounced");
        return [[workspaceId, { region, sent, received, bounced, ...Object.fromEntries(sentKinds.map((kind) => [kind, kinds[kind] ?? 0])) }]];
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
