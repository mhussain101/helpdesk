// npm run test-scripts:export [-- --out <file>]
// Prints the Google Sheet's Scripts tab as JSON rows (header first), one row per case in docs/test-scripts/.
// "Added in PR" comes from local git history: the merge commit that first added the case's heading.
// No network calls. `npm run test-scripts:sync` writes these rows to the sheet (CI does it on every merge to main).
import { writeFileSync } from "node:fs";
import { readTestScripts } from "./files.mts";
import { caseIds, originOf } from "./git.mts";
import { toSheetRows } from "./test-scripts.mts";

const scripts = readTestScripts();
const rows = toSheetRows(scripts, Object.fromEntries(caseIds(scripts).map((id) => [id, originOf(id).pr])));
const json = JSON.stringify(rows, null, 2) + "\n";

const out = process.argv.indexOf("--out");
if (out === -1) process.stdout.write(json);
else {
  writeFileSync(process.argv[out + 1], json);
  console.error(`Wrote ${rows.length - 1} cases to ${process.argv[out + 1]}`);
}
