# A closed batch stays a draft until its full suite passes

**Replaced on 28 Dec 2026 by [ADR 0013](0013-risk-levels-and-batches-that-run-themselves.md).** Kept as history.
What it says about a private repository, required checks and auto-merge is out of date: see
[ADR 0012](0012-production-needs-less-watching.md).

Amends [ADR 0003](0003-a-daily-batch-into-main.md) and [ADR 0004](0004-several-batches-a-day.md). Decided by the
owner on 22 Dec 2026, after finding that two batches had been merged into `main` before their full suite ran:
batch #70 four minutes after it was marked ready, with its suite cancelled by the merge, and batch #95 three seconds
after. Both suites then passed on `main`, so nothing broke, but nothing checked them before they shipped.

## The decision

- **GitHub can't require the check here.** On a private repository on the free plan, `main` can't require the
  `checks` status (branch protection and rulesets need GitHub Pro or a public repository), so the merge button is
  always open.
- **So CI keeps a closed batch PR a draft.** GitHub never merges a draft, from the button or from `gh pr merge`.
  When a batch PR into `main` is marked ready, CI's `hold` job labels it `batch-closed` and turns it back into a draft
  within about a minute. The `checks` job runs the full suite. When it passes, the `release` job marks the PR ready.
- **A ready batch PR means a green one.** Any later push to it (a revert, a conflict fix) runs `hold` again, because
  the label stays, so it is only ready while its newest commit has passed.
- **Closing a batch doesn't change.** Claude, or the owner, marks the batch PR ready as before. Claude tells the owner
  it is ready to merge once CI has marked it ready.

## Consequences

- Between "close the batch" and green, the batch PR shows as a draft. That is expected, not a step to undo.
- Pressing "Ready for review" by hand runs `hold` again, so it can't skip the suite.
- There is still a gap of up to about a minute, while `hold` starts, in which the PR is ready (45 seconds when it
  was tested on PR #102). Merging inside it would need someone to merge straight after closing. Batch #99 was
  merged 10 seconds after it was marked ready. When that happens `hold` passes with a warning ("merged before its
  suite ran") rather than failing, and `checks` still runs the full suite on the merged commit.
- `hold` and `release` need `contents: write` as well as `pull-requests: write`: without it GitHub refuses the job's
  token the draft and ready changes. Neither job checks out or runs code from the PR.
- Drop the jobs once `main` can require `checks` (GitHub Pro, or a public repository): the setting then does the same.
