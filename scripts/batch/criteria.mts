// Ticks a ticket's acceptance criteria once its PR is in the batch, and unticks them when it is taken out (docs/agents/batches.md,
// "Your ticket PR"). What it ticked is kept in one comment on that PR: a box that was ticked before is never unticked, and what a
// person changes afterwards stays. It follows nothing that an issue says, and quotes nothing of it, as the repository is public.
import { createHash } from "node:crypto";
import type { Comment, GitHub, Pull } from "./github.mts";
import { DECISIONS_END, ticketsOf } from "./rules.mts";

/**
 * `at`: where its tick is in the text. `key`: made from its words, as it may have moved by the time the ticket is taken out, and from how
 * many boxes above it have the same.
 */
type Box = { at: number; ticked: boolean; text: string; key: string };

/** The text with code blocks and comments blanked out, which keeps everything else in its place. */
const shown = (text: string) =>
  text.replace(/^[ \t]*(?:(?:[-*+>]|\d+[.)])[ \t]+)*(`{3,}|~{3,})[^`\n]*\n[\s\S]*?(?:^[ \t]*\1[`~]*[ \t]*$|(?![\s\S]))|`[^`\n]+`|<!--[\s\S]*?-->|^ {0,3}<!--[\s\S]*/gm, (part, fence) =>
    fence || part.trimStart().startsWith("<!--") ? part.replace(/[^\r\n]/g, " ") : part);

/** The checkboxes under "Acceptance criteria", up to the next heading that isn't a smaller one. */
export function boxesIn(body: string): Box[] {
  const boxes: Box[] = [];
  let level = 0;
  let start = 0;
  for (const line of shown(body).split("\n")) {
    const [, marks, title = ""] = line.match(/^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t:#]*\r?$/) ?? [];
    if (marks && /^acceptance criteria$/i.test(title)) level = marks.length;
    else if (marks && marks.length <= level) level = 0;
    const [, before, tick, words] = line.match(/^([ \t]*(?:[-*+]|\d+[.)])[ \t]+\[)([ xX])\][ \t]+(\S.*)\r?$/) ?? [];
    if (level > 0 && words) {
      const text = words.trim();
      const same = boxes.filter((box) => box.text === text).length;
      boxes.push({ at: start + before.length, ticked: tick !== " ", text, key: createHash("sha256").update(`${same} ${text}`).digest("hex").slice(0, 10) });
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

/** What may be meant as the heading, whatever its marks, and how it has to be written. In backticks, it is only talked about. */
const isMeant = (line: string) => /^[^a-z`]*(?:acceptance )?criteria not met\b/i.test(line.replace(/[*_]/g, "").replace(/\s+/g, " "));
const HEADING = /^ {0,3}(?:(#{1,6}) +|\*\*)(?:acceptance )?criteria not met(?:[ #]*$|(?::\*\*|\*\*:?|:)(.*)$)/i;
/** "2: why", "2 and 3: why" or "#570 2: why", with or without a bullet. */
const ITEM = /^(?:#(\d+) +)?(\d+(?:(?: *, *| +and +)\d+)*) *:(.*)$/i;
/** Something like another item, where none can be read: "3:", or a line that starts with a number. "10:30" in a line isn't. */
const LIKE_ITEM = /\d *:(?!\d)|^\s+(?:[-*+] +)?[`#(]*\d|^[`#(]*\d/;

/**
 * The numbers of this ticket's criteria that "Criteria not met" in a PR's description names, counted from the top. `closes`: all the
 * tickets of the PR. Null when it can't be read for sure: then it is better to tick nothing.
 */
export function notMet(body: string, ticket: number, closes: number[]): number[] | null {
  const lines = shown(body.replace(/\r\n/g, "\n")).split("\n");
  const meant = lines.flatMap((line, i) => (isMeant(line) ? [i] : []));
  if (meant.length === 0) return [];
  const heading = lines[meant[0]].match(HEADING);
  if (meant.length > 1 || !heading) return null;
  const [, marks, onIt = ""] = heading;
  const rest = lines.slice(meant[0] + 1);
  // A smaller heading, or one that names a ticket, doesn't end it, and can't be read.
  const end = rest.findIndex((line) => DECISIONS_END.test(line) && !/^(?:#+ +|\*\*)#\d/.test(line) && !(marks && (line.match(/^#+/)?.[0].length ?? 0) > marks.length));
  const section = [onIt, ...rest.slice(0, end < 0 ? undefined : end)];
  const written = section.filter((line) => line.trim() !== "");
  if (written.length === 1 && /^[\s*_-]*none[\s.*_]*$/i.test(written[0])) return [];

  const numbers: number[] = [];
  for (const [i, line] of section.entries()) {
    if (line.trim() === "") continue;
    const [, of, list, why] = line.trim().replace(/^[-*+] +/, "").replace(/[*_]/g, "").match(ITEM) ?? [];
    if (list) {
      if (LIKE_ITEM.test(`: ${why}`) || (of && !closes.includes(Number(of)))) return null;
      if (!of || Number(of) === ticket) numbers.push(...list.match(/\d+/g)!.map(Number));
    } else {
      // Else it has to say more about the item above: indented, or the same paragraph.
      const goesOn = /^\s/.test(line) || (!/^[-*+#] ?/.test(line) && section[i - 1]?.trim());
      if (!goesOn || LIKE_ITEM.test(line) || !section.slice(0, i).some((above) => above.trim())) return null;
    }
  }
  return written.length > 0 ? numbers : null;
}

/** "ticking" until the boxes are known to be ticked, so that a run that stopped halfway is finished with the same ones. */
type State = "ticking" | "ticked" | "unticked";
/** What the comment on a PR says was done to one of its tickets. `what`: "the acceptance criteria of #12, apart from 2, …". */
type Ticks = { id: number; state: State; what: string; keys: string[] };
/** A PR's ticket, which is in the batch or `out` of it. */
type Entry = { pull: Pull; ticket: number; out: boolean; record: Ticks | null };
const textOf = (ticket: number, { state, what, keys }: Omit<Ticks, "id">) =>
  `${state[0].toUpperCase()}${state.slice(1)} ${what}\n\n<!-- batch: ${[`criteria ${ticket}`, state, ...keys].join(" ")} -->`;
function recordIn(comments: Comment[], ticket: number): Ticks | null {
  const text = new RegExp(`^\\w+ ([\\s\\S]*)\\n\\n<!-- batch: criteria ${ticket} (ticking|ticked|unticked)((?: [0-9a-f]+)*) -->$`);
  for (const { id, body } of comments) {
    const [, what, state, keys] = body.match(text) ?? [];
    if (state) return { id, what, state: state as State, keys: keys.split(" ").filter(Boolean) };
  }
  return null;
}

/** Looks at every ticket of the batch, and at those taken out of it. One that can't be changed doesn't stop the others: the next run tries again. */
export async function tickCriteria(
  { github, log }: { github: GitHub; log: (line: string) => void }, { tickets, takenOut }: { tickets: { pull: Pull }[]; takenOut: { pull: Pull }[] },
): Promise<void> {
  const entriesOf = async (pull: Pull, out: boolean): Promise<Entry[]> => {
    const comments = await github.comments(pull.number);
    return ticketsOf(pull).map((ticket) => ({ pull, ticket, out, record: recordIn(comments, ticket) }));
  };
  // Those taken out first: the same ticket may be in the batch again with another PR.
  const entries = (await Promise.all([...takenOut.map(({ pull }) => entriesOf(pull, true)), ...tickets.map(({ pull }) => entriesOf(pull, false))])).flat();
  const due = entries.filter(({ out, record }) => (out ? record && record.state !== "unticked" && record.keys.length > 0 : !record || record.state === "ticking"));
  if (due.length === 0) return;
  // GitHub counts PRs as issues too, and a PR's description may name one: this list has none.
  const ours = new Set((await github.openIssues()).filter((issue) => issue.ours).map(({ number }) => number));
  for (const entry of due.filter(({ ticket }) => ours.has(ticket))) {
    const others = entries.filter((other) => other !== entry && other.ticket === entry.ticket);
    await (entry.out ? untick : tick)(github, entry, others).catch((error) =>
      log(`Couldn't ${entry.out ? "untick" : "tick"} the acceptance criteria of issue ${entry.ticket}: ${error}`));
  }
}

/** The boxes that these PRs ticked, or would have if another hadn't first. */
const tickedBy = (entries: Entry[]) => new Set(entries.flatMap(({ record }) => (record && record.state !== "unticked" ? record.keys : [])));

async function tick(github: GitHub, entry: Entry, others: Entry[]): Promise<void> {
  const { pull, ticket } = entry;
  const { body } = await github.issue(ticket);
  if (!entry.record) {
    const boxes = boxesIn(body);
    if (boxes.length === 0) return;
    const ticking = { state: "ticking" as const, ...whatToTick(pull, ticket, boxes, tickedBy(others)) };
    entry.record = { id: await github.comment(pull.number, textOf(ticket, ticking)), ...ticking };
  }
  await change(github, entry, body, withTicks(body, entry.record.keys, true), { ...entry.record, state: "ticked" });
}

async function untick(github: GitHub, entry: Entry, others: Entry[]): Promise<void> {
  const { body } = await github.issue(entry.ticket);
  const stay = tickedBy(others.filter(({ out }) => !out));
  const now = withTicks(body, entry.record!.keys.filter((key) => !stay.has(key)), false);
  await change(github, entry, body, now, { ...entry.record!, state: "unticked", what: `what this PR had ticked in #${entry.ticket}, as it was taken out of the batch.` });
}

/** The ticket first: if that fails, the comment still says what is left to do. */
async function change(github: GitHub, entry: Entry, before: string, now: string, record: Ticks): Promise<void> {
  if (now !== before) await github.editIssue(entry.ticket, now);
  await github.editComment(record.id, textOf(entry.ticket, record));
  entry.record = record;
}

/** `already`: the boxes that another PR ticked. They are this one's too, and stay when only the other is taken out. */
function whatToTick(pull: Pull, ticket: number, boxes: Box[], already: Set<string>): Pick<Ticks, "what" | "keys"> {
  const open = notMet(pull.body, ticket, ticketsOf(pull));
  if (open === null || open.some((number) => number < 1 || number > boxes.length)) {
    const what = `none of the acceptance criteria of #${ticket}: "Criteria not met" in this PR's description isn't in the form of \`docs/agents/batches.md\`, "Your ticket PR", or names one that isn't there. Tick them by hand.`;
    return { keys: [], what };
  }
  const left = [...new Set(open)].sort((a, b) => a - b);
  const apart = left.length > 0 ? `, apart from ${left.join(", ")}, which this PR says ${left.length > 1 ? "aren't" : "isn't"} met` : "";
  return {
    keys: boxes.filter((box, i) => (!box.ticked || already.has(box.key)) && !left.includes(i + 1)).map(({ key }) => key),
    what: `the acceptance criteria of #${ticket}${apart}.`,
  };
}
