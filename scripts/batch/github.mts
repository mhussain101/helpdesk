// What the batch automation asks of GitHub, over its API with the workflow's own token. Tests use the stand-in in
// tick.test.mts. Nothing done with this token starts another workflow, except dispatch(): so whoever makes or changes a
// branch here also dispatches its CI and review. A preview branch needs neither: it only ever holds a commit of a PR's own branch.
import { type Finding, PREVIEW, type Result } from "./rules.mts";
import type { ChangedFile } from "./risk.mts";

export type Pull = {
  number: number;
  title: string;
  body: string;
  url: string;
  draft: boolean;
  open: boolean;
  createdAt: Date;
  mergedAt: Date | null;
  mergeCommit: string | null;
  head: string;
  sha: string;
  base: string;
  labels: string[];
  /** Opened by this automation, not a person. */
  automatic: boolean;
};
export type Run = { id: number; result: Result; attempt: number };
/** `at`: when it ended. */
export type EndedRun = { id: number; failed: boolean; url: string; at: Date };
/** `parent` and `blockers` are GitHub's own links. `blockers` counts the closed ones too. */
export type Issue = {
  number: number; title: string; body: string; url: string; labels: string[]; parent: number | null; blockers: number;
  /** GitHub's own: Feature, Bug or Task. */
  type: string | null;
  /** How many of `blockers` are still open. */
  openBlockers: number;
  /** How many sub-issues it has, the closed ones too. */
  children: number;
  assigned: boolean;
  /** Written by the owner, by someone with access, or by one of our own bots: anyone can open an issue. */
  ours: boolean;
};
export type Comment = { id: number; body: string };

export interface GitHub {
  /** Open PRs from this repository's own branches. Those from forks are never touched. */
  openPulls(): Promise<Pull[]>;
  /** Merged and closed PRs into `base`. */
  closedPulls(base: string): Promise<Pull[]>;
  /** Batch PRs into main, newest first. */
  batches(): Promise<Pull[]>;
  /** With `otherThan`, waits a little for its newest commit to be another one. */
  pull(number: number, options?: { otherThan?: string }): Promise<Pull & { /** Null while GitHub hasn't worked it out. */ conflicts: boolean | null }>;
  files(number: number): Promise<ChangedFile[]>;
  /** Whether a person, not this automation, ever put this label on the PR. */
  labelledByPerson(number: number, label: string): Promise<boolean>;
  /** On a PR or an issue. */
  setLabels(number: number, add: string[], remove: string[]): Promise<void>;
  /** Every open issue, or those with this label, PRs left out. */
  openIssues(label?: string): Promise<Issue[]>;
  issue(number: number): Promise<Issue>;
  /** Replaces an issue's text. */
  editIssue(number: number, body: string): Promise<void>;
  /** What GitHub links as blocking this issue, the closed ones too. */
  blockersOf(number: number): Promise<{ number: number; open: boolean; labels: string[] }[]>;
  /** The issues closed as done since then, PRs left out. */
  doneSince(date: Date): Promise<Issue[]>;
  /** The closed issues that still have this label, PRs left out. */
  closedIssues(label: string): Promise<Issue[]>;
  /** The descriptions of the issues this automation filed with this label, closed ones too. */
  filedWith(label: string): Promise<string[]>;
  /** Files an issue, and gives its number. */
  createIssue(issue: { title: string; body: string; type: "Feature" | "Bug" | "Task"; labels: string[] }): Promise<number>;
  assign(number: number, login: string): Promise<void>;
  /** The "checks" check on this commit. */
  checks(sha: string): Promise<Result>;
  /** The check of "Decisions logged" on this commit (.github/workflows/pr-changed.yml). */
  decisionsCheck(sha: string): Promise<Result>;
  /** The check of the ticket and "Test cases" in the description, on this commit (the same workflow). */
  ticketCheck(sha: string): Promise<Result>;
  /** The "review verdict" status on this commit. */
  verdict(sha: string): Promise<Result>;
  setVerdict(sha: string, passed: boolean, description: string, url: string): Promise<void>;
  /** Posts the review's findings, each on its line where GitHub allows it. */
  postFindings(number: number, sha: string, findings: Finding[]): Promise<void>;
  /** Unresolved comments by people, or changes they asked for. */
  openComments(number: number): Promise<boolean>;
  comments(number: number): Promise<Comment[]>;
  /** Comments, and gives the comment's id. */
  comment(number: number, body: string): Promise<number>;
  editComment(id: number, body: string): Promise<void>;
  deleteComment(id: number): Promise<void>;
  /** Squash-merges if `sha` is still the newest commit. Says why not, or null when it merged. */
  merge(pull: Pull): Promise<string | null>;
  edit(number: number, change: { body?: string; base?: string; state?: "closed" }): Promise<void>;
  markReady(number: number): Promise<void>;
  createPull(pull: { title: string; body: string; head: string; base: string; draft?: boolean }): Promise<Pull>;
  /** A new branch holding main plus one empty commit. */
  startBranch(branch: string, message: string): Promise<void>;
  /** The branches Vercel makes previews of (PREVIEW), each with its commit. */
  previewBranches(): Promise<Map<string, string>>;
  /** Points a preview branch at this commit, and makes it if it isn't there. */
  setPreviewBranch(branch: string, sha: string): Promise<void>;
  deletePreviewBranch(branch: string): Promise<void>;
  /** The newest CI run on this commit that ran its jobs. */
  ciRun(sha: string): Promise<Run | null>;
  rerunFailed(run: number): Promise<void>;
  /** The logs of the run's failed jobs, "checks" aside. */
  failedLogs(run: number): Promise<string[]>;
  dispatch(workflow: string, inputs?: Record<string, string>, ref?: string): Promise<void>;
  /** Whether a run of this workflow is waiting or going whose name ends with `name`, or that is on the commit `sha`. */
  isRunning(workflow: string, name: string, sha?: string): Promise<boolean>;
  /** The runs of this workflow that passed or failed, among its last 100, newest first. Never a fork's. */
  endedRuns(workflow: string): Promise<EndedRun[]>;
  fileAt(path: string, ref: string): Promise<string>;
}

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- GitHub's answers

