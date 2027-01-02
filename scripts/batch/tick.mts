// One look at the open batch and everything into it, doing whatever is due (docs/adr/0013-risk-levels-and-batches-that-run-
// themselves.md). It keeps nothing between runs: what it did shows on GitHub, so a run that is late, lost or repeated does
// no harm. What it finds for Slack goes out at the end of the run (slack.mts). .github/workflows/batch.yml runs it whenever
// something may have changed, and twice an hour in case GitHub didn't say.
import { readSeen } from "../claude-hooks/read-tickets.mts";
import { type Next, nextTicket } from "../claude-hooks/ticket-rules.mts";
import { tickCriteria } from "./criteria.mts";
import type { Git } from "./git.mts";
import type { GitHub, Pull, Run } from "./github.mts";
import { findIssueNews } from "./issue-news.mts";
import { BLOCKED, blockedIn, faultsOf, MERGED, missingFrom } from "./issues.mts";
import {
  batchClosed, batchMerged, batchReady, batchStuck, called, ciFailed, ciStillFails, fixWaits, hasConflict, pullMerged, pullOpened, pullReady, suiteFailed,
  ticketTakenOut,
} from "./messages.mts";
import { sayWhatIsMissing } from "./missing.mts";
import { riskOf, type Risk } from "./risk.mts";
import {
  AGAIN, batchBody, behind, CHANGE_A_DECISION, closesBecause, type Decision, decisionList, failuresIn, firstBody, FIX, isDecisionLog, mayMerge, type Merged, newDecisions,
  nextBatch, PREVIEW, readRepeated, type Result, REVERT, ticketsOf, whatToLookAt,
} from "./rules.mts";
import { type News, type Send, sendNews, startNews } from "./slack.mts";
import { findWorkflowNews } from "./workflow-news.mts";

export type Context = {
  github: GitHub;
  git: Git;
  now: Date;
  /** The repository variable AUTO_MERGE is "on". Anything else: say what would have merged, and merge nothing. */
  autoMerge: boolean;
  /** The owner's GitHub name, to call them on the batch PR. */
  owner: string;
  repo: string;
  log: (line: string) => void;
  /** Tells the owner in Slack. Left out when it isn't set up. */
  slack?: Send;
  /** The tickets that the project board says are started. Left out without a token for it. */
  onBoard?: () => Promise<number[]>;
};
/** One run: what it finds for Slack, and the next ticket, which is only looked up when a message names it. */
type Look = Context & { news: News; next: () => Promise<Next | null> };

const LABELS: Record<Risk, string> = { high: "risk: high", low: "risk: low" };
/** On a closed batch: the owner looks for it to know which batch to merge. */
const CLOSED = "batch-closed";
/** On a ticket's issue until it is merged into the open batch: still to be triaged, built or decided. */
const WAITING = ["needs-triage", "ready-for-agent", "ready-for-human"];
/** On the issue about a batch's repeated mistakes, with "ready-for-human". */
const ADMIN = "admin";
/** The workflow in which Claude looks for a mistake made in more than one of a batch's PRs. */
const LOOK_FOR_REPEATED = "repeated-mistakes.yml";
/** "2026-12-29-2", from "batch/2026-12-29-2". */
const nameOf = (batch: Pull) => batch.head.slice("batch/".length);
const mends = (pull: Pull) => pull.automatic && (pull.head.startsWith(FIX) || pull.head.startsWith(REVERT));
/** How long a review that openAutomatic started may take to show up in GitHub's list of runs. */
const JUST_OPENED = 10 * 60_000;
const isRevert = (pull: Pull) => pull.automatic && pull.head.startsWith(REVERT);
const reverted = (pull: Pull) => [...pull.body.matchAll(/<!-- takes out PR (\d+) -->/g)].map((m) => Number(m[1]));

export async function tick(context: Context): Promise<void> {
  let next: Promise<Next | null> | undefined;
  const look: Look = { ...context, news: startNews(), next: () => (next ??= findNext(context)) };
  let complete = false;
  try {
    complete = await lookAtAll(look);
  } finally {
    // Whatever goes wrong with Slack, the batches carry on.
    await tellSlack(look, complete).catch((error) => context.log(`Slack: the next run tries again: ${error}`));
  }
}

async function tellSlack({ github, slack, news, now, log }: Look, complete: boolean): Promise<void> {
  if (slack) {
    await findIssueNews({ github, news, now }).catch((error) => {
      complete = false;
      log(`Slack: couldn't read the issues: ${error}`);
    });
    await findWorkflowNews({ github, news, now }).catch((error) => {
      complete = false;
      log(`Slack: couldn't read the workflows' runs: ${error}`);
    });
  }
  await sendNews({ github, send: slack ?? null, now, log }, await github.batches(), news, complete);
}

