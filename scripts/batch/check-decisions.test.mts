// The check as the workflow "PR changed" runs it: in a checkout of GitHub's own test merge of the PR into its batch.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const folder = mkdtempSync(path.join(tmpdir(), "check-decisions-"));
const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: folder, encoding: "utf8", stdio: "pipe" });
const row = (number: number) => `| ${number} | 2 Jan 2027 | #1 | A | B | C |\n`;
/** Rows far apart, so that git merges two that are added at once. */
const log = (first: string, last: string) => writeFileSync(path.join(folder, "docs/decisions.md"), `${row(1)}${first}${row(2)}${row(3)}${row(4)}${row(5)}${last}`);

beforeAll(() => {
  mkdirSync(path.join(folder, "docs"));
  git("init", "--quiet", "--initial-branch=batch");
  log("", "");
  git("add", ".");
  git("commit", "--quiet", "-m", "start");
  git("switch", "--quiet", "-c", "ticket");
  log("", row(8));
  git("commit", "--quiet", "-am", "the PR's row");
  git("switch", "--quiet", "batch");
  log(row(7), "");
  git("commit", "--quiet", "-am", "a row that only the batch has");
  git("merge", "--quiet", "--no-ff", "-m", "GitHub's test merge", "ticket");
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

function check(body: string | null) {
  const event = path.join(folder, "event.json");
  writeFileSync(event, JSON.stringify({ pull_request: { body } }));
  const { status, stdout } = spawnSync("node", [path.join(import.meta.dirname, "check-decisions.mts")], { cwd: folder, encoding: "utf8", env: { ...process.env, GITHUB_EVENT_PATH: event } });
  return { status, stdout };
}

describe("the check of \"Decisions logged\"", () => {
  it("passes on the PR's own rows, without those that only the batch has", () => {
    expect(check("## Decisions logged\n\n- 8: A")).toMatchObject({ status: 0 });
  });

  it("fails with what is wrong, where GitHub shows it on the PR", () => {
    const { status, stdout } = check("## Decisions logged\n\n- 7: A");
    expect(status).toBe(1);
    expect(stdout).toMatch(/^::error title=Decisions logged::.*doesn't name 8.*names 7/m);
    expect(check(null).status).toBe(1);
  });
});
