// The repository is public, so anyone can open an issue or a PR and comment. These keep strangers from starting our workflows
// or reaching a secret (docs/adr/0012-production-needs-less-watching.md, "What strangers can start").
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const folder = path.join(import.meta.dirname, "../.github/workflows");
const files = readdirSync(folder).filter((file) => /\.ya?ml$/.test(file));
/** The workflow without its comments. */
const code = (file: string) => readFileSync(path.join(folder, file), "utf8").replace(/^\s*#.*$/gm, "");
const triggers = (file: string) => code(file).split(/^on:$/m)[1].split(/^\S/m)[0];
/** Each job's own lines, by its name. */
const jobs = (file: string) =>
  code(file).split(/^jobs:$/m)[1].split(/^ {2}(?=[\w-]+:$)/m).slice(1).map((job) => ({ name: job.split(":")[0], job }));
const condition = (job: string) => job.match(/^ {4}if: (.*(?:\n {6}.*)*)/m)?.[1].replace(/\s+/g, " ") ?? "";

describe("workflows on a public repository", () => {
  const byAnyone = files.filter((file) => /^ {2}(issues|issue_comment|pull_request_review|pull_request_review_comment|discussion\w*|fork|watch):/m.test(triggers(file)));

  it("finds the ones an issue or a comment starts", () => {
    expect(byAnyone).toEqual(["claude.yml", "close-finished-parent-issues.yml", "link-issue-relationships.yml"]);
  });

  it.each(byAnyone)("%s starts only for the owner, or for Claude's own account", (file) => {
    for (const { name, job } of jobs(file)) {
      expect(condition(job), name).toMatch(/^(>- )?\$\{\{ (github\.actor == github\.repository_owner|\(?github\.actor == github\.repository_owner \|\| github\.actor == 'claude\[bot\]'\)?) (&& .*)?\}\}$/);
    }
  });

  it("never gives Claude an issue a stranger wrote because the owner assigned it", () => {
    expect(condition(jobs("claude.yml")[0].job)).toContain("github.event_name == 'issues' && github.event.issue.user.login == github.repository_owner &&");
  });

  it("runs with secrets and a write token on a PR only in the batch automation, which never runs the PR's code", () => {
    expect(files.filter((file) => triggers(file).includes("pull_request_target"))).toEqual(["batch.yml"]);
  });

  it.each(files)("%s pins every action that isn't GitHub's own to one exact commit", (file) => {
    for (const [, action, version] of code(file).matchAll(/uses: ([^@\s]+)@(\S+)/g)) {
      if (!action.startsWith("actions/")) expect(version, action).toMatch(/^[0-9a-f]{40}$/);
    }
  });
});

it("tells the owner when CI fails on main, as the new version then isn't released", () => {
  const [{ job }] = jobs("production-smoke.yml");
  expect(condition(job)).toContain(`contains(fromJSON('["success", "failure", "timed_out"]'), github.event.workflow_run.conclusion)`);
  expect(job).toContain("if: ${{ github.event_name == 'workflow_run' && github.event.workflow_run.conclusion != 'success' }}");
});
