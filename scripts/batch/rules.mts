// The rules a batch runs by, apart from GitHub (docs/adr/0013-risk-levels-and-batches-that-run-themselves.md):
// when a ticket PR may merge, when a batch closes, which ticket is behind a failing suite, and what the batch PR says.
import type { Risk } from "./risk.mts";

export const TICKETS_PER_BATCH = 12;

/** Branches this automation makes. Each says what its PR is for. */
export const FIX = "batch-fix/";
export const REVERT = "batch-revert/";
export const AGAIN = "again/";
/** Before a high-risk PR's number: the only branches vercel.json has Vercel make previews of. */
export const PREVIEW = "pr-preview/";

export type Result = "passed" | "failed" | "running" | "none";

export type Finding = { file: string; line?: number; problem: string };

/**
 * What the review said, from its structured answer. Only a clear pass passes: 17 of 100 PRs once merged with a green review
 * that had said nothing.
 */
export function readVerdict(answer: string): { passed: boolean; findings: Finding[]; says: string } {
  let given: { verdict?: unknown; findings?: unknown };
  try {
    given = JSON.parse(answer) ?? {};
  } catch {
    given = {};
  }
  const findings = Array.isArray(given.findings) ? (given.findings as Finding[]) : null;
  if (!findings || (given.verdict !== "pass" && given.verdict !== "fail")) {
    return { passed: false, findings: [], says: "The review gave no verdict. Run it again." };
  }
  if (findings.length > 0) return { passed: false, findings, says: `${findings.length} to fix` };
  if (given.verdict === "fail") return { passed: false, findings, says: "It says fail, without saying why. Run it again." };
  return { passed: true, findings, says: "Nothing to fix" };
}

export type Gate = {
  risk: Risk;
  draft: boolean;
  /** The newest commit's "checks", and its review verdict. */
  ci: Result;
  review: Result;
  /** Whether its description names the decisions it adds (wrongDecisions). */
  decisions: Result;
  /** Whether its description names its own ticket and test cases (wrongTicket, wrongCases). */
  ticket: Result;
  /** Comments by people that nobody resolved, or a person's "changes requested". */
  openComments: boolean;
  conflicts: boolean;
  /** The batch is closed, and this PR isn't one that mends it. */
  missedBatch: boolean;
  /** Takes a ticket out: it waits for no person. Its verdict is recorded as it is made, without a review (mend in tick.mts). */
  revert: boolean;
};

/** Whether a ticket PR may merge into the batch by itself; if not, who or what it waits for. */
export function mayMerge(pr: Gate): { merge: true } | { merge: false; waitsFor: string } {
  const wait = (waitsFor: string) => ({ merge: false as const, waitsFor });
  if (pr.draft) return wait("it to leave draft");
  if (pr.missedBatch) return wait("the next batch, as this one is closed");
  if (pr.risk === "high" && !pr.revert) return wait("you to test it on its preview and merge it");
  if (pr.conflicts) return wait("its conflicts with the batch to be fixed");
  if (pr.ci !== "passed") return wait(pr.ci === "failed" ? "CI, which failed" : "CI");
  if (pr.decisions === "failed") return wait('"Decisions logged" in its description to match the decisions it adds');
  if (pr.decisions === "none") return wait('the check of "Decisions logged" in its description: edit the description to start it');
  if (pr.decisions !== "passed") return wait('the check of "Decisions logged" in its description');
  if (pr.ticket === "failed") return wait("its description to name its own ticket and test cases");
  if (pr.ticket === "none") return wait("the check of the ticket and test cases in its description: edit the description to start it");
  if (pr.ticket !== "passed") return wait("the check of the ticket and test cases in its description");
  if (pr.openComments && !pr.revert) return wait("open comments to be resolved");
  if (pr.review === "failed") return wait("the review's findings to be fixed");
  if (pr.review !== "passed") return wait("the review to say pass for the newest commit");
  return { merge: true };
}

