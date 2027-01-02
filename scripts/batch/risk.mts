// How risky a ticket PR is, from the files it changes (docs/adr/0013-risk-levels-and-batches-that-run-themselves.md).
// High: a mistake is hard to undo or shows data to the wrong person, so the owner tests it on its own preview and merges it.
// Low: it can merge into the batch by itself, and the owner first sees it on the live site, as neither it nor a batch has a preview.
// .github/workflows/batch.yml runs the batch branch's copy of this file, so a PR can't loosen its own rules.
// What the files can't show, such as setup that isn't finished, is raised by hand with the label.

export type Risk = "high" | "low";

/** A changed file, as GitHub lists it. `patch` is missing when the change is too big to show. */
export type ChangedFile = { path: string; previousPath?: string; patch?: string; changes?: number };

/** GitHub lists at most this many files of a PR. */
export const MAX_FILES = 3000;

const paths: [reason: string, path: RegExp][] = [
  // The pages too, as they decide things: whose reset link works, who is sent on. Only their forms (*-form.tsx) are low. Of the customer
  // portal, only the login pages: what its other pages show is decided by "Who can see a request", below (decision 204).
  ["Sign-in", /^src\/features\/(auth|customer-logins|your-details)\/|^src\/lib\/(auth|auth-parts|secret|leaked-passwords|ip-limit)\./],
  ["Sign-in", /^src\/app\/(api\/auth|sign-in|sign-up|forgot-[a-z]+|reset-password|verify-email|check-email|change-email|recent-sign-ins|portal\/(sign-[a-z]+|check-email|confirm|[a-z]+-password))\/(?!.*-form\.tsx$)/],
  ["Who can see a request", /^src\/features\/portal\/(requests|require-customer)\./],
  ["Workspace separation", /^src\/features\/(workspaces|tenancy)\/|^src\/features\/settings\/change-subdomain\.|^src\/(proxy|lib\/regions|lib\/unique-violation|db\/client|db\/workspaces|db\/workspace-list)\./],
  ["Who can open a file", /^src\/app\/(files|portal\/files|api\/file-store)\/(.*\/)?route\.ts$|^src\/features\/files\/files\.|^src\/lib\/[a-z-]*file-store\./],
  ["Automatic clean-up", /^src\/app\/api\/cron\/|^src\/.*(cleanup|retention)/],
  ["Dependencies", /^\.npmrc$/],
  ["Money", /^src\/.*(billing|payment|pricing|checkout|invoice|subscription|stripe)/],
  ["CI and automation", /^\.github\/|^scripts\/|^\.claude\/|^(playwright|vitest|eslint)\.config\.|^(tsconfig|vercel)\.json$/],
  // The templates that AWS is built from (docs/adr/0014-aws-is-built-from-templates.md).
  ["What we set up in AWS", /^aws\//],
  // How the app is built and served, which Node runs everything, and what stays out of the repository.
  ["CI and automation", /^(next|drizzle[^/]*)\.config\.|^\.(nvmrc|gitignore)$|^\.env(?!\.example$)/],
  // What every test runs on, and the check that a migration is safe.
  ["CI and automation", /^src\/test\/|^src\/db\/migration-safety\./],
  ["CI and automation", /^(CLAUDE|AGENTS)\.md$|^docs\/(HOW-WE-WORK|workflow|agents\/(batches|aws))\.md$/],
];

/**
 * What the daily job (src/features/auth/daily-cleanup.ts and its route) runs to delete for good, and how long things are kept first. They
 * sit in files that change often for other reasons, so only a change to these is high. Not here: the subdomains it lets go of, as
 * any change to src/db/workspace-list.ts is high.
 */
export const CLEAN_UP = [
  "eraseDeletedTickets", "deleteFilesOf", "goneIfDeletedBy", "DELETED_DAYS",
  "deleteExpiredHeldMessages", "deleteHeldFiles", "HELD_FOR_MS", "REQUEST_FOR_MS",
  "forgetOldForwardingTests", "TESTS_KEPT_MS",
  "forgetOldStaffEmails", "STAFF_EMAILS_KEPT_MS",
  "cleanUpCustomerLogins", "SIGN_UP_KEPT_MS",
  "checkOwnDomains", "PROVE_WITHIN_MS", "ALL_FOUND_MS", "ADDED_WITHIN_MS",
];
const cleanUp = new RegExp(`\\b(${CLEAN_UP.join("|")})\\b`);
/** What the limits are counted in. Used all over, so only its own line counts. */
const unit = /^(export )?const (DAY|HOUR)_MS\b/;

const isMigration = (path: string) => /^drizzle[^/]*\/.*\.sql$/.test(path);
/** Drizzle runs what this lists, in each database that hasn't had an entry as late. */
const isJournal = (path: string) => /^drizzle[^/]*\/meta\/_journal\.json$/.test(path);
/** A feature's own test, which is low wherever it sits. */
const isTest = (path: string) => /^src\/.*\.test\.tsx?$/.test(path) && !/^src\/(test\/|db\/migration-safety\.)/.test(path);

/** The level the files give, and every reason for high with the first file behind it. */
export function riskOf(files: ChangedFile[]): { level: Risk; reasons: string[] } {
  const found = new Map<string, string[]>();
  const note = (reason: string, path: string) => found.set(reason, [...new Set([...(found.get(reason) ?? []), path])]);

  for (const file of files) {
    for (const path of [file.path, file.previousPath]) {
      if (path && !isTest(path)) for (const [reason, pattern] of paths) if (pattern.test(path)) note(reason, path);
    }
    if (isTest(file.path)) continue;

    const read = isMigration(file.path) || /^package(-lock)?\.json$/.test(file.path) || file.path.startsWith("src/");
    if (read && file.patch === undefined && file.changes) note("Too big for GitHub to show", file.path);
    const patch = file.patch ?? "";
    if ([file.path, file.previousPath].some((path) => path && isMigration(path)) && (file.previousPath || !onlyAdds(patch))) note("Existing data", file.path);
    if ([file.path, file.previousPath].some((path) => path && isJournal(path)) && !addsToJournal(file, files)) note("Existing data", file.path);
    if (file.path === "package.json" && !onlyUpdates(patch)) note("Dependencies", file.path);
    // Packages that change without package.json saying so, or that come from somewhere else.
    if (file.path === "package-lock.json" && (!files.some(({ path }) => path === "package.json") || elsewhere(patch))) note("Dependencies", file.path);
    if (file.path.startsWith("src/") && changesCleanUp(patch)) note("Automatic clean-up", file.path);
    // A page or action that no longer asks whose workspace it is.
    if (file.path.startsWith("src/") && /^-.*\brequire(Public)?Workspace\(/m.test(patch)) note("Workspace separation", file.path);
  }
  if (files.length === 0) note("No files listed", "GitHub named none");
  if (files.length >= MAX_FILES) note("Too many files to check", `${files.length} files`);

  const reasons = [...found].map(([reason, [first, ...more]]) => `${reason}: ${first}${more.length ? ` and ${more.length} more` : ""}`);
  return { level: reasons.length > 0 ? "high" : "low", reasons };
}

const linesOf = (patch: string, sign: "+" | "-") => patch.split("\n").filter((line) => line.startsWith(sign)).map((line) => line.slice(1));

/** Whether the patch is of a file that wasn't there before. */
const isNew = (patch: string) => /^@@ -0,0 \+/.test(patch);

/**
 * Whether a migration journal only gains entries at its end, each later than the one before and for a migration that is new in
 * this PR. Anything else could run an earlier migration again, or skip one.
 */
function addsToJournal({ path, previousPath, patch = "" }: ChangedFile, files: ChangedFile[]): boolean {
  // Three lines of the last entry there was, the new entries, and the end of the file.
  const [, before, added, end] = patch.match(/^@@ [^\n]*\n((?: [^\n]*\n){3})((?:(?:\+[^\n]*\n){7})+)( {5}\}\n {3}\]\n \})(?:\n\\[^\n]*)?\n?$/) ?? [];
  if (!added || previousPath) return false;
  let entries: { when?: unknown; tag?: unknown }[];
  try {
    entries = JSON.parse(`{"entries":[{${`${before}${added}${end}`.replace(/^[ +]/gm, "")}`).entries;
  } catch {
    return false;
  }
  const folder = path.replace(/meta\/_journal\.json$/, "");
  return entries.length === 1 + added.trimEnd().split("\n").length / 7 && entries.slice(1).every(({ when, tag }, i) => {
    const last = entries[i].when;
    return typeof when === "number" && typeof last === "number" && when > last
      && files.some((file) => file.path === `${folder}${tag}.sql` && !file.previousPath && isNew(file.patch ?? ""));
  });
}

