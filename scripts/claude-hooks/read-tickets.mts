// What the rules in ticket-rules.mts go by, read from GitHub: for next-ticket.mts on a computer, and for the Slack messages of the
// batch automation (scripts/batch/tick.mts). Both name the same next ticket because both read it here.
import type { GitHub, Issue, Pull } from "../batch/github.mts";
import { ticketsOf } from "../batch/rules.mts";
import type { OpenPull, Seen, Ticket } from "./ticket-rules.mts";

export const isBatch = (pull: Pull) => pull.head.startsWith("batch/");

/** `onBoard`: the tickets that the board says are started, or none when it can't be read. */
export async function readTicket(github: GitHub, issue: Issue, onBoard: number[] = []): Promise<Ticket> {
  const blockers = issue.openBlockers > 0 ? await github.blockersOf(issue.number) : [];
  return {
    number: issue.number, title: issue.title, body: issue.body,
    blockers: blockers.map(({ number, open, labels }) => ({ number, built: !open || labels.includes("merged-into-batch") })),
    started: issue.assigned || onBoard.includes(issue.number),
  };
}

async function readPull(github: GitHub, pull: Pull): Promise<OpenPull> {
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
}

/** Of `open`, every open PR, the batch's own is left out. */
export async function readSeen(github: GitHub, open: Pull[], onBoard: number[]): Promise<Seen> {
  const ready = await github.openIssues("ready-for-agent");
  const [tickets, pulls] = await Promise.all([
    Promise.all(ready.map((issue) => readTicket(github, issue, onBoard))),
    Promise.all(open.filter((pull) => !isBatch(pull)).map((pull) => readPull(github, pull))),
  ]);
  return { ready: tickets, pulls };
}
