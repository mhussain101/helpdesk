// Tells the owner in Slack when one of our own workflows failed, other than on a PR or on `main`'s CI, which have messages of their own.
// On 2 Jan 2027 "Ticket in progress" failed twice and nobody was told. workflows.test.mts checks that each workflow is in one of these lists.
import type { GitHub } from "./github.mts";
import { workflowFailed } from "./messages.mts";
import type { News } from "./slack.mts";

/** By the name that batch.yml starts after when one fails. `afterMinutes`: only if it is still so that long after it was first seen. */
export const WATCHED: Record<string, { file: string; afterMinutes?: number }> = {
  "Claude Code": { file: "claude.yml" },
  "Close finished parent issues": { file: "close-finished-parent-issues.yml" },
  "Link issue relationships": { file: "link-issue-relationships.yml" },
  "Neon preview cleanup": { file: "neon-preview-cleanup.yml" },
  "Repeated mistakes": { file: "repeated-mistakes.yml" },
  "Sync test sheet": { file: "sync-test-sheet.yml" },
  "Ticket in progress": { file: "ticket-in-progress.yml" },
  // It looks at everything afresh, so the next run often mends what stopped this one.
  Batch: { file: "batch.yml", afterMinutes: 60 },
};
/** On a PR, a batch or the live site: tick.mts and issue-news.mts tell of these. "PR changed" does nothing that could fail. */
export const TOLD_OTHERWISE = ["Batch fix", "CI", "Claude Code Review", "PR changed", "Production smoke test"];

/** What failed longer ago isn't news. */
const LATELY = 24 * 60 * 60_000;

export async function findWorkflowNews({ github, news, now }: { github: GitHub; news: News; now: Date }): Promise<void> {
  const read = Object.entries(WATCHED).map(async ([name, { file, afterMinutes }]) => ({ name, afterMinutes, last: await github.lastRun(file) }));
  for (const { name, afterMinutes, last } of await Promise.all(read)) {
    const key = `workflow ${name}`;
    if (!last) continue;
    if (!last.failed) news.forget((one) => one === key);
    else if (now.getTime() - last.at.getTime() < LATELY) news.tell(key, () => workflowFailed(name, last.url), { afterMinutes });
  }
}
