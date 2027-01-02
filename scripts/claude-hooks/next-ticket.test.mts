// next-ticket.mts, run as Claude Code runs it. `gh` is a stand-in that answers from files. The rules themselves:
// ticket-rules.test.mts.
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../..");
const script = path.join(import.meta.dirname, "next-ticket.mts");

let dir: string;

const REPO = "/repos/owner/app";
const fileOf = (url: string) => path.join(dir, "answers", url.replace(/[^\w]/g, "_"));
const answer = (url: string, body: unknown) => writeFileSync(fileOf(`${REPO}/${url}`), JSON.stringify(body));
const gh = (body: string) => {
  writeFileSync(path.join(dir, "bin/gh"), `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(path.join(dir, "bin/gh"), 0o755);
};

type Labelled = { number: number; labels?: string[]; touches?: string; blocked?: number; assigned?: boolean };
const issue = ({ number, labels = [], touches = "no schema; settings", blocked = 0, assigned = false }: Labelled) => ({
  number,
  node_id: `ISSUE-${number}`,
  title: `Ticket ${number}`,
  body: `## Touches\n\n${touches}\n`,
  state: "open",
  labels: labels.map((name) => ({ name })),
  issue_dependencies_summary: { blocked_by: blocked },
  assignees: assigned ? [{ login: "owner" }] : [],
});
/** What the board says of each ticket. */
const board = (statuses: Record<number, string>) => writeFileSync(fileOf("graphql"), JSON.stringify({ data: { repository: { issues: {
  pageInfo: { hasNextPage: false, endCursor: "" },
  nodes: Object.entries(statuses).map(([number, name]) => ({ number: Number(number), projectItems: { nodes: [
    { project: { number: 7 }, fieldValueByName: { name: "Done" } },
    { project: { number: 1 }, fieldValueByName: { name } },
  ] } })),
} } } }));
function issues(label: string, ...list: Labelled[]) {
  answer(`issues?state=open&labels=${label}&per_page=100&page=1`, list.map((one) => issue({ ...one, labels: [label] })));
}

type Pr = { number: number; head?: string; title?: string; labels?: string[]; draft?: boolean; from?: string; files?: string[]; checks?: string; review?: string };
function pulls(...list: Pr[]) {
  answer(
    "pulls?state=open&sort=created&direction=asc&per_page=100&page=1",
    list.map(({ number, head = `feat/${number}`, title = `PR title ${number}`, labels = [], draft = false, from = "owner/app" }) => ({
      number, title, draft, body: "", html_url: "", state: "open", merged_at: null, user: { login: "owner" },
      labels: labels.map((name) => ({ name })),
      head: { ref: head, sha: `sha${number}`, repo: { full_name: from } },
      base: { ref: "batch/1" },
    })),
  );
  for (const { number, files = [], checks = "success", review = "success" } of list) {
    answer(`pulls/${number}/files?per_page=100&page=1`, files.map((filename) => ({ filename })));
    answer(`commits/sha${number}/check-runs?check_name=checks&filter=all&per_page=100&page=1`, {
      check_runs: [{ id: 1, app: { id: 15368 }, status: "completed", conclusion: checks }],
    });
    answer(`commits/sha${number}/statuses?per_page=100&page=1`, [{ context: "review verdict", state: review, creator: { login: "github-actions[bot]" } }]);
    answer(`actions/workflows/ci.yml/runs?head_sha=sha${number}&per_page=100&page=1`, {
      workflow_runs: [{ id: 1, status: "completed", conclusion: checks, run_attempt: 1 }],
    });
  }
}

/** Runs a script in the stand-in repository, with the stand-in `gh`. */
const node = (args: string[], env: Record<string, string> = {}, input = "") => spawnSync("node", args, {
  cwd: path.join(dir, "repo"), input, env: { ...process.env, PATH: `${path.join(dir, "bin")}:${process.env.PATH}`, ...env }, encoding: "utf8",
});

