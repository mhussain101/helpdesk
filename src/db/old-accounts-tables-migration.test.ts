// Migration 0028 (#221) over the first region's database as #220 left it: the old accounts tables, still full, go, and what a
// region database is for stays. PGlite, in memory.
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import * as schema from "./schema";

const all = path.join(process.cwd(), "drizzle");

/** The migrations as they were before 0028. */
function earlier(): string {
  const folder = path.join(mkdtempSync(path.join(tmpdir(), "migrations-")), "drizzle");
  cpSync(all, folder, { recursive: true });
  const journalPath = path.join(folder, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8"));
  journal.entries = journal.entries.filter((entry: { idx: number }) => entry.idx < 28);
  writeFileSync(journalPath, JSON.stringify(journal));
  return folder;
}

it("drops the old accounts tables with their rows, and keeps sign-ups, staff emails and limit counts", async () => {
  const client = new PGlite("memory://");
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: earlier() });
  await client.exec(`
    INSERT INTO "organization" ("id", "slug", "data_region") VALUES ('w-acme', 'acme', 'uk');
    INSERT INTO "workspace" ("id", "slug", "data_region") VALUES ('w-acme', 'acme', 'uk');
    INSERT INTO "user" ("id", "name", "email", "email_verified") VALUES ('u-priya', 'Priya', 'priya@example.com', true);
    INSERT INTO "account" ("id", "account_id", "provider_id", "user_id", "password") VALUES ('a-1', 'u-priya', 'credential', 'u-priya', 'hash');
    INSERT INTO "session" ("id", "token", "user_id", "expires_at") VALUES ('s-1', 'token', 'u-priya', now());
    INSERT INTO "verification" ("id", "identifier", "value", "expires_at") VALUES ('v-1', 'reset', 'u-priya', now());
    INSERT INTO "member" ("id", "organization_id", "user_id", "role") VALUES ('m-1', 'w-acme', 'u-priya', 'owner');
    INSERT INTO "invitation" ("id", "organization_id", "email", "expires_at", "inviter_id") VALUES ('i-1', 'w-acme', 'tom@example.com', now(), 'u-priya');
    INSERT INTO "workspace_database" ("workspace_id", "region", "database_name") VALUES ('w-acme', 'uk', 'ws_acme');
    INSERT INTO "subdomain_change" ("workspace_id", "old_subdomain", "changed_at") VALUES ('w-acme', 'old-acme', now());
    INSERT INTO "sign_in_event" ("user_id", "event", "at") VALUES ('u-priya', 'signed-in', now());
    INSERT INTO "sign_in_handover" ("token_hash", "user_id", "expires_at") VALUES ('x', 'u-priya', now());

    INSERT INTO "verified_staff_email" ("email", "workspace_id") VALUES ('priya@example.com', 'w-acme');
    INSERT INTO "unfinished_sign_up" ("id", "email", "password_hash", "workspace_name", "timezone", "first_submitted_at")
      VALUES ('w-new', 'tom@example.com', 'hash', 'New Co', 'Europe/Berlin', now());
    INSERT INTO "signing_up_browser" ("secret_hash", "sign_up_id", "expires_at") VALUES ('y', 'w-new', now());
    INSERT INTO "emails_sent_to_address" ("email", "sent_at") VALUES ('tom@example.com', ARRAY[now()]);
    INSERT INTO "subdomain_reminder_sent" ("email", "sent_at") VALUES ('priya@example.com', ARRAY[now()]);
    INSERT INTO "sign_in_failure_by_ip" ("ip", "failures", "window_started_at") VALUES ('192.0.2.1', 1, now());
    INSERT INTO "holding_page_press_by_ip" ("ip", "presses", "window_started_at") VALUES ('192.0.2.1', 1, now());
    INSERT INTO "web_form_send_by_ip" ("ip", "sends", "window_started_at") VALUES ('192.0.2.1', 1, now());
  `);

  await migrate(db, { migrationsFolder: all });

  const { rows } = await client.query<{ name: string }>(`SELECT table_name AS name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY 1`);
  const kept = [
    "emails_sent_to_address",
    "holding_page_press_by_ip",
    "sign_in_failure_by_ip",
    "signing_up_browser",
    "subdomain_reminder_sent",
    "unfinished_sign_up",
    "verified_staff_email",
    "web_form_send_by_ip",
  ];
  const addedSince = ["claimed_domain", "proven_support_address", "sent_staff_email"];
  expect(rows.map((row) => row.name)).toEqual([...kept, ...addedSince].sort());
  for (const name of kept) expect((await client.query(`SELECT 1 FROM "${name}"`)).rows, name).toHaveLength(1);
});
