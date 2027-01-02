// Tells the owner in Slack, once each, what messages.mts words. The automation keeps nothing between runs, so what Slack was told is
// kept in a comment on the newest batch PR, and goes along to the next one. Slack being down, slow or not set up stops nothing: what it
// didn't take is tried again on each run, in new words, for as long as it is still so.
import type { Comment, GitHub, Pull } from "./github.mts";
import { RED } from "./messages.mts";

/** Null when Slack took it, else why not, and whether it answered at all. It never says where it was sent: that address is the secret. */
export type Send = (message: string) => Promise<{ problem: string; answered: boolean } | null>;

export function connectSlack({ webhook, owner, fetch: post = fetch, timeoutMs = 10_000 }: { webhook: string; owner?: string; fetch?: typeof fetch; timeoutMs?: number }): Send {
  const tag = /^[UW][A-Z0-9]+$/.test(owner ?? "") ? `${RED} <@${owner}>` : RED;
  return async (message) => {
    const text = message.replace(RED, tag);
    try {
      const response = await post(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // `verbatim`: nothing in a title becomes a link or a tag by itself. `text` is for the notification.
        body: JSON.stringify({ text, blocks: [{ type: "section", text: { type: "mrkdwn", text, verbatim: true } }], unfurl_links: false, unfurl_media: false }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      return response.ok ? null : { problem: `it answered ${response.status}`, answered: true };
    } catch (error) {
      // Only its name: its message can have the address in it.
      return { problem: `it didn't answer (${error instanceof Error ? error.name : "unknown"})`, answered: false };
    }
  };
}

type Words = () => string | Promise<string>;
/** What one run found to be so, in order. Each run finds it again for as long as it is, so a message that got lost is still sent. Written down first and sent at the end, so that Slack can't get in the way of the run. */
export type News = {
  /** Says this once: `key` names what happened. With `afterMinutes`, only if it is still so that long after it was first seen. */
  tell(key: string, words: Words, options?: { afterMinutes?: number }): void;
  /** What these keys name is over, so if it happens again it is said again. */
  forget(isOver: (key: string) => boolean): void;
  found: Map<string, { words: Words; afterMinutes: number }>;
  over: ((key: string) => boolean)[];
};
export function startNews(): News {
  const found: News["found"] = new Map();
  const over: News["over"] = [];
  return {
    found, over,
    tell: (key, words, { afterMinutes = 0 } = {}) => void found.set(key, { words, afterMinutes }),
    forget: (isOver) => void over.push(isOver),
  };
}

/** Said already, unless it `waits` for its time or is `unsent`. `at`: when it was first seen, or due. */
type Told = { at: string; waits?: true; unsent?: true };
type Ledger = Record<string, Told>;

/** More than a fortnight's. Together they stay well below GitHub's limit for a comment. */
const KEPT = 500;

const LEDGER = /<!-- batch: slack-told (\{[\s\S]*\}) -->/;
// As \u003c and so on, the comment can't be ended, tag anyone or link an issue.
const hidden = (ledger: Ledger) =>
  `<!-- batch: slack-told ${JSON.stringify(ledger).replace(/[<>@#]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`)} -->`;
const bodyOf = (ledger: Ledger) => `For the automation: what Slack was told, so that it says nothing twice (\`scripts/batch/slack.mts\`).\n\n${hidden(ledger)}`;

function readLedger(body: string): Ledger | null {
  try {
    return JSON.parse(body.match(LEDGER)?.[1] ?? "null") as Ledger | null;
  } catch {
    return null;
  }
}
async function ledgerOn(github: GitHub, batch: Pull): Promise<{ comment: Comment; ledger: Ledger } | null> {
  for (const comment of await github.comments(batch.number)) {
    const ledger = readLedger(comment.body);
    if (ledger) return { comment, ledger };
  }
  return null;
}

type Options = { github: GitHub; send: Send | null; now: Date; log: (line: string) => void };

/**
 * Sends what is new. `batches`: newest first. `complete`: the run could read everything, so what it didn't mention isn't so any more.
 * The first run with Slack set up only writes down what there is.
 */
export async function sendNews({ github, send, now, log }: Options, batches: Pull[], news: News, complete: boolean): Promise<void> {
  const home = batches[0];
  if (!home) return;
  // A new batch has none yet: it is on the one before.
  const recent = batches.slice(0, 2);
  if (!send) {
    // So that switching it on again says nothing about the time between.
    for (const batch of recent) {
      const old = await ledgerOn(github, batch);
      if (old) await github.editComment(old.comment.id, "Slack isn't set up any more, so what it was told is no longer kept here.");
    }
    return;
  }

  const here = await ledgerOn(github, home);
  const before = here ?? (recent[1] ? await ledgerOn(github, recent[1]) : null);
  const ledger: Ledger = { ...before?.ledger };
  let id = here?.comment.id ?? null;
  let saved = here ? hidden(here.ledger) : "";
  const save = async () => {
    if (hidden(ledger) === saved) return;
    if (id === null) id = await github.comment(home.number, bodyOf(ledger));
    else await github.editComment(id, bodyOf(ledger));
    saved = hidden(ledger);
  };
  const at = now.toISOString();

  if (!before) {
    // Something it couldn't read would count as new next time.
    if (!complete) return log("Slack: not everything could be read, so it starts with the next run.");
    for (const key of news.found.keys()) ledger[key] = { at };
    await save();
    return log("Slack: switched on. It is told what happens from now on.");
  }

  for (const key of Object.keys(ledger)) {
    // Unsent, and no longer so: a command for a PR that has merged meanwhile would only mislead.
    const tooLate = complete && ledger[key].unsent && !news.found.has(key);
    if (tooLate || news.over.some((isOver) => isOver(key))) delete ledger[key];
  }
  for (const [key, { afterMinutes }] of news.found) {
    const told = ledger[key];
    if (!told && afterMinutes > 0) ledger[key] = { at, waits: true };
    else if (!told || (told.waits && now.getTime() - new Date(told.at).getTime() >= afterMinutes * 60_000)) ledger[key] = { at, unsent: true };
  }
  if (complete) {
    const old = Object.keys(ledger).filter((key) => !news.found.has(key));
    old.sort((a, b) => ledger[a].at.localeCompare(ledger[b].at));
    for (const key of old.slice(0, Math.max(0, Object.keys(ledger).length - KEPT))) delete ledger[key];
  }

  // Before sending: if GitHub doesn't take it, nothing is sent that the next run wouldn't know of.
  await save();
  for (const [key, { words }] of news.found) {
    if (!ledger[key].unsent) continue;
    let refused: Awaited<ReturnType<Send>>;
    try {
      refused = await send(await words());
    } catch (error) {
      log(`Slack: couldn't word "${key}", so the next run tries again: ${error}`);
      continue;
    }
    if (refused) {
      log(`Slack: ${refused.problem} to "${key}", so the next run tries again.`);
      // Then it won't answer to the rest either.
      if (!refused.answered) return;
      continue;
    }
    ledger[key] = { at: ledger[key].at };
    await save();
  }
}
