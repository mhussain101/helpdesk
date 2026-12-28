# A daily batch into main, with the full end-to-end suite once a day

**Replaced on 28 Dec 2026 by [ADR 0013](0013-risk-levels-and-batches-that-run-themselves.md).** Kept as history.
What it says about a private repository, required checks and auto-merge is out of date: see
[ADR 0012](0012-production-needs-less-watching.md).

*Amended 24 Dec 2026: Playwright tests no longer run on the owner's Mac, because they slow it down. They run only in
CI, once the PR is open: on a ticket PR, every test its diff changes, even if its tag line stays the same.*

*Amended by [ADR 0006](0006-batches-of-up-to-12-tickets.md) (23 Dec 2026): up to 12 ticket PRs wait for the owner at once, and Claude suggests closing a batch once 12 have merged.*

*Amended by [ADR 0005](0005-a-batch-stays-a-draft-until-green.md) (22 Dec 2026): CI keeps a closed batch PR a draft until its full suite passes.*

*Amended by [ADR 0004](0004-several-batches-a-day.md) (21 Dec 2026): several batches a day, each closed when the
owner says, merged by the owner once green, the next one cut from `main` after it merges.*

Every ticket used to be its own PR into `main`, and each one ran the full Playwright suite twice: on the owner's Mac
before the PR was opened, and again in CI. At about 3 tickets an hour that wait became the bottleneck. The owner chose
a daily batch at a grilling on 21 Dec 2026.

## The decision

- **One batch a day.** Each morning a branch `batch/YYYY-MM-DD` is cut from `main`, with a **draft** PR into `main`.
- **Ticket PRs go into the batch, not `main`.** Each ticket branches from the batch tip and opens its PR into the
  batch branch. Locally and in CI it runs `npm run check` plus only the Playwright tests its diff tags
  (`@TC-<issue>-…`). The owner checks its Vercel preview, ticks its TC boxes and squash-merges it into the batch.
- **At most 3 ticket PRs wait for the owner at once.** After each merge into the batch, the other open ticket PRs
  rebase onto the new tip and resolve their own conflicts.
- **The batch PR's description** collects a `closes #N` line and the ticked TC boxes for every ticket merged into
  it, because GitHub only closes issues on a merge into `main`.
- **End of day:** the owner says "close today's batch". Claude checks no ticket PR is still open into it, marks the
  batch PR ready (the full suite runs) and turns on auto-merge with a **merge commit**. The desktop app's Auto-fix
  watches it overnight on the owner's Mac (plugged in, keep-awake on).
- **Overnight fixes are CI fixes only.** The Claude code review skips `batch/*` PRs, so Auto-fix is only woken by
  failing checks and merge conflicts.
- **When CI goes green, GitHub merges the batch into `main`** and Vercel deploys it. Issues close and the test sheet
  syncs then.
- **If it isn't green by morning,** Claude reverts the squash commits of the ticket(s) behind the failing tests on the
  batch, so the rest goes green and merges. Those tickets go into the new day's batch as fresh PRs. Every day starts
  from `main`.

## Consequences

- Production gets one release a day instead of one per ticket. A ticket checked at 10am reaches customers the next
  morning.
- Overnight fixes reach production without a human look. The owner accepts this while still testing every ticket by
  hand on its preview, and will revisit it once confident enough to stop manual testing.
- `main` keeps one squash commit per ticket under each day's merge commit, so the test sheet's "Added in PR" still
  names the ticket's own PR.
- `@claude implement this` on an issue must open its PR into the open batch branch, not `main` (CLAUDE.md says so).
- Owner setup, once, in GitHub → Settings: allow merge commits; allow auto-merge; and require the `checks` status on
  `main`. GitHub only offers that last one (branch protection or a ruleset) on a paid plan or a public repository for
  private repos, and auto-merge only waits for CI when a check is required. Until then, the batch is merged by hand in
  the morning once CI is green.
