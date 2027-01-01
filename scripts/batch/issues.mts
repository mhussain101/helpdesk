// What docs/agents/issue-tracker.md and triage-labels.md ask of an open issue, as far as a script can tell. tick.mts says which
// issues fall short when a batch can be merged, and check-issues.mts lists them for the skill `tidy-issues`.
import type { Issue } from "./github.mts";

const READY = "ready-for-agent";
/** Its PR is in the open batch: whatever it blocks can start. */
export const MERGED = "merged-into-batch";
/** An open issue has one of these. */
const STATES = ["needs-triage", "needs-info", READY, "ready-for-human", "wontfix", MERGED];
const SECTIONS = ["Parent", "What to build", "Acceptance criteria", "Touches", "Blocked by"];

/** Nobody builds these, only their tickets: a spec, and what `/wayfinder` opens, which has labels of its own. */
const isPlan = ({ title, labels }: Issue) => /^spec:/i.test(title) || labels.some((label) => label.startsWith("wayfinder:"));

const linesOf = (body: string) => body.replace(/\r\n/g, "\n").split("\n");

/** What is under a heading, smaller headings too. */
function section(body: string, name: string): string[] {
  const found: string[] = [];
  let level = 0;
  for (const line of linesOf(body)) {
    const [, hashes, title] = line.match(/^(#+)\s+(.*?)[\s:]*$/) ?? [];
    if (hashes && (level === 0 || hashes.length <= level)) level = title.toLowerCase() === name.toLowerCase() ? hashes.length : 0;
    else if (level > 0) found.push(line);
  }
  return found;
}

/** The issues of this repository that the lines name, read as .github/scripts/link-issue-relationships.sh does to make the links. */
const named = (lines: string[], itself: number) =>
  [...new Set(lines.flatMap((line) => [...line.matchAll(/(?<![\w/.-])#(\d+)/g)].map((m) => Number(m[1]))))].filter((number) => number !== itself);
const parentOf = ({ body, number }: Issue): number | null =>
  named([...section(body, "Parent"), ...linesOf(body).filter((line) => /^\s*(parent:|part of\s)/i.test(line))], number)[0] ?? null;
const blockersOf = ({ body, number }: Issue) =>
  named([...section(body, "Blocked by"), ...linesOf(body).filter((line) => /^\s*blocked by:/i.test(line))], number);

/** Each fault, to follow the issue's number. None quotes the issue: anyone can open one. */
export function faultsOf(issue: Issue): string[] {
  const faults: string[] = [];
  const states = STATES.filter((label) => issue.labels.includes(label));
  if (states.length === 0 && !isPlan(issue)) faults.push("has no state label");
  if (states.length > 1) faults.push(`has ${states.length} state labels: ${states.join(", ")}`);

  if (issue.labels.includes(READY) && !isPlan(issue)) {
    for (const name of SECTIONS) if (section(issue.body, name).join("").trim() === "") faults.push(`has no ${name}`);
  }

  const [parent, blockers] = [parentOf(issue), blockersOf(issue)];
  if (parent && parent !== issue.parent) faults.push(`names #${parent} as its parent, but GitHub links ${issue.parent ? `#${issue.parent}` : "none"}`);
  if (blockers.length !== issue.blockers) faults.push(`names ${blockers.length} blockers, but GitHub links ${issue.blockers}`);
  return faults;
}

/** Of all the open issues, the tickets an agent can build now as far as their blockers go. A blocker that isn't among them is closed. */
export function canStart(open: Issue[]): number[] {
  const unbuilt = new Set(open.filter(({ labels }) => !labels.includes(MERGED)).map(({ number }) => number));
  return open
    .filter((issue) => issue.labels.includes(READY) && !issue.labels.includes(MERGED) && !isPlan(issue))
    .filter((issue) => blockersOf(issue).length === issue.blockers && !blockersOf(issue).some((number) => unbuilt.has(number)))
    .map(({ number }) => number);
}
