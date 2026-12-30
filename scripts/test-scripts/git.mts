// Where each case came from, read from local git history (CI checks out with full history for this).
import { execFileSync } from "node:child_process";
import { repoRoot } from "./files.mts";

export type Origin = {
  /** The PR whose squash-merge "… (#31)" first added the case's heading, e.g. "#31"; "" if it isn't merged yet. */
  pr: string;
  /** That merge's date, e.g. "2026-12-20"; "" if it isn't merged yet. */
  mergedOn: string;
};

export function originOf(id: string): Origin {
  const [first] = execFileSync(
    "git",
    ["log", "--reverse", "--format=%cs %s", "-S", `## ${id} —`, "--", "docs/test-scripts"],
    { cwd: repoRoot, encoding: "utf8" },
  ).split("\n");
  const pr = first.match(/\((#\d+)\)$/)?.[1] ?? "";
  return { pr, mergedOn: pr ? first.slice(0, 10) : "" };
}

/** Every case's ID in the scripts, e.g. "TC-10-01" or an area's "TC-101". */
export function caseIds(scripts: { text: string }[]): string[] {
  return scripts.flatMap(({ text }) => [...text.matchAll(/^## (TC-\d+(?:-\d+)?) —/gm)].map((m) => m[1]));
}
