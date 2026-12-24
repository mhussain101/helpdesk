// A search's text (#91), kept apart from search.ts so the browser can use it without the database code.

/** The longest search: the box takes no more, and a longer one in the URL is cut. */
export const LONGEST_SEARCH = 200;

/** A search as it is run and as the URL holds it: control characters and runs of spaces as one space, 200 characters. */
export function searchText(asked: string): string {
  return asked.replace(/[\s\p{Cc}]+/gu, " ").trim().slice(0, LONGEST_SEARCH).trim();
}

/** The different words in a text, in lower case: runs of letters and digits, so every symbol only separates words. */
export function searchWords(text: string): string[] {
  return [...new Set(text.toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) ?? [])];
}

/** Whether a word, however it is written, starts with one of those searched for. */
const isMatch = (word: string, words: string[]) => words.some((searched) => word.toLowerCase().startsWith(searched));

/** Part of a text. match: a word the search found, shown in semibold. */
export type ExcerptPart = { text: string; match?: true };

/** How much of a message comes before the first match (few words fit on a list row's line), and how much in all. */
const BEFORE = 14;
const LONGEST_EXCERPT = 160;

/** The part of a message to show under a ticket found by its text: one line, starting just before the first match. */
export function excerpt(body: string, words: string[]): ExcerptPart[] {
  const text = body.replace(/\s+/gu, " ").trim();
  const matches = [...text.matchAll(/[\p{L}\p{N}\p{M}]+/gu)].filter(([word]) => isMatch(word, words));
  const first = matches[0]?.index ?? 0;
  // From the start of a word, at most BEFORE characters back.
  let start = 0;
  if (first > BEFORE) {
    const space = text.indexOf(" ", first - BEFORE - 1);
    start = space === -1 || space >= first ? first : space + 1;
  }
  let end = text.length;
  if (end - start > LONGEST_EXCERPT) {
    const space = text.lastIndexOf(" ", start + LONGEST_EXCERPT);
    end = space > first ? space : start + LONGEST_EXCERPT;
  }
  const parts: ExcerptPart[] = [];
  const add = (part: string, match = false) => part && parts.push(match ? { text: part, match } : { text: part });
  let at = start;
  if (start > 0) add("…" + text.slice(start, first));
  if (start > 0) at = first;
  for (const { 0: word, index } of matches) {
    if (index + word.length > end) break;
    add(text.slice(at, index));
    add(word, true);
    at = index + word.length;
  }
  add(text.slice(at, end) + (end < text.length ? "…" : ""));
  return parts;
}

/** What a screen reader is told (owner, 24 Dec 2026): "2 tickets and 1 customer found". */
export function foundLine(tickets: number, customers: number): string {
  const counted = (n: number, one: string) => (n ? [`${n} ${one}${n === 1 ? "" : "s"}`] : []);
  const found = [...counted(tickets, "ticket"), ...counted(customers, "customer")];
  return found.length ? `${found.join(" and ")} found` : "No tickets or customers found";
}

/** Whether every word searched for starts a word of this text. */
export const hasEveryWord = (text: string, words: string[]) => {
  const own = searchWords(text);
  return words.every((searched) => own.some((word) => word.startsWith(searched)));
};