/** As a new session and `/implement` find it. Null when GitHub didn't say: the message then goes without. */
async function findNext({ github, onBoard, log }: Context): Promise<Next | null> {
  try {
    const started = (await onBoard?.().catch((error) => void log(`Couldn't read the board: ${error}`))) ?? [];
    return nextTicket(await readSeen(github, await github.openPulls(), started));
  } catch (error) {
    log(`Couldn't tell the next ticket: ${error}`);
    return null;
  }
}

/** False when no batch is open: then it hasn't looked at the PRs. */
async function lookAtAll(context: Look): Promise<boolean> {
  const { github, log } = context;
  const batches = await github.batches();
  let batch = batches[0];
  if (!batch?.open) {
    // A batch closed without merging was the owner's choice: they say when to start again.
    if (!batch?.mergedAt) {
      log("No batch is open, and the last one didn't merge: nothing to do.");
      return false;
    }
    batch = await openNext(context, batch);
  }
  // Not worth holding the open batch up for: the next run tries again.
  const last = batches.find((pull) => pull.mergedAt);
  if (last) {
    context.news.tell(`batch-merged ${last.number}`, async () =>
      batchMerged(last, (await mergedInto(context, last)).tickets.map((t) => t.merged), await context.next()));
    await askWhatRepeated(context, last).catch((error) => log(`Couldn't ask what went wrong more than once: ${error}`));
  }

  if (context.slack) await findNotBroughtBack(context, batch);
  // Without the list, each is set again, which changes nothing when it is right already.
  const previews = await github.previewBranches().catch((error) => (log(`Couldn't list the preview branches: ${error}`), new Map<string, string>()));
  const problems: unknown[] = [];
  let merges = 0;
  for (const pull of (await github.openPulls()).filter((pull) => pull.base === batch.head)) {
    // One PR that can't be read doesn't stop the others, or the batch.
    const didMerge = await lookAt(context, batch, pull, previews).catch((error) => void problems.push(error));
    if (didMerge) merges++;
  }

  await dropPreviews(context, previews).catch((error) => log(`Couldn't delete the preview branches that are done with: ${error}`));

  // GitHub may take a moment to move the batch PR on after a merge, and its old commit's suite says nothing about the new one.
  batch = await github.pull(batch.number, merges > 0 ? { otherThan: batch.sha } : {});
  if (batch.open) await runBatch(context, batch);
  if (problems.length > 0) throw new AggregateError(problems, `${problems.length} PR(s) couldn't be looked at: ${problems.join("; ")}`);
  return true;
}

/** Fills in the batch PR, closes it when it is time, and once closed sees its suite through. */
async function runBatch(context: Look, batch: Pull): Promise<void> {
  const { github, log } = context;
  const merged = await mergedInto(context, batch);
  const decisions = await decisionsIn(context, batch);
  await fillIn(context, batch, merged, decisions);
  if (merged.takenOut.length > 0) findTakenOut(context, batch, merged.takenOut.map(({ pull }) => pull));
  merged.tickets.forEach(({ pull }, i) => context.news.tell(`merged ${pull.number}`, async () => pullMerged(pull, i + 1, await context.next())));
  // Not worth stopping the batch for: the next run tries again.
  await labelIssues(context, merged).catch((error) => log(`Couldn't read the issues to label: ${error}`));
  await tickCriteria(context, merged).catch((error) => log(`Couldn't tick the acceptance criteria: ${error}`));

  if (batch.draft) {
    const because = closesBecause(merged.tickets.map(({ pull }) => pull.mergedAt!), context.now);
    if (!because) return log(`${batch.title} stays open: ${merged.tickets.length} merged.`);
    await github.markReady(batch.number);
    log(`Closed ${batch.title}: ${because}.`);
    const missed = (await github.openPulls()).filter((pull) => pull.base === batch.head && !mends(pull));
    const those = missed.length > 0 ? `\n\nThese miss it, and move to the next one:\n${missed.map((p) => `- [PR ${p.number}](${p.url}): ${p.title}`).join("\n")}` : "";
    await once(context, batch, "closed", `This batch is closed, as ${because}. The full suite is running.${those}`);
  }
  context.news.tell(`closed ${batch.number}`, () => batchClosed(batch, merged.tickets.length));
  // Apart from the closing itself, so that a batch closed by hand, or by a run that stopped halfway (30 Dec 2026), gets it too.
  // Not worth stopping the suite for: the next run tries again.
  if (!batch.labels.includes(CLOSED)) {
    await github.setLabels(batch.number, [CLOSED], []).catch((error) => log(`Couldn't label ${batch.title}: ${error}`));
  }
  await runSuite(context, batch, merged, decisions);
}

