// The repository is public, so anyone can open an issue or a PR and comment. These keep strangers from starting our workflows
// or reaching a secret (docs/adr/0012-production-needs-less-watching.md, "What strangers can start").
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FAILED } from "./batch/github.mts";
import { TOLD_OTHERWISE, WATCHED } from "./batch/workflow-news.mts";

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
    expect(byAnyone).toEqual(["claude.yml", "close-finished-parent-issues.yml", "issue-check.yml", "link-issue-relationships.yml", "ticket-in-progress.yml"]);
  });

  it.each(byAnyone)("%s starts only for the owner, or for Claude's own account", (file) => {
    for (const { name, job } of jobs(file)) {
      expect(condition(job), name).toMatch(/^(>- )?\$\{\{ (github\.actor == github\.repository_owner|\(?github\.actor == github\.repository_owner \|\| github\.actor == 'claude\[bot\]'\)?) (&& .*)?\}\}$/);
    }
  });

  it("never gives Claude an issue a stranger wrote because the owner assigned it", () => {
    expect(condition(jobs("claude.yml")[0].job)).toContain("github.event_name == 'issues' && github.event.issue.user.login == github.repository_owner &&");
  });

  it("checks only an open issue that the owner or our own bots opened, and reads nothing of it but its number", () => {
    const [{ job }, ...others] = jobs("issue-check.yml");
    expect(others).toEqual([]);
    const checks = (login: string, actor = "owner", state = "open") =>
      new Function("github", "contains", "fromJSON", `return ${condition(job).replace(/^(>- )?\$\{\{ | \}\}$/g, "")}`)(
        { actor, repository_owner: "owner", event: { issue: { state, user: { login } } } }, (list: string[], one: string) => list.includes(one), JSON.parse,
      );
    expect(["owner", "claude[bot]", "github-actions[bot]", "stranger", "claude"].map((login) => checks(login))).toEqual([true, true, true, false, false]);
    expect(checks("owner", "claude[bot]")).toBe(true);
    expect(checks("owner", "stranger")).toBe(false);
    expect(checks("owner", "owner", "closed")).toBe(false);
    expect([...code("issue-check.yml").matchAll(/github\.event\.[\w.]+/g)].map(([read]) => read).filter((read) => !/\.(number|state|user\.login)$/.test(read))).toEqual([]);
    expect(triggers("issue-check.yml")).toMatch(/types: \[opened, edited, reopened, labeled, unlabeled, typed, untyped\]/);
    expect(code("issue-check.yml")).not.toContain("secrets.");
    expect(job).toContain("persist-credentials: false");
  });

  it("gives the board's token only to the batch automation, and to the step that moves a card, for an open issue given to the owner", () => {
    expect(files.filter((file) => code(file).includes("BOARD_TOKEN"))).toEqual(["batch.yml", "ticket-in-progress.yml"]);
    const [{ job }, ...others] = jobs("ticket-in-progress.yml");
    expect(others).toEqual([]);
    expect(condition(job)).toContain("github.event.assignee.login == github.repository_owner && github.event.issue.state == 'open'");
    expect(job.split(/^ {6}- /m).filter((step) => step.includes("secrets."))).toHaveLength(1);
    expect(job).toContain("persist-credentials: false");
  });

  it("never uses pull_request_target, which GitHub blocks on public repositories", () => {
    expect(files.filter((file) => triggers(file).includes("pull_request_target"))).toEqual([]);
  });

  it("tells the batch automation that a PR changed, or its description, from a workflow that can only read", () => {
    const [changed, ...checks] = jobs("pr-changed.yml");
    expect(checks.map(({ name }) => name)).toEqual(["decisions", "ticket"]);
    expect(code("pr-changed.yml")).toMatch(/^permissions: \{\}$/m);
    expect(code("pr-changed.yml")).not.toMatch(/secrets|github\.token|: write\b|write-all/);
    expect(changed.job).not.toMatch(/uses:|permissions:|\$\{\{/);
    for (const { name, job } of checks) {
      expect(job, name).toMatch(/^ {4}permissions:\n {6}contents: read\n {4}\w/m);
      expect(job, name).toContain("persist-credentials: false");
    }
    expect(triggers("pr-changed.yml")).toMatch(/types: \[opened, edited, synchronize, /);
    expect(triggers("batch.yml")).toMatch(/workflows: \[.*\bPR changed\b.*\]/);
  });

  // The names that github.mts looks for.
  it.each([["decisions", "decisions logged"], ["ticket", "ticket and test cases"]])("checks the %s of ticket PRs only, and never puts a description in a command", (id, check) => {
    const { job } = jobs("pr-changed.yml").find(({ name }) => name === id)!;
    expect(job).toMatch(new RegExp(`^ {4}name: ${check}$`, "m"));
    expect(job.match(/\$\{\{/g)).toHaveLength(1);
    const runs = (base_ref: string, head_ref: string, action = "edited", login = "mhussain101") =>
      new Function("github", "startsWith", `return ${condition(job).replace(/^(>- )?\$\{\{ | \}\}$/g, "")}`)(
        { base_ref, head_ref, event: { action, pull_request: { user: { login } } } }, (text: string, start: string) => text.startsWith(start));
    expect(runs("batch/2027-01-02", "ticket/542")).toBe(true);
    expect(runs("batch/2027-01-02", "again/7-2027-01-02")).toBe(true);
    expect(runs("main", "batch/2027-01-02")).toBe(false);
    expect(runs("main", "ticket/542")).toBe(false);
    // As "mends" in tick.mts: a person's PR from a branch named so waits for the check, so it has to run.
    for (const head of ["batch-fix/2027-01-02", "batch-revert/2027-01-02"]) {
      expect(runs("batch/2027-01-02", head, "edited", "github-actions[bot]")).toBe(false);
      expect(runs("batch/2027-01-02", head)).toBe(true);
    }
    expect(runs("batch/2027-01-02", "ticket/542", "closed")).toBe(false);
  });

  it("doesn't start the batch automation for a fork's PR", () => {
    expect(condition(jobs("batch.yml")[0].job)).toMatch(/^>- \$\{\{ !inputs\.slack_test && \(github\.event_name != 'workflow_run' \|\| \(github\.event\.workflow_run\.head_repository\.full_name == github\.repository && /);
  });

  it("starts the batch automation after a workflow that it only watches when that failed, and after the others each time", () => {
    const bare = (text: string) => text.replace(/\s+/g, " ").replace(/^\s*(>- )?\$\{\{ | \}\}\s*$/g, "");
    const group = code("batch.yml").match(/^concurrency:\n {2}group: ([\s\S]*?)\n {2}cancel-in-progress: false$/m)![1];
    const starts = (name: string, conclusion: string, from = "o/r"): boolean => {
      const [runs, runsIn] = [condition(jobs("batch.yml")[0].job), group].map((text) =>
        new Function("github", "inputs", "contains", "fromJSON", `return ${bare(text)}`)(
          { event_name: "workflow_run", repository: "o/r", run_id: "its own", event: {
            workflow: { name },
            // As GitHub names a run whose workflow has a "run-name": by that.
            workflow_run: { name: `${name} of PR 7`, conclusion, head_repository: { full_name: from } },
          } },
          {}, (list: string[], one: string) => list.includes(one), JSON.parse,
        ));
      // One that does nothing would otherwise cancel one that waits: GitHub puts a run in its group before it reads the job's "if".
      expect(runsIn).toBe(runs ? "batch" : "its own");
      return runs;
    };
    expect(FAILED).toEqual(["failure", "timed_out", "startup_failure"]);
    for (const name of Object.keys(WATCHED)) {
      expect(["failure", "timed_out", "startup_failure", "success", "skipped", "cancelled"].map((conclusion) => starts(name, conclusion)), name).toEqual([true, true, true, false, false, false]);
      expect(starts(name, "failure", "stranger/r")).toBe(false);
    }
    for (const name of ["CI", "PR changed", "Claude Code Review", "Batch fix", "Production smoke test"]) {
      expect(["success", "failure", "cancelled"].map((conclusion) => starts(name, conclusion)), name).toEqual([true, true, true]);
      expect(starts(name, "success", "stranger/r")).toBe(false);
    }
  });

  it("gives Slack's webhook to no workflow that runs a PR's own code: only to the batch automation, which runs the batch's", () => {
    expect(files.filter((file) => /SLACK_WEBHOOK_URL|secrets: inherit|toJSON\(secrets\)/.test(code(file)))).toEqual(["batch.yml"]);
    expect(triggers("batch.yml")).not.toMatch(/^ {2}(pull_request\w*|push|issues|issue_comment):/m);
    const [tick, test, ...others] = jobs("batch.yml");
    expect(others).toEqual([]);
    // What the "Find the open batch" step gives: a batch branch of this repository, or main.
    expect(tick.job.match(/uses: actions\/checkout/g)).toHaveLength(1);
    expect(tick.job).toContain("ref: ${{ steps.batch.outputs.branch }}");
    expect(tick.job).toContain('(.isCrossRepository | not) and (.headRefName | startswith("batch/"))');
    expect(condition(test.job)).toBe("${{ github.event_name == 'workflow_dispatch' && inputs.slack_test }}");
    for (const { job } of [tick, test]) {
      const given = job.split(/^ {6}- /m).filter((step) => step.includes("secrets."));
      expect(given).toHaveLength(1);
      expect(given[0]).toMatch(/^run: node scripts\/batch\/run\.mts (tick|slack-test)\n/);
    }
  });

  it.each(files)("%s pins every action that isn't GitHub's own to one exact commit", (file) => {
    for (const [, action, version] of code(file).matchAll(/uses: ([^@\s]+)@(\S+)/g)) {
      if (!action.startsWith("actions/")) expect(version, action).toMatch(/^[0-9a-f]{40}$/);
    }
  });
});

it("tells the owner when any workflow fails: a new one goes in one of the two lists", () => {
  const names = Object.fromEntries(files.map((file) => [file, code(file).match(/^name: (.*)$/m)![1]]));
  const watched = Object.entries(WATCHED).map(([name, { file }]) => [file, name]);
  const otherwise = Object.entries(names).filter(([, name]) => TOLD_OTHERWISE.includes(name));
  expect(Object.fromEntries([...watched, ...otherwise])).toEqual(names);
});

it("gives an issue that a workflow files with `gh issue create` its type, as nothing starts the check that would miss it", () => {
  const made = files.flatMap((file) => [...code(file).matchAll(/gh issue create.*/g)].map(([command]) => ({ file, type: command.match(/ --type (\w+)/)?.[1] })));
  expect(made).toEqual([{ file: "production-smoke.yml", type: "Bug" }]);
});

it("tells the owner when CI fails on main, as the new version then isn't released", () => {
  const [{ job }] = jobs("production-smoke.yml");
  expect(condition(job)).toContain(`contains(fromJSON('["success", "failure", "timed_out"]'), github.event.workflow_run.conclusion)`);
  expect(job).toContain("if: ${{ github.event_name == 'workflow_run' && github.event.workflow_run.conclusion != 'success' }}");
});

it("shows Claude's reviewer only what people with access and our own bots said", () => {
  const said = (body: string, authorAssociation: string, login = "someone", __typename = "User") => ({ body, authorAssociation, author: { login, __typename } });
  const everyone = [
    said("owner", "OWNER"), said("ours", "NONE", "github-actions", "Bot"), said("claude", "NONE", "claude", "Bot"),
    said("stranger", "NONE"), said("contributor", "CONTRIBUTOR"), said("a person named claude", "NONE", "claude"), said("another bot", "NONE", "other", "Bot"),
    { ...said("deleted account", "NONE"), author: null },
  ];
  const input = { data: { repository: { pullRequest: {
    reviews: { nodes: everyone },
    reviewThreads: { nodes: [{ path: "a.ts", comments: { nodes: everyone } }, { path: "b.ts", comments: { nodes: [said("stranger", "NONE")] } }] },
  } } } };
  const kept = JSON.parse(execFileSync("jq", ["-f", path.join(folder, "../scripts/said-by-us.jq")], { input: JSON.stringify(input), encoding: "utf8" }));
  const bodies = (nodes: { body: string }[]) => nodes.map(({ body }) => body);
  expect(bodies(kept.reviews.nodes)).toEqual(["owner", "ours", "claude"]);
  expect(kept.reviewThreads.nodes).toHaveLength(1);
  expect(bodies(kept.reviewThreads.nodes[0].comments.nodes)).toEqual(["owner", "ours", "claude"]);
  expect(code("claude-code-review.yml")).toContain("jq -f .github/scripts/said-by-us.jq .data/all.json > .data/said-before.json");
});

describe("a job that runs Claude by itself", () => {
  const withClaude = files.filter((file) => file !== "claude.yml").flatMap((file) =>
    jobs(file).filter(({ job }) => job.includes("anthropics/claude-code-action")).map(({ name, job }) => ({ file, name, job })));

  it("is one of these", () => {
    expect(withClaude.map(({ file }) => file)).toEqual(["batch-fix.yml", "claude-code-review.yml", "repeated-mistakes.yml"]);
  });

  it.each(withClaude)("can't write, in $file", ({ job }) => {
    expect(job).toMatch(/^ {4}permissions:$/m);
    expect(job).not.toMatch(/: write\b|write-all/);
    expect(job.match(/uses: actions\/checkout/g)).toHaveLength(1);
    expect(job).toContain("persist-credentials: false");
  });

  it("reads of a batch's PRs only what people with access and our own bots said", () => {
    const [look, file, ...others] = jobs("repeated-mistakes.yml");
    expect(others).toEqual([]);
    expect(look.job).toContain("jq -f .github/scripts/said-by-us.jq");
    expect(look.job).toContain("select(.isCrossRepository | not)");
    expect(file.job).not.toMatch(/claude-code-action|CLAUDE_CODE_OAUTH_TOKEN/);
  });
});

describe("a suite the batch automation starts", () => {
  // GitHub counts no check from a run that workflow_dispatch started, but it does count a commit status.
  const { job } = jobs("ci.yml").find(({ name }) => name === "checks")!;
  const step = job.split(/^ {6}- /m).find((text) => text.includes('context=checks'))!;
  const says = (event_name: string, actor: string) => {
    const when = step.match(/^ {8}if: >-\n((?: {10}.*\n)+)/m)![1].replace(/\s+/g, " ").match(/^ \$\{\{ (.*) \}\} $/)![1];
    return new Function("github", "always", `return ${when}`)({ event_name, actor }, () => true);
  };

  it("says its result as a commit status, so that GitHub lets the PR merge", () => {
    expect(says("workflow_dispatch", "github-actions[bot]")).toBe(true);
    expect(step).toContain('"repos/$GH_REPO/statuses/$GITHUB_SHA"');
  });

  it("says a failure too, so that an earlier pass doesn't stand", () => {
    const state = step.match(/STATE: \$\{\{ (.*) \}\}/)![1];
    const stateAfter = (outcome: string) => new Function("steps", `return ${state}`)({ passed: { outcome } });
    expect(job).toMatch(/- name: Every job passed\n {8}id: passed\n/);
    expect(["success", "failure", "cancelled", "skipped"].map(stateAfter)).toEqual(["success", "failure", "failure", "failure"]);
  });

  it.each([
    ["a full suite a person starts by hand, whose failure may not be the PR's own", "workflow_dispatch", "mhussain101"],
    ["a PR's own run, whose check counts", "pull_request", "github-actions[bot]"],
    ["a push to main", "push", "mhussain101"],
  ])("isn't said for %s", (_, event, actor) => {
    expect(says(event, actor)).toBe(false);
  });
});

describe("the smoke test of the version that is live", () => {
  // The group's condition is also JavaScript, so it can be tried on real runs.
  const group = code("production-smoke.yml").match(/^ {2}group: production-smoke-\$\{\{ (.*) \}\}$/m)![1];
  const groupOf = (event_name: string, workflow_run: { event?: string; conclusion?: string } = {}) =>
    new Function("github", `return ${group}`)({ event_name, run_id: "its own", event: { workflow_run } });

  it("is cancelled by a newer release, or by one started by hand", () => {
    expect(groupOf("workflow_run", { event: "push", conclusion: "success" })).toBe("release");
    expect(groupOf("workflow_dispatch")).toBe("release");
  });

  it.each([
    ["CI failing on main", "push", "failure"],
    ["CI cancelled on main", "push", "cancelled"],
    ["CI passing on a stranger's PR from a branch called main", "pull_request", "success"],
    ["CI passing when started by hand", "workflow_dispatch", "success"],
  ])("isn't cancelled by %s", (_, event, conclusion) => {
    expect(groupOf("workflow_run", { event, conclusion })).toBe("its own");
  });
});
