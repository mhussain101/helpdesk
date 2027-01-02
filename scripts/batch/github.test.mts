// How GitHub's answers are read, where reading them wrong would merge something, against a stand-in fetch.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { connect } from "./github.mts";
import { WATCHED } from "./workflow-news.mts";

type Answers = Record<string, unknown>;
function answering(answers: Answers) {
  const asked: { method: string; path: string; query?: Record<string, string>; body: unknown }[] = [];
  const stand = async (url: string | URL | Request, options?: RequestInit) => {
    const { pathname, searchParams } = new URL(String(url));
    const method = options?.method ?? "GET";
    asked.push({ method, path: pathname, ...(searchParams.size > 0 && { query: Object.fromEntries(searchParams) }), body: options?.body ? JSON.parse(String(options.body)) : undefined });
    const answer = answers[`${method} ${pathname.replace("/repos/o/r/", "")}`];
    const found = typeof answer === "function" ? answer() : answer;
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

it.each([["decisionsCheck", "decisions logged"], ["ticketCheck", "ticket and test cases"]] as const)("goes by the newest %s of a PR that ran, as none runs while the PR is pointed at main", async (check, name) => {
  const run = (id: number, conclusion: string | null, status = "completed") => ({ id, app, status, conclusion });
  const result = async (...runs: unknown[]) => {
    const { github, asked } = answering({ "GET commits/abc/check-runs": { check_runs: runs } });
    const found = await github[check]("abc");
    expect(asked[0].query).toMatchObject({ check_name: name, filter: "all" });
    return found;
  };
  expect(await result()).toBe("none");
  expect(await result(run(1, "failure"), run(2, "success"))).toBe("passed");
  expect(await result(run(1, "success"), run(2, "failure"))).toBe("failed");
  expect(await result(run(1, "success"), run(2, null, "in_progress"))).toBe("running");
  expect(await result(run(1, "failure"), run(2, "skipped"))).toBe("failed");
  expect(await result(run(1, "success"), run(2, "skipped"))).toBe("passed");
  expect(await result(run(1, "skipped"))).toBe("none");
  expect(await result({ ...run(1, "success"), app: { id: 7 } })).toBe("none");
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

it("knows a run by the commit it is on, or by how its name ends", async () => {
  const running = (run: object) =>
    answering({ "GET actions/workflows/claude-code-review.yml/runs": { workflow_runs: [{ status: "in_progress", head_sha: "main", display_title: "A title", ...run }] } })
      .github.isRunning("claude-code-review.yml", "PR 43", "abc");
  expect(await running({})).toBe(false);
  expect(await running({ head_sha: "abc" })).toBe(true);
  expect(await running({ display_title: "Claude Code Review of PR 43" })).toBe(true);
  expect(await running({ display_title: "Claude Code Review of PR 431" })).toBe(false);
  expect(await running({ head_sha: "abc", status: "completed" })).toBe(false);
  // Waits for a person's approval, which nobody gives on a PR the automation opened.
  expect(await running({ head_sha: "abc", status: "action_required" })).toBe(false);
});

it("gives a workflow's runs that passed or failed, and never a fork's", async () => {
  let id = 0;
  const run = (conclusion: string, head_repository: object | null = { full_name: "o/r" }) => ({ id: ++id, conclusion, html_url: `https://github.test/${id}`, updated_at: "2027-01-02T01:18:12Z", head_repository });
  const workflow_runs = [
    ...["skipped", "cancelled", "action_required", "failure", "timed_out", "startup_failure", "success"].map((conclusion) => run(conclusion)),
    run("failure", { full_name: "stranger/r" }), run("failure", null),
  ];
  const runs = await answering({ "GET actions/workflows/a.yml/runs": { workflow_runs } }).github.endedRuns("a.yml");
  expect(runs.map(({ id, failed }) => [id, failed])).toEqual([[4, true], [5, true], [6, true], [7, false]]);
  expect(runs[0]).toEqual({ id: 4, failed: true, url: "https://github.test/4", at: new Date("2027-01-02T01:18:12Z") });
});

it("assigns a PR to someone", async () => {
  const { github, asked } = answering({ "POST issues/7/assignees": {} });
  await github.assign(7, "owner");
  expect(asked).toEqual([{ method: "POST", path: "/repos/o/r/issues/7/assignees", body: { assignees: ["owner"] } }]);
});

it("deletes a comment, and takes one that is gone already as deleted", async () => {
  const { github, asked } = answering({ "DELETE issues/comments/5": new Response(null, { status: 204 }) });
  await github.deleteComment(5);
  expect(asked).toMatchObject([{ method: "DELETE", path: "/repos/o/r/issues/comments/5" }]);
  await github.deleteComment(6);
  await expect(answering({ "DELETE issues/comments/5": new Response("{}", { status: 403 }) }).github.deleteComment(5)).rejects.toThrow("403");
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

it("changes nothing of an issue but its text", async () => {
  const { github, asked } = answering({ "PATCH issues/12": {} });
  await github.editIssue(12, "- [x] It opens");
  expect(asked).toEqual([{ method: "PATCH", path: "/repos/o/r/issues/12", body: { body: "- [x] It opens" } }]);
});

describe("the branches Vercel makes previews of", () => {
  it("are listed with their commits", async () => {
    const { github } = answering({ "GET git/matching-refs/heads/pr-preview/": [{ ref: "refs/heads/pr-preview/10", object: { sha: "abc" } }] });
    expect([...(await github.previewBranches())]).toEqual([["pr-preview/10", "abc"]]);
  });

  it("are moved to a commit, whatever they held, and made when they aren't there", async () => {
    const path = "git/refs/heads/pr-preview/10";
    const moved = answering({ [`PATCH ${path}`]: {} });
    await moved.github.setPreviewBranch("pr-preview/10", "abc");
    expect(moved.asked.map(({ method, body }) => ({ method, body }))).toEqual([{ method: "PATCH", body: { sha: "abc", force: true } }]);

    const missing = Response.json({ message: "Reference does not exist" }, { status: 422 });
    const made = answering({ [`PATCH ${path}`]: missing, "POST git/refs": {} });
    await made.github.setPreviewBranch("pr-preview/10", "abc");
    expect(made.asked[1]).toMatchObject({ method: "POST", body: { ref: "refs/heads/pr-preview/10", sha: "abc" } });

    const refused = answering({ [`PATCH ${path}`]: Response.json({ message: "Resource not accessible by integration" }, { status: 403 }) });
    await expect(refused.github.setPreviewBranch("pr-preview/10", "abc")).rejects.toThrow("403");
    expect(refused.asked).toHaveLength(1);
  });

  it("are deleted, and nothing outside them ever is", async () => {
    const { github, asked } = answering({ "DELETE git/refs/heads/pr-preview/10": {} });
    await github.deletePreviewBranch("pr-preview/10");
    expect(asked).toHaveLength(1);
    await expect(github.deletePreviewBranch("feat/10")).rejects.toThrow("feat/10");
    await expect(github.setPreviewBranch("main", "abc")).rejects.toThrow("main");
    expect(asked).toHaveLength(1);
  });
});

it("lists open issues without the PRs that GitHub counts among them", async () => {
  const { github } = answering({
    "GET issues": [
      {
        number: 5, title: "A page", body: "Part of #39", type: { id: 1, name: "Bug" }, labels: [{ name: "bug" }], parent_issue_url: "https://api.github.com/repos/o/r/issues/39",
        issue_dependencies_summary: { blocked_by: 1, total_blocked_by: 2 }, sub_issues_summary: { total: 3 }, assignees: [{ login: "o" }],
        html_url: "https://github.com/o/r/issues/5", author_association: "OWNER", user: { login: "o" },
      },
      { number: 6, title: "Another", body: null, type: null, labels: [], html_url: "", author_association: "NONE", user: { login: "someone" } },
      { number: 7, labels: [], pull_request: {} },
    ],
  });
  expect(await github.openIssues()).toEqual([
    {
      number: 5, title: "A page", body: "Part of #39", url: "https://github.com/o/r/issues/5", type: "Bug", labels: ["bug"], parent: 39, blockers: 2, openBlockers: 1,
      children: 3, assigned: true, ours: true,
    },
    { number: 6, title: "Another", body: "", url: "", type: null, labels: [], parent: null, blockers: 0, openBlockers: 0, children: 0, assigned: false, ours: false },
  ]);
});

it("knows an issue that our own bots opened as ours", async () => {
  const by = (login: string) => ({ number: 1, labels: [], author_association: "NONE", user: { login } });
  const { github } = answering({ "GET issues": [by("github-actions[bot]"), by("claude[bot]"), by("claude")] });
  expect((await github.openIssues()).map(({ ours }) => ours)).toEqual([true, true, false]);
});

it("lists what was closed as done since a date: not what only changed since, nor what was given up", async () => {
  const closed = (number: number, closed_at: string, more = {}) => ({ number, labels: [], closed_at, state_reason: "completed", ...more });
  const { github, asked } = answering({ "GET issues": [
    closed(1, "2027-01-02T00:00:00Z"), closed(2, "2026-12-01T00:00:00Z"), closed(3, "2027-01-02T00:00:00Z", { state_reason: "not_planned" }),
    closed(4, "2027-01-02T00:00:00Z", { pull_request: {} }),
  ] });
  expect((await github.doneSince(new Date("2027-01-01T00:00:00Z"))).map(({ number }) => number)).toEqual([1]);
  expect(asked[0].query).toMatchObject({ state: "closed", since: "2027-01-01T00:00:00.000Z" });
});

it("says of a PR's conflicts that GitHub hasn't worked them out, rather than that there are none", async () => {
  const conflicts = async (mergeable: boolean | null) =>
    (await answering({ "GET pulls/7": { number: 7, state: "open", labels: [], mergeable, head: { ref: "a", sha: "a", repo: { full_name: "o/r" } }, base: { ref: "b" } } }).github.pull(7)).conflicts;
  expect([await conflicts(true), await conflicts(false), await conflicts(null)]).toEqual([false, true, null]);
});

it("lists the closed issues that still have a label, without the PRs", async () => {
  const { github, asked } = answering({ "GET issues": [{ number: 5, labels: [{ name: "merged-into-batch" }] }, { number: 7, labels: [], pull_request: {} }] });
  expect(await github.closedIssues("merged-into-batch")).toMatchObject([{ number: 5, labels: ["merged-into-batch"] }]);
  expect(asked[0].query).toMatchObject({ state: "closed", labels: "merged-into-batch" });
});

it("reads what this automation filed, closed issues too, and nobody else's", async () => {
  const { github, asked } = answering({ "GET issues": [{ body: "ours", user: bot }, { body: null, user: bot }, { body: "a stranger's", user: { login: "someone" } }, { body: "a PR", user: bot, pull_request: {} }] });
  expect(await github.filedWith("admin")).toEqual(["ours", ""]);
  expect(asked[0].query).toMatchObject({ state: "all", labels: "admin" });
});

it("files an issue with its type and labels", async () => {
  const { github, asked } = answering({ "POST issues": { number: 12 } });
  expect(await github.createIssue({ title: "A", body: "B", type: "Task", labels: ["admin"] })).toBe(12);
  expect(asked[0].body).toEqual({ title: "A", body: "B", type: "Task", labels: ["admin"] });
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

describe("when GitHub breaks for a moment", () => {
  const broken = () => new Response("{}", { status: 502 });
  /** Gives these answers one after another, then the last one again and again. */
  const inTurn = (...list: (() => unknown)[]) => () => (list.length > 1 ? list.shift()! : list[0])();
  const noAnswer = () => {
    throw new TypeError("fetch failed");
  };
  // What GitHub said on 30 Dec 2026, with status 200.
  const wentWrong = () => ({ errors: [{ message: "Something went wrong while executing your query" }] });
  const posts = (asked: { method: string }[]) => asked.filter((a) => a.method === "POST");

  it("reads again, three times in all", async () => {
    expect(await answering({ "GET pulls": inTurn(broken, noAnswer, () => []) }).github.openPulls()).toEqual([]);
    const { github, asked } = answering({ "GET pulls": broken });
    await expect(github.openPulls()).rejects.toThrow("502");
    expect(asked).toHaveLength(3);
  });

  it("reads again when an answer breaks off halfway", async () => {
    const cutOff = () => new Response(new ReadableStream({ start: (body) => body.error(new TypeError("terminated")) }));
    expect(await answering({ "GET pulls": inTurn(cutOff, () => []) }).github.openPulls()).toEqual([]);
  });

  it("doesn't read again when GitHub says no", async () => {
    const { github, asked } = answering({});
    await expect(github.openPulls()).rejects.toThrow("404");
    expect(asked).toHaveLength(1);
  });

  it("asks again whether comments are open", async () => {
    const pullRequest = { latestReviews: { nodes: [] }, reviewThreads: { totalCount: 0, nodes: [] } };
    const { github } = answering({ "POST /graphql": inTurn(wentWrong, () => ({ data: { repository: { pullRequest } } })) });
    expect(await github.openComments(7)).toBe(false);
  });

  it("carries on when a PR was marked ready though GitHub said it went wrong", async () => {
    let draft = true;
    const { github, asked } = answering({
      "GET pulls/7": () => ({ node_id: "n", draft }),
      "POST /graphql": () => {
        draft = false;
        return wentWrong();
      },
    });
    await github.markReady(7);
    expect(posts(asked)).toHaveLength(1);
  });

  it("marks a PR ready again when it is still a draft", async () => {
    const { github, asked } = answering({ "GET pulls/7": { node_id: "n", draft: true }, "POST /graphql": inTurn(wentWrong, () => ({ data: {} })) });
    await github.markReady(7);
    expect(posts(asked)).toHaveLength(2);
  });

  it("looks at a PR to mark ready three times at most", async () => {
    const { github, asked } = answering({ "GET pulls/7": broken });
    await expect(github.markReady(7)).rejects.toThrow("502");
    expect(asked).toHaveLength(3);
  });

  it("starts CI or the review again, but not a fix, which would be made twice", async () => {
    const start = async (workflow: string) => {
      const { github, asked } = answering({ [`POST actions/workflows/${workflow}/dispatches`]: inTurn(broken, () => ({})) });
      const started = await github.dispatch(workflow).then(() => true, () => false);
      return { started, asked: asked.length };
    };
    expect(await start("ci.yml")).toEqual({ started: true, asked: 2 });
    expect(await start("claude-code-review.yml")).toEqual({ started: true, asked: 2 });
    expect(await start("batch-fix.yml")).toEqual({ started: false, asked: 1 });
  });

  it("never writes twice what may have been written", async () => {
    const { github, asked } = answering({ "POST issues/7/comments": broken, "PUT pulls/7/merge": broken });
    await expect(github.comment(7, "Hello")).rejects.toThrow("502");
    await expect(github.merge({ number: 7, sha: "abc", title: "" } as Parameters<typeof github.merge>[0])).rejects.toThrow("502");
    expect(asked).toHaveLength(2);
  });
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

  it("let the batch record a verdict, and name a review after its PR", () => {
    expect(code("batch.yml")).toMatch(/^ {6}statuses: write/m);
    expect(code("claude-code-review.yml")).toMatch(/^run-name: .* PR \$\{\{ github\.event\.pull_request\.number \|\| inputs\.pr \}\}$/m);
  });

  it("name the question about repeated mistakes after its batch, and ask it once at a time", () => {
    expect(code("repeated-mistakes.yml")).toMatch(/^run-name: .* \$\{\{ inputs\.batch \}\}$/m);
    expect(code("repeated-mistakes.yml")).toMatch(/^concurrency:\n {2}group: .*inputs\.batch.*\n {2}cancel-in-progress: false$/m);
  });

  it("have the names that wake the batch", () => {
    const woken = code("batch.yml").match(/workflows: \[(.*)\]/)![1].split(", ");
    const names = ["pr-changed.yml", "ci.yml", "claude-code-review.yml", "batch-fix.yml", "production-smoke.yml"].map((file) => workflow(file).match(/^name: (.*)$/m)![1]);
    // GitHub starts no workflow after its own run.
    expect(woken).toEqual([...names, ...Object.keys(WATCHED).filter((name) => name !== "Batch")]);
  });

  it("started twice for one branch or PR, run once", () => {
    for (const file of ["ci.yml", "claude-code-review.yml"]) expect(code(file)).toMatch(/^concurrency:\n {2}group: .*\n {2}cancel-in-progress: true$/m);
  });

  it("can be started by the automation, which GitHub needs told", () => {
    for (const file of ["ci.yml", "claude-code-review.yml", "batch-fix.yml", "repeated-mistakes.yml", "neon-preview-cleanup.yml"]) expect(code(file)).toContain("workflow_dispatch:");
  });
});