/** A ticket that couldn't be brought back is called out only as its batch opens, so for Slack it is read from that comment. */
async function findNotBroughtBack({ github, news }: Look, batch: Pull): Promise<void> {
  for (const { body } of await github.comments(batch.number)) {
    const [, text, key] = body.match(/^@\S+ ([\s\S]*)\n\n<!-- batch: (again-\d+) -->$/) ?? [];
    if (key) news.tell(`${key} ${batch.number}`, () => called(batch, text));
  }
}

/** After a batch merged: opens the next one, and moves what missed it across. */
async function openNext(context: Look, last: Pull): Promise<Pull> {
  const { github, git, log } = context;
  const { branch, title } = nextBatch(context.now, (await github.batches()).map((batch) => batch.head));
  // GitHub opens no PR without a commit to show.
  await github.startBranch(branch, `Start ${title.toLowerCase()}`);
  const batch = await github.createPull({ title, body: firstBody, head: branch, base: "main", draft: true });
  log(`Opened ${title}.`);
  // GitHub Actions opens it, so it isn't in the owner's own list of PRs. Not worth stopping for: the rest happens only now.
  await github.assign(batch.number, context.owner).catch((error) => log(`Couldn't assign ${title} to ${context.owner}: ${error}`));

  // GitHub points a PR at main when the batch it was for is merged and deleted.
  for (const pull of await github.openPulls()) {
    if (pull.head.startsWith("batch/") || (pull.base !== "main" && pull.base !== last.head)) continue;
    await github.edit(pull.number, { base: branch });
    log(`Moved PR ${pull.number} to ${title}.`);
  }

  const { takenOut } = await mergedInto(context, last);
  for (const { pull } of takenOut) {
    const head = `${AGAIN}${pull.number}-${nameOf(batch)}`;
    if (!git.again(branch, head, pull.mergeCommit!)) {
      await tellOwner(context, batch, `again-${pull.number}`, `[PR ${pull.number}](${pull.url}) (${pull.title}) was taken out of the last batch, and no longer applies by itself. Ask Claude to bring it back.`);
      continue;
    }
    const body = `This is [PR ${pull.number}](${pull.url}) again. It was taken out of [the last batch](${last.url}) because the full suite failed, and nothing in it has changed yet. **Find out why it failed before merging it.**\n\n${pull.body}`;
    await openAutomatic(context, { title: pull.title, body, head, base: branch }, { review: true });
  }
  return batch;
}

/** Has Claude look, once for each merged batch, for a mistake made in more than one of its PRs. The comment says that it was asked. */
async function askWhatRepeated({ github, log }: Context, last: Pull): Promise<void> {
  const key = "repeated";
  if (await hasSaid(github, last, key)) return;
  // GitHub may have started it though it said that it didn't.
  if (!(await github.isRunning(LOOK_FOR_REPEATED, last.head))) await github.dispatch(LOOK_FOR_REPEATED, { batch: last.head });
  await github.comment(last.number, `Claude now looks for mistakes made more than once in this batch. If there are any, it files one issue for you.\n\n${mark(key)}`);
  log(`Asked what went wrong more than once in ${last.title}.`);
}

/** Files the one issue about a merged batch's repeated mistakes, if Claude found any (.github/workflows/repeated-mistakes.yml). */
export async function fileRepeated({ github, log }: Context, batchBranch: string, answer: string): Promise<void> {
  const batch = (await github.batches()).find((pull) => pull.mergedAt && pull.head === batchBranch);
  if (!batch) throw new Error(`${batchBranch} hasn't merged.`);
  const merged = (await github.closedPulls(batch.head)).filter((pull) => pull.mergedAt);
  const repeated = readRepeated(answer, merged.map((pull) => pull.number));
  if (!repeated) throw new Error("Claude gave no clear answer, so nothing is filed.");
  if (repeated.length === 0) return log(`Nothing went wrong more than once in ${batch.title}.`);
  const key = mark(`repeated ${batch.head}`);
  if ((await github.filedWith(ADMIN)).some((body) => body.includes(key))) return log(`The issue for ${batch.title} is there already.`);

  const oneLine = (text: string) => text.trim().replace(/\s+/g, " ");
  const mistakes = repeated.map(({ mistake, prs, check }) => {
    const where = merged.filter((pull) => prs.includes(pull.number)).map((pull) => `- [PR ${pull.number}](${pull.url}): ${pull.title}`);
    return `## ${oneLine(mistake)}\n\n${where.join("\n")}\n\n**What would stop it:** ${oneLine(check)}`;
  });
  const number = await github.createIssue({
    title: `What went wrong more than once in ${batch.title.toLowerCase()}`,
    body: `Claude read the reviews of the PRs in [${batch.title}](${batch.url}). For each mistake, decide whether to add the check.\n\n${mistakes.join("\n\n")}\n\n${key}`,
    type: "Task",
    labels: [ADMIN, "ready-for-human"],
  });
  log(`Filed issue ${number}: ${repeated.length} went wrong more than once in ${batch.title}.`);
}

