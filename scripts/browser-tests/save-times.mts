// node scripts/browser-tests/save-times.mts <run>
// Saves how long each Playwright test took in a full CI run that passed, in e2e/times.json. Commit it with your work.
// <run> is the run's ID: gh run list --workflow ci.yml --branch <batch> --status success
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { timesFrom } from "./split.mts";

const run = process.argv[2];
if (!/^\d+$/.test(run ?? "")) {
  console.error("Name the run, e.g. node scripts/browser-tests/save-times.mts 52885573401");
  process.exit(1);
}
const root = path.join(import.meta.dirname, "../..");
const gh = (...args: string[]) => execFileSync("gh", ["api", ...args], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
const jobs = gh(`repos/{owner}/{repo}/actions/runs/${run}/jobs?per_page=100`, "--jq", '.jobs[] | select(.name | startswith("e2e")) | .id');
const logs = jobs.trim().split("\n").map((id) => gh("--allow-escape-sequences", `repos/{owner}/{repo}/actions/jobs/${id}/logs`));
const times = Object.entries(timesFrom(logs.join("\n"))).sort(([a], [b]) => (a < b ? -1 : 1));
if (times.length === 0) throw new Error(`Run ${run} has no browser tests that passed`);
writeFileSync(path.join(root, "e2e/times.json"), `${JSON.stringify(Object.fromEntries(times), null, 2)}\n`);
console.log(`Saved the times of ${times.length} tests.`);
