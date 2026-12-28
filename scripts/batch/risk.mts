// How risky a ticket PR is, from the files it changes (docs/adr/0013-risk-levels-and-batches-that-run-themselves.md).
// High: the owner tests it on its own preview and merges it. Low: it can merge into the batch by itself.
// .github/workflows/batch.yml runs the batch branch's copy of this file, so a PR can't loosen its own rules.
// When unsure, add a rule here: a PR wrongly called high costs the owner a look, one wrongly called low gets none.

export type Risk = "high" | "low";

/** A changed file, as GitHub lists it. `patch` is missing when the change is too big to show. */
export type ChangedFile = { path: string; previousPath?: string; patch?: string; changes?: number };

/** GitHub lists at most this many files of a PR. */
export const MAX_FILES = 3000;

const paths: [reason: string, path: RegExp][] = [
  ["Database", /^(src\/db|drizzle[^/]*)\/|^drizzle.*\.config\.ts$/],
  ["Sign-in", /^src\/features\/(auth|your-details)\/|^src\/lib\/(auth|secret|leaked-passwords)\.|^src\/components\/password-field\./],
  ["Sign-in", /^src\/app\/(api\/auth|sign-in|sign-up|forgot-[a-z]+|reset-password|verify-email|check-email|change-email|recent-sign-ins)\//],
  ["Workspace separation", /^src\/features\/(workspaces|tenancy)\/|^src\/proxy\.|^src\/lib\/regions\.|subdomain/],
  ["Deletion", /^src\/.*(delet|cleanup|retention)|^src\/app\/api\/cron\//],
  ["Money", /^src\/.*(billing|payment|pricing|checkout|invoice|subscription|stripe)/],
  ["Privacy", /^src\/features\/(files|details-request)\/|^src\/app\/(files|details|api\/file-store)\/|^src\/lib\/[a-z-]*file-store\.|^src\/.*(privacy|consent|export)/],
  ["CI and scripts", /^\.github\/|^scripts\/|^src\/test\/|^(playwright|vitest|eslint)\.config\.|^tsconfig\.json$/],
  ["Permissions and settings", /^\.claude\/|^(next\.config|vercel)\.|^\.env|^\.nvmrc$|^\.gitignore$/],
  ["Dependencies", /^package(-lock)?\.json$|^\.npmrc$/],
  ["The rules themselves", /^(CLAUDE|AGENTS|CONTEXT)\.md$|^docs\/(requirements|adr|agents)\/|^docs\/(HOW-WE-WORK|DESIGN)\.md$/],
  ["Setup to do", /^docs\/runbooks\//],
];

/** Changed lines that make any app file high: deleting data, and choosing whose database is opened. */
const lines: [reason: string, line: RegExp][] = [
  ["Deletion", /^[+-].*(\.delete\((?!["'`])|\bdelete from\b|\bdeletedAt\b|\bdeleted_at\b)/im],
  ["Workspace separation", /^-.*\brequire(Public)?Workspace\(/m],
  ["Setup to do", /^\+.*\b(process\.env\.[A-Z])/m],
];

/** The level the files give, and every reason for high with the first file behind it. */
export function riskOf(files: ChangedFile[]): { level: Risk; reasons: string[] } {
  const found = new Map<string, string[]>();
  const note = (reason: string, path: string) => found.set(reason, [...new Set([...(found.get(reason) ?? []), path])]);

  for (const file of files) {
    for (const path of [file.path, file.previousPath]) {
      if (path) for (const [reason, pattern] of paths) if (pattern.test(path)) note(reason, path);
    }
    if (!/^src\//.test(file.path) || /\.test\.tsx?$/.test(file.path)) continue;
    if (file.patch === undefined && file.changes) note("Too big for GitHub to show", file.path);
    for (const [reason, pattern] of lines) if (pattern.test(file.patch ?? "")) note(reason, file.path);
  }
  if (files.length === 0) note("No files listed", "GitHub named none");
  if (files.length >= MAX_FILES) note("Too many files to check", `${files.length} files`);

  const reasons = [...found].map(([reason, [first, ...more]]) => `${reason}: ${first}${more.length ? ` and ${more.length} more` : ""}`);
  return { level: reasons.length > 0 ? "high" : "low", reasons };
}
