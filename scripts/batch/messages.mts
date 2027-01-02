// What Slack tells the owner, in the wording they approved (#559), as functions of what is known. Slack's own markup: `<url|words>`
// is a link and ``` makes a block to copy. slack.mts sends them, and adds the owner's tag to the red ones.
// 🔴 the owner has to do something. ⚪ they don't.
import type { Next, Wait } from "../claude-hooks/ticket-rules.mts";
import { tooManyBuilt } from "../claude-hooks/ticket-rules.mts";
import type { Issue, Pull } from "./github.mts";
import { type Merged, pointsToLookAt, thingsToLookAt, TICKETS_PER_BATCH } from "./rules.mts";

export const RED = "🔴";
const GREY = "⚪";
/** Slack refuses a message over 3,000 characters, and nobody reads one. */
const LONGEST = 300;

const oneLine = (text: string) => text.trim().replace(/\s+/g, " ");
const short = (text: string) => (text.length > LONGEST ? `${text.slice(0, LONGEST - 1).trimEnd()}…` : text);
/** Text that isn't ours word for word, such as a title. Slack tags and links only what stands between < and >. */
const plain = (text: string) => short(oneLine(text)).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const link = (url: string, words: string) => `<${url}|${plain(words)}>`;
const toCopy = (command: string) => `\`\`\`\n${command}\n\`\`\``;
/** Inside a line. */
const code = (command: string) => `\`${command}\``;
const lines = (...parts: (string | null)[]) => parts.filter((part) => part !== null).join("\n");