/** A PR made with the workflow's token starts nothing by itself, so its CI (the full suite) and review are asked for. */
async function openAutomatic({ github, log }: Context, pull: { title: string; body: string; head: string; base: string }, { review }: { review: boolean }) {
  const made = await github.createPull(pull);
  await github.dispatch("ci.yml", {}, pull.head);
  if (review) await github.dispatch("claude-code-review.yml", { pr: String(made.number) });
  log(`Opened PR ${made.number}: ${pull.title}.`);
  return made;
}

/** Labels a ticket PR, merges it if it may, and says on it what it waits for. True if it merged. */
async function lookAt(context: Look, batch: Pull, found: Pull, previews: Map<string, string>): Promise<boolean> {
  const { github, log } = context;
  const pull = await github.pull(found.number);
  if (!pull.open) return false;
  const revert = isRevert(pull);

  const { reasons } = riskOf(await github.files(pull.number));
  if (pull.automatic && pull.head.startsWith(AGAIN)) reasons.push("Taken out of the last batch: its full suite failed");
  if (await github.labelledByPerson(pull.number, LABELS.high)) reasons.push("Raised by you or Claude");
  const risk: Risk = reasons.length > 0 ? "high" : "low";
  const other = LABELS[risk === "high" ? "low" : "high"];
  await github.setLabels(
    pull.number,
    pull.labels.includes(LABELS[risk]) ? [] : [LABELS[risk]],
    pull.labels.includes(other) ? [other] : [],
  );

  const review = await github.verdict(pull.sha);
  if (review === "none" && !pull.draft) await reviewAgain(context, pull);
  const ci = await github.checks(pull.sha);
  const missedBatch = !batch.draft && !mends(pull);
  const gate = mayMerge({
    risk, revert, review, ci, missedBatch,
    draft: pull.draft,
    // What mends a batch is no ticket, so its description isn't checked.
    decisions: mends(pull) ? "passed" : await github.decisionsCheck(pull.sha),
    ticket: mends(pull) ? "passed" : await github.ticketCheck(pull.sha),
    openComments: await github.openComments(pull.number),
    conflicts: pull.conflicts ?? false,
  });

  let next: string;
  let didMerge = false;
  if (!gate.merge) next = `It waits for ${gate.waitsFor}.`;
  else if (!context.autoMerge) next = "**It would have merged by itself now.** Automatic merging is off, so you merge it.";
  else {
    const refused = await github.merge(pull);
    if (refused === null) {
      didMerge = true;
      next = "It merged by itself.";
      // GitHub starts nothing on this merge, so ask for what a merge by a person starts.
      await github.dispatch("neon-preview-cleanup.yml", { branch: pull.head });
    } else next = `It should have merged by itself, but GitHub refused: ${refused}`;
  }
  log(`PR ${pull.number}, ${risk} risk. ${next}`);
  if (risk === "high" && !didMerge) next += ` ${await showPreview(context, pull, previews)}`;
  const why = reasons.length > 0 ? `\n\n${reasons.map((reason) => `- ${reason}`).join("\n")}` : "";
  await sticky(context, pull, `**${risk === "high" ? "High" : "Low"} risk.** ${next}${why}`);
  const forOwner = risk === "high" ? ci === "passed" && review === "passed" && pull.conflicts === false && !missedBatch : gate.merge && !context.autoMerge;
  // What mends a batch has messages of its own (mend), and a draft isn't ready for anyone.
  if (!didMerge && !mends(pull) && !pull.draft) findPullNews(context, pull, { risk, ci, forOwner });
  return didMerge;
}

