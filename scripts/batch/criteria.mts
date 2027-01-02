// Ticks a ticket's acceptance criteria once its PR is in the batch, and unticks them when it is taken out (docs/agents/batches.md,
// "Your ticket PR"). What it ticked is kept in one comment on that PR: a box that was ticked before is never unticked, and what a
// person changes afterwards stays. It follows nothing that an issue says, and quotes nothing of it, as the repository is public.
import { createHash } from "node:crypto";
import type { GitHub, Pull } from "./github.mts";
import { ticketsOf } from "./rules.mts";

/** `at`: where its tick is in the text. `key`: made from its words, as it may have moved by the time the ticket is taken out. */
type Box = { at: number; ticked: boolean; text: string; key: string };

/** The text with code blocks and comments blanked out, which keeps everything else in its place. */
const shown = (text: string) =>
  text.replace(/^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]*\1[^\n]*$|(?![\s\S]))|`[^`\n]+`|<!--[\s\S]*?-->/gm, (part, fence) =>
    fence || part.startsWith("<!--") ? part.replace(/[^\r\n]/g, " ") : part);

/** The checkboxes under "Acceptance criteria", up to the next heading that isn't a smaller one. */
export function boxesIn(body: string): Box[] {
  const boxes: Box[] = [];
  let level = 0;
  let start = 0;
  for (const line of shown(body).split("\n")) {
    const [, marks, title] = line.match(/^(#{1,6})[ \t]+(.*?)[ \t:]*\r?$/) ?? [];
    if (marks && /^acceptance criteria$/i.test(title)) level = marks.length;
    else if (marks && marks.length <= level) level = 0;
    const [, before, tick, words] = line.match(/^([ \t]*(?:[-*+]|\d+[.)])[ \t]+\[)([ xX])\][ \t]+(\S.*)\r?$/) ?? [];
    if (level > 0 && words) {
      const text = words.trim();
      boxes.push({ at: start + before.length, ticked: tick !== " ", text, key: createHash("sha256").update(text).digest("hex").slice(0, 10) });
    }
    start += line.length + 1;
  }
  return boxes;
}

/** The ticket's text with these criteria ticked or unticked, and nothing else changed. */
export function withTicks(body: string, keys: string[], ticked: boolean): string {
  let text = body;
  for (const box of boxesIn(body)) {
    if (keys.includes(box.key) && box.ticked !== ticked) text = text.slice(0, box.at) + (ticked ? "x" : " ") + text.slice(box.at + 1);
  }
  return text;
}

const HEADING = /^(?:#{1,6} +|\*\*)(?:Acceptance )?criteria not met(?: *$|(?::\*\*|\*\*:?|:)(.*)$)/i;
const SECTION_ENDS = /^(?:#{1,6} |-{3,} *$|\*\*(?!\d)[^*]+\*\*:? *$|🤖|_Generated )/u;

/**
 * The numbers of this ticket's criteria that "Criteria not met" in a PR's description names, counted from the top. `closes`: all the
 * tickets of the PR. Null when a line can't be read for sure: then it is better to tick nothing.
 */
export function notMet(body: string, ticket: number, closes: number[]): number[] | null {
  const lines = shown(body.replace(/\r\n/g, "\n")).split("\n");
  const heading = lines.findIndex((line) => HEADING.test(line));
  if (heading < 0) return [];
  const rest = lines.slice(heading + 1);
  const end = rest.findIndex((line) => SECTION_ENDS.test(line));
  const section = [lines[heading].match(HEADING)![1] ?? "", ...rest.slice(0, end < 0 ? undefined : end)];
  // A line that is indented, or goes on from the one above, only says more about it.
  const items = section.filter((line, i) => line.trim() !== "" && (i === 0 || /^[-*+] /.test(line) || (!/^\s/.test(line) && !section[i - 1].trim())));
  if (items.length === 0) return null;
  if (items.length === 1 && /^(?:[-*+] )?[\s*_]*none\b/i.test(items[0])) return [];

  const numbers: number[] = [];
  for (const item of items) {
    const [, of, list] = item.replace(/^[-*+] +/, "").replace(/[*_]/g, "").match(/^ *(?:#(\d+) +)?(\d+(?:(?: *, *| +and +)\d+)*) *:/i) ?? [];
    if (!list || (of && !closes.includes(Number(of)))) return null;
    if (!of || Number(of) === ticket) numbers.push(...list.match(/\d+/g)!.map(Number));
  }
  return numbers;
}

/** "ticking" until the boxes are known to be ticked, so that a run that stopped halfway is finished with the same ones. */
type State = "ticking" | "ticked" | "unticked";
const markOf = (ticket: number, state: State, keys: string[]) => `<!-- batch: ${[`criteria ${ticket}`, state, ...keys].join(" ")} -->`;

type Context = { github: GitHub; log: (line: string) => void };

/** Looks at every ticket of the batch, and at those taken out of it. One that fails doesn't stop the others: the next run tries again. */
export async function tickCriteria({ github, log }: Context, { tickets, takenOut }: Record<"tickets" | "takenOut", { pull: Pull }[]>): Promise<void> {
  let open: Promise<Set<number>> | undefined;
  /** GitHub counts PRs as issues too, and a PR's description may name one: this list has none. */
  const mayChange = async (ticket: number) =>
    (await (open ??= github.openIssues().then((issues) => new Set(issues.filter(({ ours }) => ours).map(({ number }) => number))))).has(ticket);

  // Those taken out first: the same ticket may be in the batch again with another PR.
  for (const [wanted, pulls] of [[false, takenOut], [true, tickets]] as const) {
    for (const { pull } of pulls) {
      for (const ticket of ticketsOf(pull)) {
        try {
          if (wanted) await tickFor(github, pull, ticket, mayChange);
          else await untickFor(github, pull, ticket, mayChange);
        } catch (error) {
          log(`Couldn't ${wanted ? "tick" : "untick"} the acceptance criteria of issue ${ticket}: ${error}`);
        }
      }
    }
  }
}