type Output = { systemMessage?: string; decision?: string; reason?: string; hookSpecificOutput?: { hookEventName: string; additionalContext: string } };
function hook(input: Record<string, unknown>, env: Record<string, string> = {}): Output {
  const run = node([script], { GITHUB_ACTIONS: "", CLAUDE_CODE_REMOTE: "", TMPDIR: dir, ...env }, JSON.stringify({ session_id: "s1", ...input }));
  expect(run.stderr).toBe("");
  expect(run.status).toBe(0);
  return run.stdout ? (JSON.parse(run.stdout) as Output) : {};
}
const start = (env?: Record<string, string>) => hook({ hook_event_name: "SessionStart", source: "startup" }, env);
const implement = (command_args: string, extra: Record<string, unknown> = {}, env?: Record<string, string>) =>
  hook({ hook_event_name: "UserPromptExpansion", command_name: "mattpocock-skills:implement", command_args, ...extra }, env);

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "next-ticket-"));
  for (const name of ["bin", "answers", "repo"]) mkdirSync(path.join(dir, name));
  execFileSync("git", ["init", "-q"], { cwd: path.join(dir, "repo") });
  execFileSync("git", ["remote", "add", "origin", "https://github.com/owner/app.git"], { cwd: path.join(dir, "repo") });
  // gh api <path>, which also assigns a ticket, and moves it on the board with GraphQL. `gh project` always asks for an organization's
  // name too, so GitHub refuses it with the workflow's token, which has only the scope `project` (2 Jan 2027).
  gh(`echo "$*" >> "${dir}/calls"
if [ "$1" = project ]; then
  echo "error: your authentication token is missing required scopes [read:org read:discussion]" >&2; exit 1
fi
case "$*" in
  *"mutation "*) if [ -f "${dir}/no-board" ]; then cat "${dir}/no-board" >&2; exit 1; fi;;
esac
case "$*" in
  *addProjectV2ItemById*) echo '{"data":{"addProjectV2ItemById":{"item":{"id":"ITEM"}}}}'; exit 0;;
  *updateProjectV2ItemFieldValue*) echo '{"data":{}}'; exit 0;;
esac
case "$4" in */assignees)
  if [ -f "${dir}/no-assigning" ]; then cat "${dir}/no-assigning" >&2; exit 1; fi
  echo '{}'; exit 0;;
esac
[ "$1" = api ] || { echo "only gh api works in a cloud session" >&2; exit 1; }
file="${dir}/answers/$(printf %s "$2" | tr -c 'A-Za-z0-9_' _)"
if [ -f "$file" ]; then cat "$file"; else echo "gh: Not Found (HTTP 404): $2" >&2; exit 1; fi`);
  pulls();
  issues("ready-for-agent");
  issues("ready-for-human");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("when a session starts", () => {
  it("shows the owner what waits for them and the next ticket", () => {
    pulls(
      { number: 50, labels: ["risk: high"], title: "Sign-in (#5)" },
      { number: 51, labels: ["risk: high"], checks: "failure" },
      { number: 52, labels: ["risk: low"], files: ["src/features/tickets/a.ts"] },
      { number: 53, head: "batch/1", title: "Batch 1" },
      { number: 54, labels: ["risk: high"], from: "stranger/app" },
      { number: 55, labels: ["risk: high"], review: "failure" },
    );
    issues("ready-for-agent", { number: 5 }, { number: 6, touches: "no schema; tickets" }, { number: 7, touches: "no schema; customers" });
    issues("ready-for-human", { number: 20 });
    expect(start()).toEqual({
      systemMessage: [
        "High risk and green, for you to test and merge: PR 50 (Sign-in (#5)).",
        "Batch 1 is closed and its suite passed. Look at what its PR lists first, then merge it.",
        "For you to decide or do: #20 (Ticket 20).",
        "Next: `/implement #7` (Ticket 7).",
      ].join("\n"),
    });
  });

  it.each([["is still open", { draft: true }], ["has a failing suite", { checks: "failure" }]])("says nothing of a batch that %s", (_, batch) => {
    pulls({ number: 53, head: "batch/1", title: "Batch 1", ...batch });
    expect(start().systemMessage).not.toContain("Batch 1");
  });

  it("passes over tickets that are assigned, or that the board says are started, and a card on another board says nothing", () => {
    issues("ready-for-agent", { number: 5, assigned: true }, { number: 6 }, { number: 7 }, { number: 8 });
    board({ 6: "In progress", 7: "Ready", 8: "Backlog" });
    expect(start().systemMessage).toBe("Next: `/implement #7` (Ticket 7).");
  });

  it.each(["In progress", "In review", "Done"])("passes over a ticket in %s on the board", (status) => {
    issues("ready-for-agent", { number: 5 }, { number: 6 });
    board({ 5: status });
    expect(start().systemMessage).toContain("`/implement #6`");
  });

  it("goes by who is assigned in a cloud session, which can't reach the board", () => {
    issues("ready-for-agent", { number: 5, assigned: true }, { number: 6 }, { number: 7 });
    board({ 6: "In progress" });
    expect(start({ CLAUDE_CODE_REMOTE: "true" }).systemMessage).toContain("`/implement #6`");
    expect(readFileSync(path.join(dir, "calls"), "utf8")).not.toContain("graphql");
  });

  it("in a cloud session, has Claude say it too", () => {
    issues("ready-for-agent", { number: 7 });
    const { systemMessage, hookSpecificOutput } = start({ CLAUDE_CODE_REMOTE: "true" });
    expect(systemMessage).toContain("`/implement #7`");
    expect(hookSpecificOutput?.hookEventName).toBe("SessionStart");
    expect(hookSpecificOutput?.additionalContext).toContain(systemMessage);
  });

  it("does nothing in GitHub Actions, where nobody reads it", () => {
    expect(start({ GITHUB_ACTIONS: "true" })).toEqual({});
    expect(existsSync(path.join(dir, "calls"))).toBe(false);
  });
});