/** What Slack tells of an open ticket PR. */
function findPullNews({ news, next, repo, autoMerge }: Look, pull: Pull & { conflicts: boolean | null }, { risk, ci, forOwner }: { risk: Risk; ci: Result; forOwner: boolean }): void {
  const { number, sha } = pull;
  const [failed, stillFails, conflict] = [`ci ${number}`, `ci-hour ${number}`, `conflict ${number}`];
  news.tell(`opened ${number}`, async () => pullOpened(pull, risk, autoMerge, await next()));
  // Once for each commit: after a new one, the owner has something new to test.
  if (forOwner) news.tell(`ready ${number} ${sha}`, () => pullReady(pull, risk, repo));

  // While CI runs again, or GitHub hasn't worked out the conflicts, neither is over.
  if (ci === "passed") news.forget((key) => key === failed || key === stillFails);
  if (ci === "failed") {
    news.tell(failed, () => ciFailed(pull));
    news.tell(stillFails, () => ciStillFails(pull), { afterMinutes: 60 });
  }
  if (pull.conflicts === false) news.forget((key) => key === conflict);
  if (pull.conflicts) news.tell(conflict, () => hasConflict(pull));
}

/**
 * Has Vercel make a preview of a high-risk PR's newest commit, and says where it is. Vercel deploys on the push, before the risk is
 * known, so vercel.json turns every PR's own branch off and this copies the high-risk ones to a branch that is on. Only ever for the
 * PRs of openPulls, which leaves forks out: Vercel would build a fork's code here with our previews' secrets, without asking the owner.
 * The PR's number, not its branch, names the copy: Vercel cuts a long branch name short in the address, and we couldn't tell what it is.
 */
async function showPreview({ github, log }: Context, pull: Pull, previews: Map<string, string>): Promise<string> {
  const branch = PREVIEW + pull.number;
  try {
    if (previews.get(branch) !== pull.sha) await github.setPreviewBranch(branch, pull.sha);
    return `Its preview is https://helpdesk-git-${branch.replace("/", "-")}-m1-09fa.vercel.app once the **Vercel** check below has passed.`;
  } catch (error) {
    // The PR can still be reviewed and merged, and the next run tries again.
    const why = error instanceof Error ? error.message : String(error);
    log(`PR ${pull.number}: no preview. ${why}`);
    return `It has no preview of this commit: ${why}`;
  }
}

/**
 * Deletes the preview branches, and their Neon branches, of PRs that closed or are low risk after all. The label says which are high:
 * it stays on a PR that couldn't be read.
 */
async function dropPreviews({ github, log }: Context, previews: Map<string, string>): Promise<void> {
  if (previews.size === 0) return;
  const wanted = new Set((await github.openPulls()).filter((pull) => pull.labels.includes(LABELS.high)).map((pull) => PREVIEW + pull.number));
  for (const branch of previews.keys()) {
    if (wanted.has(branch)) continue;
    try {
      // The databases first: once the branch is gone, no later run would know to delete them.
      await github.dispatch("neon-preview-cleanup.yml", { branch });
      await github.deletePreviewBranch(branch);
    } catch (error) {
      log(`Couldn't delete ${branch}: ${error}`);
    }
  }
}

/**
 * Starts the review again when it ended without a verdict for the newest commit, as when a batch merged while it ran (PR 436).
 * Once for each commit: the comment says that it did.
 */
async function reviewAgain({ github, now, log }: Context, pull: Pull): Promise<void> {
  if (pull.automatic && now.getTime() - pull.createdAt.getTime() < JUST_OPENED) return;
  const key = `review-${pull.sha}`;
  if (await hasSaid(github, pull, key)) return;
  if (await github.isRunning("claude-code-review.yml", `PR ${pull.number}`, pull.sha)) return;
  // It may have ended since the verdict was read.
  if ((await github.verdict(pull.sha)) !== "none") return;
  // Said only once it started, so that a start that failed is tried again.
  await github.dispatch("claude-code-review.yml", { pr: String(pull.number) });
  await github.comment(pull.number, `There is no review verdict for the newest commit (${pull.sha.slice(0, 7)}), so the review starts again.\n\n${mark(key)}`);
  log(`PR ${pull.number}: started the review again.`);
}

type InBatch = { tickets: { pull: Pull; merged: Merged }[]; takenOut: { pull: Pull; merged: Merged }[]; closed: Pull[] };

/** What merged into the batch: its tickets, those since taken out, and every closed PR into it. */
async function mergedInto({ github }: Context, batch: Pull): Promise<InBatch> {
  const closed = await github.closedPulls(batch.head);
  const out = new Set(closed.filter((pull) => pull.mergedAt && isRevert(pull)).flatMap(reverted));
  const all = await Promise.all(
    closed
      .filter((pull) => pull.mergedAt && !mends(pull))
      .sort((a, b) => a.mergedAt!.getTime() - b.mergedAt!.getTime())
      .map(async (pull) => {
        const risk: Risk = pull.labels.includes(LABELS.low) ? "low" : "high";
        // A moved file counts under its old name too, so a rule moved out of its folder is still named.
        const files = (await github.files(pull.number)).flatMap(({ path, previousPath }) => (previousPath ? [previousPath, path] : [path]));
        return { pull, merged: { number: pull.number, title: pull.title, body: pull.body, url: pull.url, risk, files } };
      }),
  );
  return { tickets: all.filter(({ pull }) => !out.has(pull.number)), takenOut: all.filter(({ pull }) => out.has(pull.number)), closed };
}