const BOT = "github-actions[bot]";
/** GitHub Actions' own app: a check of the same name from anywhere else doesn't count. */
const ACTIONS_APP = 15368;
/** How a run ends that went wrong. .github/workflows/batch.yml has the same list. */
export const FAILED = ["failure", "timed_out", "startup_failure"];
/** A second run of these takes the place of the first, so asking for one twice does no harm. */
const SAFE_TO_START_TWICE = ["ci.yml", "claude-code-review.yml"];

function resultOf(status: string, conclusion: string | null): Result {
  if (status !== "completed") return "running";
  return conclusion === "success" ? "passed" : "failed";
}

/** Asks GitHub's GraphQL API with another token than the workflow's own, for the project board. */
export const graphqlWith = (token: string) => async (query: string, variables: Record<string, string>): Promise<unknown> => {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(30_000),
  });
  const answer: Json = await response.json().catch(() => ({}));
  if (!response.ok || answer.errors) throw new Error(`GitHub answered ${response.status}: ${JSON.stringify(answer.errors ?? answer).slice(0, 300)}`);
  return answer.data;
};

export function connect(options: { repo: string; token: string; api?: string; fetch?: typeof fetch; retryMs?: number }): GitHub {
  const { repo, token, api = "https://api.github.com", fetch: get = fetch, retryMs = 2000 } = options;

  /**
   * Up to three times, as GitHub sometimes breaks for a moment. It may have done what it says went wrong, so this is only for
   * what does no harm done twice. Anything else stops the run, as before.
   */
  async function again<T>(attempt: () => Promise<T>): Promise<T> {
    for (let tries = 1; ; tries++) {
      try {
        return await attempt();
      } catch (error) {
        if (tries === 3) throw error;
        await new Promise((done) => setTimeout(done, retryMs * tries));
      }
    }
  }
  async function send(method: string, path: string, body?: unknown, repeatable = method === "GET"): Promise<Response> {
    const ask = async () => {
      const response = await get(path.startsWith("http") ? path : `${api}/${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(60_000),
      });
      // Read here, as an answer can break off halfway too.
      const text = await response.text();
      if (response.status >= 500) throw new Error(`GitHub answered ${response.status} to ${method} ${path}: ${text.slice(0, 500)}`);
      return new Response(text || null, { status: response.status });
    };
    return repeatable ? again(ask) : ask();
  }
  async function call(method: string, path: string, body?: unknown, repeatable?: boolean): Promise<Json> {
    const response = await send(method, `repos/${repo}/${path}`, body, repeatable);
    const text = await response.text();
    if (!response.ok) throw new Error(`GitHub answered ${response.status} to ${method} ${path}: ${text.slice(0, 500)}`);
    return text ? JSON.parse(text) : null;
  }
  /** Every page of a list. `key` names the list when it is inside an object. */
  async function all(path: string, key?: string): Promise<Json[]> {
    const items: Json[] = [];
    for (let page = 1; ; page++) {
      const answer = await call("GET", `${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`);
      const list = key ? answer[key] : answer;
      items.push(...list);
      if (list.length < 100) return items;
    }
  }
  async function graphql(query: string, variables: Record<string, unknown>): Promise<Json> {
    const response = await send("POST", "graphql", { query, variables });
    const answer: Json = await response.json();
    if (!response.ok || answer.errors) throw new Error(`GitHub's GraphQL API: ${JSON.stringify(answer.errors ?? answer).slice(0, 500)}`);
    return answer.data;
  }

  const own = (raw: Json) => raw.head.repo?.full_name === repo;
  const toPull = (raw: Json): Pull => ({
    number: raw.number,
    title: raw.title,
    body: raw.body ?? "",
    url: raw.html_url,
    draft: raw.draft,
    open: raw.state === "open",
    createdAt: new Date(raw.created_at),
    mergedAt: raw.merged_at ? new Date(raw.merged_at) : null,
    mergeCommit: raw.merged_at ? raw.merge_commit_sha : null,
    head: raw.head.ref,
    sha: raw.head.sha,
    base: raw.base.ref,
    labels: raw.labels.map((label: Json) => label.name),
    automatic: raw.user?.login === BOT,
  });

  /** Where GitHub keeps a preview branch. Any other branch holds someone's work, so it is never moved or deleted here. */
  const previewRef = (branch: string) => {
    if (!branch.startsWith(PREVIEW)) throw new Error(`${branch} isn't a preview branch.`);
    return `git/refs/heads/${branch}`;
  };

  /** A check's runs on a commit, newest first. */
  const checkRuns = async (sha: string, name: string) =>
    (await all(`commits/${sha}/check-runs?check_name=${encodeURIComponent(name)}&filter=all`, "check_runs"))
      .filter((run) => run.app?.id === ACTIONS_APP)
      .sort((a, b) => b.id - a.id);
  const toResult = (run: Json | undefined): Result => (run ? resultOf(run.status, run.conclusion) : "none");
  /** Skipped when the PR closes, or is pointed at main because its batch merged: that says nothing about its description. */
  const descriptionCheck = async (sha: string, name: string) => toResult((await checkRuns(sha, name)).find((run) => run.conclusion !== "skipped"));

  const toIssue = (raw: Json): Issue => ({
    number: raw.number, title: raw.title, body: raw.body ?? "", url: raw.html_url, type: raw.type?.name ?? null, labels: raw.labels.map((label: Json) => label.name),
    parent: Number(raw.parent_issue_url?.split("/").at(-1)) || null,
    blockers: raw.issue_dependencies_summary?.total_blocked_by ?? 0, openBlockers: raw.issue_dependencies_summary?.blocked_by ?? 0,
    children: raw.sub_issues_summary?.total ?? 0,
    assigned: (raw.assignees ?? []).length > 0,
    ours: ["OWNER", "MEMBER", "COLLABORATOR"].includes(raw.author_association) || [BOT, "claude[bot]"].includes(raw.user?.login),
  });
  const rawIssues = async (query: string) => (await all(`issues?${query}`)).filter((raw) => !raw.pull_request);
  const issues = async (query: string) => (await rawIssues(query)).map(toIssue);

  return {
    openPulls: async () => (await all("pulls?state=open&sort=created&direction=asc")).filter(own).map(toPull),
    closedPulls: async (base) =>
      (await all(`pulls?state=closed&base=${encodeURIComponent(base)}&sort=created&direction=asc`)).filter(own).map(toPull),
    // The newest 100 PRs into main are plenty: only batches go there.
    batches: async () =>
      ((await call("GET", "pulls?state=all&base=main&sort=created&direction=desc&per_page=100")) as Json[])
        .filter((raw) => own(raw) && raw.head.ref.startsWith("batch/"))
        .map(toPull),
    async pull(number, { otherThan } = {}) {
      let raw = await call("GET", `pulls/${number}`);
      const isOld = () => raw.state === "open" && raw.head.sha === otherThan;
      // GitHub works out conflicts only when asked, and says null until it has.
      for (let tries = 0; ((raw.mergeable === null && raw.state === "open") || isOld()) && tries < 10; tries++) {
        await new Promise((done) => setTimeout(done, retryMs));
        raw = await call("GET", `pulls/${number}`);
      }
      if (isOld()) throw new Error(`PR ${number} still doesn't show what merged into it. The next run carries on.`);
      return { ...toPull(raw), conflicts: raw.mergeable === null ? null : !raw.mergeable };
    },
    files: async (number) =>
      (await all(`pulls/${number}/files`)).map((raw) => ({
        path: raw.filename, previousPath: raw.previous_filename, patch: raw.patch, changes: raw.changes,
      })),
    labelledByPerson: async (number, label) =>
      (await all(`issues/${number}/events`)).some((e) => e.event === "labeled" && e.label?.name === label && e.actor?.login !== BOT),
    async setLabels(number, add, remove) {
      if (add.length > 0) await call("POST", `issues/${number}/labels`, { labels: add });
      for (const label of remove) await call("DELETE", `issues/${number}/labels/${encodeURIComponent(label)}`);
    },
    openIssues: (label) => issues(`state=open${label ? `&labels=${encodeURIComponent(label)}` : ""}`),
    issue: async (number) => toIssue(await call("GET", `issues/${number}`)),
    editIssue: async (number, body) => void (await call("PATCH", `issues/${number}`, { body }, true)),
    blockersOf: async (number) =>
      (await all(`issues/${number}/dependencies/blocked_by`)).map((raw) => ({ number: raw.number, open: raw.state === "open", labels: raw.labels.map((label: Json) => label.name) })),
    doneSince: async (date) =>
      (await rawIssues(`state=closed&since=${date.toISOString()}`))
        .filter((raw) => new Date(raw.closed_at) >= date && (raw.state_reason ?? "completed") === "completed")
        .map(toIssue),
    closedIssues: (label) => issues(`state=closed&labels=${encodeURIComponent(label)}`),
    filedWith: async (label) =>
      (await all(`issues?state=all&labels=${encodeURIComponent(label)}`))
        .filter((raw) => !raw.pull_request && raw.user?.login === BOT)
        .map((raw) => raw.body ?? ""),
    createIssue: async (issue) => (await call("POST", "issues", issue)).number,
    assign: async (number, login) => void (await call("POST", `issues/${number}/assignees`, { assignees: [login] })),
    checks: async (sha) => toResult((await checkRuns(sha, "checks"))[0]),
    decisionsCheck: (sha) => descriptionCheck(sha, "decisions logged"),
    ticketCheck: (sha) => descriptionCheck(sha, "ticket and test cases"),
    async verdict(sha) {
      // Newest first.
      const status = (await all(`commits/${sha}/statuses`)).find((s) => s.context === "review verdict" && s.creator?.login === BOT);
      if (!status) return "none";
      return status.state === "success" ? "passed" : status.state === "pending" ? "running" : "failed";
    },
    setVerdict: async (sha, passed, description, url) =>
      void (await call("POST", `statuses/${sha}`, {
        state: passed ? "success" : "failure", context: "review verdict", description: description.slice(0, 140), target_url: url,
      })),
    async postFindings(number, sha, findings) {
      const say = (f: Finding) => `\`${f.file}${f.line ? `:${f.line}` : ""}\`: ${f.problem}`;
      const comments = findings.filter((f) => f.line).map((f) => ({ path: f.file, line: f.line, side: "RIGHT", body: f.problem }));
      const rest = findings.filter((f) => !f.line);
      const body = (list: Finding[]) => ["Code review: fix these before it merges.", ...list.map((f) => `- ${say(f)}`)].join("\n");
      const response = await send("POST", `repos/${repo}/pulls/${number}/reviews`, { commit_id: sha, event: "COMMENT", body: body(rest), comments });
      // 422: a line outside the diff, which GitHub takes no comment on.
      if (response.status === 422) await call("POST", `pulls/${number}/reviews`, { commit_id: sha, event: "COMMENT", body: body(findings) });
      else if (!response.ok) throw new Error(`GitHub answered ${response.status} to the review: ${await response.text()}`);
    },
    async openComments(number) {
      const [owner, name] = repo.split("/");
      const { repository } = await again(() => graphql(
        `query ($owner: String!, $name: String!, $number: Int!) {
          repository(owner: $owner, name: $name) { pullRequest(number: $number) {
            reviewDecision
            latestReviews(first: 50) { nodes { state } }
            reviewThreads(first: 100) { totalCount nodes { isResolved comments(first: 1) { nodes { author { __typename } } } } }
          } }
        }`,
        { owner, name, number },
      ));
      const { latestReviews, reviewThreads } = repository.pullRequest;
      return (
        latestReviews.nodes.some((review: Json) => review.state === "CHANGES_REQUESTED") ||
        reviewThreads.totalCount > 100 ||
        // The review's own findings are in its verdict: it says pass once they are dealt with.
        reviewThreads.nodes.some((t: Json) => !t.isResolved && t.comments.nodes[0]?.author?.__typename !== "Bot")
      );
    },
    comments: async (number) =>
      (await all(`issues/${number}/comments`)).filter((c) => c.user?.login === BOT).map((c) => ({ id: c.id, body: c.body ?? "" })),
    comment: async (number, body) => (await call("POST", `issues/${number}/comments`, { body })).id,
    editComment: async (id, body) => void (await call("PATCH", `issues/comments/${id}`, { body }, true)),
    async deleteComment(id) {
      const response = await send("DELETE", `repos/${repo}/issues/comments/${id}`, undefined, true);
      // 404: it is gone already.
      if (!response.ok && response.status !== 404) throw new Error(`GitHub answered ${response.status} to deleting comment ${id}: ${(await response.text()).slice(0, 500)}`);
    },
    async merge({ number, sha, title }) {
      // The test sheet finds a case's PR by the "(#31)" its commit's title ends with (scripts/test-scripts/git.mts).
      const change = { merge_method: "squash", sha, commit_title: `${title} (#${number})` };
      const response = await send("PUT", `repos/${repo}/pulls/${number}/merge`, change);
      if (response.ok) return null;
      // 405: not mergeable. 409: a newer commit. 403 and 422: a rule refuses it. Anything else is ours to see.
      const { message = "" } = (await response.json().catch(() => ({}))) as { message?: string };
      if ([403, 405, 409, 422].includes(response.status)) return message || `GitHub answered ${response.status}`;
      throw new Error(`GitHub answered ${response.status} to merging PR ${number}: ${message}`);
    },
    edit: async (number, change) => void (await call("PATCH", `pulls/${number}`, change)),
    async markReady(number) {
      await again(async () => {
        const { node_id, draft } = await call("GET", `pulls/${number}`, undefined, false);
        if (draft) await graphql(`mutation ($id: ID!) { markPullRequestReadyForReview(input: { pullRequestId: $id }) { clientMutationId } }`, { id: node_id });
      });
    },
    createPull: async (pull) => toPull(await call("POST", "pulls", pull)),
    async startBranch(branch, message) {
      const main = await call("GET", "commits/main");
      const commit = await call("POST", "git/commits", { message, tree: main.commit.tree.sha, parents: [main.sha] });
      const response = await send("POST", `repos/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha: commit.sha });
      if (response.ok) return;
      const text = await response.text();
      // Made by an earlier run that stopped before opening the PR.
      if (response.status !== 422 || !text.includes("already exists")) throw new Error(`Can't create ${branch}: ${response.status} ${text}`);
    },
    previewBranches: async () =>
      new Map(((await call("GET", `git/matching-refs/heads/${PREVIEW}`)) as Json[]).map((raw) => [raw.ref.slice("refs/heads/".length), raw.object.sha])),
    async setPreviewBranch(branch, sha) {
      const path = previewRef(branch);
      const response = await send("PATCH", `repos/${repo}/${path}`, { sha, force: true }, true);
      if (response.ok) return;
      const text = await response.text();
      if (response.status !== 422 || !text.includes("does not exist")) throw new Error(`GitHub answered ${response.status} to PATCH ${path}: ${text.slice(0, 500)}`);
      await call("POST", "git/refs", { ref: `refs/heads/${branch}`, sha });
    },
    deletePreviewBranch: async (branch) => void (await call("DELETE", previewRef(branch))),
    async ciRun(sha) {
      // A draft's run skips every job, and one GitHub wants approved never started.
      const runs = (await all(`actions/workflows/ci.yml/runs?head_sha=${sha}`, "workflow_runs"))
        .filter((run) => !["skipped", "cancelled", "action_required"].includes(run.conclusion) && run.status !== "action_required")
        .sort((a, b) => b.id - a.id);
      const run = runs[0];
      return run ? { id: run.id, result: resultOf(run.status, run.conclusion), attempt: run.run_attempt } : null;
    },
    rerunFailed: async (run) => void (await call("POST", `actions/runs/${run}/rerun-failed-jobs`)),
    async failedLogs(run) {
      const jobs = (await all(`actions/runs/${run}/jobs?filter=latest`, "jobs")).filter((job) => job.conclusion === "failure" && job.name !== "checks");
      return Promise.all(
        jobs.map(async ({ id }) => {
          const response = await send("GET", `repos/${repo}/actions/jobs/${id}/logs`);
          if (!response.ok) throw new Error(`GitHub answered ${response.status} to the log of job ${id}`);
          return response.text();
        }),
      );
    },
    dispatch: async (workflow, inputs = {}, ref = "main") => void (await call("POST", `actions/workflows/${workflow}/dispatches`, { ref, inputs }, SAFE_TO_START_TWICE.includes(workflow))),
    isRunning: async (workflow, name, sha) =>
      ((await call("GET", `actions/workflows/${workflow}/runs?per_page=100`)).workflow_runs as Json[]).some(
        (run) => !["completed", "action_required"].includes(run.status) && (run.display_title.endsWith(name) || run.head_sha === sha),
      ),
    endedRuns: async (workflow) =>
      ((await call("GET", `actions/workflows/${workflow}/runs?status=completed&per_page=100`)).workflow_runs as Json[])
        // Any other, such as one that was skipped or cancelled, says nothing about whether it works.
        .filter((run) => run.head_repository?.full_name === repo && ["success", ...FAILED].includes(run.conclusion))
        .map((run) => ({ id: run.id, failed: run.conclusion !== "success", url: run.html_url, at: new Date(run.updated_at) })),
    async fileAt(path, ref) {
      const response = await send("GET", `repos/${repo}/contents/${path}?ref=${encodeURIComponent(ref)}`);
      if (response.status === 404) return "";
      if (!response.ok) throw new Error(`GitHub answered ${response.status} to ${path} on ${ref}`);
      return Buffer.from(((await response.json()) as { content: string }).content, "base64").toString("utf8");
    },
  };
}
