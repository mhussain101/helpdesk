// What docs/agents/issue-tracker.md and triage-labels.md ask of an open issue, as far as a script can tell. tick.mts says which
// issues fall short when a batch can be merged, and check-issues.mts lists them for the skill `tidy-issues`.
import { isSpec } from "../claude-hooks/ticket-rules.mts";
import type { Issue } from "./github.mts";

const READY = "ready-for-agent";
/** Its PR is in the open batch: whatever it blocks can start. */
export const MERGED = "merged-into-batch";
/** On a ticket while a blocker is still to be built. It stands beside the state label, and isn't one. */
export const BLOCKED = "blocked";
/** An open issue has one of these. */
const STATES = ["needs-triage", "needs-info", READY, "ready-for-human", "wontfix", MERGED];
const SECTIONS = ["Parent", "What to build", "Acceptance criteria", "Touches", "Blocked by"];

/** Nobody builds these, only their tickets: a spec, and what `/wayfinder` opens, which has labels of its own. */
const isPlan = (issue: Pick<Issue, "title" | "labels">) => isSpec(issue) || issue.labels.some((label) => label.startsWith("wayfinder:"));

const linesOf = (body: string) => body.replace(/\r\n/g, "\n").split("\n");

/** Whether a section has text. Only `## ` starts and ends one, as in ticket-rules.mts, which reads "Touches". */
const isWritten = (body: string, name: string) =>
  linesOf(body).join("\n").split(/^## /m).slice(1).some((part) => part.startsWith(name) && part.split("\n").slice(1).join("").trim() !== "");

/**
 * The issues of this repository that a section or its one-line form names. It reads them as .github/scripts/link-issue-relationships.sh
 * does to make the links, so here a heading of any size starts and ends a section.
 */
function named({ body, number: itself }: Issue, name: string, oneLine: RegExp): number[] {
  const lines: string[] = [];
  let inside = false;
  for (const line of linesOf(body)) {
    const title = line.match(/^#+[ \t]+(.*?)[ \t:]*$/)?.[1];
    if (title !== undefined) inside = title.toLowerCase() === name;
    else if (inside) lines.push(line);
  }
  lines.push(...linesOf(body).filter((line) => oneLine.test(line)));
  const numbers = lines.flatMap((line) => [...line.matchAll(/(?<![\w/.-])#(\d+)/g)].map((m) => Number(m[1])));
  return [...new Set(numbers)].filter((number) => number !== itself);
}
const parentOf = (issue: Issue) => named(issue, "parent", /^\s*(parent:|part of\s)/i)[0] ?? null;
const blockersOf = (issue: Issue) => named(issue, "blocked by", /^\s*blocked by:/i);

/** The state label, type and sections it lacks, to follow the issue's number. None quotes the issue: anyone can open one. */
export function missingFrom(issue: Pick<Issue, "title" | "type" | "labels" | "body">): string[] {
  const faults: string[] = [];
  const states = STATES.filter((label) => issue.labels.includes(label));
  if (states.length === 0 && !isPlan(issue)) faults.push("has no state label");
  if (states.length > 1) faults.push(`has ${states.length} state labels: ${states.join(", ")}`);
  if (!issue.type) faults.push("has no type");

  if (issue.labels.includes(READY) && !isPlan(issue)) {
    for (const name of SECTIONS) if (!isWritten(issue.body, name)) faults.push(`has no ${name}`);
  }
  return faults;
}

/** Each fault: what it lacks, then the links that differ from its text. */
export function faultsOf(issue: Issue): string[] {
  const faults = missingFrom(issue);
  const [parent, blockers] = [parentOf(issue), blockersOf(issue)];
  const orNone = (number: number | null) => (number ? `#${number}` : "none");
  if (parent !== issue.parent) faults.push(`names ${orNone(parent)} as its parent, but GitHub links ${orNone(issue.parent)}`);
  // GitHub's list of issues gives only how many.
  if (blockers.length !== issue.blockers) faults.push(`names ${blockers.length} blockers, but GitHub links ${issue.blockers}`);
  return faults;
}

/** Of all the open issues, the tickets whose text names a blocker that is still to be built: open, and not merged into the batch. */
export function blockedIn(open: Issue[], isMerged: (issue: Issue) => boolean): number[] {
  const unbuilt = new Set(open.filter((issue) => !isMerged(issue)).map(({ number }) => number));
  return open.filter((issue) => unbuilt.has(issue.number) && !isPlan(issue) && blockersOf(issue).some((number) => unbuilt.has(number))).map(({ number }) => number);
}

/** Of all the open issues, the tickets with no open PR and no blocker left to build. A blocker that isn't among them is closed. */
export function canStart(open: Issue[], withPull: number[]): number[] {
  const blocked = blockedIn(open, ({ labels }) => labels.includes(MERGED));
  return open
    .filter((issue) => issue.labels.includes(READY) && !issue.labels.includes(MERGED) && !isPlan(issue) && !withPull.includes(issue.number))
    .filter((issue) => blockersOf(issue).length === issue.blockers && !blocked.includes(issue.number))
    .map(({ number }) => number);
}
