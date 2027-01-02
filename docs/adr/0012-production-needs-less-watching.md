# Production needs less watching

Works with [ADR 0013](0013-risk-levels-and-batches-that-run-themselves.md), which says how batches run, and replaces the draft
safeguard of [ADR 0005](0005-a-batch-stays-a-draft-until-green.md). Asked for by the owner on 28 Dec 2026. The repository is
public on purpose, for now: GitHub then gives rulesets, secret scanning and CI minutes free. ADR 0005 worked around not having the
first. On 27 Dec the full suite failed on `main`
while that version was already live.

## The decision

- **GitHub requires `checks`.** Two rulesets, "main" and "batch branches", take changes only through a PR whose `checks` passed.
  Nobody can bypass them, the owner included. `main` takes merge commits only and its PR must be up to date; a batch takes squash
  merges only. CI's `hold` and `release` jobs and the `batch-closed` label are gone. (The owner brought the label back on 31 Dec 2026,
  as the sign that a batch has closed: the batch automation puts it on.) "batch branches" requires the `review verdict` too (#438,
  [ADR 0013](0013-risk-levels-and-batches-that-run-themselves.md)).
- **A skipped `checks` never counts.** GitHub treats a skipped check as passed, and drafts skip CI. So on a draft the check has
  another name, and on a cancelled run it fails instead of being skipped.
- **A suite the batch automation starts says its result as a commit status too**, also called `checks`. GitHub counts no check from
  a run started by `workflow_dispatch`, and holds a PR's own run until a person approves it when the automation opened the PR. So
  two fixes that passed (29 Dec 2026) were refused. The status comes from the same job as the check, and says a failure too.
- **The owner still merges the batch**, after reading its decisions, and looks at what its PR lists once it is live (ADR 0013). GitHub refuses the merge until `checks` passes.
- **Vercel waits too.** Its Deployment Checks hold each new version until `checks` passes on `main`. After a batch that takes about
  a minute, as the suite already passed on the same files ([ADR 0011](0011-ci-in-parallel.md)).
- **A smoke test after each release** (`.github/workflows/production-smoke.yml`) waits for the new version, asks `/api/status`
  whether the databases answer, and opens public pages. It never signs in or submits anything. A failure opens an issue
  labelled `production-smoke`. So does CI failing on `main`: Vercel then holds the new version back, and nothing else would say so.
- **Strangers start nothing that has a secret** (below). `scripts/workflows.test.mts` fails if a workflow breaks these rules.
- **A migration must work with the version of the app before it.** `src/db/migration-safety.test.ts` fails on a new migration that
  removes, renames or newly requires something, unless a note above the statement says why it is safe:
  `-- works-with-previous: <why>`.

## Why migrations must work both ways

Vercel migrates the databases while it builds. The previous version is still live then, stays live until the new one passes its
checks, and comes back in a rollback. Databases aren't rolled back. So removing something takes two releases:

1. Release the app that no longer reads or writes it. For something new and required: add it as optional or with a default.
2. In a later batch, once that release is live, remove it (or make it required), with the note saying which release stopped using it.

Allowing one more value in a check constraint is safe, but it shows up as a new constraint, so it needs the note too.

## What strangers can start

Anyone can open an issue, comment, or open a PR from their own copy (a fork).

