// A day of batches, against a stand-in GitHub that behaves as the real one does where it matters: a merge moves the batch
// on, a merged batch's branch goes away, and nothing starts by itself on what the automation does.
import { describe, expect, it } from "vitest";
import type { Git } from "./git.mts";
import type { EndedRun, GitHub, Issue, Pull, Run } from "./github.mts";
import { firstBody, type Result } from "./rules.mts";
import type { ChangedFile } from "./risk.mts";
import { fileRepeated, openFix, tick } from "./tick.mts";

type State = Pull & {
  files: ChangedFile[]; review: Result; decisions: Result; ticket: Result; talk: { id: number; body: string }[]; raised?: boolean; asked?: boolean; conflicts?: boolean | null; broken?: boolean; assignee?: string;
};

function setUp(options: { autoMerge?: boolean; now?: string; slack?: boolean } = {}) {
  const pulls: State[] = [];
  const suites = new Map<string, Run & { logs?: string[] }>();
  const dispatched: string[] = [];
  const gitCalls: string[] = [];
  const running = new Set<string>();
  /** The newest commit of each branch that git made. */
  const made = new Map<string, string>();
  /** The branches Vercel makes previews of, and their commits. */
  const previews = new Map<string, string>();
  /** What the automation itself recorded as a commit's "review verdict". */
  const verdicts = new Map<string, { passed: boolean; says: string }>();
  /** Open issues and their labels. */
  const issues = new Map<number, string[]>();
  /** Closed issues and their labels. */
  const closedIssues = new Map<number, string[]>();
  /** What else there is to know of an issue. */
  const about = new Map<number, Partial<Issue>>();
  /** Issues closed as done lately. */
  const done: Issue[] = [];
  const issueTalk = new Map<number, string[]>();
  /** The runs of our other workflows that passed or failed, newest first, by the workflow's file. */
  const ended = new Map<string, EndedRun[]>();
  /** What Slack took. */
  const slack: string[] = [];
  /** Issues the automation filed. */
  const filed: Parameters<GitHub["createIssue"]>[0][] = [];
  const world = { now: new Date(options.now ?? "2026-12-29T10:00:00Z"), refuses: null as string | null, gitWorks: true, assigns: true, labels: true, issues: true, deletes: true, verdicts: true, previews: true, runs: true, badIssue: 0, decisions: {} as Record<string, string>, slack: null as { problem: string; answered: boolean } | null };
  let count = 0;

  function add(pull: Partial<State> & { head: string; base: string }): State {
    const number = ++count;
    const made: State = {
      number, title: `PR ${number}`, body: "", url: `https://github.test/pull/${number}`, draft: false, open: true, mergedAt: null,
      mergeCommit: null, sha: `sha-${number}-1`, labels: [], automatic: false, createdAt: new Date("2026-12-28T00:00:00Z"), files: [{ path: "src/components/icon.tsx", patch: "+a" }],
      review: "none", decisions: "none", ticket: "none", talk: [], ...pull,
    };
    pulls.push(made);
    return made;
  }
  const toIssue = ([number, labels]: [number, string[]]): Issue => ({
    number, title: `Issue ${number}`, body: "", url: `https://github.test/issues/${number}`, type: "Feature", labels: [...labels], parent: null, blockers: 0, openBlockers: 0,
    children: 0, assigned: false, ours: true, ...about.get(number),
  });
  const at = (number: number) => pulls.find((pull) => pull.number === number)!;
  const suite = (sha: string, result: Result, more: Partial<Run & { logs: string[] }> = {}) =>
    void suites.set(sha, { id: 900 + suites.size, result, attempt: 1, ...more });

  /** As a person would, or the automation: into its base, whose own PR gets a new commit. */
  function mergeNow(pull: State) {
    pull.open = false;
    pull.mergedAt = world.now;
    pull.mergeCommit = `merge-${pull.number}`;
    const batch = pulls.find((other) => other.open && other.head === pull.base);
    if (batch) batch.sha = `${batch.sha}+${pull.number}`;
    if (pull.head.startsWith("batch/")) for (const other of pulls) if (other.open && other.base === pull.head) other.base = pull.base;
  }

  const github: GitHub = {
    openPulls: async () => pulls.filter((p) => p.open).map((p) => ({ ...p })),
    closedPulls: async (base) => pulls.filter((p) => !p.open && p.base === base).map((p) => ({ ...p })),
    batches: async () => pulls.filter((p) => p.base === "main" && p.head.startsWith("batch/")).reverse().map((p) => ({ ...p })),
    pull: async (number) => ({ ...at(number), conflicts: at(number).conflicts === undefined ? false : at(number).conflicts! }),
    async files(number) {
      if (at(number).broken) throw new Error("GitHub answered 502");
      return at(number).files;
    },
    labelledByPerson: async (number) => at(number).raised ?? false,
    async setLabels(number, more, less) {
      if (!world.labels || number === world.badIssue) throw new Error("GitHub answered 502");
      const held = issues.has(number) ? issues : closedIssues;
      const labels = held.get(number);
      if (labels) {
        // As GitHub does for a label that isn't there.
        if (less.some((l) => !labels.includes(l))) throw new Error("GitHub answered 404");
        return void held.set(number, [...labels.filter((l) => !less.includes(l)), ...more]);
      }
      at(number).labels = [...at(number).labels.filter((l) => !less.includes(l)), ...more];
    },
    async assign(number, login) {
      if (!world.assigns) throw new Error("GitHub answered 502");
      at(number).assignee = login;
    },
    filedWith: async (label) => filed.filter((issue) => issue.labels.includes(label)).map(({ body }) => body),
    createIssue: async (issue) => filed.push(issue),
    async openIssues(label) {
      if (!world.issues) throw new Error("GitHub answered 502");
      return [...issues].map(toIssue).filter(({ labels }) => !label || labels.includes(label));
    },
    issue: async (number) => toIssue([number, issues.get(number)!]),
    async editIssue(number, body) {
      if (!world.labels || number === world.badIssue) throw new Error("GitHub answered 502");
      about.set(number, { ...about.get(number), body });
    },
    blockersOf: async () => [],
    doneSince: async () => done,
    closedIssues: async (label) => [...closedIssues].filter(([, labels]) => labels.includes(label)).map(toIssue),
    checks: async (sha) => suites.get(sha)?.result ?? "none",
    decisionsCheck: async (sha) => pulls.find((p) => p.sha === sha)?.decisions ?? "none",
    ticketCheck: async (sha) => pulls.find((p) => p.sha === sha)?.ticket ?? "none",
    verdict: async (sha) => (verdicts.get(sha)?.passed ? "passed" : (pulls.find((p) => p.sha === sha)?.review ?? "none")),
    async setVerdict(sha, passed, says) {
      if (!world.verdicts) throw new Error("GitHub answered 403");
      verdicts.set(sha, { passed, says });
    },
    postFindings: async () => {},
    openComments: async (number) => at(number).asked ?? false,
    comments: async (number) => at(number)?.talk.map((c) => ({ ...c })) ?? (issueTalk.get(number) ?? []).map((body, i) => ({ id: number * 1_000_000 + i, body })),
    async deleteComment(id) {
      if (!world.deletes) throw new Error("GitHub answered 502");
      issueTalk.get(Math.floor(id / 1_000_000))!.splice(id % 1_000_000, 1);
    },
    async comment(number, body) {
      at(number).talk.push({ id: ++count * 1000, body });
      return count * 1000;
    },
    async editComment(id, body) {
      for (const pull of pulls) for (const comment of pull.talk) if (comment.id === id) comment.body = body;
    },
    async merge(pull) {
      if (world.refuses) return world.refuses;
      mergeNow(at(pull.number));
      return null;
    },
    async edit(number, { body, base, state }) {
      Object.assign(at(number), body !== undefined && { body }, base && { base }, state && { open: false });
    },
    markReady: async (number) => void (at(number).draft = false),
    createPull: async (pull) => ({ ...add({ draft: false, ...pull, automatic: true, createdAt: world.now, ...(made.has(pull.head) && { sha: made.get(pull.head) }) }) }),
    startBranch: async (branch) => void gitCalls.push(`start ${branch}`),
    async previewBranches() {
      if (!world.previews) throw new Error("GitHub answered 502");
      return new Map(previews);
    },
    async setPreviewBranch(branch, sha) {
      if (!world.previews) throw new Error("GitHub answered 403");
      gitCalls.push(`set ${branch} to ${sha}`);
      previews.set(branch, sha);
    },
    async deletePreviewBranch(branch) {
      if (!previews.delete(branch)) throw new Error("GitHub answered 422");
    },
    ciRun: async (sha) => suites.get(sha) ?? null,
    async rerunFailed(id) {
      const run = [...suites.values()].find((r) => r.id === id)!;
      Object.assign(run, { attempt: run.attempt + 1, result: "running" });
    },
    failedLogs: async (id) => [...suites.values()].find((r) => r.id === id)!.logs ?? [],
    dispatch: async (workflow, inputs = {}, ref = "main") => void dispatched.push([workflow, ref, ...Object.values(inputs)].join(" ")),
    isRunning: async (workflow, name) => running.has(workflow) || running.has(`${workflow} ${name}`),
    async endedRuns(workflow) {
      if (!world.runs) throw new Error("GitHub answered 502");
      return ended.get(workflow) ?? [];
    },
    fileAt: async (path, ref) => (ref === "main" ? "" : (world.decisions[path] ?? "")),
  };
  function push(branch: string, call: string): string | null {
    gitCalls.push(call);
    if (!world.gitWorks) return null;
    made.set(branch, `pushed-${gitCalls.length}`);
    return made.get(branch)!;
  }
  const git: Git = {
    revert: (base, branch, commits) => push(branch, `revert ${commits} on ${base} as ${branch}`),
    again: (base, branch, commit) => push(branch, `again ${commit} on ${base} as ${branch}`),
    patch: (base, branch) => push(branch, `patch on ${base} as ${branch}`),
  };
  const send = async (message: string) => {
    if (world.slack === null) slack.push(message);
    return world.slack;
  };
  const context = () => ({
    github, git, now: world.now, autoMerge: options.autoMerge ?? true, owner: "owner", repo: "o/r", log: () => {}, ...(options.slack && { slack: send }),
  });

  const openBatch = (more: Partial<State> = {}) => add({ title: "Batch 2026-12-29", head: "batch/2026-12-29", base: "main", draft: true, body: firstBody, ...more });
  /** A ticket PR that is ready: CI and the review passed. */
  function ticket(issue: number, more: Partial<State> = {}): State {
    const pull = add({ title: `Ticket (#${issue})`, body: `Issue: #${issue}`, head: `feat/${issue}`, base: "batch/2026-12-29", review: "passed", decisions: "passed", ticket: "passed", ...more });
    suite(pull.sha, "passed");
    return pull;
  }
  return {
    world, github, pulls, issues, about, done, issueTalk, ended, slack, closedIssues, filed, suite, suites, dispatched, gitCalls, previews, running, verdicts, openBatch, ticket, mergeNow, add,
    tick: () => tick(context()),
    openFix: (batch: string) => openFix(context(), batch, "fix.patch", "It was the date."),
    fileRepeated: (batch: string, answer: unknown) => fileRepeated(context(), batch, typeof answer === "string" ? answer : JSON.stringify(answer)),
    said: (pull: State) => pull.talk.map((c) => c.body).join("\n---\n"),
  };
}
type World = ReturnType<typeof setUp>;

