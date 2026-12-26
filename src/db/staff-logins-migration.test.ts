// Migration 0024 (#215) over a database from before it: every workspace joins the new list under its own ID, what refers
// to a workspace refers to that list, and unfinished sign-ups can still be finished. PGlite, in memory.
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import * as schema from "./schema";

const all = path.join(process.cwd(), "drizzle");

/** The migrations as they were before 0024. */
function earlier(): string {
  const folder = path.join(mkdtempSync(path.join(tmpdir(), "migrations-")), "drizzle");
  cpSync(all, folder, { recursive: true });
  const journalPath = path.join(folder, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8"));
  journal.entries = journal.entries.filter((entry: { idx: number }) => entry.idx < 24);
  writeFileSync(journalPath, JSON.stringify(journal));
  return folder;
}

it("carries over every workspace, its database and old subdomains, and which one an unfinished sign-up holds", async () => {
  const client = new PGlite("memory://");
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: earlier() });
  await client.exec(`
    INSERT INTO "organization" ("id", "slug", "name", "timezone", "data_region") VALUES
      ('w-acme', 'acme', NULL, NULL, 'uk'), ('w-new', 'new-co', 'New Co', 'Europe/Berlin', 'eu'), ('w-held', 'held', 'Held', 'Europe/London', 'eu');
    INSERT INTO "user" ("id", "name", "email", "email_verified") VALUES ('u-priya', 'Priya', 'priya@example.com', true), ('u-tom', 'tom', 'tom@example.com', false);
    INSERT INTO "member" ("id", "organization_id", "user_id", "role") VALUES ('m-1', 'w-acme', 'u-priya', 'owner'), ('m-2', 'w-new', 'u-tom', 'owner');
    INSERT INTO "workspace_database" ("workspace_id", "region", "database_name") VALUES ('w-acme', 'uk', 'ws_acme');
    INSERT INTO "subdomain_change" ("workspace_id", "old_subdomain", "changed_at") VALUES ('w-acme', 'old-acme', now());
    INSERT INTO "pending_verification" ("id", "user_id", "secret_hash", "existing_account", "expires_at") VALUES ('p-1', 'u-tom', 'x', true, now());
    INSERT INTO "kept_sign_up_form" ("pending_verification_id", "organization_id", "password_hash") VALUES ('p-1', 'w-held', 'y');
  `);

  await migrate(db, { migrationsFolder: all });

  expect(await db.select().from(schema.workspaceList).orderBy(schema.workspaceList.id)).toMatchObject([
    { id: "w-acme", slug: "acme", name: null, timezone: null, dataRegion: "uk" },
    { id: "w-held", slug: "held", name: "Held", dataRegion: "eu" },
    { id: "w-new", slug: "new-co", name: "New Co", timezone: "Europe/Berlin", dataRegion: "eu" },
  ]);
  expect(await db.select({ id: schema.user.id, workspaceId: schema.user.workspaceId }).from(schema.user).orderBy(schema.user.id)).toEqual([
    // A login from before stays as it was, until it is moved (#220).
    { id: "u-priya", workspaceId: null },
    { id: "u-tom", workspaceId: "w-new" },
  ]);
  for (const table of [schema.workspaceDatabase, schema.subdomainChange, schema.keptSignUpForm]) expect(await db.$count(table)).toBe(1);
  await expect(client.exec(`INSERT INTO "workspace_database" ("workspace_id", "region", "database_name") VALUES ('nobody', 'eu', 'ws_x')`)).rejects.toThrow(
    /workspace_database_workspace_id_workspace_id_fk/,
  );
});
