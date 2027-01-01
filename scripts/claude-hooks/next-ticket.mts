// Claude Code hook (.claude/settings.json), for what the owner needn't remember. The rules: ticket-rules.mts, from
// docs/workflow.md, "Build".
// - When a session starts, it shows what waits for the owner and the next command to paste.
// - It refuses `/implement #<n>` for a ticket that can't start yet. `/implement #<n> anyway` always runs.
// - When the command runs, it moves the ticket to In progress on the project board (docs/agents/issue-tracker.md).
// If GitHub doesn't answer in time, the session starts and the command runs, unchecked.
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { connect, type Pull } from "../batch/github.mts";
import { ticketsOf } from "../batch/rules.mts";
import { answer, gh, inTime, repoName, runGh, tell } from "./hook.mts";
import { gate, type Issue, type OpenPull, type Seen, type Ticket, whatsNext } from "./ticket-rules.mts";

type HookInput = { hook_event_name: string; session_id: string; command_args?: string };
type RawIssue = {
  number: number; title: string; body: string | null; state: string; labels: { name: string }[]; pull_request?: unknown;
  issue_dependencies_summary?: { blocked_by: number };
};

const inCloud = process.env.CLAUDE_CODE_REMOTE === "true";

// The board "Helpdesk", its field Status and that field's option "In progress" (`gh project field-list 1`).
const BOARD = { number: "1", id: "PVT_kwHOBOkblc4BwlJz", status: "PVTSSF_lAHOBOkblc4BwlJzzhug1Aw", inProgress: "9c73b742" };

function openRepo() {
  const repo = repoName();
  // The batch automation's own way of reading PRs, so that both mean the same by "green" and "closed".
  const github = connect({ repo, token: "", api: "", retryMs: 300, fetch: async (url) => new Response(await gh(String(url))) });

  async function list(url: string): Promise<RawIssue[]> {
    const items: RawIssue[] = [];
    for (let page = 1; ; page++) {
      const more = JSON.parse(await gh(`/repos/${repo}/${url}${url.includes("?") ? "&" : "?"}per_page=100&page=${page}`)) as RawIssue[];
      items.push(...more);
      if (more.length < 100) return items;
    }
  }
  async function toTicket({ number, title, body, issue_dependencies_summary: summary }: RawIssue): Promise<Ticket> {
    // GitHub counts the open ones only.
    const blockers = summary?.blocked_by ? await list(`issues/${number}/dependencies/blocked_by`) : [];
    return {
      number, title, body: body ?? "",
      blockers: blockers.map((one) => ({
        number: one.number,
        built: one.state === "closed" || one.labels.some(({ name }) => name === "merged-into-batch"),
      })),
    };
  }
  const labelled = async (label: string) => (await list(`issues?state=open&labels=${label}`)).filter((one) => !one.pull_request);
  const isBatch = (pull: Pull) => pull.head.startsWith("batch/");
  const toOpenPull = async (pull: Pull): Promise<OpenPull> => {
    const highRisk = pull.labels.includes("risk: high");
    // GitHub refuses the owner's merge without both.
    const [files, ...results] = await Promise.all([
      github.files(pull.number),
      ...(highRisk ? [github.checks(pull.sha), github.verdict(pull.sha)] : []),
    ] as const);
    return {
      number: pull.number, title: pull.title, tickets: ticketsOf(pull),
      files: files.map((file) => file.path), waitsForOwner: highRisk && results.every((result) => result === "passed"),
    };
  };

  return {
    ticket: async (number: number) => toTicket(JSON.parse(await gh(`/repos/${repo}/issues/${number}`)) as RawIssue),
    ready: async () => Promise.all((await labelled("ready-for-agent")).map(toTicket)),
    forOwner: async (): Promise<Issue[]> => (await labelled("ready-for-human")).map(({ number, title }) => ({ number, title })),
    async pulls(): Promise<{ pulls: OpenPull[]; batchToMerge: string | null }> {
      const all = await github.openPulls();
      const batch = all.find((pull) => isBatch(pull) && !pull.draft);
      const [pulls, suite] = await Promise.all([
        Promise.all(all.filter((pull) => !isBatch(pull)).map(toOpenPull)),
        batch ? github.ciRun(batch.sha) : null,
      ]);
      return { pulls, batchToMerge: batch && suite?.result === "passed" ? batch.title : null };
    },
  };
}

/** Moves the ticket on the board, or says in one line why it couldn't. */
async function moveToInProgress(number: number): Promise<string | null> {
  // Less than the check's time: the two together stay inside the hook's timeout in .claude/settings.json.
  const moved = await inTime(async () => {
    const repo = repoName();
    const url = `https://github.com/${repo}/issues/${number}`;
    // Gives the card that is there already, if there is one.
    const added = await runGh(["project", "item-add", BOARD.number, "--owner", repo.split("/")[0], "--url", url, "--format", "json"]);
    const { id } = JSON.parse(added) as { id: string };
    await runGh([
      "project", "item-edit", "--id", id, "--project-id", BOARD.id, "--field-id", BOARD.status,
      "--single-select-option-id", BOARD.inProgress,
    ]);
  }, 7);
  return "problem" in moved ? `#${number} wasn't moved to In progress on the board: ${moved.problem}` : null;
}

async function sessionStart(event: string): Promise<never> {
  const read = await inTime(async () => {
    const repo = openRepo();
    const [ready, forOwner, open] = await Promise.all([repo.ready(), repo.forOwner(), repo.pulls()]);
    return { ready, forOwner, ...open };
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
    const unmoved = await moveToInProgress(number);
    if (unmoved) tell(event, unmoved, "Tell the owner this first:");
    answer();
  }

  const read = await inTime(async (): Promise<{ seen: Seen; ticket: Ticket }> => {
    const repo = openRepo();
    const [ticket, ready, { pulls }] = await Promise.all([repo.ticket(number), repo.ready(), repo.pulls()]);
    return { ticket, seen: { ready, pulls } };
  });
  if ("problem" in read) {
    // A number that GitHub doesn't know is a slip: the right one may follow in this session.
    const lines = [`Whether #${number} can start now wasn't checked: ${read.problem}`];
    if (!read.problem.includes("HTTP 404")) {
      start();
      const unmoved = await moveToInProgress(number);
      if (unmoved) lines.push(unmoved);
    }
    tell(event, lines.join("\n"), "Tell the owner this first:");
  }
  const { refusal, warning } = gate(read.value.seen, read.value.ticket, startedIn(note));
  if (refusal) answer({ decision: "block", reason: refusal });
  start();
  const unmoved = await moveToInProgress(number);
  const lines = [warning, unmoved].filter(Boolean).join("\n");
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
