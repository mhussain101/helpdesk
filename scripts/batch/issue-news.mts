// What Slack tells the owner that isn't about a PR or a batch, read from the issues: the live site, a finished release, something to
// decide, and a spec whose planning stopped halfway. The batch automation looks at these on each run (tick.mts).
import { isSpec } from "../claude-hooks/ticket-rules.mts";
import type { GitHub } from "./github.mts";
import { liveSiteFailed, releaseBuilt, releaseOf, specWithoutTickets, toDecide } from "./messages.mts";
import type { News } from "./slack.mts";

/** The smoke test's label (.github/workflows/production-smoke.yml). */
const LIVE_SITE = "production-smoke";
const TO_DECIDE = "ready-for-human";
/** How far back a finished release still counts as news: runs come late, but never this late. */
const LATELY = 3 * 24 * 60 * 60_000;

export async function findIssueNews({ github, news, now }: { github: GitHub; news: News; now: Date }): Promise<void> {
  const open = await github.openIssues();

  for (const issue of open.filter(({ labels }) => labels.includes(LIVE_SITE))) {
    // While its issue is open, each later failure is a comment on it.
    const reports = [issue.body, ...(await github.comments(issue.number)).map(({ body }) => body)];
    news.tell(`live ${issue.number} ${reports.length}`, () => liveSiteFailed(issue, reports.at(-1)!));
  }

  const undecided = open.filter(({ labels }) => labels.includes(TO_DECIDE));
  // So that an issue that comes back to the owner is said again.
  news.forget((key) => key.startsWith("decide ") && !undecided.some(({ number }) => key === `decide ${number}`));
  for (const issue of undecided) news.tell(`decide ${issue.number}`, () => toDecide(issue));

  // Anyone can open an issue with such a title. The labels above are only put on by people with access.
  const specs = open.filter((issue) => isSpec(issue) && issue.ours);
  const empty = specs.filter(({ children }) => children === 0);
  news.forget((key) => key.startsWith("spec ") && !empty.some(({ number }) => key === `spec ${number}`));
  for (const spec of empty) news.tell(`spec ${spec.number}`, () => specWithoutTickets(spec), { afterMinutes: 60 });

  const planned = specs.map(releaseOf).filter((release) => release !== null);
  for (const spec of (await github.doneSince(new Date(now.getTime() - LATELY))).filter((issue) => issue.ours)) {
    const release = releaseOf(spec);
    if (!release || planned.includes(release)) continue;
    news.tell(`built ${release}`, async () => releaseBuilt(release, spec, await github.fileAt("docs/ROADMAP.md", "main"), planned));
  }
}
