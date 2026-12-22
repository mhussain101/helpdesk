// npm run -s test-scripts:pr -- TC-76 TC-7-01 [--ref <branch>]
// Prints the "Test cases" list for a PR description: each case as a checkbox with its steps written out.
// Links point at the current branch unless --ref names another (main, for a batch PR).
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { readTestScripts, repoRoot } from "./files.mts";
import { toPrChecklist } from "./test-scripts.mts";

const { values, positionals } = parseArgs({ options: { ref: { type: "string" } }, allowPositionals: true });
if (positionals.length === 0) {
  console.error("Name the cases or issues, e.g. npm run -s test-scripts:pr -- TC-76 TC-7-01");
  process.exit(1);
}
const ref = values.ref ?? execFileSync("git", ["branch", "--show-current"], { cwd: repoRoot, encoding: "utf8" }).trim();
console.log(
  "On a preview, use any fresh email address you can read, and any new workspace name and subdomain, wherever a case says `qa…r{N}…`. Tick a case when everything under Expected is true.\n",
);
console.log(toPrChecklist(readTestScripts(), positionals, ref));
