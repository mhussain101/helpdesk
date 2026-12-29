// How GitHub's answers are read, where reading them wrong would merge something, against a stand-in fetch.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { connect } from "./github.mts";

type Answers = Record<string, unknown>;
function answering(answers: Answers) {
  const asked: { method: string; path: string; body: unknown }[] = [];
  const stand = async (url: string | URL | Request, options?: RequestInit) => {
    const { pathname } = new URL(String(url));
    const method = options?.method ?? "GET";
    asked.push({ method, path: pathname, body: options?.body ? JSON.parse(String(options.body)) : undefined });
    const found = answers[`${method} ${pathname.replace("/repos/o/r/", "")}`];
    if (found === undefined) return new Response("{}", { status: 404 });
    return found instanceof Response ? found.clone() : Response.json(found);
  };
  return { github: connect({ repo: "o/r", token: "t", fetch: stand as typeof fetch, retryMs: 1 }), asked };
}
const app = { id: 15368 };
const bot = { login: "github-actions[bot]" };

describe("CI on a commit", () => {
  const checks = (runs: unknown[]) => answering({ "GET commits/abc/check-runs": { check_runs: runs } }).github.checks("abc");
  it("goes by the newest \"checks\" from GitHub Actions", async () => {
    expect(await checks([])).toBe("none");
    expect(await checks([{ id: 1, app, status: "completed", conclusion: "success" }])).toBe("passed");
    expect(await checks([{ id: 1, app, status: "completed", conclusion: "success" }, { id: 2, app, status: "in_progress", conclusion: null }])).toBe("running");
    expect(await checks([{ id: 2, app, status: "completed", conclusion: "failure" }, { id: 1, app, status: "completed", conclusion: "success" }])).toBe("failed");
    expect(await checks([{ id: 1, app, status: "completed", conclusion: "skipped" }])).toBe("failed");
    expect(await checks([{ id: 1, app: { id: 7 }, status: "completed", conclusion: "success" }])).toBe("none");
  });

  it("ignores runs that ran nothing when it looks for a suite", async () => {
    const runs = [
      { id: 3, status: "completed", conclusion: "action_required", run_attempt: 1 },
      { id: 2, status: "completed", conclusion: "skipped", run_attempt: 1 },
    ];
    const suite = (list: unknown[]) => answering({ "GET actions/workflows/ci.yml/runs": { workflow_runs: list } }).github.ciRun("abc");
    expect(await suite(runs)).toBeNull();
    expect(await suite([...runs, { id: 1, status: "completed", conclusion: "failure", run_attempt: 2 }])).toEqual({ id: 1, result: "failed", attempt: 2 });
  });
});

it("takes the review's verdict only from the automation itself, and the newest", async () => {
  const verdict = (list: unknown[]) => answering({ "GET commits/abc/statuses": list }).github.verdict("abc");
  const status = (state: string, creator = bot, context = "review verdict") => ({ state, creator, context });
  expect(await verdict([])).toBe("none");
  expect(await verdict([status("success")])).toBe("passed");
  expect(await verdict([status("failure"), status("success")])).toBe("failed");
  expect(await verdict([status("success", { login: "someone" })])).toBe("none");
  expect(await verdict([status("success", bot, "full suite")])).toBe("none");
});

it("assigns a PR to someone", async () => {
  const { github, asked } = answering({ "POST issues/7/assignees": {} });
  await github.assign(7, "owner");
  expect(asked).toEqual([{ method: "POST", path: "/repos/o/r/issues/7/assignees", body: { assignees: ["owner"] } }]);
});

