# How we work

Three rules:

1. **Vertical slices only.** Every piece of work ends with something you can click on a real URL.
2. **Production from day one.** A high-risk ticket PR gets a Vercel preview; a low-risk one and a batch have none. Each batch of up to 12 tickets merges to `main` and deploys, several times a day.
3. **You decide what, Claude decides how, CI decides whether.** You approve the one-page brief and test
   what matters on a preview. Claude writes the code and tests. GitHub Actions checks it.

## The flow for each feature (Matt Pocock's skills)

Which skill runs when, and what each stage leaves for the next: [the workflow](workflow.md). Claude names the next step, with the command
to paste, so you don't have to remember it.

| Step | You type | What happens |
| --- | --- | --- |
| 1. Align | `/grill-with-docs` | If the release relies on an outside service, Claude researches it first. Then it interviews you until the feature is unambiguous, and updates `CONTEXT.md` and `docs/adr/` as it goes. It ends with one page of the choices that are hard to undo, the brief. Read it, then type **Brief approved**. If Claude changes it, type that again |
| 2. Spec | `/to-spec` | The conversation becomes a spec, filed as a GitHub issue that starts with the brief. Refused until you have approved the brief; `/to-spec anyway` skips that check |
| 3. Split | `/to-tickets` | Thin tracer-bullet tickets with blocking links, each at most a day. Refused like `/to-spec`, unless the spec you name (`/to-tickets #<spec>`) has a brief; `/to-tickets anyway` skips that check |
| 4. Ready | — | `/to-tickets` labels each ticket `ready-for-agent` (Claude can build it), or `ready-for-human` if you decide or do it. `/triage` is only for issues other people open |
| 5. Build | `/implement #<issue>`, or comment `@claude implement this` on the issue | Test-first, then a review of the finished work against the ticket and our rules (`/mattpocock-skills:code-review`, which Claude runs by itself) and its fixes, then a PR into the open batch. `@claude` on GitHub doesn't have that skill, so it makes the same checks itself. The PR says what was found, under "Review". The ticket's own browser tests, and the full set of other tests, run in CI once the PR is open, never on your Mac: there Claude runs only the tests of what it changed. |
| 6. Check | — | CI labels the PR low or high risk. **Low**: nothing for you; it joins the batch once CI and the review pass, and its description names its own ticket and test cases, and the decisions it logs. **High**: Claude gives you the preview and the cases; test them, tick them and press **Squash and merge**. |
| 7. Batch | — | It closes itself at 12 tickets, or at 18:00 London time with at least one, and gets the `batch-closed` label. The full suite runs, and GitHub lets you merge once it passes. If it fails, Claude gets one try at a fix, then the ticket behind it is taken out and comes back in the next batch. |
| 8. Ship | **Merge** the batch PR | Read the decisions, then press Merge. That deploys it, and the next batch opens. The top of the PR says what to look at on the live site (five things at most). You test the cases later, in the test pack's sheet. A smoke test then opens the live site, and files an issue assigned to you only if something is wrong. Claude also looks for mistakes it made in more than one of the batch's PRs, and files one issue for you if there are any. Then type `/tidy-issues` in a new session: Claude puts the issues in order, and asks you what only you can decide. |

**Low-risk merging starts as a dry run.** Each low-risk PR says "It would have merged by itself now", and you merge it. When you
agree with every label in a batch, switch it on: `gh variable set AUTO_MERGE --body on`. `off` stops it again at any time. The
rest, from labels to opening and closing batches, works either way ([how](agents/batches.md)). To close a batch early, tell
Claude "close the batch".

Side tools: `/diagnosing-bugs` for a bug whose cause isn't known, `/prototype` for behaviour that pictures can't settle.
After each release: `/improve-codebase-architecture`.

## What needs you

| Risk | What | You |
| --- | --- | --- |
| High | Sign-in with its pages, workspace separation, changes to data already stored, who can open a file, who can see a request in the customer portal, automatic clean-up, money, new dependencies, the AWS templates, CI and the automation (with `CLAUDE.md`, the workflow, the guides to batches and AWS, and this page), and anything raised by hand, such as a ticket whose setup isn't finished | Test it on its own preview, then merge it |
| Low | Everything else, including new tables and product rules | Nothing until the batch, whose PR lists the rules that changed |

