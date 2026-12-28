# Several batches a day, each closed when the owner says

**Replaced on 28 Dec 2026 by [ADR 0013](0013-risk-levels-and-batches-that-run-themselves.md).** Kept as history.
What it says about a private repository, required checks and auto-merge is out of date: see
[ADR 0012](0012-production-needs-less-watching.md).

*Amended by [ADR 0006](0006-batches-of-up-to-12-tickets.md) (23 Dec 2026): up to 12 ticket PRs wait for the owner at once, and Claude suggests closing a batch once 12 have merged.*

*Amended by [ADR 0005](0005-a-batch-stays-a-draft-until-green.md) (22 Dec 2026): CI keeps a closed batch PR a draft until its full suite passes.*

Amends [ADR 0003](0003-a-daily-batch-into-main.md). Decided by the owner on 21 Dec 2026, after the first day of
batches: only a couple of ticket PRs fit in a batch, so one batch a day held finished tickets back for too long.

## The decision

- **Several batches a day.** The first of the day is `batch/YYYY-MM-DD`; later ones add a running number:
  `batch/YYYY-MM-DD-2`, `batch/YYYY-MM-DD-3`. The batch PR is titled "Batch YYYY-MM-DD" or "Batch YYYY-MM-DD #2".
- **Only one batch is open at a time.** A ticket PR always targets the open batch.
- **A batch closes when the owner says "close the batch".** Claude suggests it once 2 ticket PRs have merged into it.
  Closing marks the batch PR ready, which runs the full Playwright suite.
- **The owner merges a closed batch into `main` once it is green** (a merge commit, never squash). Claude says when
  it is green. GitHub doesn't allow auto-merge on this repository, so nothing merges itself; Auto-fix still fixes CI
  failures and conflicts on the closed batch (no new behaviour).
- **The next batch is cut from `main` after the closed one merges.** Every batch starts from `main`, so a ticket
  pulled out of a failing batch never rides along into the next one. New ticket PRs wait the few minutes this takes.
- **A ticket PR still open when its batch closes misses it.** Once the next batch is cut, it is rebased onto that
  batch and retargeted to it.
- **If a closed batch isn't green,** Claude reverts the squash commits of the ticket(s) behind the failing tests, so
  the rest goes green, and tells the owner. Those tickets come back as fresh PRs into the next batch.

Everything else in ADR 0003 stands: ticket PRs run only their own tagged browser tests, at most 3 wait for the owner
at once, the batch PR body collects `closes #N` lines and TC boxes, and the Claude code review skips `batch/*` PRs.

## Consequences

- A ticket checked in the morning can reach production the same day, as soon as its batch is closed and merged.
- The full suite runs once per batch, so a few times a day instead of once.
- The owner merges each batch by hand. Allowing auto-merge in GitHub → Settings would take them out of that step
  (only useful once the `checks` status is required on `main`; see ADR 0003).