/** The decisions that the batch adds to the log, ticket by ticket. */
async function decisionsIn({ github }: Context, batch: Pull): Promise<Decision[]> {
  const paths = (await github.files(batch.number)).map(({ path }) => path).filter(isDecisionLog)
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const logAt = async (ref: string) => (await Promise.all(paths.map((path) => github.fileAt(path, ref)))).join("\n");
  return newDecisions(await logAt(batch.head), await logAt("main"));
}

/** Brings the lists in the batch PR's description up to date. */
async function fillIn({ github, log }: Context, batch: Pull, { tickets, takenOut }: InBatch, decisions: Decision[]): Promise<void> {
  // Read again as late as possible: the owner may be writing in it.
  const { body } = await github.pull(batch.number);
  const now = batchBody(body, tickets.map((t) => t.merged), takenOut.map((t) => t.merged), decisions);
  if (now === null) log("The batch PR's description was written by hand: left alone.");
  else if (now !== body.replace(/\r\n/g, "\n")) await github.edit(batch.number, { body: now });
}

/**
 * Marks the issues of the batch's tickets as merged into it, and takes the mark off any other, such as a ticket taken out,
 * or one that its batch's merge into main has closed. Marks those that wait for another ticket too, by what is merged as of this run.
 */
async function labelIssues({ github, log }: Context, { tickets }: InBatch): Promise<void> {
  const merged = new Set(tickets.flatMap((t) => ticketsOf(t.merged)));
  const [open, ...closed] = await Promise.all([github.openIssues(), github.closedIssues(MERGED), github.closedIssues(BLOCKED)]);
  const blocked = new Set(blockedIn(open, ({ number }) => merged.has(number)));
  // Once each, as a closed one may have both labels.
  for (const issue of new Map([...open, ...closed.flat()].map((issue) => [issue.number, issue])).values()) {
    const { number, labels, ours } = issue;
    // On a stranger's issue, `blocked` is neither added nor removed, whatever its text names.
    const wanted = [...(merged.has(number) ? [MERGED] : []), ...(ours && blocked.has(number) ? [BLOCKED] : [])];
    const unwanted = [...(merged.has(number) ? WAITING : [MERGED]), ...(ours && !blocked.has(number) ? [BLOCKED] : [])];
    const add = wanted.filter((label) => !labels.includes(label));
    const remove = unwanted.filter((label) => labels.includes(label));
    try {
      // What this does starts no "Issue check", so a comment that is then no longer true goes here. A new one is never made here: a stranger
      // may have opened the issue. The comment first: once the labels are right, no later run would look at it.
      const after = { ...issue, labels: [...labels.filter((label) => !remove.includes(label)), ...add] };
      if (add.length + remove.length > 0 && missingFrom(after).length === 0) await sayWhatIsMissing(github, after);
      await github.setLabels(number, add, remove);
    } catch (error) {
      log(`Couldn't label issue ${number}: ${error}`);
    }
  }
}

/** Asks for the issues to be put in order once the batch is merged (.claude/skills/tidy-issues). Only numbers: anyone can open an issue. */
async function toTidy({ github, log }: Context): Promise<string> {
  const ask = "**Once it is merged**, tidy the issues: paste `/tidy-issues` into a new session.";
  // Not worth keeping from the owner that the batch can be merged.
  const open = await github.openIssues().catch((error) => (log(`Couldn't check the issues: ${error}`), []));
  const wrong = open.filter((issue) => faultsOf(issue).length > 0).map(({ number }) => `#${number}`);
  if (wrong.length === 0) return ask;
  return `${ask} There is something to put right in ${[wrong.slice(0, -1).join(", "), wrong.at(-1)].filter(Boolean).join(" and ")}.`;
}