A script in CI decides from the files changed. You or Claude can raise a level, never lower it.

**Questions.** Claude follows a written rule if there is one. If not, and the choice is easy to undo (wording on a screen,
layout, sort order), it decides and logs it in a file of the ticket's own ([the decision log](decisions.md)). It still asks about email wording,
limits, what is stored or deleted, who can see what, security and money.

## Your day

**Slack tells you what happened and the one thing to do next**, with the command or prompt to paste. 🔴 means that you have to do something, and
tags you. ⚪ means that you don't. So you can set Slack to notify you of mentions only, and read the rest when you like. It tells you of PRs that
open, fail, conflict or are ready for you; of batches that close, can be merged, get stuck or went live; of a live site that may be broken; of a
workflow that failed on GitHub; and of a decision, a spec without tickets or a finished release ([all of it, and how to set it up](agents/batches.md)).

Or start on the [board](https://github.com/users/mhussain101/projects/1): its "Needs me" tab, beside "Board", lists what waits on you.

1. **High-risk tickets**: test and merge them as they come.
2. **Start sessions**: `/implement #<n>`. One ticket each, at most three sessions at once. A new session shows what waits for you and the
   command to paste, and when its PR is open, it gives you the prompt for the next one. If a ticket can't start yet, `/implement` refuses it, and
   says why and which one to take instead. `/implement #<n> anyway` starts it all the same.
3. **Once per batch**, when a comment on the batch PR calls you: read the decisions and reply "change 467.1 to …" for any
   you want different; then press **Merge** (a merge commit). Once it is live, look at the things it lists. A problem is fixed
   in the next batch; if it can't wait, [roll back](runbooks/rollback.md). Then `/tidy-issues`, in a new session.

## Which model for what

Pick the model when you start the session. Mistakes in planning spread to every ticket, so planning gets the strongest one.

| Work | Model | Effort |
| --- | --- | --- |
| Planning: `/grill-with-docs`, `/to-spec`, `/to-tickets`, `/improve-codebase-architecture` | Fable (enforced) | High |
| Tickets touching sign-in, workspace separation, database changes or deletion | Opus | High |
| Ordinary tickets | Opus | Medium |
| Wording, docs, small styling, filing a ticket, `/tidy-issues` | Sonnet | Medium |
| Looking after a PR: its CI, review comments and conflicts | The session that opened it, on its model | — |
| Automatic PR review, batch fixes and the look for repeated mistakes on GitHub | Opus (set in their workflows) | — |

**Enforced** means those four commands refuse to start on any other model and tell you to switch
(`scripts/claude-hooks/require-fable.mts`, run by `.claude/settings.json`). As a new session's first message the command
starts, then stops before it can do anything. The check is made once per command, so stay on Fable until the planning
session is done. The effort level and the other rows are a guide.

**Sub-agents** are the helpers a session starts for a search, a review or a document. These have their own model, whatever the session
is on, so a Fable session keeps Fable for the judging and for talking to you:

| Sub-agent (`.claude/agents/`) | Does | Model |
| --- | --- | --- |
| `reader` | Finds where something is | Haiku |
| `writer` | Writes a document from a brief, except for the tickets in the first table's second row | Haiku |
| `standards-reviewer` | Reviews a ticket's work against our rules | Sonnet; Opus for the tickets in the first table's second row |
| `spec-reviewer` | Reviews it against the ticket | Opus |
| Any other that is given no model | Whatever the session asks | Opus (`CLAUDE_CODE_SUBAGENT_MODEL` in `.claude/settings.json`) |

Two still copy the session's model: the app's own `Plan` sub-agent, and a fork, which is the session's copy of itself.

**A session summarises its history at 200,000 tokens** and carries on (`autoCompactWindow` in `.claude/settings.json`; the app's own
limit is 400,000). Every request re-reads the whole conversation, so long sessions cost the most: from 11 Dec 2026 to 1 Jan 2027, 68% of
the main conversations' tokens went on requests above 200,000. What a session needs afterwards is in the ticket, its PR and the repo.

A new session is about 86,000 tokens before its first message. Most is the app's own. The plugins and connectors this project
doesn't use are yours to switch off in the app.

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

**For Releases 0 to 3b, use the "Run – Start here" tab instead of steps 2 to 4**: one tab for each area, written and filed as
[the test pack's instructions](agents/test-pack-prompt.md) say.

Before each release, a tester runs every case that passed on preview against production (https://chatnow.help),
using the scripts in [`docs/test-scripts/`](test-scripts/README.md). The tester has no GitHub access and works only
in the Google Sheet.

Sheet: [Helpdesk — test scripts & results](https://docs.google.com/spreadsheets/d/1Za-eDXhuwm02oghfJMzKMmDlW62F6yDaNFHctKKK7po/edit).

1. **Sync.** Nothing to do: the sheet syncs itself on every merge to `main` (the "Sync test sheet" GitHub Action).
   It rewrites the Scripts tab from the scripts, adds a Features row for each new issue or area (Status "Built — awaiting
   preview check", Open bugs "0") and refreshes the generated Features columns. It never changes Status, Last release
   passed, Open bugs or Notes, nor PR and Merged on once filled in. In the test pack's "Run – <nn> …" tabs it adds each new
   test's row and follows changed ones, but never writes to your results. Other Run tabs it leaves alone. Check the Action's
   last run on `main` is green; to sync again, run it from Actions → "Sync test sheet" → Run workflow. Fallback if
   the Action can't run: tell a local Claude session "sync the test sheet" (it writes the same rows through the
   Google Sheets connector).
2. **Copy a Run tab.** Copy the Scripts tab to a new "Run – Release N" tab. Fill in its header: the release, the
   production commit, the Playwright CI run link for that commit, the tester's name and the run dates.
3. **Tester runs it.** For each case the tester records Result (Pass / Fail / Blocked / Not run), Tested by, Date
   and Actual result / notes. Test data: addresses `qa+r{N}-tc<id>@…` and workspaces starting `qa-`.
4. **File bugs from the failures.** Tell Claude "file bugs from Run – Release N". It opens one issue for each fault,
   of type Bug, labelled `bug` and ready to build (or `ready-for-human` if you have to decide something), quoting the TC IDs, steps and actual
   results, and links it in the Bug issue column of each case. If the script was wrong rather than the app, the fix PR updates the script.

## Rules of thumb

- A ticket is at most a day. If it's bigger, run `/to-tickets` on it again.
- No more than 12 ticket PRs waiting for you at once. Finish before starting.
- If a day ends with nothing merged, the next morning's first job is to make the ticket smaller, not to add process.
- New tool, service or abstraction: only when the ticket in hand can't be done without it.

## The safety system (all of it)

- GitHub takes changes to `main` and the batches only through a PR whose `checks` passed, from anyone
  ([ADR 0012](adr/0012-production-needs-less-watching.md)). This is free because the repository is public. Only you merge a
  batch into `main`.
- A new version goes live only once `checks` passes on `main`. Then a smoke test opens the live site and files an issue,
  assigned to you, if something is wrong. It files one too if `checks` fails on `main`. Going back a version: [the runbook](runbooks/rollback.md).
- Database changes must work with the previous version too, so going back is safe.
- Strangers can read this repository but can't start anything that has a secret, and GitHub asks you before it runs CI on their PRs
  ([what they can start](adr/0012-production-needs-less-watching.md)).
- GitHub looks for secrets in the repository, blocks a push that has one, and lists known holes in our packages.
- A low-risk ticket needs green CI and a review that says pass; silence counts as a fail. Turning the GitHub variable
  `AUTO_MERGE` off stops all automatic merging.
- Claude never sees your passwords or API keys. Keys live in Vercel and GitHub settings. It does setup through the AWS and
  Vercel command lines, signed in as you.