describe("/implement #<n>", () => {
  const ticket = (one: Labelled) => answer(`issues/${one.number}`, issue(one));

  it("runs when its blockers are closed or merged into the batch", () => {
    ticket({ number: 5, blocked: 2 });
    answer("issues/5/dependencies/blocked_by?per_page=100&page=1", [
      { ...issue({ number: 3 }), state: "closed" },
      issue({ number: 4, labels: ["merged-into-batch"] }),
    ]);
    expect(implement("#5")).toEqual({});
  });

  it("is refused while a blocker isn't built, and runs with `anyway`", () => {
    ticket({ number: 5, blocked: 1 });
    answer("issues/5/dependencies/blocked_by?per_page=100&page=1", [issue({ number: 4, labels: ["ready-for-agent"] })]);
    const { decision, reason } = implement("#5");
    expect(decision).toBe("block");
    expect(reason).toContain("#4, which blocks it, isn't built yet");
    expect(reason).toContain("`/implement #5 anyway`");
    expect(implement("#5 anyway")).toEqual({});
  });

  it("is refused while an open PR has a migration for its schema", () => {
    ticket({ number: 5, touches: "workspace schema; settings" });
    pulls({ number: 50, files: ["drizzle-workspace/0040_x.sql"] });
    expect(implement("#5").reason).toContain("PR 50 has a migration for the workspace schema");
  });

  it("is refused while 12 high-risk PRs are green", () => {
    ticket({ number: 5 });
    pulls(...Array.from({ length: 12 }, (_, i) => ({ number: 50 + i, labels: ["risk: high"] })));
    expect(implement("#5").reason).toContain("12 ticket PRs wait for you");
  });

  it("is refused once this session has started another, but not again for the same, nor in another session", () => {
    for (const number of [5, 6]) ticket({ number });
    expect(implement("#5")).toEqual({});
    expect(implement("#5")).toEqual({});
    expect(implement("#6").reason).toContain("this session already started #5");
    expect(implement("#6", { session_id: "s2" })).toEqual({});
  });

  it("doesn't count a mistyped number as started", () => {
    ticket({ number: 6 });
    expect(implement("#66").systemMessage).toContain("wasn't checked: gh: Not Found (HTTP 404)");
    expect(implement("#6")).toEqual({});
  });

  it("doesn't count a refused ticket as started", () => {
    for (const one of [{ number: 5, touches: "workspace schema" }, { number: 6 }]) ticket(one);
    pulls({ number: 50, files: ["drizzle-workspace/0040_x.sql"] });
    expect(implement("#5").decision).toBe("block");
    expect(implement("#6")).toEqual({});
  });

  it("runs with a warning, for the owner and for Claude", () => {
    ticket({ number: 5, touches: "" });
    const { decision, systemMessage, hookSpecificOutput } = implement("5");
    expect(decision).toBeUndefined();
    expect(systemMessage).toContain('#5 has no "Touches"');
    expect(hookSpecificOutput).toEqual({ hookEventName: "UserPromptExpansion", additionalContext: expect.stringContaining(systemMessage!) });
  });

  it("isn't checked without a ticket's number", () => {
    expect(implement("docs/spec.md")).toEqual({});
    expect(implement("")).toEqual({});
    expect(existsSync(path.join(dir, "calls"))).toBe(false);
  });
});