/** A closed batch: starts its full suite, says when it passed, and mends it when it failed. */
async function runSuite(context: Look, batch: Pull, inBatch: InBatch, decisions: Decision[]): Promise<void> {
  const { github, log } = context;
  const suite = await github.ciRun(batch.sha);
  if (!suite) {
    log("Started the full suite.");
    return github.dispatch("ci.yml", {}, batch.head);
  }
  if (suite.result === "running") return log("The full suite is running.");
  if (suite.result === "passed") {
    const things = whatToLookAt(inBatch.tickets.map((t) => t.merged));
    const lines = [
      "The full suite passed, so this batch can be merged.",
      things ? `**Look at these on https://chatnow.help once the batch is live** (a batch has no preview):\n\n${things}` : "No ticket names anything to look at.",
      decisions.length > 0 ? `**Decisions.** ${CHANGE_A_DECISION}\n\n${decisionList(decisions)}` : "There are no decisions to read.",
      `\`\`\`bash\ngh pr merge ${batch.number} --repo ${context.repo} --merge\n\`\`\``,
    ];
    lines.push(await toTidy(context));
    if (!context.autoMerge) lines.push("Automatic merging is off. If you agree with the risk of every ticket above, turn it on for the next batch: `gh variable set AUTO_MERGE --body on`");
    return tellOwner(context, batch, `passed-${batch.sha}`, lines.join("\n\n"), () => batchReady(batch, context.repo));
  }
  if (suite.attempt === 1) {
    log("The full suite failed: running the failed jobs once more, in case it was chance.");
    return github.rerunFailed(suite.id);
  }
  await mend(context, batch, inBatch, suite);
}

/** A suite that failed twice: one try at a fix, then the ticket behind it is taken out, then the owner is told. */
async function mend(context: Look, batch: Pull, { tickets, closed }: InBatch, suite: Run): Promise<void> {
  const { github, git, log } = context;
  const open = (await github.openPulls()).filter((pull) => pull.base === batch.head && pull.automatic);
  const name = nameOf(batch);

  const fix = open.find((pull) => pull.head === FIX + name);
  if (fix) {
    const [ci, review] = [await fixSuite(context, fix), await github.verdict(fix.sha)];
    if (ci === "passed" && review === "passed") {
      return tellOwner(context, batch, `fix-${fix.sha}`, `Claude's fix works, and waits for you: [PR ${fix.number}](${fix.url}). Its comment says why it can't merge by itself.`, fix.labels.includes(LABELS.high) ? () => fixWaits(batch, fix, context.repo) : undefined);
    }
    if (ci !== "failed" && review !== "failed") return log(`Waiting for the fix, PR ${fix.number}.`);
    await github.comment(fix.number, `Closed: ${ci === "failed" ? "the full suite still fails with it" : "the review found a problem in it"}.`);
    await github.edit(fix.number, { state: "closed" });
    await github.dispatch("neon-preview-cleanup.yml", { branch: fix.head });
  } else if (!closed.some((pull) => pull.head === FIX + name)) {
    context.news.tell(`fix ${batch.number}`, () => suiteFailed(batch));
    if (await once(context, batch, "fix", "The full suite failed twice. Claude gets one try at a fix; if that fails, the ticket behind it is taken out.")) {
      return github.dispatch("batch-fix.yml", { batch: batch.head, run: String(suite.id) });
    }
    if (await github.isRunning("batch-fix.yml", batch.head)) return log("Claude is working on a fix.");
  }

  const revert = open.find((pull) => pull.head === REVERT + name);
  if (revert) {
    const out = reverted(revert);
    findTakenOut(context, batch, tickets.map((t) => t.pull).filter((pull) => out.includes(pull.number)));
    const [ci, review] = [await fixSuite(context, revert), await github.verdict(revert.sha)];
    if (ci !== "failed" && review === "failed") {
      return tellOwner(context, batch, `revert-${revert.sha}`, `The review found a problem in [PR ${revert.number}](${revert.url}), which takes a ticket out. Ask Claude to look at it.`);
    }
    if (ci !== "failed") return log(`Waiting for PR ${revert.number}, which takes the ticket out.`);
    return tellOwner(context, batch, "stuck", `The full suite still fails without the ticket that seemed to be behind it ([PR ${revert.number}](${revert.url})). Ask Claude to look at it.`, () => batchStuck(batch));
  }
  const stop = (why: string) => tellOwner(context, batch, `stuck-${batch.sha}`, `The full suite fails, and Claude's fix didn't work. ${why} Ask Claude to look at it. [The failing run](https://github.com/${context.repo}/actions/runs/${suite.id})`, () => batchStuck(batch));
  if (closed.some((pull) => pull.head === REVERT + name)) return stop("A ticket was taken out already.");

  const logs = (await github.failedLogs(suite.id)).map(failuresIn);
  // A failed job whose log names nothing may be about anything.
  const guilty = logs.length > 0 && logs.every((failures) => failures.length > 0) ? behind(logs.flat(), tickets.map((t) => t.merged)) : null;
  if (!guilty) return stop("It isn't clear which ticket is behind it.");
  const out = tickets.filter((t) => guilty.includes(t.merged)).map((t) => t.pull);
  const names = out.map((pull) => `[PR ${pull.number}](${pull.url}) (${pull.title})`).join(" and ");
  const undone = git.revert(batch.head, REVERT + name, out.map((pull) => pull.mergeCommit!));
  if (!undone) return stop(`${names} seems to be behind it, but can't be taken out by itself.`);
  const numbers = out.map((pull) => `PR ${pull.number}`).join(" and ");
  const run = `https://github.com/${context.repo}/actions/runs/${suite.id}`;
  // GitHub merges nothing into a batch without a verdict. It goes on the commit just made here, so nothing added to the branch
  // later, and no PR that only looks like this one, gets it. If GitHub refuses it, the PR is reviewed like any other.
  const recorded = await github.setVerdict(undone, true, `Not reviewed: it only takes out ${numbers}`, run).then(
    () => true,
    (error) => (log(`Couldn't record the verdict: ${error}`), false),
  );

  const made = await openAutomatic(
    context,
    {
      title: `Take out ${numbers}: the full suite fails`,
      body: `Takes ${names} out of the batch, because the [full suite](${run}) fails. ${out.length > 1 ? "They come" : "It comes"} back in the next batch.\n\n${out.map((pull) => `<!-- takes out PR ${pull.number} -->`).join("\n")}`,
      head: REVERT + name,
      base: batch.head,
    },
    { review: !recorded },
  );
  const merges = context.autoMerge ? "It merges by itself once the suite passes without it." : "Automatic merging is off, so merge it once its suite passes.";
  await tellOwner(context, batch, "taken-out", `Claude's fix didn't work, so [PR ${made.number}](${made.url}) takes out ${names}. ${merges}`, context.autoMerge ? () => ticketTakenOut(batch, out) : undefined);
}

