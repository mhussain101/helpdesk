# Running a batch

Why: `docs/adr/0013-risk-levels-and-batches-that-run-themselves.md`. **Until its automation PR merges, every step here is
done by hand, and the owner merges every ticket PR.**

GitHub takes changes to `main` and `batch/*` only through a PR whose `checks` passed
(`docs/adr/0012-production-needs-less-watching.md`). The one push to a batch is the one that creates it.

**The open batch** is the open draft PR from a `batch/*` branch into `main`
(`gh pr list --state open --search "head:batch/"`). If there is none, ask the owner before cutting one.

## Start a batch

1. The last batch must have merged. If it is closed and red, see "Not green".
2. `git switch -c <batch> --no-track origin/main`, where `<batch>` is `batch/<today>`, then `batch/<today>-2`, `-3`…
3. `git commit --allow-empty -m "Start batch <today>"` (GitHub won't open a PR with no commits) and push.
4. `gh pr create --draft --base main`, titled "Batch <today>" (or "… #2"), its body holding the lists "Tickets", "Test
   cases" and "Decisions".
5. Rebase any ticket PR that missed the last batch onto it and retarget it: `gh pr edit --base <batch>`.
6. Read the Dependabot alerts (`gh api "repos/mhussain101/helpdesk/dependabot/alerts?state=open"`) and offer the owner a
   ticket PR for any there are.

## When a ticket PR merges into it

- Add to the batch PR's body its `- closes #<issue>` line, its test cases
  (`npm run -s test-scripts:pr -- <cases> --ref main`, ticked as on the ticket PR) and its lines from `docs/decisions.md`.
  GitHub closes issues only on the batch merge.
- The other open ticket PRs rebase onto the batch. The session that opened a PR does it; if that session is closed, the
  next one to start a ticket does it first. CI and the review must pass again.

## Close the batch

At 12 merged tickets suggest it, or when the owner says "close the batch".

1. List any ticket PR still open into it and tell the owner they miss this batch.
2. `gh pr ready`, bind the PR and turn on Auto-fix (`ccd_pr`). The full suite starts.
3. Fix CI failures and conflicts only, by a PR into the batch; no new behaviour.
4. Once `checks` is green, give the owner the merge command, to run after testing the batch's preview. A merge commit,
   never a squash: the test sheet reads each ticket's own commit.

## Not green

Find the ticket behind each failing test (its `@TC-<issue>-…` tag, or `git log` on the failing file), `git revert` its
squash commit on a branch from the batch, open a PR with it into the batch, and tell the owner. Once the batch has merged,
bring it back as a fresh PR into the next one (a branch that reverts the revert), so it is checked again.

## After the merge

Vercel puts the version live once `checks` passes on `main`, and the production smoke test opens an issue labelled
`production-smoke` if something is wrong. Then: `docs/runbooks/rollback.md`.

## Merge commands

When a PR's checks are green and it waits for the owner, give its command in its own `bash` block:
`gh pr merge <n> --repo mhussain101/helpdesk --squash` into a batch, `--merge` for a batch into `main`. GitHub refuses it
until `checks` has passed. Never run it yourself.