describe("the ticket, when /implement runs", () => {
  const ticket = (one: Labelled) => answer(`issues/${one.number}`, issue(one));
  const calls = () => (existsSync(path.join(dir, "calls")) ? readFileSync(path.join(dir, "calls"), "utf8") : "").split("\n");
  const boardCalls = () => calls().filter((call) => call.startsWith("project ") || call.includes("mutation "));
  const assignCalls = () => calls().filter((call) => call.includes("/assignees"));
  const cloud = { CLAUDE_CODE_REMOTE: "true" };

  it.each([["", "5"], [", also with `anyway`", "5 anyway"]])("is assigned to the owner and moves to In progress%s", (_, args) => {
    ticket({ number: 5 });
    expect(implement(args)).toEqual({});
    expect(assignCalls()).toEqual(["api -X POST /repos/owner/app/issues/5/assignees -f assignees[]=owner"]);
    const [add, edit, ...more] = boardCalls();
    expect(more).toEqual([]);
    expect(add).toMatch(/addProjectV2ItemById.* -f issue=ISSUE-5\b/);
    expect(edit).toMatch(/updateProjectV2ItemFieldValue.* -f item=ITEM\b.* -f option=9c73b742$/);
  });

  it.each(["5", "5 anyway"])("is only assigned in a cloud session, which can't reach the board: /implement %s", (args) => {
    writeFileSync(path.join(dir, "no-board"), "unknown owner type\n");
    ticket({ number: 5 });
    expect(implement(args, {}, cloud)).toEqual({});
    // Only a new assignment starts the workflow that moves the card, and the owner may have the ticket already.
    expect(assignCalls()).toEqual([
      "api -X DELETE /repos/owner/app/issues/5/assignees -f assignees[]=owner",
      "api -X POST /repos/owner/app/issues/5/assignees -f assignees[]=owner",
    ]);
    expect(boardCalls()).toEqual([]);
  });

  it("stays as it is when refused", () => {
    ticket({ number: 5, touches: "workspace schema" });
    pulls({ number: 50, files: ["drizzle-workspace/0040_x.sql"] });
    expect(implement("#5").decision).toBe("block");
    expect([...assignCalls(), ...boardCalls()]).toEqual([]);
  });

  it("still gets built when the board refuses, which is said beside any warning", () => {
    writeFileSync(path.join(dir, "no-board"), "your token is missing the project scope\n");
    ticket({ number: 5, touches: "" });
    const { decision, systemMessage, hookSpecificOutput } = implement("5");
    expect(decision).toBeUndefined();
    expect(systemMessage).toContain('#5 has no "Touches"');
    expect(systemMessage).toContain("#5 wasn't moved to In progress on the board: your token is missing the project scope");
    expect(hookSpecificOutput?.additionalContext).toContain(systemMessage);
    expect(implement("5 anyway").systemMessage).toBe("#5 wasn't moved to In progress on the board: your token is missing the project scope");
  });

  it("still gets built when it can't be assigned, and in a cloud session the owner hears that its card stays too", () => {
    writeFileSync(path.join(dir, "no-assigning"), "gh: Forbidden (HTTP 403)\n");
    ticket({ number: 5 });
    expect(implement("5").systemMessage).toBe("#5 wasn't assigned to you: gh: Forbidden (HTTP 403)");
    expect(boardCalls()).toHaveLength(2);
    expect(implement("5", {}, cloud).systemMessage).toBe(
      "#5 wasn't assigned to you, so its card won't move to In progress on the board either: gh: Forbidden (HTTP 403)",
    );
  });
});

