// The check as the workflow "PR changed" runs it, in a checkout of GitHub's own test merge of the PR into its batch, and as it is run
// before the PR is opened, on the ticket's branch.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const folder = mkdtempSync(path.join(tmpdir(), "check-ticket-"));
const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: folder, encoding: "utf8", stdio: "pipe" });
const commit = (message: string) => {
  git("add", ".");
  git("commit", "--quiet", "-m", message);
};
const scripts = (issue: number, ...ids: string[]) =>
  writeFileSync(path.join(folder, `docs/test-scripts/${issue}-portal.md`), `# #${issue} The portal\n\n${ids.map((id) => `## ${id} — A case\nType: Playwright\n`).join("\n")}`);
const browserTest = (file: string, id: string, does: string) =>
  writeFileSync(path.join(folder, `e2e/${file}.spec.ts`), `test("A case", { tag: "@${id}" }, async ({ page }) => {\n  await page.${does}();\n});\n`);

beforeAll(() => {
  mkdirSync(path.join(folder, "docs/test-scripts"), { recursive: true });
  mkdirSync(path.join(folder, "e2e"));
  git("init", "--quiet", "--initial-branch=batch");
  scripts(518, "TC-518-01");
  scripts(521, "TC-521-01");
  browserTest("requests", "TC-518-01", "click");
  commit("start");
  git("switch", "--quiet", "-c", "ticket");
  scripts(522, "TC-522-01", "TC-522-02");
  browserTest("requests", "TC-518-01", "press");
  commit("the PR's cases");
  git("switch", "--quiet", "batch");
  scripts(525, "TC-525-01");
  commit("a case that only the batch has");
  git("switch", "--quiet", "-c", "merged");
  git("merge", "--quiet", "--no-ff", "-m", "GitHub's test merge", "ticket");
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const title = "A customer sends a new request (#522)";
const describing = (ticket: number, ...ids: string[]) => `Closes #${ticket}\n\n## Test cases\n\n${ids.map((id) => `- [ ] **[${id}](https://github.com/o/r) A case**\n`).join("\n")}`;
const run = (env: Record<string, string>, ...args: string[]) => {
  // CI has an event of its own.
  const { status, stdout, stderr } = spawnSync("node", [path.join(import.meta.dirname, "check-ticket.mts"), ...args], { cwd: folder, encoding: "utf8", env: { ...process.env, GITHUB_EVENT_PATH: "", ...env } });
  return { status, stdout, stderr };
};

describe("the check of the ticket and test cases, on a PR", () => {
  const check = (body: string | null) => {
    git("switch", "--quiet", "merged");
    const event = path.join(folder, ".git/event.json");
    writeFileSync(event, JSON.stringify({ pull_request: { title, body } }));
    return run({ GITHUB_EVENT_PATH: event });
  };

  it("passes on the PR's own ticket and cases, without those that only the batch has", () => {
    expect(check(describing(522, "TC-522-01", "TC-522-02"))).toMatchObject({ status: 0 });
    expect(check(describing(522, "TC-522-01", "TC-522-02", "TC-518-01"))).toMatchObject({ status: 0 });
  });

  it("fails with all that is wrong, where GitHub shows it on the PR", () => {
    const { status, stdout } = check(describing(562, "TC-522-01", "TC-521-01", "TC-525-01"));
    expect(status).toBe(1);
    expect(stdout).toMatch(/^::error title=Ticket::.*names #562.*#522/m);
    expect(stdout).toMatch(/^::error title=Test cases::.*doesn't name TC-522-02.*names TC-521-01 and TC-525-01/m);
    expect(check(null).status).toBe(1);
  });
});

describe("the check of the ticket and test cases, before the PR is opened", () => {
  const check = (body: string, ...args: string[]) => {
    git("switch", "--quiet", "ticket");
    const file = path.join(folder, ".git/body.md");
    writeFileSync(file, body);
    return run({}, "--base", "batch", "--title", title, "--body-file", file, ...args);
  };

  it("passes and fails as it will on the PR, though the batch has moved on", () => {
    expect(check(describing(522, "TC-522-01", "TC-522-02"))).toMatchObject({ status: 0 });
    const { status, stdout } = check(describing(522, "TC-521-01", "TC-525-01"));
    expect(status).toBe(1);
    expect(stdout).toMatch(/doesn't name TC-522-01 and TC-522-02.*names TC-521-01 and TC-525-01/);
  });

  it("says how to run it when something is left out", () => {
    expect(run({}, "--title", title)).toMatchObject({ status: 1, stderr: expect.stringContaining("--base") });
  });
});