const pr = ({ url, number }: { url: string; number: number }) => link(url, `PR ${number}`);
/** Without the "(#12)" it ends with: the PR is linked. */
const titleOf = ({ title }: { title: string }) => plain(title.replace(/\s*\(#\d+\)\s*$/, ""));
const batchLink = (batch: Pull) => link(batch.url, batch.title);
const merge = (number: number, repo: string, how: "squash" | "merge") => toCopy(`gh pr merge ${number} --repo ${repo} --${how}`);
/** A description's markdown as plain words: Slack shows other marks. */
const words = (markdown: string) => markdown.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*|`/g, "");

/** `next` is null when GitHub didn't say: then nothing is claimed about it. */
type MaybeNext = Next | null;
const holds = ({ what, number }: Wait) => (what === "PR" ? `PR ${number} has merged` : `#${number} is built`);
function whyNone(next: Exclude<Next, { kind: "ticket" }>): string {
  if (next.kind === "nothing left") return "Every ticket is built or being built.";
  if (next.kind === "full") return `${next.waiting.length} ticket PRs wait for you. Merge some first.`;
  if (next.kind === "busy") return `${tooManyBuilt(next.building)}.`;
  return `No ticket can start until ${next.soonest.map(holds).join(" and ")}.`;
}
function nextLine(next: MaybeNext): string | null {
  if (!next) return null;
  return next.kind === "ticket" ? `Next: ${code(`/implement #${next.ticket.number}`)}` : `Next: nothing. ${whyNone(next)}`;
}

export function pullOpened(pull: Pull, risk: "high" | "low", autoMerge: boolean, next: MaybeNext): string {
  const you = risk === "low" && autoMerge ? "nothing. It merges by itself once its checks pass." : `nothing yet. I'll tell you when it's ready to ${risk === "low" ? "merge" : "test"}.`;
  return lines(`${GREY} ${pr(pull)} is open: ${titleOf(pull)} (${risk} risk)`, `You: ${you}`, nextLine(next));
}

export function pullReady(pull: Pull, risk: "high" | "low", repo: string): string {
  const points = pointsToLookAt(pull.body).map((point) => plain(words(point)));
  const lookAt = points.length === 0 ? null : points.length === 1 ? `Look at: ${points[0]}` : `Look at:\n${points.slice(0, 5).map((point) => `- ${point}`).join("\n")}`;
  return lines(
    `${RED} ${pr(pull)} is ready for you: ${titleOf(pull)}`,
    `You: ${risk === "high" ? "test it on its preview, then merge it." : "merge it, as automatic merging is off."}`,
    lookAt,
    merge(pull.number, repo, "squash"),
  );
}

export const pullMerged = (pull: Pull, tickets: number, next: MaybeNext) =>
  lines(`${GREY} ${pr(pull)} merged. The batch has ${tickets} of ${TICKETS_PER_BATCH} tickets.`, nextLine(next));

export const ciFailed = (pull: Pull) =>
  lines(`${GREY} CI failed on ${pr(pull)}: ${titleOf(pull)}`, "You: nothing yet. The session that opened it should fix it.");

const INTO_ITS_SESSION = "You: paste this into the session that opened it, or a new one:";
export const ciStillFails = (pull: Pull) =>
  lines(`${RED} ${pr(pull)} has been failing for an hour.`, INTO_ITS_SESSION, toCopy(`/diagnosing-bugs PR ${pull.number} is failing. Find the cause, fix it and push.`));
export const hasConflict = (pull: Pull) =>
  lines(`${RED} ${pr(pull)} has a conflict, so it can't merge.`, INTO_ITS_SESSION, toCopy(`/resolving-merge-conflicts PR ${pull.number}, as docs/agents/batches.md says`));

export const batchClosed = (batch: Pull, tickets: number) =>
  lines(
    `${GREY} ${batchLink(batch)} has closed with ${tickets} ${tickets === 1 ? "ticket" : "tickets"}.`,
    "You: nothing yet. The full suite is running, and I'll tell you when to merge.",
  );
export const batchReady = (batch: Pull, repo: string) =>
  lines(`${RED} ${batchLink(batch)} is ready to merge.`, "You: read its decisions, then merge.", merge(batch.number, repo, "merge"));
export const suiteFailed = (batch: Pull) => lines(`${GREY} ${batchLink(batch)} failed its tests twice.`, "You: nothing. Claude is trying one fix.");
export const fixWaits = (batch: Pull, fix: Pull, repo: string) =>
  lines(`${RED} Claude's fix for ${batchLink(batch)} works, but it's high risk.`, `You: read ${pr(fix)}, then merge it.`, merge(fix.number, repo, "squash"));
export function ticketTakenOut(batch: Pull, out: Pull[]): string {
  const one = out.length === 1;
  return lines(
    `${GREY} ${out.map(pr).join(" and ")} ${one ? "is" : "are"} being taken out of ${batchLink(batch)}, because the tests fail with ${one ? "it" : "them"}.`,
    `You: nothing. ${one ? "It comes back in the next batch as a high-risk PR" : "They come back in the next batch as high-risk PRs"}.`,
  );
}
export const batchStuck = (batch: Pull) =>
  lines(
    `${RED} ${batchLink(batch)} is stuck. Claude couldn't fix it.`,
    "You: paste this into a new session:",
    toCopy(`/diagnosing-bugs The full suite fails on batch PR ${batch.number}. Find the cause and fix it as docs/agents/batches.md says.`),
  );

const numbered = (steps: string[]) => steps.map((step, i) => `${i + 1}. ${step}`);
export function batchMerged(batch: Pull, tickets: Merged[], next: MaybeNext): string {
  const { shown, left } = thingsToLookAt(tickets);
  const things = shown.map(({ point, pull }) => `   - ${plain(words(point))} (${pr(pull)})`);
  if (left > 0) things.push(`   - ${left} more, in "Look at" of the tickets' own PRs`);
  let start: string;
  if (!next) start = "Start the next ticket, in another new session: it shows you which.";
  else if (next.kind === "ticket") start = `Start the next ticket, in another new session: ${code(`/implement #${next.ticket.number}`)}`;
  else start = `Don't start a ticket yet. ${whyNone(next).replace(/^No ticket can/, "None can")}`;
  return lines(
    `${RED} ${batchLink(batch)} has merged and is going live. The next batch is open.`,
    "You: do these in order.",
    ...numbered([
      ...(things.length > 0 ? [`Once it's live, look at:\n${things.join("\n")}`] : []),
      `Tidy up. In a new session, on Sonnet: ${code("/tidy-issues")}`,
      start,
    ]),
  );
}

/**
 * What is wrong in the smoke test's own words (scripts/smoke.mts): a ❌ line for each, with the page's address. The first, and how many more.
 */
function brokenIn(report: string): string {
  const wrong = [...report.matchAll(/^- ❌ (.*)$/gm)].map(([, line]) => {
    const page = line.match(/^https?:\/\/[^/\s]+(\/\S*): (.*)$/);
    if (page) return `the ${page[1] === "/" ? "home" : page[1].slice(1)} page ${/^opened/.test(page[2]) ? "isn't right" : "didn't load"}`;
    if (line.startsWith("Databases")) return "a database didn't answer";
    return line.startsWith("Version") ? "the new version didn't go live in time" : line;
  });
  if (wrong.length === 0) return "the smoke test stopped before it could test it";
  const more = wrong.length - 1;
  return wrong[0] + (more > 0 ? `, and ${more} more ${more === 1 ? "thing is" : "things are"} wrong` : "");
}
/** The issue and its newest report: its description, or the last comment (.github/workflows/production-smoke.yml). */
export function liveSiteFailed(issue: Issue, report: string): string {
  if (report.startsWith("CI failed on `main`")) {
    return lines(
      `${RED} The new version didn't go live, because ${link(issue.url, "CI failed on main")}. The live site hasn't changed.`,
      "You: paste this into a new session:",
      toCopy("/diagnosing-bugs CI failed on main. Find the cause and fix it."),
    );
  }
  return lines(
    `${RED} ${link(issue.url, "The live site may be broken")}: ${plain(brokenIn(report))}.`,
    "You: paste this into a new session now:",
    toCopy(`Look at issue #${issue.number} and docs/runbooks/rollback.md, and tell me whether to roll back.`),
  );
}

/** "Release 4", from "Spec: Release 4, a team" and its like. Null for a spec that is no release's. */
export const releaseOf = ({ title }: { title: string }) => title.match(/^Spec: (Release \d+[a-z]?|Go-live)\b/)?.[1] ?? null;

/** Every release in docs/ROADMAP.md, in order. One that is built in parts, as 3a, 3b and 3c, is named by its parts. */
function releasesIn(roadmap: string): string[] {
  const releases: string[] = [];
  for (const line of roadmap.split("\n")) {
    const part = line.match(/^\*\*(\d+)([a-z]):/);
    if (part) {
      if (releases.at(-1) === `Release ${part[1]}`) releases.pop();
      releases.push(`Release ${part[1]}${part[2]}`);
    } else if (line.startsWith("## Go-live")) releases.push("Go-live");
    else if (line.startsWith("## ")) releases.push(...[...line.matchAll(/Release \d+[a-z]?(?=:)/g)].map(([name]) => name));
  }
  return releases;
}

/** `planned`: the releases that have an open spec already. */
export function releaseBuilt(release: string, spec: Issue, roadmap: string, planned: string[]): string {
  const all = releasesIn(roadmap);
  const at = all.indexOf(release);
  const next = at < 0 ? undefined : all.slice(at + 1).find((name) => !planned.includes(name));
  const head = `${RED} ${link(spec.url, release)} is built. Next: simplify the code`;
  const simplify = `1. ${code("/improve-codebase-architecture")}`;
  if (!next) return lines(`${head}.`, "You: on Fable, in a new session:", simplify);
  // Its row in "The dates" says so, when a release is too big to grill at once.
  const row = roadmap.split("\n").find((line) => line.startsWith(`| ${next.replace("Release ", "")} |`)) ?? "";
  const steps = [
    ...(row.includes("/wayfinder") ? [code(`/wayfinder ${next}`)] : []),
    code(`/research What ${next} needs from outside services: limits, prices and where data is stored. If it needs none, say so.`),
    code(`/grill-with-docs ${next}`),
    `Read the one-page brief, then type: ${code("Brief approved")}`,
    code("/to-spec"),
    code("/to-tickets"),
  ];
  return lines(
    `${head}, then plan ${next}.`,
    "You: do these in order, on Fable.",
    "In a new session:",
    simplify,
    "In another new session, all in the same one:",
    ...steps.map((step, i) => `${i + 2}. ${step}`),
  );
}

export const toDecide = (issue: Issue) =>
  lines(
    `${RED} There's something for you to decide: ${link(issue.url, issue.title)}`,
    "You: paste this into a new session:",
    toCopy(`Explain issue #${issue.number} simply, and give me your recommendation for each choice.`),
  );

export const specWithoutTickets = (spec: Issue) =>
  lines(
    `${RED} ${link(spec.url, `The spec for ${releaseOf(spec) ?? spec.title.replace(/^Spec:\s*/, "")}`)} is filed, but it has no tickets yet.`,
    "You: paste this into the session that wrote it, or a new one on Fable:",
    toCopy(`/to-tickets #${spec.number}`),
  );

/** One of our own workflows, on no PR (workflow-news.mts). `name` is ours. */
export const workflowFailed = (name: string, url: string) =>
  lines(
    `${RED} ${link(url, `"${name}" failed on GitHub`)}.`,
    "You: paste this into a new session:",
    toCopy(`/diagnosing-bugs The workflow "${name}" failed: ${url}. Find the cause and fix it.`),
  );

/** A comment that calls the owner and has no message of its own: its first sentence, and where it is. */
export function called(pull: Pull, comment: string): string {
  const text = oneLine(words(comment));
  const sentence = text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text;
  return lines(`${RED} ${plain(sentence)}`, link(pull.url, `The comment on ${pull.title}`));
}
