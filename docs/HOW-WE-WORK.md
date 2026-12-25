# How we work

Three rules:

1. **Vertical slices only.** Every piece of work ends with something you can click on a real URL.
2. **Production from day one.** Every PR gets a Vercel preview link. Each batch of up to 12 tickets merges to `main` and deploys, several times a day.
3. **You decide what, Claude decides how, CI decides whether.** You approve the spec and click through
   the preview. Claude writes the code and tests. GitHub Actions checks it.

## The flow for each feature (Matt Pocock's skills)

| Step | You type | What happens |
| --- | --- | --- |
| 1. Align | `/grill-with-docs` | Claude interviews you until the feature is unambiguous, and updates `GLOSSARY.md` and `docs/adr/` as it goes |
| 2. Spec | `/to-spec` | The conversation becomes a spec, filed as a GitHub issue |
| 3. Split | `/to-tickets` | Thin tracer-bullet tickets with blocking links, each at most a day |
| 4. Triage | `/triage` | Tickets labelled `ready-for-agent` (Claude can build it) or `ready-for-human` (you decide or do it) |
| 5. Build | `/implement #<issue>`, or comment `@claude implement this` on the issue | Test-first, self-review, then a PR into the open batch. The ticket's own browser tests run in CI once the PR is open, never on your Mac. |
| 6. Check | — | CI goes green, Vercel posts a preview link. You click through the acceptance criteria, then follow each TC case in the PR description, which has its steps and expected result written out, ticking its box when it passes. Merging with every box ticked means "passed on preview". |
| 7. Batch | press **Squash and merge** | The ticket joins the open batch PR, which lists its issue and test cases |
| 8. Ship | say "close the batch", then **Merge** the batch PR once green | The full browser suite runs on the batch and Auto-fix fixes failures. The batch PR stays a draft, so it can't be merged, until the suite passes. Claude tells you when it's green; your merge deploys it |

Side tools: `/diagnosing-bugs` for a bug, `/prototype` when unsure what a screen should be, `/ask-matt` when unsure which skill fits.
Every Friday: `/improve-codebase-architecture`, then `/retro`.

## Your day

Work ships in batches of up to 12 tickets, several a day (why: [ADR 0003](adr/0003-a-daily-batch-into-main.md),
amended by [ADR 0004](adr/0004-several-batches-a-day.md), [ADR 0005](adr/0005-a-batch-stays-a-draft-until-green.md)
and [ADR 0006](adr/0006-batches-of-up-to-12-tickets.md)).