type MayChange = (ticket: number) => Promise<boolean>;

/** What the comment on this PR says was done to this ticket. */
async function recordOf(github: GitHub, pull: Pull, ticket: number): Promise<{ id: number; state: State; keys: string[] } | null> {
  const mark = new RegExp(`\\n\\n<!-- batch: criteria ${ticket} (ticking|ticked|unticked)((?: [0-9a-f]+)*) -->$`);
  for (const { id, body } of await github.comments(pull.number)) {
    const found = body.match(mark);
    if (found) return { id, state: found[1] as State, keys: found[2].split(" ").filter(Boolean) };
  }
  return null;
}

async function tickFor(github: GitHub, pull: Pull, ticket: number, mayChange: MayChange): Promise<void> {
  const record = await recordOf(github, pull, ticket);
  if ((record && record.state !== "ticking") || !(await mayChange(ticket))) return;
  const { body } = await github.issue(ticket);
  const boxes = boxesIn(body);
  if (!record && boxes.length === 0) return;
  const due = whatToTick(pull, ticket, boxes);
  const keys = record?.keys ?? due.keys;
  const id = record?.id ?? (await github.comment(pull.number, `Ticking the acceptance criteria of #${ticket}.\n\n${markOf(ticket, "ticking", keys)}`));
  const now = withTicks(body, keys, true);
  if (now !== body) await github.editIssue(ticket, now);
  await github.editComment(id, `${due.says}\n\n${markOf(ticket, "ticked", keys)}`);
}

/** The boxes to tick, and what the PR's comment says of it. */
function whatToTick(pull: Pull, ticket: number, boxes: Box[]): { keys: string[]; says: string } {
  const open = notMet(pull.body, ticket, ticketsOf(pull));
  if (open === null || open.some((number) => number < 1 || number > boxes.length)) {
    const says = `Ticked none of the acceptance criteria of #${ticket}: "Criteria not met" in this PR's description isn't in the form of \`docs/agents/batches.md\`, "Your ticket PR", or names one that isn't there. Tick them by hand.`;
    return { keys: [], says };
  }
  const left = [...new Set(open)].sort((a, b) => a - b);
  const apart = left.length > 0 ? `, apart from ${left.join(", ")}, which this PR says ${left.length > 1 ? "aren't" : "isn't"} met` : "";
  return {
    keys: boxes.filter((box, i) => !box.ticked && !left.includes(i + 1)).map(({ key }) => key),
    says: `Ticked the acceptance criteria of #${ticket}${apart}.`,
  };
}

async function untickFor(github: GitHub, pull: Pull, ticket: number, mayChange: MayChange): Promise<void> {
  const record = await recordOf(github, pull, ticket);
  if (!record || record.state === "unticked" || !(await mayChange(ticket))) return;
  const { body } = await github.issue(ticket);
  const now = withTicks(body, record.keys, false);
  if (now !== body) await github.editIssue(ticket, now);
  await github.editComment(record.id, `Unticked what this PR had ticked in #${ticket}, as it was taken out of the batch.\n\n${markOf(ticket, "unticked", record.keys)}`);
}
