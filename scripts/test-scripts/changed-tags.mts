// node scripts/test-scripts/changed-tags.mts <base>
// Prints the @TC-… tags of the Playwright tests changed since <base>, as a --grep pattern; nothing if there are none.
// CI runs only these on a ticket PR (.github/workflows/ci.yml).
import { execFileSync } from "node:child_process";
import { readPlaywrightSpecs, repoRoot } from "./files.mts";
import { changedCaseIds } from "./test-scripts.mts";

const base = process.argv[2];
if (!base) {
  console.error("Name the base, e.g. node scripts/test-scripts/changed-tags.mts origin/main");
  process.exit(1);
}
const ids = readPlaywrightSpecs().flatMap((spec) =>
  changedCaseIds(
    spec,
    execFileSync("git", ["diff", "--no-ext-diff", "--unified=0", `${base}...HEAD`, "--", spec.file], {
      cwd: repoRoot,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    }),
  ),
);
console.log([...new Set(ids)].map((id) => `@${id}`).join("|"));