**Morning, 15 minutes**
Start on the [board](https://github.com/users/mhussain101/projects/1): the "Needs me" view lists what waits on you
(`ready-for-human`, `needs-info`, anything with an Owner to-do), and the In review column is what to check on preview.

1. Check no closed batch is left unmerged. Then tell Claude "start a batch": if the last one went red, it first pulls
   out the ticket(s) behind the failing tests so the rest ships, and tells you which ones come back. Then it cuts a
   new batch from `main` with a draft PR (`batch/<date>`, or `batch/<date>-2` and so on later in the day).
2. Issues filtered by `ready-for-human`: answer or decide each one.

**Build blocks, all day**
3. Start tickets from the current milestone (`/implement #<n>`, one session each), up to 12 waiting for you at once.
4. Each ticket PR into the batch with green CI: open its Vercel preview, click through its cases, then
   **Squash and merge**, or comment with `@claude` saying what's wrong.
5. Once enough tickets are in (Claude suggests it after 12), tell Claude "close the batch". The full suite runs,
   about 15 minutes, and the batch PR shows as a draft until it passes. When Claude says it's green, press **Merge**
   on the batch PR (a merge commit). Then "start a batch" again.
   Write one line in the milestone issue: what shipped.

**End of day, 5 minutes**
6. Close and merge the last batch if it has tickets in it, so nothing waits overnight.

## Which model for what

Pick the model when you start the session. Mistakes in planning spread to every ticket, so planning gets the strongest one.

| Work | Model | Effort |
| --- | --- | --- |
| Planning: `/grill-with-docs`, `/to-spec`, `/to-tickets`, `/improve-codebase-architecture` | Fable (enforced) | High |
| Tickets touching sign-in, workspace separation, database changes or deletion | Opus | High |
| Ordinary tickets | Opus | Medium |
| Wording, docs, small styling | Sonnet | Medium |
| Automatic PR review on GitHub | Set by its plugin | — |

**Enforced** means those four commands refuse to start on any other model and tell you to switch
(`scripts/claude-hooks/require-fable.mts`, run by `.claude/settings.json`). As a new session's first message the command
starts, then stops before it can do anything. The check is made once per command, so stay on Fable until the planning
session is done. The effort level and the other rows are a guide.

## Old worktrees

A worktree is a second copy of the project on your Mac that Claude makes to work on a ticket, 1 to 6 GB each. Once a
batch has merged into `main`, the next Claude Code session you start in this project deletes its tickets' worktrees in
the background and names them (`scripts/claude-hooks/clean-merged-worktrees.mts`, run by `.claude/settings.json`).
GitHub Actions can't do this, because it can't reach your Mac.

Only worktrees in `.claude/worktrees/` go, with their installed packages and local test data. Branches are kept. A
worktree stays if it has uncommitted changes, commits made after its PR merged, a file such as `.env.local`, or a program
running in it. The ones the Claude app made also stay: archive their session and the app handles them.

To see what would go without deleting anything: `node scripts/claude-hooks/clean-merged-worktrees.mts --dry-run`.

## Release test run

Before each release, a tester runs every case that passed on preview against production (https://chatnow.help),
using the scripts in [`docs/test-scripts/`](test-scripts/README.md). The tester has no GitHub access and works only
in the Google Sheet.

Sheet: [Helpdesk — test scripts & results](https://docs.google.com/spreadsheets/d/1Za-eDXhuwm02oghfJMzKMmDlW62F6yDaNFHctKKK7po/edit).

1. **Sync.** Nothing to do: the sheet syncs itself on every merge to `main` (the "Sync test sheet" GitHub Action).
   It rewrites the Scripts tab from the scripts, adds a Features row for each new issue (Status "Built — awaiting
   preview check", Open bugs "0") and refreshes the generated Features columns. It never changes Status, Last release
   passed, Open bugs or Notes, nor PR and Merged on once filled in, and never touches Run tabs. Check the Action's
   last run on `main` is green; to sync again, run it from Actions → "Sync test sheet" → Run workflow. Fallback if
   the Action can't run: tell a local Claude session "sync the test sheet" (it writes the same rows through the
   Google Sheets connector).
2. **Copy a Run tab.** Copy the Scripts tab to a new "Run – Release N" tab. Fill in its header: the release, the
   production commit, the Playwright CI run link for that commit, the tester's name and the run dates.
3. **Tester runs it.** For each case the tester records Result (Pass / Fail / Blocked / Not run), Tested by, Date
   and Actual result / notes. Test data: addresses `qa+r{N}-tc<id>@…` and workspaces starting `qa-`.
4. **File bugs from the failures.** Tell Claude "file bugs from Run – Release N". It opens one issue per failed case,
   labelled `needs-triage` and `bug`, quoting the TC ID, steps and actual result, and links it in the Bug issue
   column. If the script was wrong rather than the app, the fix PR updates the script.

## Rules of thumb

- A ticket is at most a day. If it's bigger, run `/to-tickets` on it again.
- No more than 12 ticket PRs waiting for your check at once. Finish before starting.
- If a day ends with nothing merged, the next morning's first job is to make the ticket smaller, not to add process.
- New tool, service or abstraction: only when the ticket in hand can't be done without it.

## The safety system (all of it)

- Changes reach `main` only by a batch PR. GitHub can't require CI on this private repository on the free plan, so
  CI keeps a closed batch PR a draft, which GitHub won't merge, until its full suite passes (ADR 0005).
- Only you merge ticket PRs and batch PRs.
- Claude never sees your passwords or API keys. Keys live in Vercel and GitHub settings.