describe("a ticket PR", () => {
  it("merges by itself when low risk, passed and reviewed, and its preview database is cleaned up", async () => {
    const w = setUp();
    const batch = w.openBatch();
    const pull = w.ticket(10);
    await w.tick();
    expect(pull.mergedAt).not.toBeNull();
    expect(pull.labels).toEqual(["risk: low"]);
    expect(w.dispatched).toEqual(["neon-preview-cleanup.yml main feat/10"]);
    expect(batch.body).toContain("- closes #10 · low risk");
    expect(batch.draft).toBe(true);
  });

  it("is named under the rules changed when it moves a rule out of its folder", async () => {
    const w = setUp();
    const batch = w.openBatch();
    w.ticket(10, { files: [{ path: "notes/security.md", previousPath: "docs/requirements/security.md" }] });
    await w.tick();
    expect(batch.body).toContain("## Rules changed");
    expect(batch.body).toContain("`docs/requirements/security.md`");
  });

  it("only says so in a dry run", async () => {
    const w = setUp({ autoMerge: false });
    w.openBatch();
    const pull = w.ticket(10);
    await w.tick();
    expect(pull.open).toBe(true);
    expect(w.said(pull)).toContain("would have merged by itself");
  });

  it("waits for the owner when high risk, with the reasons", async () => {
    const w = setUp();
    w.openBatch();
    const pull = w.ticket(10, { files: [{ path: "src/lib/auth.ts", patch: "+a" }] });
    await w.tick();
    expect(pull.open).toBe(true);
    expect(pull.labels).toEqual(["risk: high"]);
    expect(w.said(pull)).toContain("Sign-in: src/lib/auth.ts");
  });

  it("stays high once a person raised it, even with the label taken off", async () => {
    const w = setUp();
    w.openBatch();
    const pull = w.ticket(10, { raised: true, labels: ["risk: low"] });
    await w.tick();
    expect(pull.open).toBe(true);
    expect(pull.labels).toEqual(["risk: high"]);
  });

  it("waits while the review has said nothing about the newest commit", async () => {
    const w = setUp();
    w.openBatch();
    const pull = w.ticket(10, { review: "none" });
    w.running.add(`claude-code-review.yml PR ${pull.number}`);
    await w.tick();
    await w.tick();
    expect(pull.open).toBe(true);
    expect(pull.talk).toHaveLength(1);
    pull.review = "passed";
    await w.tick();
    expect(pull.open).toBe(false);
    expect(pull.talk).toHaveLength(1);
    expect(w.said(pull)).toContain("It merged by itself");
  });

  it("waits while its description doesn't match the decisions it logs, and merges once it does, without a new commit", async () => {
    const w = setUp();
    w.openBatch();
    const pull = w.ticket(10, { decisions: "failed" });
    await w.tick();
    expect(pull.open).toBe(true);
    expect(w.said(pull)).toContain('"Decisions logged"');
    pull.decisions = "none";
    await w.tick();
    expect(w.said(pull)).toContain("edit the description to start it");
    pull.decisions = "passed";
    await w.tick();
    expect(pull.open).toBe(false);
  });

  it("waits while its description names another ticket or other test cases, and merges once it is right, without a new commit", async () => {
    const w = setUp();
    w.openBatch();
    const pull = w.ticket(10, { ticket: "failed" });
    await w.tick();
    expect(pull.open).toBe(true);
    expect(w.said(pull)).toContain("its own ticket and test cases");
    pull.ticket = "none";
    await w.tick();
    expect(w.said(pull)).toContain("edit the description to start it");
    pull.ticket = "passed";
    await w.tick();
    expect(pull.open).toBe(false);
  });

  it("says so when GitHub refuses the merge", async () => {
    const w = setUp();
    w.openBatch();
    const pull = w.ticket(10);
    w.world.refuses = "Required status check is expected";
    await w.tick();
    expect(w.said(pull)).toContain("GitHub refused: Required status check is expected");
  });

  it("doesn't hold the others up when it can't be read", async () => {
    const w = setUp();
    w.openBatch();
    w.ticket(10, { broken: true });
    const second = w.ticket(11);
    await expect(w.tick()).rejects.toThrow("couldn't be looked at");
    expect(second.open).toBe(false);
  });
});

describe("a ticket PR's Vercel preview", () => {
  const high = { files: [{ path: "src/lib/auth.ts", patch: "+a" }] };

  it("is made for a high-risk PR only, and the PR says where it is", async () => {
    const w = setUp();
    w.openBatch();
    const [risky, low] = [w.ticket(10, high), w.ticket(11, { review: "failed" })];
    await w.tick();
    expect([...w.previews]).toEqual([["pr-preview/2", risky.sha]]);
    expect(w.said(risky)).toContain("Its preview is https://helpdesk-git-pr-preview-2-m1-09fa.vercel.app once the **Vercel** check below has passed.");
    expect(w.said(low)).not.toContain("preview");
  });

  it("is made again only when the PR has a new commit", async () => {
    const w = setUp();
    w.openBatch();
    const pull = w.ticket(10, high);
    await w.tick();
    await w.tick();
    expect(w.gitCalls).toEqual([`set pr-preview/2 to ${pull.sha}`]);
    pull.sha = "newer";
    await w.tick();
    expect(w.previews.get("pr-preview/2")).toBe("newer");
  });

  it("is made once a low-risk PR is raised", async () => {
    const w = setUp();
    w.openBatch();
    const pull = w.ticket(10, { review: "failed" });
    await w.tick();
    expect(w.previews.size).toBe(0);
    pull.raised = true;
    await w.tick();
    expect([...w.previews.keys()]).toEqual(["pr-preview/2"]);
  });

  it("loses its branch, and its databases, when the PR closes or is low risk after all, and no other does", async () => {
    const w = setUp();
    w.openBatch();
    const [merged, lowered] = [w.ticket(10, high), w.ticket(11, { ...high, review: "failed" })];
    w.ticket(12, high);
    await w.tick();
    expect(w.previews.size).toBe(3);
    w.mergeNow(merged);
    lowered.files = [{ path: "src/components/icon.tsx", patch: "+a" }];
    await w.tick();
    expect([...w.previews.keys()]).toEqual(["pr-preview/4"]);
    const cleanUps = w.dispatched.filter((run) => run.includes("pr-preview/"));
    expect(cleanUps).toEqual(["neon-preview-cleanup.yml main pr-preview/2", "neon-preview-cleanup.yml main pr-preview/3"]);
  });

  it("keeps its branch when the PR can't be read for a moment", async () => {
    const w = setUp();
    w.openBatch();
    const pull = w.ticket(10, high);
    await w.tick();
    pull.broken = true;
    await expect(w.tick()).rejects.toThrow("couldn't be looked at");
    expect(w.previews.size).toBe(1);
  });

  it("holds nothing up when GitHub refuses it, and the PR says so", async () => {
    const w = setUp();
    w.openBatch();
    w.world.previews = false;
    const [risky, low] = [w.ticket(10, high), w.ticket(11)];
    await w.tick();
    expect(w.said(risky)).toContain("It has no preview of this commit: GitHub answered 403");
    expect(low.open).toBe(false);
  });
});

