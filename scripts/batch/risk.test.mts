import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { type ChangedFile, CLEAN_UP, riskOf } from "./risk.mts";

const changed = (path: string, patch = "@@ -1 +1 @@\n-a\n+b"): ChangedFile => ({ path, patch, changes: 2 });

describe("riskOf", () => {
  it.each([
    "src/components/composer.tsx",
    "src/features/tickets/labels.ts",
    "src/app/inbox/page.tsx",
    "src/app/sign-in/sign-in-form.tsx",
    "src/app/portal/sign-up/sign-up-form.tsx",
    "src/app/portal/page.tsx",
    "src/app/portal/[reference]/page.tsx",
    "src/app/portal/profile/page.tsx",
    "src/features/portal/request-status.ts",
    "src/features/portal/requests.test.ts",
    "src/app/files/gone/page.tsx",
    "src/components/deleted-ticket.tsx",
    "src/features/files/file-rules.ts",
    "src/features/auth/daily-cleanup.test.ts",
    "src/db/workspace-schema.ts",
    "e2e/tickets.spec.ts",
    "docs/test-scripts/087-reply.md",
    "docs/requirements/tickets.md",
    "docs/adr/0008-amazon-for-email-and-files.md",
    "docs/DESIGN.md",
    "docs/agents/code-map.md",
    "docs/runbooks/195-amazon-files.md",
    "docs/ROADMAP.md",
    ".env.example",
    "docs/decisions.md",
    "docs/decisions/467.md",
  ])("calls %s low", (path) => {
    expect(riskOf([changed(path)])).toEqual({ level: "low", reasons: [] });
  });

  it.each([
    ["Sign-in", "src/features/auth/sign-in.ts"],
    ["Sign-in", "src/features/your-details/actions.ts"],
    ["Sign-in", "src/app/api/auth/[...all]/route.ts"],
    ["Sign-in", "src/app/verify-email/handover/route.ts"],
    ["Sign-in", "src/app/reset-password/page.tsx"],
    ["Sign-in", "src/app/sign-in/layout.tsx"],
    ["Sign-in", "src/lib/auth.ts"],
    ["Sign-in", "src/lib/auth-parts.ts"],
    ["Sign-in", "src/features/customer-logins/customer-logins.ts"],
    ["Sign-in", "src/app/portal/confirm/route.ts"],
    ["Sign-in", "src/app/portal/confirm/gone/page.tsx"],
    ["Sign-in", "src/app/portal/check-email/page.tsx"],
    ["Sign-in", "src/app/portal/sign-in/page.tsx"],
    ["Sign-in", "src/app/portal/sign-up/page.tsx"],
    ["Sign-in", "src/app/portal/forgot-password/page.tsx"],
    ["Sign-in", "src/app/portal/reset-password/page.tsx"],
    ["Who can see a request", "src/features/portal/requests.ts"],
    ["Who can see a request", "src/features/portal/require-customer.ts"],
    ["Sign-in", "src/lib/ip-limit.ts"],
    ["Workspace separation", "src/features/workspaces/require-workspace.ts"],
    ["Workspace separation", "src/features/tenancy/current-site.ts"],
    ["Workspace separation", "src/features/settings/change-subdomain.ts"],
    ["Workspace separation", "src/db/client.ts"],
    ["Workspace separation", "src/db/workspace-list.ts"],
    ["Workspace separation", "src/lib/unique-violation.ts"],
    ["Workspace separation", "src/proxy.ts"],
    ["Who can open a file", "src/app/files/[id]/route.ts"],
    ["Who can open a file", "src/app/portal/files/[id]/route.ts"],
    ["Who can open a file", "src/features/files/files.ts"],
    ["Who can open a file", "src/lib/amazon-file-store.ts"],
    ["Automatic clean-up", "src/app/api/cron/daily-cleanup/route.ts"],
    ["Automatic clean-up", "src/features/auth/daily-cleanup.ts"],
    ["Money", "src/features/billing/plans.ts"],
    ["CI and automation", ".github/workflows/ci.yml"],
    ["CI and automation", "scripts/batch/risk.mts"],
    ["CI and automation", "vitest.config.mts"],
    ["CI and automation", ".nvmrc"],
    ["CI and automation", "next.config.ts"],
    ["CI and automation", "drizzle-main.config.ts"],
    ["CI and automation", ".gitignore"],
    ["CI and automation", ".env.production"],
    ["CI and automation", "src/test/database-snapshots.ts"],
    ["CI and automation", "src/db/migration-safety.ts"],
    ["CI and automation", "src/db/migration-safety.test.ts"],
    ["Dependencies", ".npmrc"],
    ["CI and automation", ".claude/settings.json"],
    ["CI and automation", "CLAUDE.md"],
    ["CI and automation", "docs/HOW-WE-WORK.md"],
    ["CI and automation", "docs/workflow.md"],
    ["CI and automation", "docs/agents/batches.md"],
    ["CI and automation", "docs/agents/aws.md"],
    ["What we set up in AWS", "aws/email-and-files.yaml"],
  ])("calls it high for %s: %s", (reason, path) => {
    const { level, reasons } = riskOf([changed("src/components/composer.tsx"), changed(path)]);
    expect(level).toBe("high");
    expect(reasons).toContain(`${reason}: ${path}`);
  });

  const migration = (...sql: string[]) => riskOf([changed("drizzle-workspace/0030_new.sql", `@@ -0,0 +1 @@\n${sql.join("\n").split("\n").map((l) => `+${l}`).join("\n")}`)]);

  it("calls a migration low when it leaves the data there is alone", () => {
    expect(migration(
      "-- Rows are never updated here.",
      'CREATE TABLE "note" (\n\t"id" uuid PRIMARY KEY NOT NULL,\n\t"ticket_id" uuid NOT NULL\n);\n--> statement-breakpoint',
      'ALTER TABLE "ticket" ADD COLUMN "note_id" uuid;--> statement-breakpoint',
      'ALTER TABLE "note" ADD CONSTRAINT "a_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."ticket"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint',
      'ALTER TABLE "ticket" ADD CONSTRAINT "b_fk" FOREIGN KEY ("note_id") REFERENCES "public"."note"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint',
      'CREATE UNIQUE INDEX "c_idx" ON "note" USING btree ("ticket_id");--> statement-breakpoint',
      'CREATE INDEX "d_idx" ON "ticket" USING btree ("note_id");--> statement-breakpoint',
      'ALTER TABLE "ticket" ADD COLUMN "cc" text[] DEFAULT \'{}\' NOT NULL;--> statement-breakpoint',
      'ALTER TABLE "ticket" DROP CONSTRAINT "ticket_kind";--> statement-breakpoint',
      'ALTER TABLE "ticket" ADD CONSTRAINT "ticket_kind" CHECK ("ticket"."kind" in (\'a\', \'b\'));',
    )).toEqual({ level: "low", reasons: [] });
  });

  it.each([
    'DROP TABLE "note";',
    'ALTER TABLE "ticket" DROP COLUMN "note";',
    'ALTER TABLE "ticket" RENAME COLUMN "a" TO "b";',
    'ALTER TABLE "ticket" ALTER COLUMN "a" SET DATA TYPE integer;',
    'ALTER TABLE "ticket" ADD COLUMN "a" text NOT NULL;',
    'ALTER TABLE "ticket" DROP CONSTRAINT "a";',
    'CREATE UNIQUE INDEX "a_idx" ON "ticket" USING btree ("a");',
    'ALTER TABLE "ticket" ADD COLUMN "x" text, DROP COLUMN "subject";',
    'ALTER TABLE "ticket" ADD CONSTRAINT "c" CHECK (true), DROP COLUMN "subject";',
    'ALTER TABLE "ticket" ADD CONSTRAINT "c" CHECK ("a" in (1, 2)), ALTER COLUMN "y" TYPE int USING "y"::int;',
    'ALTER TABLE "ticket" ADD COLUMN "x" text DEFAULT \'(\', DROP COLUMN "subject";',
    'ALTER TABLE "ticket" ADD COLUMN "x" text /* ( */, DROP COLUMN "subject" /* ) */;',
    'ALTER TABLE "ticket" ADD COLUMN "x" text -- (\n, DROP COLUMN "subject" -- )\n;',
    'UPDATE "ticket" SET "a" = 1;',
    'DELETE FROM "ticket";',
    "DO $$ BEGIN PERFORM 1; END $$;",
  ])("calls a migration high when it touches what is there: %s", (sql) => {
    expect(migration('ALTER TABLE "ticket" ADD COLUMN "fine" text;--> statement-breakpoint', sql).reasons).toEqual(["Existing data: drizzle-workspace/0030_new.sql"]);
  });

  it("calls a change to an earlier migration high", () => {
    expect(riskOf([changed("drizzle/0001_first.sql", '@@ -1 +1 @@\n-CREATE TABLE "a" ();\n+CREATE TABLE "b" ();')]).reasons).toEqual(["Existing data: drizzle/0001_first.sql"]);
  });

  it.each([
    ["appended to", '@@ -1 +1,2 @@\n CREATE TABLE "a" ();\n+ALTER TABLE "ticket" ADD COLUMN "x" text;'],
    ["inserted into", '@@ -4,0 +5 @@\n+CREATE INDEX "x_idx" ON "ticket" USING btree ("x");'],
  ])("calls an earlier migration high when something harmless is %s it, as it may have run already", (_, patch) => {
    expect(riskOf([changed("drizzle/0001_first.sql", patch)]).reasons).toEqual(["Existing data: drizzle/0001_first.sql"]);
  });

  describe("the journal, which says which migrations run", () => {
    const journal = "drizzle-workspace/meta/_journal.json";
    const sql = changed("drizzle-workspace/0028_new.sql", '@@ -0,0 +1 @@\n+ALTER TABLE "ticket" ADD COLUMN "x" text;');
    const entry = (when: number, tag: string) => `+    },\n+    {\n+      "idx": 28,\n+      "version": "7",\n+      "when": ${when},\n+      "tag": "${tag}",\n+      "breakpoints": true\n`;
    const adds = (...entries: string[]) => changed(journal, `@@ -197,6 +197,13 @@\n       "when": 1000,\n       "tag": "0027_old",\n       "breakpoints": true\n${entries.join("")}     }\n   ]\n }\n\\ No newline at end of file`);

    it("is low when it only adds a new migration at the end", () => {
      expect(riskOf([adds(entry(2000, "0028_new")), sql])).toEqual({ level: "low", reasons: [] });
      const second = changed("drizzle-workspace/0029_newer.sql", '@@ -0,0 +1 @@\n+ALTER TABLE "ticket" ADD COLUMN "y" text;');
      expect(riskOf([adds(entry(2000, "0028_new"), entry(3000, "0029_newer")), sql, second]).level).toBe("low");
    });

    it.each<[string, ChangedFile[]]>([
      ["it changes when an earlier one was made", [changed(journal, '@@ -8 +8 @@\n-      "when": 1000,\n+      "when": 9000,'), sql]],
      ["the new entry names an earlier migration", [adds(entry(2000, "0005_sample_ticket")), sql]],
      ["the migration it names was only changed", [adds(entry(2000, "0028_new")), changed(sql.path)]],
      ["the migration it names is another database's", [adds(entry(2000, "0028_new")), { ...sql, path: "drizzle/0028_new.sql" }]],
      ["the new entry is older than the last", [adds(entry(900, "0028_new")), sql]],
      ["the second new entry is older than the first", [adds(entry(3000, "0028_new"), entry(2000, "0028_new")), sql]],
      ["the entry isn't at the end", [changed(journal, `@@ -8,3 +8,10 @@\n       "when": 1000,\n       "tag": "0001_old",\n       "breakpoints": true\n${entry(2000, "0028_new")}     },\n     {\n       "idx": 2,`), sql]],
      ["it can't be seen", [{ path: journal, changes: 9000 }, sql]],
      ["it was moved", [{ ...adds(entry(2000, "0028_new")), previousPath: "drizzle/meta/_journal.json" }, sql]],
    ])("is high when %s", (_, files) => {
      const { level, reasons } = riskOf(files);
      expect(level).toBe("high");
      expect(reasons.join()).toContain(`Existing data: ${journal}`);
    });
  });

  it("calls a new package or script high, and a newer version low", () => {
    const pack = (patch: string) => riskOf([changed("package.json", `@@ -1 +1 @@\n${patch}`), changed("package-lock.json")]).reasons;
    expect(pack('-    "zod": "^4.1.0",\n+    "zod": "^4.2.0",')).toEqual([]);
    expect(pack('+    "left-pad": "^1.0.0",')).toEqual(["Dependencies: package.json"]);
    expect(pack('-    "zod": "^4.1.0"\n+    "zod": "github:someone/zod"')).toEqual(["Dependencies: package.json"]);
    expect(pack('-    "lint": "eslint"\n+    "lint": "true"')).toEqual(["Dependencies: package.json"]);
  });

  it("calls a lock file high when it changes alone, takes a package from elsewhere, or can't be read", () => {
    const update = changed("package.json", '@@ -1 +1 @@\n-    "zod": "^4.1.0",\n+    "zod": "^4.2.0",');
    const lock = (host: string) => changed("package-lock.json", `@@ -1 +1 @@\n-      "resolved": "https://registry.npmjs.org/zod/-/zod-4.1.0.tgz",\n+      "resolved": "https://${host}/zod/-/zod-4.2.0.tgz",`);
    expect(riskOf([update, lock("registry.npmjs.org")]).level).toBe("low");
    expect(riskOf([lock("registry.npmjs.org")]).reasons).toEqual(["Dependencies: package-lock.json"]);
    expect(riskOf([update, lock("registry.npmjs.org.example.com")]).reasons).toEqual(["Dependencies: package-lock.json"]);
    expect(riskOf([update, { path: "package-lock.json", changes: 9000 }]).level).toBe("high");
  });

  describe("what the daily job deletes, wherever its code is", () => {
    const file = "src/features/tickets/tickets.ts";
    const high = [`Automatic clean-up: ${file}`];

    it.each([
      ["a line inside, named by the hunk's own header", "@@ -746,3 +746,3 @@ export async function eraseDeletedTickets(db: WorkspaceDb): Promise<number> {\n       a();\n-      if (!over) return;\n+      b();"],
      ["a line inside, below its first line", "@@ -738,4 +738,4 @@ const other = 1;\n \n export async function eraseDeletedTickets(\n   db: WorkspaceDb,\n ): Promise<number> {\n-  const isOver = a;\n+  const isOver = b;"],
      ["its time limit", "@@ -660 +660 @@ const other = 1;\n-const DELETED_DAYS = 30;\n+const DELETED_DAYS = 3;"],
    ])("calls a change to it high: %s", (_, patch) => {
      expect(riskOf([changed(file, patch)]).reasons).toEqual(high);
    });

    it.each([
      [file, "-const DAY_MS = 24 * 60 * 60 * 1000;\n+const DAY_MS = 60 * 1000;"],
      ["src/features/receiving/receiving.ts", "-const HOUR_MS = 60 * 60 * 1000;\n+const HOUR_MS = 1000;"],
      [file, '-const DAY_MS = 24 * 60 * 60 * 1000;\n+import { DAY_MS } from "@/lib/time";'],
    ])("calls a change to the unit its limits are counted in high: %s", (path, lines) => {
      expect(riskOf([changed(path, `@@ -661 +661 @@ const other = 1;\n${lines}`)]).reasons).toEqual([`Automatic clean-up: ${path}`]);
    });

    it("calls a line that only uses such a unit low", () => {
      expect(riskOf([changed(file, "@@ -9 +9 @@ const other = 1;\n-const a = 2 * DAY_MS;\n+const a = 3 * DAY_MS;")]).level).toBe("low");
    });

    it("calls a change beside it low", () => {
      const after = "@@ -758,5 +758,5 @@ export async function eraseDeletedTickets(db: WorkspaceDb): Promise<number> {\n   return erased;\n }\n \n-const a = 1;\n+const a = 2;";
      const uses = "@@ -868,3 +868,3 @@ export async function listTickets(db: WorkspaceDb) {\n     ? gt(ticket.deletedAt, goneIfDeletedBy(now))\n-    : a;\n+    : b;";
      expect(riskOf([changed(file, after), changed(file, uses)])).toEqual({ level: "low", reasons: [] });
    });

    it("knows every function the daily job takes from elsewhere, and names only what exists", () => {
      const root = path.join(import.meta.dirname, "../..");
      const job = readFileSync(path.join(root, "src/features/auth/daily-cleanup.ts"), "utf8");
      const taken = [...job.matchAll(/^import \{([^}]+)\} from "@\/features\//gm)].flatMap(([, names]) => names.split(",").map((name) => name.trim()).filter(Boolean));
      expect(taken).toContain("eraseDeletedTickets");
      expect(CLEAN_UP).toEqual(expect.arrayContaining(taken));
      const defined = execFileSync("git", ["grep", "-howE", `(function|const) (${CLEAN_UP.join("|")})`, "--", "src/features"], { cwd: root, encoding: "utf8" });
      expect(new Set(defined.trim().split("\n").map((line) => line.split(" ")[1]))).toEqual(new Set(CLEAN_UP));
    });

    it("covers every constant those are worked out from", () => {
      const root = path.join(import.meta.dirname, "../..");
      const names = `(function|const) (${CLEAN_UP.join("|")})`;
      const found = execFileSync("git", ["grep", "-lwE", names, "--", "src/features"], { cwd: root, encoding: "utf8" }).trim().split("\n").filter((name) => !name.includes(".test."));
      const uses = new Set<string>();
      for (const name of found) {
        // Each statement at the left margin: a constant's line, or a function up to its closing brace.
        const code = readFileSync(path.join(root, name), "utf8").replace(/^\s*(\/\/|\/?\*).*$/gm, "");
        for (const [statement] of code.matchAll(new RegExp(`^(export )?(async )?${names}\\b(.*;$|[^]*?^\\})`, "gm"))) {
          for (const [constant] of statement.matchAll(/\b[A-Z][A-Z\d]*_[A-Z\d_]+\b/g)) uses.add(constant);
        }
      }
      expect([...uses]).toEqual(expect.arrayContaining(["DELETED_DAYS", "DAY_MS", "HOUR_MS"]));
      const low = [...uses].filter((constant) => riskOf([changed("src/lib/a.ts", `@@ -1 +1 @@\n-const ${constant} = 1;\n+const ${constant} = 2;`)]).level === "low");
      expect(low).toEqual([]);
    });
  });

  it("calls every file in the top folder high, but those named here", () => {
    const root = path.join(import.meta.dirname, "../..");
    const top = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).trim().split("\n").filter((name) => !name.includes("/"));
    // The packages have rules of their own, by what changed in them. .env.example says which settings there are, and holds none.
    const others = [".env.example", "CONTEXT.md", "README.md", "package-lock.json", "package.json"];
    expect(top.filter((name) => !others.includes(name) && riskOf([changed(name)]).level === "low")).toEqual([]);
  });

  it("looks at where a moved file came from", () => {
    expect(riskOf([{ ...changed("src/lib/moved.ts"), previousPath: "src/features/auth/sign-in.ts" }]).level).toBe("high");
  });

  it("sees a page losing its workspace check", () => {
    const patch = "@@ -1 +1 @@\n-  const workspace = await requireWorkspace();\n+  const workspace = everyone;";
    expect(riskOf([changed("src/app/inbox/page.tsx", patch)]).reasons[0]).toMatch(/^Workspace separation/);
  });

  it("calls what it can't see high", () => {
    expect(riskOf([]).level).toBe("high");
    expect(riskOf([{ path: "src/components/icon.tsx", changes: 9000 }]).level).toBe("high");
    expect(riskOf(Array.from({ length: 3000 }, (_, i) => changed(`docs/test-scripts/${i}.md`))).level).toBe("high");
  });

  it("names each reason once, with how many files", () => {
    expect(riskOf([changed("src/features/auth/a.ts"), changed("src/features/auth/b.ts"), changed("src/features/auth/c.ts")]).reasons).toEqual(["Sign-in: src/features/auth/a.ts and 2 more"]);
  });
});
