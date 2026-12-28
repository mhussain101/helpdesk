# Production needs less watching

Works with [ADR 0013](0013-risk-levels-and-batches-that-run-themselves.md), which says how batches run, and replaces the draft
safeguard of [ADR 0005](0005-a-batch-stays-a-draft-until-green.md). Asked for by the owner on 28 Dec 2026. The repository is
public now, so GitHub's free plan can require checks, which ADR 0005 worked around. On 27 Dec the full suite failed on `main`
while that version was already live.

## The decision

- **GitHub requires `checks`.** Two rulesets, "main" and "batch branches", take changes only through a PR whose `checks` passed.
  Nobody can bypass them, the owner included. `main` takes merge commits only and its PR must be up to date; a batch takes squash
  merges only. CI's `hold` and `release` jobs and the `batch-closed` label are gone.
- **A skipped `checks` never counts.** GitHub treats a skipped check as passed, and drafts skip CI. So on a draft the check has
  another name, and on a cancelled run it fails instead of being skipped.
- **The owner still merges the batch**, after testing its preview (ADR 0013). GitHub refuses the merge until `checks` passes.
- **Vercel waits too.** Its Deployment Checks hold each new version until `checks` passes on `main`. After a batch that takes about
  a minute, as the suite already passed on the same files ([ADR 0011](0011-ci-in-parallel.md)).
- **A smoke test after each release** (`.github/workflows/production-smoke.yml`) waits for the new version, asks `/api/status`
  whether the databases answer, and opens public pages. It never signs in or submits anything. A failure opens an issue
  labelled `production-smoke`.
- **A migration must work with the version of the app before it.** `src/db/migration-safety.test.ts` fails on a new migration that
  removes, renames or newly requires something, unless a note above the statement says why it is safe:
  `-- works-with-previous: <why>`.

## Why migrations must work both ways

Vercel migrates the databases while it builds. The previous version is still live then, stays live until the new one passes its
checks, and comes back in a rollback. Databases aren't rolled back. So removing something takes two releases:

1. Release the app that no longer reads or writes it. For something new and required: add it as optional or with a default.
2. In a later batch, once that release is live, remove it (or make it required), with the note saying which release stopped using it.

Allowing one more value in a check constraint is safe, but it shows up as a new constraint, so it needs the note too.

## Consequences

- Nobody pushes to a batch, Claude included. Pulling a ticket out, or fixing a conflict with `main`, is a PR into the batch.
- A rollback is safe for one version back, which is as far as Vercel's Hobby plan goes ([runbook](../runbooks/rollback.md)).
- The smoke test finds a site that is down or broken on the server. It doesn't run the pages' scripts, so it misses a button that
  does nothing; the full suite covers that before the release.
- If the repository goes private again, GitHub Free stops applying the rulesets and secret scanning. Get GitHub Pro first, or
  bring ADR 0005 back.