it("merges the commit it looked at, as one commit titled with the PR's number", async () => {
  const pull = { number: 7, sha: "abc", title: "Files (#198)" } as Parameters<ReturnType<typeof connect>["merge"]>[0];
  const { github, asked } = answering({ "PUT pulls/7/merge": {} });
  expect(await github.merge(pull)).toBeNull();
  expect(asked[0].body).toEqual({ merge_method: "squash", sha: "abc", commit_title: "Files (#198) (#7)" });
  expect(await answering({ "PUT pulls/7/merge": Response.json({ message: "Head branch was modified" }, { status: 409 }) }).github.merge(pull)).toBe("Head branch was modified");
  await expect(answering({ "PUT pulls/7/merge": Response.json({}, { status: 500 }) }).github.merge(pull)).rejects.toThrow("500");
});

it("leaves PRs from forks out", async () => {
  const raw = (number: number, full_name: string) => ({
    number, title: "", body: null, html_url: "", draft: false, state: "open", merged_at: null, labels: [], base: { ref: "main" },
    head: { ref: "batch/2026-12-29", sha: "a", repo: { full_name } },
  });
  const { github } = answering({ "GET pulls": [raw(1, "o/r"), raw(2, "stranger/r")] });
  expect((await github.openPulls()).map((p) => p.number)).toEqual([1]);
  expect((await github.batches()).map((p) => p.number)).toEqual([1]);
});

it("counts a risk label as raised only when a person put it there", async () => {
  const raised = (login: string) =>
    answering({ "GET issues/7/events": [{ event: "labeled", label: { name: "risk: high" }, actor: { login } }] }).github.labelledByPerson(7, "risk: high");
  expect(await raised("github-actions[bot]")).toBe(false);
  expect(await raised("owner")).toBe(true);
});

it("waits until a batch PR shows what merged into it", async () => {
  const raw = { number: 1, title: "", html_url: "", state: "open", labels: [], base: { ref: "main" }, head: { ref: "b", sha: "old" }, mergeable: true };
  await expect(answering({ "GET pulls/1": raw }).github.pull(1, { otherThan: "old" })).rejects.toThrow("carries on");
  expect((await answering({ "GET pulls/1": raw }).github.pull(1, { otherThan: "older" })).sha).toBe("old");
});

it("posts findings without their lines when GitHub refuses one", async () => {
  const { github, asked } = answering({ "POST pulls/7/reviews": new Response("{}", { status: 422 }) });
  await expect(github.postFindings(7, "abc", [{ file: "a.ts", line: 3, problem: "Loses data" }])).rejects.toThrow("422");
  expect(asked.map((a) => (a.body as { comments?: unknown[] }).comments?.length)).toEqual([1, undefined]);
  expect((asked[1].body as { body: string }).body).toContain("`a.ts:3`: Loses data");
});

describe("the workflows", () => {
  const workflow = (name: string) => readFileSync(path.join(import.meta.dirname, "../../.github/workflows", name), "utf8");
  const code = (name: string) => workflow(name).replace(/^\s*#.*$/gm, "");

  it("never run a PR's own code with the batch's write token", () => {
    expect(code("batch.yml")).not.toMatch(/head\.(sha|ref)|head_ref|refs\/pull/);
  });

  it("record the review's verdict with the base branch's code, never the PR's", () => {
    const job = code("claude-code-review.yml").split(/^  verdict:$/m)[1];
    const checkouts = job.split("actions/checkout@").slice(1);
    expect(checkouts).toHaveLength(1);
    expect(checkouts[0]).toMatch(/^v\d+\s+with:\s+ref: \$\{\{ needs\.claude-review\.outputs\.base \}\}/);
  });

  it("have the names that wake the batch", () => {
    const woken = code("batch.yml").match(/workflows: \[(.*)\]/)![1].split(", ");
    const names = ["pr-changed.yml", "ci.yml", "claude-code-review.yml", "batch-fix.yml"].map((file) => workflow(file).match(/^name: (.*)$/m)![1]);
    expect(woken).toEqual(names);
  });

  it("can be started by the automation, which GitHub needs told", () => {
    for (const file of ["ci.yml", "claude-code-review.yml", "batch-fix.yml", "neon-preview-cleanup.yml"]) expect(code(file)).toContain("workflow_dispatch:");
  });
});
