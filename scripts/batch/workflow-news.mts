// Tells the owner in Slack when one of our own workflows failed, other than on a PR or on `main`'s CI, which have messages of their own.
// On 2 Jan 2027 "Ticket in progress" failed twice and nobody was told. workflows.test.mts checks that each workflow is in one of these lists.
import type { EndedRun, GitHub } from "./github.mts";
import { workflowFailed } from "./messages.mts";
import type { News } from "./slack.mts";

/**
 * By the name that batch.yml starts after when one fails. `mendsItself`: each run does all there is to do, so one that works makes up for
 * those that failed. The others work for one ticket or branch at a time. With `afterMinutes`, only if it has gone on failing for that long.
 */
export const WATCHED: Record<string, { file: string; mendsItself?: true; afterMinutes?: number }> = {
  "Claude Code": { file: "claude.yml" },
  "Close finished parent issues": { file: "close-finished-parent-issues.yml" },
  "Issue check": { file: "issue-check.yml" },
  "Link issue relationships": { file: "link-issue-relationships.yml" },
  "Neon preview cleanup": { file: "neon-preview-cleanup.yml" },
  "Repeated mistakes": { file: "repeated-mistakes.yml" },
  "Sync test sheet": { file: "sync-test-sheet.yml", mendsItself: true },
  "Ticket in progress": { file: "ticket-in-progress.yml" },
  // GitHub can't start it after itself.
  Batch: { file: "batch.yml", mendsItself: true, afterMinutes: 60 },
};
/**
 * tick.mts and issue-news.mts tell of a PR, a batch and the live site. Nothing tells of a failed review (#559), or of a description that
 * "PR changed" finds wrong: the PR shows both.
 */
export const TOLD_OTHERWISE = ["Batch fix", "CI", "Claude Code Review", "PR changed", "Production smoke test"];

/** What began to fail longer ago isn't news. */
const LATELY = 24 * 60 * 60_000;

/** Each time it began to fail: the first failed run after one that worked. `over`: it has worked since. `runs`: newest first. */
function timesFailed(runs: EndedRun[]): { first: EndedRun; over: boolean }[] {
  return runs.flatMap((run, i) => {
    if (!run.failed || runs[i + 1]?.failed) return [];
    return [{ first: run, over: runs.slice(0, i).some((later) => !later.failed) }];
  });
}

export async function findWorkflowNews({ github, news, now }: { github: GitHub; news: News; now: Date }): Promise<void> {
  const read = Object.entries(WATCHED).map(async ([name, { file, ...rest }]) => ({ name, ...rest, times: timesFailed(await github.endedRuns(file)) }));
  for (const { name, mendsItself, afterMinutes = 0, times } of await Promise.all(read)) {
    for (const { first, over } of times) {
      const age = now.getTime() - first.at.getTime();
      if (age >= LATELY || age < afterMinutes * 60_000 || (over && mendsItself)) continue;
      news.tell(`workflow ${name} ${first.id}`, () => workflowFailed(name, first.url));
    }
  }
}