describe("move-ticket.mts, which the workflow \"Ticket in progress\" runs", () => {
  const move = () => node([path.join(import.meta.dirname, "move-ticket.mts"), "5"]);

  beforeEach(() => answer("issues/5", issue({ number: 5 })));

  it("moves the card, with a token that has only the scope `project`", () => {
    expect(move()).toMatchObject({ stderr: "", status: 0 });
    expect(readFileSync(path.join(dir, "calls"), "utf8")).toMatch(/addProjectV2ItemById.* issue=ISSUE-5\n.*updateProjectV2ItemFieldValue.* item=ITEM .*9c73b742\n$/);
  });

  it("fails, and says why, when it can't", () => {
    writeFileSync(path.join(dir, "no-board"), "HTTP 401: Bad credentials\n");
    const { status, stderr } = move();
    expect(status).toBe(1);
    expect(stderr).toContain("HTTP 401: Bad credentials");
  });
});

describe("when GitHub can't be asked", () => {
  it("starts the session and runs the command, saying in one line that it wasn't checked", () => {
    gh('echo "error connecting to api.github.com" >&2; echo "check your internet connection" >&2; exit 1');
    expect(start().systemMessage).toBe("What's next wasn't checked: error connecting to api.github.com");
    const { decision, systemMessage } = implement("#5");
    expect(decision).toBeUndefined();
    expect(systemMessage).toBe([
      "Whether #5 can start now wasn't checked: error connecting to api.github.com",
      "#5 wasn't assigned to you: error connecting to api.github.com",
      "#5 wasn't moved to In progress on the board: error connecting to api.github.com",
    ].join("\n"));
    // It did start.
    gh("exit 1");
    expect(readFileSync(path.join(dir, "helpdesk-session-tickets/s1"), "utf8")).toBe("5\n");
  });

  it("waits 10 seconds at most", () => {
    gh("exec sleep 60");
    const before = Date.now();
    expect(implement("#5").systemMessage).toBe([
      "Whether #5 can start now wasn't checked: GitHub didn't answer within 10 seconds",
      "#5 wasn't assigned to you: GitHub didn't answer within 7 seconds",
      "#5 wasn't moved to In progress on the board: GitHub didn't answer within 7 seconds",
    ].join("\n"));
    expect(Date.now() - before).toBeLessThan(20_000);
  });
});

describe(".claude/settings.json", () => {
  const { hooks } = JSON.parse(readFileSync(path.join(root, ".claude/settings.json"), "utf8")) as {
    hooks: Record<string, { matcher: string; hooks: { args: string[]; async?: boolean }[] }[]>;
  };
  const runs = (event: string) => hooks[event].filter((group) => group.hooks.some(({ args }) => args[0].endsWith("/next-ticket.mts")));

  it("runs it for a new or cleared session, and never after a compaction or when one is resumed", () => {
    const [group, ...others] = runs("SessionStart");
    expect(others).toEqual([]);
    const matches = ["startup", "clear", "compact", "resume", "fork"].filter((source) => new RegExp(`^(${group.matcher})$`).test(source));
    expect(matches).toEqual(["startup", "clear"]);
    // In the background, its lines would only show after the owner's first message.
    expect(group.hooks[0].async).toBeUndefined();
  });

  it("runs it for /implement, with or without the plugin's name, and nothing else", () => {
    const [group, ...others] = runs("UserPromptExpansion");
    expect(others).toEqual([]);
    const matcher = new RegExp(group.matcher);
    expect(["implement", "mattpocock-skills:implement"].every((name) => matcher.test(name))).toBe(true);
    expect(["implement-spec", "to-spec", "mattpocock-skills:tdd"].some((name) => matcher.test(name))).toBe(false);
  });
});