/** Found on each run until the batch has merged, as the run that took the ticket out may not get to tell it. */
function findTakenOut({ news, autoMerge }: Look, batch: Pull, out: Pull[]): void {
  // Otherwise the owner has to merge the PR that does it, which the comment says.
  if (autoMerge) news.tell(`taken-out ${batch.number}`, () => ticketTakenOut(batch, out));
}

/** The full suite on a PR that mends the batch. A failure counts only the second time. */
async function fixSuite({ github }: Context, pull: Pull): Promise<Run["result"]> {
  const suite = await github.ciRun(pull.sha);
  if (!suite) {
    await github.dispatch("ci.yml", {}, pull.head);
    return "running";
  }
  if (suite.result !== "failed" || suite.attempt > 1) return suite.result;
  await github.rerunFailed(suite.id);
  return "running";
}

/** Opens the PR with Claude's fix, if it made one (.github/workflows/batch-fix.yml). */
export async function openFix(context: Context, batchBranch: string, patch: string, summary: string): Promise<void> {
  const { github, git, log } = context;
  const batch = (await github.batches()).find((b) => b.open && b.head === batchBranch);
  if (!batch) return log("The batch is no longer open.");
  const title = `Fix the full suite of ${batch.title.toLowerCase()}`;
  if (!git.patch(batch.head, FIX + nameOf(batch), patch, title)) return log("There is no fix to open.");
  const body = `Claude's one try at making the full suite pass on [${batch.title}](${batch.url}). If its own suite fails, or its review does, it is closed and the ticket behind the failure is taken out.\n\n${summary}\n\nNo test cases: it changes no behaviour a test script covers.`;
  await openAutomatic(context, { title, body, head: FIX + nameOf(batch), base: batch.head }, { review: true });
}

const mark = (key: string) => `<!-- batch: ${key} -->`;

const hasSaid = async (github: GitHub, pull: Pull, key: string) => (await github.comments(pull.number)).some((c) => c.body.includes(mark(key)));

/** Comments on a PR unless it has said this already. True if it said it now. */
async function once({ github }: Context, pull: Pull, key: string, text: string): Promise<boolean> {
  if (await hasSaid(github, pull, key)) return false;
  await github.comment(pull.number, `${text}\n\n${mark(key)}`);
  return true;
}

/** Calls the owner on a PR, and in Slack: with the message given, or else with the comment's first sentence. */
async function tellOwner(context: Look, pull: Pull, key: string, text: string, message = () => called(pull, text)): Promise<void> {
  context.news.tell(`${key} ${pull.number}`, message);
  if (await once(context, pull, key, `@${context.owner} ${text}`)) context.log(text);
}

/** The one comment on a ticket PR that says where it stands. */
async function sticky({ github }: Context, pull: Pull, text: string): Promise<void> {
  const body = `${text}\n\n${mark("status")}`;
  const old = (await github.comments(pull.number)).find((c) => c.body.includes(mark("status")));
  if (!old) await github.comment(pull.number, body);
  else if (old.body !== body) await github.editComment(old.id, body);
}