| Workflow | Its secret, or what its token can write | What a stranger can do |
| --- | --- | --- |
| CI | No secret. One job writes a commit status | Run it from a fork, once the owner approves that run. GitHub makes a fork's token read-only |
| Claude Code (`@claude`) | `CLAUDE_CODE_OAUTH_TOKEN` | Nothing: only the owner starts it, and an issue counts only if the owner wrote it |
| Claude Code Review | `CLAUDE_CODE_OAUTH_TOKEN`. One job writes comments and the verdict | Nothing: forks are skipped, and the reviewer is shown only what people with access and our own bots said |
| Batch | `SLACK_WEBHOOK_URL`, which can only post in one Slack channel, and `BOARD_TOKEN` (see "Ticket in progress"). Merges, branches, PRs, issues, the review verdict, starting workflows | Nothing from a fork: its runs are skipped, and Slack is told nothing of its PRs. A comment starts a run after "Claude Code" that does nothing, and holds up no other. It never runs a PR's own code. An unresolved comment, or a review asking for changes, holds up a low-risk merge |
| PR changed | No secret. Two jobs' tokens can read the code, which is public, and the third's can do nothing | Run it from a fork, once the owner approves that run. It checks a ticket PR's "Decisions logged" (#542), ticket and test cases (#597), reading the description without ever running it, and starts Batch, which GitHub no longer lets a PR start itself (`pull_request_target` is blocked on public repositories) |
| Batch fix | `CLAUDE_CODE_OAUTH_TOKEN`. One job writes branches and PRs | Nothing: started by hand or by Batch |
| Repeated mistakes | `CLAUDE_CODE_OAUTH_TOKEN`. One job writes issues | Nothing: started by hand or by Batch, and Claude is shown only what people with access and our own bots said |
| Neon preview cleanup | `NEON_API_KEY` | Cause a run by closing a fork's PR. GitHub gives it no secret, so it fails |
| Sync test sheet | `GOOGLE_SERVICE_ACCOUNT_JSON` | Nothing: only `main` |
| Production smoke test | Issues | Nothing: only CI on a push to `main`, or by hand |
| Ticket in progress | `BOARD_TOKEN`, which can change all of the owner's project boards, but no code, issue or PR | Nothing: only the owner starts it, and it reads only the issue's number |
| Issue check | No secret. Issues, which it uses only for its own comment | Nothing: only the owner and Claude start it, and only for an issue that they or `github-actions[bot]` opened. It never runs or quotes the issue's text, and uses no model |
| Link issue relationships, Close finished parent issues | Issues | Nothing: only the owner and Claude. Before, a stranger's issue could attach itself to a spec and keep it open |

- **Slack's webhook goes to Batch only** (#559), as it runs the batch's own scripts and never a PR's. CI, "PR changed" and the review run or read
  a PR's code, so they never get it. The smoke test doesn't either: Batch starts after it and reads its issue. The address is never written in
  a log. In a message, a title can't tag anyone or add a link, and an issue counts as a spec only if we wrote it.
- **Approval for forks**: GitHub asks the owner before it runs anything on a PR from any outside contributor (Settings → Actions →
  General, set on 28 Dec 2026). Read the PR's changes to `.github/` and `package.json` first.
- **Actions that aren't GitHub's own are pinned to one exact commit**, so nobody can change the code that gets our token by moving a
  tag. They no longer update by themselves: a PR changes the commit and the version beside it.
- **Vercel** builds a fork's PR only after the owner allows it (Git Fork Protection), and previews need a Vercel sign-in.
- **What anyone can read**: the code, issues, PRs, CI logs, the smoke test's issues and the name of its workspace. Never put a
  customer's details in any of them.

## If the repository goes private

1. **Get GitHub Pro first.** On the free plan the rulesets stop applying to a private repository, and nothing else stops a red
   merge. Without Pro, bring back ADR 0005's `hold` and `release` jobs.
2. **Secret scanning and push protection stop**, with Pro too: GitHub doesn't offer them for a person's private repository. Run
   another secret scanner in CI instead.
3. **CI minutes are limited.** They are free only while public. Look at Settings → Billing after the first week: the full suite uses
   up to 18 machines at once, so cut the number if the allowance runs short (ADR 0011).
4. **It doesn't take back what was public.** Forks stay public, and copies stay where they are. If a secret was ever in the code,
   replace it. Stars are lost.
5. Look again at Vercel's Deployment Checks and at a test PR's `checks`: both should work as before.

## Consequences

- Nobody pushes to a batch, Claude included. Pulling a ticket out, or fixing a conflict with `main`, is a PR into the batch.
- A rollback is safe for one version back, which is as far as Vercel's Hobby plan goes ([runbook](../runbooks/rollback.md)).
- The smoke test finds a site that is down or broken on the server. It doesn't run the pages' scripts, so it misses a button that
  does nothing; the full suite covers that before the release.
- Vercel's Hobby plan is for personal, non-commercial use. Move to Pro before the first paying customer.