/** Whether a changed line names something in CLEAN_UP, is inside a function that is one, or sets a unit. */
function changesCleanUp(patch: string): boolean {
  let inside = false;
  for (const line of patch.split("\n")) {
    // After the numbers, git names the function the lines are in.
    const hunk = line.match(/^@@ .*? @@ ?(.*)$/);
    const code = hunk ? hunk[1] : line.slice(1);
    if (/^(export|async|function|const|let|class|type|interface)\b/.test(code)) inside = cleanUp.test(code.split(/[=(]/)[0]);
    if (!hunk && /^[+-]/.test(line) && (inside || cleanUp.test(code) || unit.test(code))) return true;
    if (/^\}/.test(code)) inside = false;
  }
  return false;
}

/**
 * Whether a migration leaves the data there is alone: it adds tables with their constraints and indexes, columns that may be
 * empty or have a default, and checks (or replaces one by the same name). Anything it doesn't know is no, so a new kind of
 * statement goes to the owner.
 */
function onlyAdds(patch: string): boolean {
  // One that was there may have run already, and a database that ran it never sees what is added to it.
  if (!isNew(patch)) return false;
  const statements = linesOf(patch, "+").filter((line) => !/^\s*--(?!> statement-breakpoint)/.test(line)).join("\n")
    .split(/--> statement-breakpoint|;/).map((statement) => statement.trim()).filter((statement) => statement !== "");
  const created = new Set(statements.flatMap((sql) => sql.match(/^CREATE TABLE "([^"]+)"/i)?.[1] ?? []));
  const added = new Set(statements.flatMap((sql) => {
    const column = sql.match(/^ALTER TABLE ("[^"]+") ADD COLUMN ("[^"]+")/i);
    return column ? [`${column[1]}.${column[2]}`] : [];
  }));

  const check = (sql: string) => sql.match(/^ALTER TABLE ("[^"]+") ADD CONSTRAINT ("[^"]+") CHECK\b/i);
  const checks = new Set(statements.flatMap((sql) => { const found = check(sql); return found ? [`${found[1]}.${found[2]}`] : []; }));

  return statements.every((sql) => {
    if (!oneAction(sql)) return false;
    const dropped = sql.match(/^ALTER TABLE ("[^"]+") DROP CONSTRAINT ("[^"]+")$/i);
    if (dropped) return checks.has(`${dropped[1]}.${dropped[2]}`);
    if (check(sql)) return true;
    if (/^CREATE TABLE "/i.test(sql) || /^CREATE INDEX "/i.test(sql)) return true;
    const table = sql.match(/^ALTER TABLE "([^"]+)" ADD /i)?.[1] ?? sql.match(/^CREATE UNIQUE INDEX "[^"]+" ON "([^"]+)"/i)?.[1];
    if (table === undefined) return false;
    if (created.has(table)) return true;
    if (/^ALTER TABLE "[^"]+" ADD COLUMN "/i.test(sql)) return !/\bNOT NULL\b/i.test(sql) || /\bDEFAULT\b/i.test(sql);
    const column = sql.match(/^ALTER TABLE "[^"]+" ADD CONSTRAINT "[^"]+" FOREIGN KEY \("([^"]+)"\)/i)?.[1];
    return column !== undefined && added.has(`"${table}"."${column}"`);
  });
}