describe("a review that gave no verdict", () => {
  const review = (pull: Pull) => `claude-code-review.yml main ${pull.number}`;

  it("is started again, once for each commit", async () => {
    const w = setUp();
    w.openBatch();
    const pull = w.ticket(10, { review: "none" });
    await w.tick();
    await w.tick();
    expect(w.dispatched).toEqual([review(pull)]);
    expect(w.said(pull)).toContain("starts again");
    pull.sha = "newer";
    await w.tick();
    await w.tick();
    expect(w.dispatched).toEqual([review(pull), review(pull)]);
  });

  it("is left to finish while it runs, even when it ends as the batch looks", async () => {
    const w = setUp();
    w.openBatch();
    const [going, ending] = [w.ticket(10, { review: "none" }), w.ticket(11, { review: "none" })];
    w.running.add(`claude-code-review.yml PR ${going.number}`);
    const isRunning = w.github.isRunning;
    w.github.isRunning = async (workflow, name, sha) => {
      if (sha === ending.sha) ending.review = "failed";
      return isRunning(workflow, name, sha);
    };
    await w.tick();
    expect(w.dispatched).toEqual([]);
  });

  it("is started again by the next run when GitHub didn't start it", async () => {
    const w = setUp();
    w.openBatch();
    const pull = w.ticket(10, { review: "none" });
    const dispatch = w.github.dispatch;
    w.github.dispatch = async () => {
      throw new Error("GitHub answered 502");
    };
    await expect(w.tick()).rejects.toThrow("502");
    w.github.dispatch = dispatch;
    await w.tick();
    expect(w.dispatched).toEqual([review(pull)]);
  });

  it("isn't asked for on a draft, nor where there is a verdict", async () => {
    const w = setUp();
    w.openBatch();
    w.ticket(10, { review: "none", draft: true });
    w.ticket(11, { review: "failed" });
    await w.tick();
    expect(w.dispatched).toEqual([]);
  });

  it("is started again in the next batch when its batch merged, and a PR with a verdict keeps it", async () => {
    const w = setUp();
    const batch = w.openBatch({ draft: false });
    const [cutOff, reviewed] = [w.ticket(10, { review: "none" }), w.ticket(11, { review: "failed" })];
    w.mergeNow(batch);
    await w.tick();
    expect(cutOff.base).toBe("batch/2026-12-29-2");
    expect(reviewed.base).toBe("batch/2026-12-29-2");
    expect(w.dispatched).toEqual(["repeated-mistakes.yml main batch/2026-12-29", review(cutOff)]);
  });
});

describe("the issues, once a batch can be merged", () => {
  function passed(w: World): State {
    const batch = w.openBatch({ draft: false });
    w.suite(batch.sha, "passed");
    return batch;
  }

  it("are to be tidied after the merge, and the owner hears which have something to put right", async () => {
    const w = setUp();
    const batch = passed(w);
    w.issues.set(110, ["needs-triage"]).set(111, ["ready-for-agent"]).set(112, ["bug"]);
    await w.tick();
    await w.tick();
    expect(w.said(batch)).toContain("`/tidy-issues`");
    expect(w.said(batch)).toContain("something to put right in #111 and #112.");
    expect(w.said(batch).match(/tidy-issues/g)).toHaveLength(1);
  });

  it("are to be tidied when the check finds nothing too, as it can't see everything", async () => {
    const w = setUp();
    const batch = passed(w);
    w.issues.set(110, ["needs-triage"]);
    await w.tick();
    expect(w.said(batch)).toContain("`/tidy-issues`");
    expect(w.said(batch)).not.toContain("put right");
  });

  it("don't keep the owner from hearing that it can be merged when GitHub won't list them", async () => {
    const w = setUp();
    const batch = passed(w);
    w.world.issues = false;
    await w.tick();
    expect(w.said(batch)).toContain("this batch can be merged");
    expect(w.said(batch)).toContain("`/tidy-issues`");
  });
});

describe("a ticket's own labels", () => {
  it("say it is in the batch, and no longer ready for anyone or to be triaged, once its PR merged by itself or by the owner", async () => {
    const w = setUp();
    w.openBatch();
    w.issues.set(110, ["bug", "ready-for-agent"]).set(111, ["ready-for-agent"]).set(112, ["needs-triage"]).set(113, ["ready-for-agent"]).set(114, ["needs-triage", "merged-into-batch"]).set(115, ["admin", "ready-for-human"]);
    w.ticket(110);
    w.mergeNow(w.ticket(111, { body: "Closes #111, closes #112, closes #114, closes #115", files: [{ path: "src/lib/auth.ts", patch: "+a" }] }));
    w.ticket(113, { review: "none" });
    await w.tick();
    await w.tick();
    expect(Object.fromEntries(w.issues)).toEqual({
      110: ["bug", "merged-into-batch"], 111: ["merged-into-batch"], 112: ["merged-into-batch"], 113: ["ready-for-agent"],
      114: ["merged-into-batch"], 115: ["admin", "merged-into-batch"],
    });
  });

  it("take the comment about what it lacks with them, as nothing is left to build, and don't hold the batch up when that fails", async () => {
    const w = setUp();
    w.openBatch();
    const lacks = "It has no Touches.\n\n<!-- batch: missing -->";
    w.issues.set(110, ["ready-for-agent"]).set(111, ["ready-for-agent"]);
    w.issueTalk.set(110, ["Something else", lacks]).set(111, [lacks]);
    w.mergeNow(w.ticket(110));
    await w.tick();
    expect(w.issueTalk.get(110)).toEqual(["Something else"]);
    w.world.deletes = false;
    w.mergeNow(w.ticket(111));
    await w.tick();
    w.world.deletes = true;
    await w.tick();
    expect(w.issueTalk.get(111)).toEqual([]);
    expect(w.issues.get(111)).toEqual(["merged-into-batch"]);
  });

  it("never bring a new comment about what an issue lacks, as a stranger may have opened it, and take an old one away when it is taken out", async () => {
    const w = setUp();
    const batch = w.openBatch();
    const lacks = "It has 2 state labels.\n\n<!-- batch: missing -->";
    w.issues.set(110, ["needs-info", "ready-for-agent"]).set(111, ["needs-info", "merged-into-batch"]).set(112, ["merged-into-batch"]);
    w.issueTalk.set(111, [lacks]);
    w.mergeNow(w.ticket(110));
    for (const issue of [111, 112]) {
      const out = w.ticket(issue);
      w.mergeNow(out);
      w.mergeNow(w.add({ head: `batch-revert/${issue}`, base: batch.head, automatic: true, body: `<!-- takes out PR ${out.number} -->` }));
    }
    await w.tick();
    expect(Object.fromEntries(w.issues)).toEqual({ 110: ["needs-info", "merged-into-batch"], 111: ["needs-info"], 112: [] });
    expect([110, 111, 112].map((issue) => w.issueTalk.get(issue) ?? [])).toEqual([[], [], []]);
  });

  it("no longer say so once the ticket is taken out, or when the issue is open again after its batch", async () => {
    const w = setUp();
    const batch = w.openBatch({ draft: false });
    w.issues.set(110, ["bug", "merged-into-batch"]).set(111, ["merged-into-batch"]).set(90, ["merged-into-batch"]);
    const out = w.ticket(110);
    w.mergeNow(out);
    w.mergeNow(w.ticket(111));
    w.mergeNow(w.add({ head: "batch-revert/2026-12-29", base: batch.head, automatic: true, body: `<!-- takes out PR ${out.number} -->` }));
    await w.tick();
    expect(Object.fromEntries(w.issues)).toEqual({ 110: ["bug"], 111: ["merged-into-batch"], 90: [] });
  });

  it("no longer say it is in the batch once the batch merged and closed the issue", async () => {
    const w = setUp();
    const batch = w.openBatch({ draft: false });
    w.closedIssues.set(110, ["bug", "merged-into-batch"]).set(111, ["bug"]);
    w.mergeNow(batch);
    await w.tick();
    expect(Object.fromEntries(w.closedIssues)).toEqual({ 110: ["bug"], 111: ["bug"] });
  });

  it("are put on the others when one issue's can't be", async () => {
    const w = setUp();
    w.openBatch();
    w.issues.set(110, ["ready-for-agent"]).set(111, ["ready-for-agent"]);
    w.world.badIssue = 110;
    w.mergeNow(w.ticket(110));
    w.mergeNow(w.ticket(111));
    await w.tick();
    expect(Object.fromEntries(w.issues)).toEqual({ 110: ["ready-for-agent"], 111: ["merged-into-batch"] });
  });

  it("don't hold the suite up when GitHub refuses them, and the next run puts them on", async () => {
    const w = setUp();
    w.openBatch({ draft: false });
    w.issues.set(110, ["ready-for-agent"]);
    w.mergeNow(w.ticket(110));
    w.world.labels = false;
    await w.tick();
    expect(w.dispatched).toEqual(["ci.yml batch/2026-12-29"]);
    w.world.labels = true;
    await w.tick();
    expect(w.issues.get(110)).toEqual(["merged-into-batch"]);
  });
});

