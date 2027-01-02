// Claude Code hook (.claude/settings.json), for what the owner needn't remember. The rules: ticket-rules.mts, from
// docs/workflow.md, "Build".
// - When a session starts, it shows what waits for the owner and the next command to paste.
// - It refuses `/implement #<n>` for a ticket that can't start yet. `/implement #<n> anyway` always runs.
// - When the command runs, it assigns the ticket to the owner and moves it to In progress on the project board
//   (docs/agents/issue-tracker.md).
// If GitHub doesn't answer in time, the session starts and the command runs, unchecked.
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { connect } from "../batch/github.mts";
import { type AskGraphql, moveToInProgress, startedOnBoard } from "./board.mts";
import { answer, gh, inTime, repoName, runGh, tell } from "./hook.mts";
import { isBatch, readSeen, readTicket } from "./read-tickets.mts";
import { gate, type Issue, type Seen, type Ticket, whatsNext } from "./ticket-rules.mts";

type HookInput = { hook_event_name: string; session_id: string; command_args?: string };

const inCloud = process.env.CLAUDE_CODE_REMOTE === "true";

function openRepo() {
  const repo = repoName();
  // The batch automation's own way of reading GitHub, so that both mean the same by "green", "closed" and "started".
  const github = connect({ repo, token: "", api: "", retryMs: 300, fetch: async (url) => new Response(await gh(String(url))) });

  /** A cloud session's network refuses GraphQL. Being assigned, or an open PR, still shows that a ticket is started. */
  async function onBoard(): Promise<number[]> {
    if (inCloud) return [];
    const ask: AskGraphql = async (query, variables) => {
      const fields = Object.entries({ query, ...variables }).flatMap(([key, value]) => ["-f", `${key}=${value}`]);
      return (JSON.parse(await runGh(["api", "graphql", ...fields])) as { data: unknown }).data;
    };
    // Less than the whole check's time, so that a slow board doesn't keep the owner from hearing what's next.
    const read = await inTime(() => startedOnBoard(repo, ask), 5);
    return "value" in read ? read.value : [];
  }

  return {
    ticket: async (number: number) => readTicket(github, await github.issue(number)),
    forOwner: async (): Promise<Issue[]> => (await github.openIssues("ready-for-human")).map(({ number, title }) => ({ number, title })),
    async seen(): Promise<{ seen: Seen; batchToMerge: string | null }> {
      const [pulls, started] = await Promise.all([github.openPulls(), onBoard()]);
      const batch = pulls.find((pull) => isBatch(pull) && !pull.draft);
      const [seen, suite] = await Promise.all([readSeen(github, pulls, started), batch ? github.ciRun(batch.sha) : null]);
      return { seen, batchToMerge: batch && suite?.result === "passed" ? batch.title : null };
    },
  };
}

/** Assigns the ticket to the owner and moves its card to In progress. Says in a line each what couldn't be done. */
async function markStarted(number: number): Promise<string> {
  // Less than the check's time: the two together stay inside the hook's timeout in .claude/settings.json.
  const SECONDS = 7;
  const assign = async () => {
    const repo = repoName();
    const change = (method: string) =>
      runGh(["api", "-X", method, `/repos/${repo}/issues/${number}/assignees`, "-f", `assignees[]=${repo.split("/")[0]}`]);
    // Only a new assignment starts the workflow below, and the owner may have the ticket already.
    if (inCloud) await change("DELETE");
    await change("POST");
  };
  const [assigned, moved] = await Promise.all([
    inTime(assign, SECONDS),
    // From a cloud session, being assigned is what moves the card: .github/workflows/ticket-in-progress.yml.
    inCloud ? null : inTime(() => moveToInProgress(number), SECONDS),
  ]);
  const lines: string[] = [];
  if ("problem" in assigned) {
    const card = inCloud ? ", so its card won't move to In progress on the board either" : "";
    lines.push(`#${number} wasn't assigned to you${card}: ${assigned.problem}`);
  }
  if (moved && "problem" in moved) lines.push(`#${number} wasn't moved to In progress on the board: ${moved.problem}`);
  return lines.join("\n");
}

async function sessionStart(event: string): Promise<never> {
  const read = await inTime(async () => {
    const repo = openRepo();
    const [forOwner, { seen, batchToMerge }] = await Promise.all([repo.forOwner(), repo.seen()]);
    return { ...seen, forOwner, batchToMerge };
  });
  const lines = "problem" in read ? `What's next wasn't checked: ${read.problem}` : whatsNext(read.value);
  // A cloud session starts with the owner's first message, and its app may not show a hook's own lines.
  tell(event, lines, inCloud ? "Start your first reply with these lines for the owner, as they are, then do what they asked:" : undefined);
}

async function implement({ hook_event_name: event, session_id, command_args = "" }: HookInput): Promise<never> {
  const [, digits, rest] = command_args.match(/^\s*#?(\d+)\b([\s\S]*)$/) ?? [];
  if (!digits) answer();
  const number = Number(digits);

  const notes = path.join(tmpdir(), "helpdesk-session-tickets");
  const note = path.join(notes, path.basename(session_id));
  const start = () => {
    mkdirSync(notes, { recursive: true });
    appendFileSync(note, `${number}\n`);
  };
  if (/\banyway\b/i.test(rest)) {
    start();
    const problems = await markStarted(number);
    if (problems) tell(event, problems, "Tell the owner this first:");
    answer();
  }

  const read = await inTime(async (): Promise<{ seen: Seen; ticket: Ticket }> => {
    const repo = openRepo();
    const [ticket, { seen }] = await Promise.all([repo.ticket(number), repo.seen()]);
    return { ticket, seen };
  });
  if ("problem" in read) {
    // A number that GitHub doesn't know is a slip: the right one may follow in this session.
    const lines = [`Whether #${number} can start now wasn't checked: ${read.problem}`];
    if (!read.problem.includes("HTTP 404")) {
      start();
      const problems = await markStarted(number);
      if (problems) lines.push(problems);
    }
    tell(event, lines.join("\n"), "Tell the owner this first:");
  }
  const { refusal, warning } = gate(read.value.seen, read.value.ticket, startedIn(note));
  if (refusal) answer({ decision: "block", reason: refusal });
  start();
  const problems = await markStarted(number);
  const lines = [warning, problems].filter(Boolean).join("\n");
  const compare = warning ? ", and before you build, compare the ticket with the open PRs (docs/workflow.md, \"Build\")" : "";
  if (lines) tell(event, lines, `Tell the owner this first${compare}:`);
  answer();
}

function startedIn(note: string): number[] {
  try {
    return readFileSync(note, "utf8").split("\n").filter(Boolean).map(Number);
  } catch {
    return [];
  }
}

// The review and fixes that run Claude Code in GitHub Actions have no owner to tell.
if (process.env.GITHUB_ACTIONS) answer();
const input = JSON.parse(readFileSync(0, "utf8")) as HookInput;
if (input.hook_event_name === "SessionStart") await sessionStart(input.hook_event_name);
else if (input.hook_event_name === "UserPromptExpansion") await implement(input);