/**
 * Whether a statement does one thing. ALTER TABLE takes several, separated by commas, so a harmless start says nothing about the
 * rest. No too when a comment or unusual quoting could hide a comma.
 */
function oneAction(sql: string): boolean {
  let bare = sql.replace(/'[^']*'|"[^"]*"/g, "x");
  if (/['"\\$]|--|\/\*/.test(bare) || /\\/.test(sql)) return false;
  for (let before = ""; before !== bare; ) [before, bare] = [bare, bare.replace(/\([^()]*\)/g, " ")];
  return !/[(),]/.test(bare);
}

/** Whether package.json only has newer versions of packages it had. Anything else, a script too, is for the owner. */
function onlyUpdates(patch: string): boolean {
  const names = (sign: "+" | "-") => linesOf(patch, sign).map((line) => line.match(/^\s*"([^"]+)": "[\^~]?\d[^"\s]*",?$/)?.[1]);
  const [before, after] = [names("-"), names("+")];
  return ![...before, ...after].includes(undefined) && after.every((name) => before.includes(name));
}

/** Whether the lock file now takes a package from anywhere but npm's own registry. */
const elsewhere = (patch: string) => linesOf(patch, "+").some((line) => /^\s*"resolved":/.test(line) && !/"resolved": "https:\/\/registry\.npmjs\.org\//.test(line));