describe("the label `blocked`", () => {
  const waitsFor = (...numbers: number[]): Partial<Issue> => ({ body: `## Blocked by\n\n${numbers.map((n) => `- #${n}`).join("\n")}\n`, blockers: numbers.length });

  it("is on a ticket while anything that blocks it is to be built, and gone in the run that merges the last one", async () => {
    const w = setUp();
    w.openBatch();
    w.issues.set(110, ["ready-for-agent"]).set(111, ["ready-for-agent"]).set(112, ["admin", "ready-for-agent"]).set(113, ["ready-for-human"]);
    w.about.set(112, waitsFor(110, 111)).set(113, waitsFor(90));
    w.mergeNow(w.ticket(110));
    await w.tick();
    expect(w.issues.get(112)).toEqual(["admin", "ready-for-agent", "blocked"]);
    // 90 is closed.
    expect(w.issues.get(113)).toEqual(["ready-for-human"]);
    w.ticket(111);
    await w.tick();
    expect(w.issues.get(112)).toEqual(["admin", "ready-for-agent"]);
  });

  it("is never put on an issue that a stranger opened, nor taken off one", async () => {
    const w = setUp();
    w.openBatch();
    w.issues.set(110, ["ready-for-agent"]).set(111, []).set(112, ["needs-triage", "blocked"]);
    w.about.set(111, { ...waitsFor(110), ours: false }).set(112, { ours: false });
    await w.tick();
    expect(w.issues.get(111)).toEqual([]);
    expect(w.issues.get(112)).toEqual(["needs-triage", "blocked"]);
  });

  it("comes back on the tickets that wait for one that is taken out of the batch", async () => {
    const w = setUp();
    const batch = w.openBatch();
    w.issues.set(110, ["ready-for-agent"]).set(111, ["ready-for-agent", "blocked"]);
    w.about.set(111, waitsFor(110));
    const out = w.ticket(110);
    await w.tick();
    expect(w.issues.get(111)).toEqual(["ready-for-agent"]);
    w.mergeNow(w.add({ head: "batch-revert/2026-12-29", base: batch.head, automatic: true, body: `<!-- takes out PR ${out.number} -->` }));
    await w.tick();
    expect(w.issues.get(111)).toEqual(["ready-for-agent", "blocked"]);
  });

  it("goes when the ticket is closed while it still waits", async () => {
    const w = setUp();
    w.openBatch();
    w.issues.set(110, ["ready-for-agent"]);
    w.closedIssues.set(111, ["ready-for-agent", "blocked"]).set(112, ["merged-into-batch", "blocked"]);
    w.about.set(111, waitsFor(110)).set(112, waitsFor(110));
    await w.tick();
    expect(Object.fromEntries(w.closedIssues)).toEqual({ 111: ["ready-for-agent"], 112: [] });
  });

  it("goes when the ticket is merged itself, and is never on a spec, which nobody builds", async () => {
    const w = setUp();
    w.openBatch();
    w.issues.set(110, ["ready-for-agent"]).set(111, ["ready-for-agent", "blocked"]).set(112, []);
    w.about.set(111, waitsFor(110)).set(112, { ...waitsFor(110), title: "Spec: the portal" });
    w.mergeNow(w.ticket(111));
    await w.tick();
    expect(Object.fromEntries(w.issues)).toEqual({ 110: ["ready-for-agent"], 111: ["merged-into-batch"], 112: [] });
  });
});

describe("a ticket's acceptance criteria", () => {
  const text = (one: string, two: string, outside = " ") => `## What to build\n\n- [${outside}] A page\n\n## Acceptance criteria\n\n- [${one}] It opens\n- [${two}] It closes\n\n## Touches\n\ntickets\n`;
  const takeOut = (w: World, batch: State, out: State) =>
    w.mergeNow(w.add({ head: "batch-revert/2026-12-29", base: batch.head, automatic: true, body: `<!-- takes out PR ${out.number} -->` }));
  function withIssue(body = text(" ", " "), more: Partial<Issue> = {}) {
    const w = setUp();
    w.issues.set(110, ["ready-for-agent"]);
    w.about.set(110, { body, ...more });
    return { w, batch: w.openBatch(), textNow: () => w.about.get(110)!.body };
  }

  it("are ticked once its PR merged, by itself or by the owner, and nothing else in it changes", async () => {
    const { w, textNow } = withIssue();
    const pull = w.ticket(110, { files: [{ path: "src/lib/auth.ts", patch: "+a" }] });
    await w.tick();
    expect(textNow()).toBe(text(" ", " "));
    w.mergeNow(pull);
    await w.tick();
    expect(textNow()).toBe(text("x", "x"));
    expect(w.said(pull)).toContain("Ticked the acceptance criteria of #110.");
  });

  it("stay open where the PR says they aren't met", async () => {
    const { w, textNow } = withIssue();
    const pull = w.ticket(110, { body: "## Criteria not met\n\n- 2: it needs a key" });
    await w.tick();
    expect(textNow()).toBe(text("x", " "));
    expect(w.said(pull)).toContain("apart from 2");
  });

  it("all stay open when what the PR says can't be read, or names one that isn't there", async () => {
    for (const body of ["## Criteria not met\n\nThe last one", "## Criteria not met\n\n- 3: later"]) {
      const { w, textNow } = withIssue();
      const pull = w.ticket(110, { body });
      await w.tick();
      expect(textNow()).toBe(text(" ", " "));
      expect(w.said(pull)).toContain("Ticked none of the acceptance criteria of #110");
    }
  });

  it("are unticked when it is taken out, but not one that was ticked before, and ticked again when it comes back", async () => {
    const { w, batch, textNow } = withIssue(text("x", " "));
    const out = w.ticket(110);
    await w.tick();
    expect(textNow()).toBe(text("x", "x"));
    takeOut(w, batch, out);
    await w.tick();
    expect(textNow()).toBe(text("x", " "));
    expect(w.said(out)).toContain("Unticked");
    w.ticket(110);
    await w.tick();
    expect(textNow()).toBe(text("x", "x"));
  });

  it("stay ticked when another PR for the ticket is still in the batch, apart from those that one leaves open", async () => {
    const { w, batch, textNow } = withIssue();
    const first = w.ticket(110);
    await w.tick();
    const second = w.ticket(110, { body: "## Criteria not met\n\n- 2: later" });
    await w.tick();
    expect(textNow()).toBe(text("x", "x"));
    takeOut(w, batch, first);
    await w.tick();
    expect(textNow()).toBe(text("x", " "));
    w.mergeNow(w.add({ head: "batch-revert/2", base: batch.head, automatic: true, body: `<!-- takes out PR ${second.number} -->` }));
    await w.tick();
    expect(textNow()).toBe(text(" ", " "));
  });

  it("stay ticked when the ticket comes back while GitHub refuses to untick them", async () => {
    const { w, batch, textNow } = withIssue();
    const out = w.ticket(110);
    await w.tick();
    takeOut(w, batch, out);
    w.world.badIssue = 110;
    await w.tick();
    w.ticket(110);
    await w.tick();
    w.world.badIssue = 0;
    await w.tick();
    await w.tick();
    expect(textNow()).toBe(text("x", "x"));
  });

  it("are left as a person puts them afterwards", async () => {
    const { w, batch, textNow } = withIssue();
    const out = w.ticket(110);
    await w.tick();
    w.about.set(110, { body: text(" ", "x", "x") });
    await w.tick();
    expect(textNow()).toBe(text(" ", "x", "x"));
    takeOut(w, batch, out);
    await w.tick();
    expect(textNow()).toBe(text(" ", " ", "x"));
    w.about.set(110, { body: text("x", " ") });
    await w.tick();
    expect(textNow()).toBe(text("x", " "));
  });

  it("are never touched on a stranger's issue", async () => {
    const { w, textNow } = withIssue(undefined, { ours: false });
    const pull = w.ticket(110);
    await w.tick();
    expect(pull.open).toBe(false);
    expect(textNow()).toBe(text(" ", " "));
    expect(w.said(pull)).not.toContain("criteria");
  });

  it("are ticked by the next run when GitHub refuses, and then still known to be ours", async () => {
    const { w, batch, textNow } = withIssue(text("x", " "));
    const out = w.ticket(110);
    w.world.badIssue = 110;
    await w.tick();
    expect(textNow()).toBe(text("x", " "));
    expect(w.said(out)).not.toContain("Ticked the");
    w.world.badIssue = 0;
    await w.tick();
    expect(textNow()).toBe(text("x", "x"));
    takeOut(w, batch, out);
    await w.tick();
    expect(textNow()).toBe(text("x", " "));
  });

  it("are ticked when a PR closes several tickets, each by its own numbers", async () => {
    const { w, textNow } = withIssue();
    w.issues.set(111, []);
    w.about.set(111, { body: text(" ", " ") });
    w.ticket(110, { body: "Closes #111\n\n## Criteria not met\n\n- #111 1: later" });
    await w.tick();
    expect(textNow()).toBe(text("x", "x"));
    expect(w.about.get(111)!.body).toBe(text(" ", "x"));
  });
});

describe("closing", () => {
  it("happens at 18:00 with a ticket in it: ready, labelled, suite started, and who misses it", async () => {
    const w = setUp({ now: "2026-12-29T17:00:00Z" });
    const batch = w.openBatch();
    w.mergeNow(w.ticket(10));
    const late = w.ticket(11, { review: "none" });
    await w.tick();
    expect(batch.draft).toBe(true);
    expect(batch.labels).toEqual([]);
    w.world.now = new Date("2026-12-29T18:05:00Z");
    await w.tick();
    expect(batch.draft).toBe(false);
    expect(batch.labels).toEqual(["batch-closed"]);
    expect(w.dispatched).toContain("ci.yml batch/2026-12-29");
    expect(w.said(batch)).toContain(late.url);
  });

  it("happens at 12 tickets", async () => {
    const w = setUp();
    const batch = w.openBatch();
    for (let i = 1; i <= 12; i++) w.ticket(i);
    await w.tick();
    expect(batch.draft).toBe(false);
  });

  it("labels a closed batch that has no label yet, and only once", async () => {
    // Closed by hand, or by a run that GitHub stopped halfway.
    const w = setUp();
    const batch = w.openBatch({ draft: false });
    await w.tick();
    await w.tick();
    expect(batch.labels).toEqual(["batch-closed"]);
  });

  it("starts the suite when GitHub refuses the label, which the next run puts on", async () => {
    const w = setUp();
    const batch = w.openBatch({ draft: false });
    w.world.labels = false;
    await w.tick();
    expect(w.dispatched).toEqual(["ci.yml batch/2026-12-29"]);
    expect(batch.labels).toEqual([]);
    w.world.labels = true;
    await w.tick();
    expect(batch.labels).toEqual(["batch-closed"]);
  });

  it("keeps later low-risk tickets out, and starts the suite once", async () => {
    const w = setUp();
    const batch = w.openBatch({ draft: false });
    const late = w.ticket(11);
    await w.tick();
    expect(late.open).toBe(true);
    expect(w.dispatched).toEqual(["ci.yml batch/2026-12-29"]);
    w.suite(batch.sha, "running");
    await w.tick();
    expect(w.dispatched).toHaveLength(1);
  });

  it("calls the owner once when the suite passes, and never merges the batch", async () => {
    const w = setUp();
    const batch = w.openBatch({ draft: false });
    w.suite(batch.sha, "passed");
    await w.tick();
    await w.tick();
    expect(batch.open).toBe(true);
    expect(w.said(batch).match(/@owner/g)).toHaveLength(1);
    expect(w.said(batch)).toContain("gh pr merge 1 --repo o/r --merge");
    expect(w.said(batch)).toContain("No ticket names anything to look at");
    expect(w.said(batch)).not.toMatch(/\btick\b/i);
  });

  it("says then what to look at, and the decisions", async () => {
    const w = setUp();
    const files = ["docs/decisions.md", "docs/decisions/10.md", "docs/decisions/9.md", "docs/DESIGN.md"].map((path) => ({ path }));
    const batch = w.openBatch({ draft: false, files });
    w.world.decisions = {
      "docs/decisions.md": "| 7 | 29 Dec 2026 | #8 | Sorted by name | By date | D |",
      "docs/decisions/10.md": "| 10.1 | 29 Dec 2026 | #10 | Red | Blue | D |",
      "docs/decisions/9.md": "| 9.1 | 29 Dec 2026 | #9 | Big | Small | D |",
      "docs/DESIGN.md": "| 3 | not | a | decision | at | all |",
    };
    w.mergeNow(w.ticket(10, { body: "## Look at\n\nOpen the inbox: the badge is easy to see" }));
    w.suite(batch.sha, "passed");
    await w.tick();
    for (const text of [w.said(batch), batch.body]) {
      expect(text).toContain("- Open the inbox: the badge is easy to see ([PR 2](");
      expect(text).toContain("- **7** (#8): Sorted by name. Instead of: By date.\n- **9.1** (#9): Big. Instead of: Small.\n- **10.1** (#10): Red. Instead of: Blue.\n");
    }
  });
});

/** A closed batch of two tickets whose suite failed twice on ticket 10's test. */
function red(w: World) {
  const batch = w.openBatch({ draft: false });
  const [first, second] = [w.ticket(10), w.ticket(20)];
  w.mergeNow(first);
  w.mergeNow(second);
  const logs = ["  1 failed\n    [chromium] › e2e/tickets.spec.ts:5:1 › a test @TC-10-01 "];
  w.suite(batch.sha, "failed", { logs });
  return { batch, first, second, logs };
}

describe("a red batch", () => {
  it("runs the failed jobs once more first", async () => {
    const w = setUp();
    const { batch } = red(w);
    await w.tick();
    expect(w.suites.get(batch.sha)).toMatchObject({ attempt: 2, result: "running" });
    expect(w.dispatched).toEqual([]);
  });

  /** Up to the moment Claude has been asked. */
  async function askForFix(w: World) {
    const all = red(w);
    w.suites.get(all.batch.sha)!.attempt = 2;
    w.running.add("batch-fix.yml");
    await w.tick();
    return all;
  }

  it("asks Claude for one fix, and waits for it", async () => {
    const w = setUp();
    const { batch } = await askForFix(w);
    await w.tick();
    expect(w.dispatched).toEqual([`batch-fix.yml main batch/2026-12-29 ${w.suites.get(batch.sha)!.id}`]);
  });

  it("merges a low-risk fix that passes its suite and review, then tests the batch again", async () => {
    const w = setUp();
    const { batch } = await askForFix(w);
    await w.openFix("batch/2026-12-29");
    const fix = w.pulls.at(-1)!;
    expect(w.dispatched.slice(1)).toEqual(["ci.yml batch-fix/2026-12-29", `claude-code-review.yml main ${fix.number}`]);
    w.suite(fix.sha, "passed");
    fix.review = "passed";
    await w.tick();
    expect(fix.mergedAt).not.toBeNull();
    expect(w.dispatched.at(-1)).toBe("ci.yml batch/2026-12-29");
    expect(w.gitCalls.filter((call) => call.startsWith("revert"))).toEqual([]);
    expect(batch.body).not.toContain("Fix the full suite");
  });

  it("leaves a high-risk fix to the owner, and calls them", async () => {
    const w = setUp();
    const { batch } = await askForFix(w);
    await w.openFix("batch/2026-12-29");
    const fix = w.pulls.at(-1)!;
    Object.assign(fix, { review: "passed", files: [{ path: "src/features/auth/sign-in.ts", patch: "+a" }] });
    w.suite(fix.sha, "passed");
    await w.tick();
    expect(fix.open).toBe(true);
    expect(w.said(batch)).toContain("waits for you");
  });

  it("takes the ticket out when the fix fails, and brings it back in the next batch", async () => {
    const w = setUp();
    const { batch, first } = await askForFix(w);
    await w.openFix("batch/2026-12-29");
    const fix = w.pulls.at(-1)!;
    w.suite(fix.sha, "failed", { attempt: 2 });
    await w.tick();
    expect(fix).toMatchObject({ open: false, mergedAt: null });
    const revert = w.pulls.at(-1)!;
    expect(w.gitCalls).toContain(`revert merge-${first.number} on batch/2026-12-29 as batch-revert/2026-12-29`);
    expect(w.said(batch)).toContain("takes out");

    w.suite(revert.sha, "passed");
    await w.tick();
    expect(revert.mergedAt).not.toBeNull();
    expect(batch.body).not.toContain("closes #10");
    expect(batch.body).toContain("closes #20");
    expect(w.dispatched.at(-1)).toBe("ci.yml batch/2026-12-29");

    w.mergeNow(batch);
    await w.tick();
    const again = w.pulls.at(-1)!;
    expect(again).toMatchObject({ title: "Ticket (#10)", base: "batch/2026-12-29-2", head: `again/${first.number}-2026-12-29-2` });
    w.suite(again.sha, "passed");
    again.review = "passed";
    await w.tick();
    expect(again.open).toBe(true);
    expect(again.labels).toEqual(["risk: high"]);
  });

  /** The fix ended with no PR. */
  async function withoutFix(change: (w: World, all: ReturnType<typeof red>) => void) {
    const w = setUp();
    const all = await askForFix(w);
    w.running.clear();
    change(w, all);
    await w.tick();
    await w.tick();
    return { w, ...all };
  }

  it.each<[string, (w: World, all: ReturnType<typeof red>) => void]>([
    ["the ticket can't be told", (_, { logs }) => void (logs[0] = "npm error network timeout")],
    ["one of two failed jobs says nothing", (_, { logs }) => void logs.push("The runner lost its connection")],
    ["the ticket can't be undone by itself", (w) => void (w.world.gitWorks = false)],
  ])("stops and calls the owner once when %s", async (_, change) => {
    const { w, batch } = await withoutFix(change);
    expect(w.said(batch).match(/@owner/g)).toHaveLength(1);
    expect(w.pulls.some((pull) => pull.head.startsWith("batch-revert/"))).toBe(false);
  });

  it("stops when the suite fails without the ticket too", async () => {
    const { w, batch } = await withoutFix(() => {});
    const revert = w.pulls.at(-1)!;
    w.suite(revert.sha, "failed", { attempt: 2 });
    await w.tick();
    expect(revert.open).toBe(true);
    expect(w.said(batch)).toContain("still fails without the ticket");
  });

  it("records on the PR that takes a ticket out that it wasn't reviewed, so that GitHub lets it merge", async () => {
    const { w, first } = await withoutFix(() => {});
    const revert = w.pulls.at(-1)!;
    expect([...w.verdicts]).toEqual([[revert.sha, { passed: true, says: `Not reviewed: it only takes out PR ${first.number}` }]]);
    expect(w.dispatched.filter((run) => run.startsWith("claude-code-review.yml"))).toEqual([]);
  });

  it("has that PR reviewed, once, when GitHub didn't take the verdict, and merges it only then", async () => {
    const { w } = await withoutFix((w) => void (w.world.verdicts = false));
    const revert = w.pulls.at(-1)!;
    w.suite(revert.sha, "passed");
    await w.tick();
    expect(revert).toMatchObject({ head: "batch-revert/2026-12-29", open: true });
    expect(w.dispatched.filter((run) => run.startsWith("claude-code-review.yml"))).toEqual([`claude-code-review.yml main ${revert.number}`]);
    revert.review = "passed";
    await w.tick();
    expect(revert.open).toBe(false);
  });

  it("calls the owner when that review finds a problem", async () => {
    const { w, batch } = await withoutFix((w) => void (w.world.verdicts = false));
    const revert = w.pulls.at(-1)!;
    w.suite(revert.sha, "passed");
    revert.review = "failed";
    await w.tick();
    expect(revert.open).toBe(true);
    expect(w.said(batch)).toContain("The review found a problem");
  });

  it("doesn't start the review of a PR it has just opened a second time", async () => {
    const w = setUp();
    await askForFix(w);
    await w.openFix("batch/2026-12-29");
    const review = `claude-code-review.yml main ${w.pulls.at(-1)!.number}`;
    await w.tick();
    expect(w.dispatched.filter((run) => run === review)).toHaveLength(1);
    w.world.now = new Date("2026-12-29T10:30:00Z");
    await w.tick();
    expect(w.dispatched.filter((run) => run === review)).toHaveLength(2);
  });

  it("has a commit added to that PR reviewed", async () => {
    const { w } = await withoutFix(() => {});
    const revert = w.pulls.at(-1)!;
    revert.sha = "someone's";
    w.world.now = new Date("2026-12-29T10:30:00Z");
    await w.tick();
    expect(w.verdicts.has(revert.sha)).toBe(false);
    expect(w.dispatched).toContain(`claude-code-review.yml main ${revert.number}`);
  });

  it("has a person's PR that looks like one reviewed", async () => {
    const w = setUp();
    const { first } = red(w);
    const pull = w.ticket(30, { title: `Take out PR ${first.number}: the full suite fails`, head: "batch-revert/2026-12-29", body: `<!-- takes out PR ${first.number} -->`, review: "none" });
    await w.tick();
    expect(pull.open).toBe(true);
    expect(w.verdicts.size).toBe(0);
    expect(w.dispatched).toEqual([`claude-code-review.yml main ${pull.number}`]);
  });

  it("merges neither a fix nor a revert in a dry run", async () => {
    const w = setUp({ autoMerge: false });
    await askForFix(w);
    w.running.clear();
    await w.tick();
    const revert = w.pulls.at(-1)!;
    w.suite(revert.sha, "passed");
    await w.tick();
    expect(revert.open).toBe(true);
  });
});

describe("after a batch merged", () => {
  it("opens the next one, moves what missed it, and says nothing about cases", async () => {
    const w = setUp();
    const batch = w.openBatch({ draft: false, body: "- [x] **[TC-10-01](x) A**\n- [ ] **[TC-10-02](x) B**" });
    const late = w.ticket(11, { review: "none" });
    w.mergeNow(batch);
    expect(late.base).toBe("main");
    await w.tick();
    await w.tick();
    const open = w.pulls.filter((pull) => pull.open && pull.head.startsWith("batch/"));
    expect(open).toMatchObject([{ title: "Batch 2026-12-29 #2", draft: true, base: "main", assignee: "owner" }]);
    expect(late.base).toBe("batch/2026-12-29-2");
    expect(w.said(batch)).not.toMatch(/checked|TC-10-02/);
  });

  it("still moves what missed it when the owner can't be assigned", async () => {
    const w = setUp();
    const batch = w.openBatch({ draft: false });
    const late = w.ticket(11, { review: "none" });
    w.mergeNow(batch);
    w.world.assigns = false;
    await w.tick();
    expect(late.base).toBe("batch/2026-12-29-2");
  });

  it("opens none when the owner closed the last one without merging", async () => {
    const w = setUp();
    w.openBatch({ open: false });
    await w.tick();
    expect(w.pulls).toHaveLength(1);
    expect(w.dispatched).toEqual([]);
  });

  const ASKED = "repeated-mistakes.yml main batch/2026-12-29";
  const asked = (w: World) => w.dispatched.filter((run) => run.startsWith("repeated-mistakes.yml"));

  it("asks once what went wrong more than once", async () => {
    const w = setUp();
    const batch = w.openBatch({ draft: false });
    w.mergeNow(batch);
    for (let i = 0; i < 3; i++) await w.tick();
    expect(asked(w)).toEqual([ASKED]);
    expect(w.said(batch)).toContain("more than once");
    expect(batch.talk).toHaveLength(1);
  });

  it("opens the next batch and carries on with it when GitHub doesn't start that question, and asks it later", async () => {
    const w = setUp();
    const batch = w.openBatch({ draft: false });
    w.mergeNow(batch);
    const { dispatch } = w.github;
    w.github.dispatch = async () => {
      throw new Error("GitHub answered 502");
    };
    await w.tick();
    const next = w.pulls.find((pull) => pull.head === "batch/2026-12-29-2")!;
    expect(next).toMatchObject({ open: true, draft: true });
    expect(batch.talk).toEqual([]);
    const ticket = w.ticket(20, { base: next.head, files: [{ path: "src/lib/auth.ts", patch: "+a" }] });
    await w.tick();
    expect(ticket.labels).toEqual(["risk: high"]);
    w.github.dispatch = dispatch;
    await w.tick();
    await w.tick();
    expect(asked(w)).toEqual([ASKED]);
  });

  it("doesn't ask again when GitHub started it but said that it didn't", async () => {
    const w = setUp();
    const batch = w.openBatch({ draft: false });
    w.mergeNow(batch);
    w.running.add("repeated-mistakes.yml batch/2026-12-29");
    await w.tick();
    w.running.clear();
    await w.tick();
    expect(asked(w)).toEqual([]);
    expect(batch.talk).toHaveLength(1);
  });
});

describe("what went wrong more than once", () => {
  function mergedBatch() {
    const w = setUp();
    const batch = w.openBatch({ draft: false });
    const [first, second] = [w.ticket(10), w.ticket(20)];
    for (const pull of [first, second, batch]) w.mergeNow(pull);
    const answer = { mistakes: [{ mistake: "A message stays\nafter its field is changed", prs: [first.number, second.number], check: "A type that asks for the answer" }] };
    return { w, batch, first, second, answer };
  }

  it("is filed as one issue for the batch, however often it is asked", async () => {
    const { w, first, second, answer } = mergedBatch();
    await w.fileRepeated("batch/2026-12-29", answer);
    await w.fileRepeated("batch/2026-12-29", answer);
    expect(w.filed).toHaveLength(1);
    expect(w.filed[0]).toMatchObject({ title: "What went wrong more than once in batch 2026-12-29", type: "Task", labels: ["admin", "ready-for-human"] });
    for (const text of ["A message stays after its field is changed", first.url, second.url, "A type that asks for the answer"]) expect(w.filed[0].body).toContain(text);
  });

  it("is filed for a second batch of the same day too", async () => {
    const { w, answer } = mergedBatch();
    w.filed.push({ title: "", body: "<!-- batch: repeated batch/2026-12-29-2 -->", type: "Task", labels: ["admin"] });
    await w.fileRepeated("batch/2026-12-29", answer);
    expect(w.filed).toHaveLength(2);
  });

  it("files nothing when nothing was repeated", async () => {
    const { w, first } = mergedBatch();
    await w.fileRepeated("batch/2026-12-29", { mistakes: [] });
    await w.fileRepeated("batch/2026-12-29", { mistakes: [{ mistake: "Once", prs: [first.number], check: "A test" }] });
    expect(w.filed).toEqual([]);
  });

  it("files nothing without a clear answer, and the run fails", async () => {
    const { w } = mergedBatch();
    await expect(w.fileRepeated("batch/2026-12-29", "")).rejects.toThrow("no clear answer");
    expect(w.filed).toEqual([]);
  });

  it("files nothing for a batch that hasn't merged", async () => {
    const { w, answer } = mergedBatch();
    await expect(w.fileRepeated("batch/2026-12-30", answer)).rejects.toThrow("hasn't merged");
    expect(w.filed).toEqual([]);
  });
});

describe("what Slack is told", () => {
  const HIGH = { files: [{ path: "src/lib/auth.ts", patch: "+a" }] };
  /** Slack is on, a batch is open, and a run has written down what there was. */
  async function on(options: { autoMerge?: boolean } = {}) {
    const w = setUp({ slack: true, ...options });
    const batch = w.openBatch();
    await w.tick();
    expect(w.slack).toEqual([]);
    return { w, batch };
  }
  /** What the next two runs send: the second has nothing to add. */
  async function told(w: World): Promise<string[]> {
    w.slack.length = 0;
    await w.tick();
    const first = [...w.slack];
    await w.tick();
    expect(w.slack).toEqual(first);
    return first;
  }
  const first = (messages: string[]) => messages.map((message) => message.replace(/<[^|>]+\|([^>]*)>/g, "$1").split("\n")[0]);
  const DOWN = { problem: "it didn't answer (TimeoutError)", answered: false };
  const later = (w: World, minutes: number) => void (w.world.now = new Date(w.world.now.getTime() + minutes * 60_000));

  it("1 and 4: a low-risk PR opened, and merged, each with the next ticket", async () => {
    const { w, batch } = await on();
    w.issues.set(110, ["ready-for-agent"]).set(111, ["ready-for-agent"]);
    const pull = w.ticket(110, { review: "failed" });
    const [opened, ...more] = await told(w);
    expect(more).toEqual([]);
    expect(first([opened])).toEqual([`⚪ PR ${pull.number} is open: Ticket (low risk)`]);
    expect(opened).toContain("Next: `/implement #111`");
    pull.review = "passed";
    const [merged] = await told(w);
    expect(first([merged])).toEqual([`⚪ PR ${pull.number} merged. The batch has 1 of 12 tickets.`]);
    expect(batch.draft).toBe(true);
  });

  it("2 and 3: a high-risk PR opened, and is ready once CI and the review passed, and again after a new commit", async () => {
    const { w } = await on();
    const pull = w.ticket(10, { ...HIGH, review: "failed" });
    expect(first(await told(w))).toEqual([`⚪ PR ${pull.number} is open: Ticket (high risk)`]);
    pull.review = "passed";
    pull.conflicts = null;
    expect(await told(w)).toEqual([]);
    pull.conflicts = false;
    expect(first(await told(w))).toEqual([`🔴 PR ${pull.number} is ready for you: Ticket`]);
    w.suite(pull.sha, "running");
    expect(await told(w)).toEqual([]);
    w.suite(pull.sha, "passed");
    expect(await told(w)).toEqual([]);
    pull.sha = "newer";
    w.suite("newer", "passed");
    expect(first(await told(w))).toEqual([`🔴 PR ${pull.number} is ready for you: Ticket`]);
  });

  it("nothing of a draft until it is ready for review", async () => {
    const { w } = await on();
    const pull = w.ticket(10, { ...HIGH, draft: true });
    expect(await told(w)).toEqual([]);
    pull.draft = false;
    expect(await told(w)).toHaveLength(2);
  });

  it("5 and 6: CI failed, once until it passed again, and that it still fails an hour later", async () => {
    const { w } = await on();
    const pull = w.ticket(10, { review: "failed" });
    await w.tick();
    w.suite(pull.sha, "failed");
    expect(first(await told(w))).toEqual([`⚪ CI failed on PR ${pull.number}: Ticket`]);
    w.suite(pull.sha, "running");
    later(w, 61);
    expect(await told(w)).toEqual([]);
    w.suite(pull.sha, "failed");
    expect(first(await told(w))).toEqual([`🔴 PR ${pull.number} has been failing for an hour.`]);
    w.suite(pull.sha, "passed");
    expect(await told(w)).toEqual([]);
    w.suite(pull.sha, "failed");
    expect(first(await told(w))).toEqual([`⚪ CI failed on PR ${pull.number}: Ticket`]);
  });

  it("7: a conflict, and the next one, but not again while GitHub works it out", async () => {
    const { w } = await on();
    const pull = w.ticket(10, { review: "failed" });
    await w.tick();
    const conflict = [`🔴 PR ${pull.number} has a conflict, so it can't merge.`];
    pull.conflicts = true;
    expect(first(await told(w))).toEqual(conflict);
    pull.conflicts = null;
    expect(await told(w)).toEqual([]);
    pull.conflicts = true;
    expect(await told(w)).toEqual([]);
    pull.conflicts = false;
    await told(w);
    pull.conflicts = true;
    expect(first(await told(w))).toEqual(conflict);
  });

  it("8 and 9: a batch closed, also by hand, and is ready to merge", async () => {
    const { w, batch } = await on();
    w.mergeNow(w.ticket(10));
    await w.tick();
    batch.draft = false;
    expect(first(await told(w))).toEqual(["⚪ Batch 2026-12-29 has closed with 1 ticket."]);
    w.suite(batch.sha, "passed");
    expect(first(await told(w))).toEqual(["🔴 Batch 2026-12-29 is ready to merge."]);
  });

  /** A closed batch whose suite failed twice, once Claude has been asked for a fix. */
  async function failedTwice(w: World, batch: State) {
    const ticket = w.ticket(10);
    w.mergeNow(ticket);
    batch.draft = false;
    await w.tick();
    w.suite(batch.sha, "failed", { attempt: 2, logs: ["  1 failed\n    [chromium] › e2e/tickets.spec.ts:5:1 › a test @TC-10-01 "] });
    w.running.add("batch-fix.yml");
    expect(first(await told(w))).toEqual(["⚪ Batch 2026-12-29 failed its tests twice."]);
    return ticket;
  }

  it("10 and 11: the suite failed twice, and Claude's fix waits for the owner", async () => {
    const { w, batch } = await on();
    await failedTwice(w, batch);
    await w.openFix("batch/2026-12-29");
    const fix = w.pulls.at(-1)!;
    Object.assign(fix, { review: "passed", ...HIGH });
    w.suite(fix.sha, "passed");
    expect(first(await told(w))).toEqual(["🔴 Claude's fix for Batch 2026-12-29 works, but it's high risk."]);
  });

  it("12 and 13: a ticket is taken out, and the batch is stuck when that doesn't help", async () => {
    const { w, batch } = await on();
    const ticket = await failedTwice(w, batch);
    w.running.clear();
    expect(first(await told(w))).toEqual([`⚪ PR ${ticket.number} is being taken out of Batch 2026-12-29, because the tests fail with it.`]);
    w.suite(w.pulls.at(-1)!.sha, "failed", { attempt: 2 });
    expect(first(await told(w))).toEqual(["🔴 Batch 2026-12-29 is stuck. Claude couldn't fix it."]);
  });

  it("12: also when Slack was down as the ticket was taken out, until the batch merges", async () => {
    const { w, batch } = await on();
    const ticket = await failedTwice(w, batch);
    w.running.clear();
    w.world.slack = DOWN;
    await w.tick();
    w.suite(w.pulls.at(-1)!.sha, "passed");
    await w.tick();
    w.world.slack = null;
    expect(first(await told(w))).toContain(`⚪ PR ${ticket.number} is being taken out of Batch 2026-12-29, because the tests fail with it.`);
  });

  it("13: a batch is stuck when the ticket behind it can't be told", async () => {
    const { w, batch } = await on();
    await failedTwice(w, batch);
    w.running.clear();
    w.suites.get(batch.sha)!.logs = ["npm error network timeout"];
    expect(first(await told(w))).toEqual(["🔴 Batch 2026-12-29 is stuck. Claude couldn't fix it."]);
  });

  it("14: a batch merged, with what to look at and the next ticket, and nothing again of what it held", async () => {
    const { w, batch } = await on();
    w.issues.set(120, ["ready-for-agent"]);
    w.mergeNow(w.ticket(10, { body: "## Look at\n\n- The new screen" }));
    batch.draft = false;
    await w.tick();
    w.mergeNow(batch);
    const [message, ...more] = await told(w);
    expect(more).toEqual([]);
    expect(first([message])).toEqual(["🔴 Batch 2026-12-29 has merged and is going live. The next batch is open."]);
    expect(message).toContain("- The new screen (<");
    expect(message).toContain("3. Start the next ticket, in another new session: `/implement #120`");
  });

  it("15 and 16: the live site failed its smoke test, and again for each later failure", async () => {
    const { w } = await on();
    w.issues.set(570, ["production-smoke"]);
    w.about.set(570, { body: "The smoke test failed.\n\n- ❌ https://chatnow.help/sign-in: answered 500" });
    expect(first(await told(w))).toEqual(["🔴 The live site may be broken: the sign-in page didn't load."]);
    w.issueTalk.set(570, ["CI failed on `main` for abc1234, so Vercel keeps the version before it live."]);
    expect(first(await told(w))).toEqual(["🔴 The new version didn't go live, because CI failed on main. The live site hasn't changed."]);
  });

  it("17: a release is finished, once its last spec is done", async () => {
    const { w } = await on();
    const spec = (number: number, title: string, ours = true): Issue => ({
      number, title, body: "", url: `https://github.test/issues/${number}`, type: "Feature", labels: [], parent: null, blockers: 0, openBlockers: 0, children: 5, assigned: false, ours,
    });
    w.done.push(spec(458, "Spec: Release 3c, customer logins (spec 1 of 3)"), spec(900, "Spec: Release 4, by a stranger", false));
    w.issues.set(500, []);
    w.about.set(500, { title: "Spec: Release 3c, the customer portal (spec 2 of 3)", children: 3 });
    expect(await told(w)).toEqual([]);
    w.issues.delete(500);
    w.done.push(spec(500, "Spec: Release 3c, the customer portal (spec 2 of 3)"));
    expect(first(await told(w))).toEqual([expect.stringContaining("🔴 Release 3c is built.")]);
  });

  it("18: something for the owner to decide, and again when the issue comes back to them", async () => {
    const { w } = await on();
    w.issues.set(542, ["ready-for-human"]);
    expect(first(await told(w))).toEqual(["🔴 There's something for you to decide: Issue 542"]);
    w.issues.set(542, ["ready-for-agent"]);
    expect(await told(w)).toEqual([]);
    w.issues.set(542, ["ready-for-human"]);
    expect(await told(w)).toHaveLength(1);
  });

  it("19: a spec that has had no tickets for an hour, but not a stranger's", async () => {
    const { w } = await on();
    w.issues.set(580, []).set(581, []).set(582, []);
    w.about.set(580, { title: "Spec: Release 4, a team" }).set(581, { title: "Spec: Release 5", children: 4 }).set(582, { title: "Spec: Release 6", ours: false });
    expect(await told(w)).toEqual([]);
    later(w, 60);
    expect(first(await told(w))).toEqual(["🔴 The spec for Release 4 is filed, but it has no tickets yet."]);
  });

  /** A run of one of our other workflows that ends now. */
  const ended = (w: World, file: string, failed: boolean) => {
    const runs = w.ended.get(file) ?? [];
    const id = runs.length + 1;
    w.ended.set(file, [{ id, failed, url: `https://github.test/${file}/${id}`, at: w.world.now }, ...runs]);
  };

  it("20: a workflow of our own failed, once until it works again", async () => {
    const { w } = await on();
    ended(w, "ticket-in-progress.yml", true);
    const [message, ...more] = await told(w);
    expect(more).toEqual([]);
    expect(first([message])).toEqual(['🔴 "Ticket in progress" failed on GitHub.']);
    expect(message).toContain("https://github.test/ticket-in-progress.yml/1");
    later(w, 23 * 60);
    ended(w, "ticket-in-progress.yml", true);
    expect(await told(w)).toEqual([]);
    later(w, 2 * 60);
    ended(w, "ticket-in-progress.yml", true);
    expect(await told(w)).toEqual([]);
    ended(w, "ticket-in-progress.yml", false);
    expect(await told(w)).toEqual([]);
    ended(w, "ticket-in-progress.yml", true);
    expect(await told(w)).toHaveLength(1);
  });

  it("20: also when it worked for another ticket before the batch automation looked", async () => {
    const { w } = await on();
    for (const failed of [true, false, true, true, false]) ended(w, "ticket-in-progress.yml", failed);
    // Each run of this one does everything, so nothing is left undone.
    for (const failed of [true, false]) ended(w, "sync-test-sheet.yml", failed);
    const messages = await told(w);
    expect(messages.map((message) => message.match(/yml\/(\d)\|/)?.[1]).toSorted()).toEqual(["1", "3"]);
  });

  it("20: of the batch automation itself only when it still fails an hour later, as the next run often mends it", async () => {
    const { w } = await on();
    ended(w, "batch.yml", true);
    expect(await told(w)).toEqual([]);
    ended(w, "batch.yml", false);
    later(w, 61);
    expect(await told(w)).toEqual([]);
    ended(w, "batch.yml", true);
    later(w, 59);
    ended(w, "batch.yml", true);
    expect(await told(w)).toEqual([]);
    later(w, 1);
    expect(first(await told(w))).toEqual(['🔴 "Batch" failed on GitHub.']);
  });

  it("20: nothing of a workflow that failed over a day ago, and the rest when the runs can't be read", async () => {
    const { w } = await on();
    ended(w, "sync-test-sheet.yml", true);
    later(w, 25 * 60);
    expect(await told(w)).toEqual([]);
    w.world.runs = false;
    w.issues.set(542, ["ready-for-human"]);
    expect(first(await told(w))).toEqual(["🔴 There's something for you to decide: Issue 542"]);
  });

  it("any other call to the owner, by its first sentence", async () => {
    const { w, batch } = await on();
    const ticket = await failedTwice(w, batch);
    w.running.clear();
    await w.tick();
    w.suite(w.pulls.at(-1)!.sha, "passed");
    await w.tick();
    w.mergeNow(batch);
    w.world.gitWorks = false;
    const message = `🔴 PR ${ticket.number} (Ticket (#10)) was taken out of the last batch, and no longer applies by itself.`;
    // The run that finds it can't tell Slack.
    w.world.slack = DOWN;
    await w.tick();
    w.world.slack = null;
    expect(first(await told(w))).toContain(message);
  });

  it("never that something merges by itself when that is off, but that it can be merged", async () => {
    const { w, batch } = await on({ autoMerge: false });
    const pull = w.ticket(20);
    const messages = await told(w);
    expect(first(messages)).toEqual([`⚪ PR ${pull.number} is open: Ticket (low risk)`, `🔴 PR ${pull.number} is ready for you: Ticket`]);
    expect(messages.join()).not.toContain("by itself");
    w.mergeNow(pull);
    await w.tick();
    await failedTwice(w, batch);
    w.running.clear();
    expect(first(await told(w))[0]).toMatch(/^🔴 Claude's fix didn't work, so PR \d+ takes out/);
  });

  it("nothing of what was there when it was switched on", async () => {
    const w = setUp({ slack: true });
    const batch = w.openBatch();
    const pulls = [w.ticket(10, HIGH), w.ticket(11, { review: "failed", conflicts: true }), w.ticket(12, { review: "failed" })];
    w.suite(pulls[2].sha, "failed");
    w.issues.set(542, ["ready-for-human"]).set(580, []);
    w.about.set(580, { title: "Spec: Release 4" });
    expect(await told(w)).toEqual([]);
    later(w, 120);
    expect(await told(w)).toEqual([]);
    expect(batch.talk).toHaveLength(1);
  });

  it("nothing of old PRs when it was switched on while no batch was open", async () => {
    const w = setUp({ slack: true });
    w.openBatch({ open: false });
    w.ticket(10, { ...HIGH, base: "batch/2026-12-30" });
    await w.tick();
    w.openBatch({ head: "batch/2026-12-30" });
    expect(await told(w)).toEqual([]);
  });

  it("the next time what Slack didn't take, and the batch carries on meanwhile", async () => {
    const { w, batch } = await on();
    w.world.slack = DOWN;
    const pull = w.ticket(10);
    await w.tick();
    expect(pull.mergedAt).not.toBeNull();
    expect(batch.body).toContain("closes #10");
    w.world.slack = null;
    expect(first(await told(w))).toEqual([`⚪ PR ${pull.number} merged. The batch has 1 of 12 tickets.`]);
  });

  it("what could be read, when one PR or the issues can't be", async () => {
    const { w } = await on();
    w.ticket(10, { broken: true });
    const second = w.ticket(11, HIGH);
    w.world.issues = false;
    w.slack.length = 0;
    await expect(w.tick()).rejects.toThrow("couldn't be looked at");
    expect(first(w.slack)).toEqual([`⚪ PR ${second.number} is open: Ticket (high risk)`, `🔴 PR ${second.number} is ready for you: Ticket`]);
    expect(w.slack[0]).not.toContain("Next:");
  });

  it("nothing when it isn't set up, and nothing else changes", async () => {
    const w = setUp();
    const batch = w.openBatch();
    w.ticket(10, HIGH);
    await w.tick();
    expect(w.slack).toEqual([]);
    expect(batch.talk).toEqual([]);
  });
});
