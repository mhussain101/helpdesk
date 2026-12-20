// npm run test-scripts:export [-- --out <file>]
// Prints the Google Sheet's Scripts tab as JSON rows (header first), one row per case in docs/test-scripts/.
// "Added in PR" comes from local git history: the merge commit that first added the case's heading.
// No network calls: a Claude session writes these rows to the sheet through the Google Sheets connector.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { repoRoot, readTestScripts } from "./files.mts";
import { toSheetRows } from "./test-scripts.mts";

/** "#31" for a case whose heading arrived in the squash-merge "… (#31)", or "" if it isn't merged yet. */
function addedIn(id: string): string {
  const subjects = execFileSync(
    "git",
    ["log", "--reverse", "--format=%s", "-S", `## ${id} —`, "--", "docs/test-scripts"],
    { cwd: repoRoot, encoding: "utf8" },
  );
  return subjects.split("\n")[0].match(/\((#\d+)\)$/)?.[1] ?? "";
}

const scripts = readTestScripts();
const ids = scripts.flatMap(({ text }) => [...text.matchAll(/^## (TC-\d+-\d+) —/gm)].map((m) => m[1]));
const rows = toSheetRows(scripts, Object.fromEntries(ids.map((id) => [id, addedIn(id)])));
const json = JSON.stringify(rows, null, 2) + "\n";

const out = process.argv.indexOf("--out");
if (out === -1) process.stdout.write(json);
else {
  writeFileSync(process.argv[out + 1], json);
  console.error(`Wrote ${rows.length - 1} cases to ${process.argv[out + 1]}`);
}