const london = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
});
function londonParts(date: Date) {
  const parts = Object.fromEntries(london.formatToParts(date).map(({ type, value }) => [type, value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

/** Why an open batch closes now, or null. `mergedAt` holds when each of its tickets merged into it. */
export function closesBecause(mergedAt: Date[], now: Date): string | null {
  if (mergedAt.length >= TICKETS_PER_BATCH) return `it has ${mergedAt.length} tickets`;
  const six = new Date(now);
  six.setUTCMinutes(0, 0, 0); // London is a whole number of hours from UTC
  while (londonParts(six).hour !== 18) six.setUTCHours(six.getUTCHours() - 1);
  // GitHub starts scheduled runs late, so this looks back to the last 18:00 rather than at the clock.
  return mergedAt.some((merged) => merged <= six) ? "it is past 18:00" : null;
}

/** The next batch's branch and title: "batch/2026-12-29" and "Batch 2026-12-29", then "-2" and "#2". */
export function nextBatch(now: Date, taken: string[]): { branch: string; title: string } {
  const { day } = londonParts(now);
  let n = 1;
  const branch = () => `batch/${day}${n > 1 ? `-${n}` : ""}`;
  while (taken.includes(branch())) n++;
  return { branch: branch(), title: `Batch ${day}${n > 1 ? ` #${n}` : ""}` };
}

/** A ticket PR that merged into the batch. */
export type Merged = { number: number; title: string; body: string; url: string; risk: Risk; files: string[] };

const ticketInTitle = (title: string): number[] => [...title.matchAll(/\(#(\d+)\)\s*$/g)].map((m) => Number(m[1]));
const ticketsClosedBy = (body: string): number[] => [...body.matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+#(\d+)/gi)].map((m) => Number(m[1]));

/** The tickets a PR closes: the "(#12)" its title ends with, and every "closes #12" in its description. */
export function ticketsOf({ title, body }: { title: string; body: string }): number[] {
  return [...new Set([...ticketInTitle(title), ...ticketsClosedBy(body)])];
}

export type Failure = { file: string; issues: number[] };

/**
 * What failed in a CI job, read from its log: Playwright's closing list (which leaves out a test that passed when tried
 * again), Vitest's FAIL lines, and the files TypeScript and ESLint name. Empty when the log says none of these.
 */
export function failuresIn(log: string): Failure[] {
  const found = new Map<string, Failure>();
  let failedList = false;
  let linted = "";
  for (const raw of log.split("\n")) {
    const line = raw
      .replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z ?/, "")
      .replace(/\u001b\[[\d;]*m/g, "")
      .trimEnd();
    if (/^\s+\d+ failed$/.test(line)) {
      failedList = true;
      continue;
    }
    const playwright = failedList ? line.match(/^\s+\[[^\]]+\] › (\S+?):\d+:\d+ › (.*)$/) : null;
    if (playwright) {
      const issues = [...playwright[2].matchAll(/@TC-(\d+)-\d+/g)].map((m) => Number(m[1]));
      found.set(line, { file: playwright[1], issues });
      continue;
    }
    failedList = false;
    const eslintFile = line.match(/^\/\S*?\/work\/[^/]+\/[^/]+\/(\S+\.[cm]?[jt]sx?)$/);
    if (eslintFile) linted = eslintFile[1];
    const file =
      line.match(/^\s*FAIL\s+(\S+\.test\.[cm]?tsx?)\b/)?.[1] ??
      line.match(/^(?:##\[error\])?(\S+\.[cm]?tsx?)\(\d+,\d+\): error TS/)?.[1] ??
      (/^\s+\d+:\d+\s+error\s/.test(line) ? linted : undefined);
    if (file) found.set(file, { file, issues: [] });
  }
  return [...found.values()];
}

/**
 * The PRs behind a failing suite: for each failure the one whose ticket the test is tagged with, else the only one that
 * changed the failing file. Null if any failure can't be put down to one PR.
 */
export function behind(failures: Failure[], merged: Merged[]): Merged[] | null {
  const guilty = new Set<Merged>();
  for (const { file, issues } of failures) {
    const byTicket = merged.filter((pr) => ticketsOf(pr).some((ticket) => issues.includes(ticket)));
    const suspects = byTicket.length > 0 ? byTicket : merged.filter((pr) => pr.files.includes(file));
    if (suspects.length !== 1) return null;
    guilty.add(suspects[0]);
  }
  return guilty.size > 0 ? [...guilty] : null;
}

export type Case = { id: string; ticked: boolean; text: string };

/** The test cases in a PR description, as `npm run test-scripts:pr` writes them: a checkbox each, their steps indented. */
export function casesIn(body: string): Case[] {
  const cases: Case[] = [];
  let open = false;
  for (const line of body.replace(/\r\n/g, "\n").split("\n")) {
    const start = line.match(/^- \[([ xX])\] (\*\*\[(TC-\d+(?:-\d+)?)\].*)$/);
    if (start) cases.push({ id: start[3], ticked: start[1] !== " ", text: start[2] });
    else if (open && (line === "" || line.startsWith("  "))) cases.at(-1)!.text += `\n${line}`;
    open = start !== null || (open && (line === "" || line.startsWith("  ")));
  }
  return cases.map((c) => ({
    ...c,
    // The ticket's own branch is deleted when it merges, so its links would break.
    text: c.text.trimEnd().replace(/\/blob\/[^)\s]+?\/docs\/test-scripts\//g, "/blob/main/docs/test-scripts/"),
  }));
}

export type Decision = { number: string; ticket: string; chosen: string; insteadOf: string };

/** The decision log: a file for each ticket, and the one that held them all until 2 Jan 2027. */
export const isDecisionLog = (path: string) => /^docs\/decisions(\/\d+)?\.md$/.test(path);

/** The rows of the decision log in `now` that `before` doesn't have. Each is the text of one file of it, or of several. */
export function newDecisions(now: string, before: string): Decision[] {
  const rows = (text: string) => text.split("\n").filter((line) => /^\| *\d+(\.\d+)? *\|/.test(line));
  const old = new Set(rows(before));
  return rows(now).filter((row) => !old.has(row)).map((row) => {
    const [number, , ticket, chosen, insteadOf] = row.slice(1).split(/(?<!\\)\|/).map((cell) => cell.trim());
    return { number, ticket, chosen, insteadOf };
  });
}

/** What the batch PR and the comment that calls the owner say about the decisions. */
export const CHANGE_A_DECISION = 'Reply "change 467.1 to …" for any you want different. Merging the batch accepts the rest.';
export const decisionList = (decisions: Decision[]) =>
  decisions.map((d) => `- **${d.number}** (${d.ticket}): ${d.chosen}. Instead of: ${d.insteadOf}.`).join("\n");

/** A description without its hidden comments. */
const shownIn = (body: string) => body.replace(/\r\n/g, "\n").replace(/<!--[\s\S]*?(-->|$)/g, "");

/** The batch PR names at most this many things to look at. */
const MOST_TO_LOOK_AT = 5;

const POINT = /^ ?(?:[-*]|\d+[.)]) +/;
/** The next section, or the lines that say who wrote the description. */
const SECTION_ENDS = /^(?:#{1,6} |-{3,} *$|\*\*[^*]+\*\*:? *$|🤖|_Generated )/u;
const NOTHING = /^[*_`]*(?:(?:none|n\/a)[*_`]*(?:$|[.,:;(])|nothing[*_`]*(?:$|[.,:;(]| (?:to|for|here|only|that)\b| [–—-]))/i;

/**
 * The points under "Look at" in a ticket PR's description, each on one line: a list item with all that is indented under it, or a
 * paragraph. None when it says "Nothing", or isn't there.
 */
export function pointsToLookAt(body: string): string[] {
  const lines = shownIn(body).split("\n");
  const heading = lines.findIndex((line) => /^(?:#{1,6} +|\*\*)Look at:?(?:\*\*:?)? *$/i.test(line));
  if (heading < 0) return [];
  const points: { text: string; listed: boolean }[] = [];
  let afterBlank = true;
  for (const line of lines.slice(heading + 1)) {
    if (SECTION_ENDS.test(line)) break;
    if (line.trim() === "") {
      afterBlank = true;
      continue;
    }
    const listed = POINT.test(line);
    const text = line.trim().replace(POINT, "").replace(/^\[[ xX]\] +/, "").replace(/\s+/g, " ");
    const last = points.at(-1);
    if (!last || listed || (afterBlank && !/^\s/.test(line))) {
      // "On the preview:" before a list only introduces it.
      if (listed && last && !last.listed && last.text.endsWith(":")) points.pop();
      points.push({ text, listed });
    } else last.text += (POINT.test(line.trim()) && !/[.,:;]$/.test(last.text) ? "; " : " ") + text;
    afterBlank = false;
  }
  return points.map(({ text }) => text).filter((text) => !NOTHING.test(text));
}

/** "Decisions logged", or "Decisions", as a heading or in bold, and what follows it on that line. */
const DECISIONS = /^(?:#{1,6} +|\*\*)Decisions(?: logged)?(?: *$|(?::\*\*|\*\*:?|:)(.*)$)/i;
/** As SECTION_ENDS, but for a decision, or a criterion that isn't met (criteria.mts), in bold. */
export const DECISIONS_END = /^(?:#{1,6} |-{3,} *$|\*\*(?!\d)[^*]+\*\*:? *$|🤖|_Generated )/u;

/**
 * The numbers that "Decisions logged" in a PR's description names, or null without that section. Each list item, paragraph and line that
 * starts with a number is about the numbers before its colon: none if it starts with "None". "#558", "TC-143-02" and "D103" aren't decisions. "467.1" is one number.
 */
function decisionsNamed(body: string): string[] | null {
  const lines = shownIn(body).split("\n");
  const heading = lines.findIndex((line) => DECISIONS.test(line));
  if (heading < 0) return null;
  const section = [lines[heading].match(DECISIONS)![1] ?? "", ...lines.slice(heading + 1)];
  const end = section.findIndex((line, i) => i > 0 && DECISIONS_END.test(line));
  const numbers = (text: string) => text.split(":")[0].replace(/#\d+(\.\d+)?|[a-z][\w.-]*/gi, " ").match(/\d+(\.\d+)?/g) ?? [];
  return section.slice(0, end < 0 ? undefined : end).flatMap((line, i, all) => {
    const text = line.trim().replace(/^[-*+] +(?:\[[ xX]\] +)?/, "");
    const starts = text !== line.trim() || !all[i - 1]?.trim() || /^[*_`]*\d+[*_`]*[:.)]/.test(text);
    if (!starts || /^[*_`]*none\b/i.test(text)) return [];
    // "1. 189: A" is the first item of a list, and "189. A" is a decision.
    const [, marker, rest] = text.match(/^(\d+)[.)] +(.*)$/) ?? [];
    return marker && numbers(rest).length > 0 ? numbers(rest) : numbers(text);
  });
}

const list = (some: string[]) => [some.slice(0, -1).join(", "), some.at(-1)].filter(Boolean).join(" and ");

/**
 * What is wrong with "Decisions logged" in a ticket PR's description, or null: it names every row that the PR adds to
 * the decision log, and no other. It may name a row that the PR changes. `now` and `before`: the log with the PR, and without it.
 */
export function wrongDecisions(body: string, now: string, before: string): string | null {
  const numbers = (decisions: Decision[]) => decisions.map(({ number }) => number);
  const touched = numbers(newDecisions(now, before));
  const gone = numbers(newDecisions(before, now));
  const added = touched.filter((number) => !gone.includes(number));
  const section = decisionsNamed(body);
  const named = new Set(section);
  const missing = added.filter((number) => !named.has(number));
  const others = [...named].filter((number) => !touched.includes(number));
  if (missing.length === 0 && others.length === 0) return null;

  const wrong = [
    ...(missing.length > 0 ? [`${section ? "it" : 'there is no section "Decisions logged", so it'} doesn't name ${list(missing)}, which this PR adds`] : []),
    ...(others.length > 0 ? [`it names ${list(others)}, which this PR doesn't add`] : []),
  ];
  return `The PR's description is wrong: ${wrong.join("; and ")}. Write a line for each row the PR adds, its number first and then a colon: "- 467.1: what was chosen". Numbers after the colon aren't read. With no rows, write "None". To check it again, edit the description.`;
}

/** "Issue: #12" anywhere, or "For #12", "Issue #12" and the like at the start of a line; with a link in place of the number too. */
const TICKET_NAMED = /(?:\b(?:issue|ticket)[*_]*:[*_]*|^[*_]*(?:for|implements|issue|ticket)) *(?:\[?#|https:\/\/github\.com\/\S+?\/issues\/)(\d+)/gim;

/**
 * What is wrong with the ticket that a PR's description names, or null: one written for another ticket names that one (TICKET_NAMED, or
 * "closes #12"), and nowhere the one its title ends with. Naming none is fine.
 */
export function wrongTicket({ title, body }: { title: string; body: string }): string | null {
  const [own] = ticketInTitle(title);
  const text = shownIn(body);
  const named = [...new Set([...[...text.matchAll(TICKET_NAMED)].map((m) => Number(m[1])), ...ticketsClosedBy(text)])];
  if (own === undefined || named.length === 0 || new RegExp(`(?:#|/issues/)${own}\\b`).test(text)) return null;
  return `The PR's description names ${list(named.map((n) => `#${n}`))}, and nowhere #${own}, which its title ends with. Was it written for another ticket? To check it again, edit the description or the title.`;
}

/** A file of test scripts (docs/test-scripts/), or of browser tests (e2e/). */
export type CaseFile = { file: string; text: string };
export const isCaseFile = (path: string) => /^docs\/test-scripts\/(?!README\.md$)[^/]+\.md$|^e2e\/.+\.(spec|test)\.[cm]?[jt]sx?$/.test(path);

/**
 * Each case's own lines: its section in a script, and the browser test with its tag, up to the next one. Read by line, without
 * TypeScript's parser as in changedCaseIds (scripts/test-scripts/test-scripts.mts), so that the check has nothing to install.
 */
function caseTexts(files: CaseFile[]): { id: string; text: string; scripted: boolean }[] {
  return files.flatMap(({ file, text }) => {
    const scripted = file.endsWith(".md");
    return text.split(scripted ? /^(?=## )/m : /^(?=[ \t]*test(?:\.(?:only|skip|fixme|fail))?\(\s*["'`])/m).flatMap((part) =>
      [...part.matchAll(scripted ? /^## (TC-\d+(?:-\d+)?) /g : /"@(TC-\d+(?:-\d+)?)"/g)].map(([, id]) => ({ id, text: part.trim(), scripted })));
  });
}

/**
 * What is wrong with the test cases in a ticket PR's description, or null: it names every case that the PR adds to the test
 * scripts, and no other. It may name a case whose script or browser test the PR changes, and those of an area whose file the PR
 * adds: pasted, a whole area hardly fits in a description. `now` and `before`: the files that the PR changes, with it and without it.
 */
export function wrongCases(body: string, now: CaseFile[], before: CaseFile[]): string | null {
  const [texts, old] = [caseTexts(now), caseTexts(before)];
  const touched = new Set(texts.filter(({ id, text }) => !old.some((c) => c.id === id && c.text === text)).map(({ id }) => id));
  const newArea = ({ file }: CaseFile) => /\/area-[^/]+\.md$/.test(file) && !before.some((old) => old.file === file);
  const added = [...new Set(caseTexts(now.filter((file) => !newArea(file))).filter(({ id, scripted }) => scripted && !old.some((c) => c.scripted && c.id === id)).map(({ id }) => id))];
  const named = [...new Set(casesIn(body).map(({ id }) => id))];
  const missing = added.filter((id) => !named.includes(id));
  const others = named.filter((id) => !touched.has(id));
  if (missing.length === 0 && others.length === 0) return null;

  const wrong = [
    ...(missing.length > 0 ? [`doesn't name ${list(missing)}, which this PR adds`] : []),
    ...(others.length > 0 ? [`names ${list(others)}, which this PR doesn't add or change`] : []),
  ];
  const right = [...new Set([...added, ...named.filter((id) => touched.has(id))])];
  const paste = right.length > 0 ? `paste what \`npm run -s test-scripts:pr -- ${right.join(" ")}\` prints` : 'write "No test cases" and why';
  return `"Test cases" in the PR's description is wrong: it ${wrong.join("; and it ")}. Under that heading, ${paste}. To check it again, edit the description.`;
}

/** What only a person can judge in a batch, high risk first: as many as are shown, and how many are left out. */
export function thingsToLookAt(merged: Merged[]): { shown: { point: string; pull: Merged }[]; left: number } {
  const all = (["high", "low"] as const).flatMap((risk) =>
    merged.filter((pr) => pr.risk === risk).flatMap((pull) => pointsToLookAt(pull.body).map((point) => ({ point, pull }))));
  return { shown: all.slice(0, MOST_TO_LOOK_AT), left: Math.max(0, all.length - MOST_TO_LOOK_AT) };
}

/** The same, as the batch PR says it. Null when no ticket names anything. */
export function whatToLookAt(merged: Merged[]): string | null {
  const { shown, left } = thingsToLookAt(merged);
  if (shown.length === 0) return null;
  const more = left > 0 ? `\n\n${left} more ${left === 1 ? "was" : "were"} left out: see "Look at" in the tickets' own PRs.` : "";
  return shown.map(({ point, pull }) => `- ${point} ([PR ${pull.number}](${pull.url}), ${pull.risk} risk)`).join("\n") + more;
}

export type Repeated = { mistake: string; prs: number[]; check: string };

/**
 * The mistakes that Claude says were made in more than one PR, from its structured answer. Only PRs in the batch count, so a
 * mistake it names for one of them, or for others, is dropped. Null when there is no clear answer.
 */
export function readRepeated(answer: string, inBatch: number[]): Repeated[] | null {
  let mistakes: unknown;
  try {
    mistakes = JSON.parse(answer)?.mistakes;
  } catch {
    return null;
  }
  if (!Array.isArray(mistakes)) return null;
  return (mistakes as (Partial<Repeated> | null)[]).flatMap((given) => {
    if (typeof given?.mistake !== "string" || typeof given.check !== "string" || !Array.isArray(given.prs)) return [];
    const prs = [...new Set(given.prs)].filter((number) => inBatch.includes(number));
    return prs.length > 1 ? [{ mistake: given.mistake, prs, check: given.check }] : [];
  });
}

/** Product rules, design, decisions of record and the guides Claude works by: a ticket that changes one can merge by itself, so the batch PR names it. */
const isRule = (path: string) => /^docs\/(requirements|adr|agents)\/|^(docs\/(DESIGN|workflow)|CONTEXT)\.md$/.test(path);

const START = "<!-- batch:start (written by scripts/batch; text outside these two lines is yours) -->";
const END = "<!-- batch:end -->";
/** GitHub refuses a description over 65,536 characters. */
const MAX_BODY = 60_000;

export const firstBody = `Tickets merged since the last batch (ADR 0013). This page fills itself in as they come.

When the batch closes, the full suite runs. Once it passes: read the decisions and merge. Then look at the things below on the live site, as a batch has no preview.

${START}
${END}`;

/**
 * The batch PR's description with its lists brought up to date, ticks kept. A tick goes when a later PR changed the
 * case. Null if a person wrote the description by hand, without the two marker lines.
 */
export function batchBody(body: string, merged: Merged[], takenOut: Merged[], decisions: Decision[]): string | null {
  const text = body.replace(/\r\n/g, "\n");
  const [start, end] = [text.indexOf(START), text.indexOf(END)];
  if (start < 0 || end < start) return null;

  const cases = new Map<string, Case>();
  for (const pr of merged) for (const c of casesIn(pr.body)) cases.set(c.id, c);
  const before = new Map(casesIn(text.slice(start, end)).map((c) => [c.id, c]));
  for (const [id, c] of cases) {
    const old = before.get(id);
    // The first line alone, when the steps were left out to fit.
    if (old?.ticked && (c.text === old.text || c.text.split("\n")[0] === old.text)) cases.set(id, { ...c, ticked: true });
  }

  const link = (pr: Merged) => `[PR ${pr.number}](${pr.url}): ${pr.title}`;
  const list = (lines: string[], none: string) => (lines.length > 0 ? lines.join("\n") : none);
  const render = (withSteps: (c: Case) => boolean) =>
    [
      START,
      "## What to look at",
      whatToLookAt(merged) ??
        (merged.length > 0 ? "No ticket names anything to look at, so this batch can be merged once its suite passes." : "Nothing yet."),
      "## Tickets",
      list(
        merged.map((pr) => {
          const closes = ticketsOf(pr).map((n) => `closes #${n}`).join(", ");
          return `- ${closes ? `${closes} · ` : ""}${pr.risk} risk · ${link(pr)}`;
        }),
        "None yet.",
      ),
      ...(takenOut.length > 0
        ? ["Taken out because the suite failed. They come back in the next batch:", takenOut.map((pr) => `- ${link(pr)}`).join("\n")]
        : []),
      ...(merged.some((pr) => pr.files.some(isRule))
        ? [
            "## Rules changed",
            "Read these before you merge: a low-risk ticket can change a rule without waiting for you.",
            merged.filter((pr) => pr.files.some(isRule)).map((pr) => `- [PR ${pr.number}](${pr.url}/files): ${pr.files.filter(isRule).map((file) => `\`${file}\``).join(", ")}`).join("\n"),
          ]
        : []),
      "## Decisions",
      decisions.length > 0 ? CHANGE_A_DECISION : "",
      decisionList(decisions) || "None.",
      "## Test cases",
      cases.size > 0 ? "A record. You test these later, in the test pack's sheet. Those ticked were checked on the ticket's own preview." : "",
      list([...cases.values()].map((c) => `- [${c.ticked ? "x" : " "}] ${withSteps(c) ? c.text : c.text.split("\n")[0]}\n`), "None."),
      END,
    ]
      .filter((part) => part !== "")
      .join("\n\n");

  const whole = (part: string) => text.slice(0, start) + part + text.slice(end + END.length);
  const fits = (part: string) => whole(part).length <= MAX_BODY;
  const all = render(() => true);
  if (fits(all)) return whole(all);
  const open = render((c) => !c.ticked);
  return whole(fits(open) ? open : render(() => false));
}
