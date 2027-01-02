# Running a batch

Why: `docs/adr/0013-risk-levels-and-batches-that-run-themselves.md`. The "Batch" GitHub Action does what this page says
(`scripts/batch/tick.mts`, `.github/workflows/batch.yml`). It looks at everything whenever a PR, CI run or review changes, and
twice an hour. To make it look now: `gh workflow run batch.yml`. When GitHub breaks for a moment it asks up to three times, but only for
what does no harm done twice (decision 112). Anything else stops that run.

GitHub takes changes to `main` and `batch/*` only through a PR whose `checks` passed
(`docs/adr/0012-production-needs-less-watching.md`). Into a batch, the `review verdict` must also have passed on the PR's newest commit
("The review verdict", below). Nobody can go round either, the owner included; "When the review can't run" says what the owner does then. The one push to a batch is the one that creates it.

**The open batch** is the open PR from a `batch/*` branch into `main` (`gh pr list --state open --search "head:batch/"`): a
draft until it closes. If there is none, look at the Action's last run before cutting one by hand.

## On, off and dry run

The repository variable `AUTO_MERGE` is `on`: low-risk PRs merge by themselves. Anything else, or no variable: a dry run, where
each PR says "It would have merged by itself now" and the owner merges it. Labels, and batches that open, close and get mended,
work either way. Only the owner changes it: `gh variable set AUTO_MERGE --body on` (or `off`).

## Review it first

The last step of every ticket, before its PR is opened, because a low-risk PR can merge soon after. GitHub's own review of the PR
still follows: it looks for bugs, security and broken rules, and this one checks the work against the ticket and our standards.

1. Commit first, as it only sees committed work. `git fetch origin <batch>`, then run the skill `mattpocock-skills:code-review` with `origin/<batch>` as its fixed point.
   Start its two sub-agents as `standards-reviewer` and `spec-reviewer` (`.claude/agents/`), which set their own models. For a ticket that touches
   sign-in, workspace separation, database changes or deletion, give `standards-reviewer` the model `opus` as well.
2. Its spec is the ticket's issue; with no ticket, what the owner asked for. Its standards are `CLAUDE.md`, the area's file in `docs/requirements/`, `docs/DESIGN.md` for a
   screen, and the ADRs that apply.
3. Fix broken rules and anything the ticket asked for that is missing or wrong, and take out what it didn't ask for. Code smells are
   suggestions: fix one only if it is in this ticket's code and makes it simpler.
4. If you changed anything, run the checks (`CLAUDE.md`, "Commands") and commit. Review again only if the fix was large.
5. Say in the PR, under "Review", what it found, what you fixed, and what you left and why. Never write "fixed #2" or "closes #2"
   there for a finding: GitHub and the batch automation read that as closing issue 2.

Where the skill isn't installed, as for `@claude` on GitHub, make the same two checks yourself, against the ticket and against the
standards in step 2, and say so under "Review".

## Your ticket PR

Write the title and the description for this ticket, starting from nothing: a description copied from another PR, or a file that another session left,
went up three times in one batch (#597). Save the description in a new file with the ticket's number in its name, and check it before the PR is opened, with the title and
the file that `gh pr create` then gets. Give the file's full path: `$TMPDIR` is another folder outside the sandbox.

```bash
node scripts/batch/check-ticket.mts --base origin/<batch> --title "<title>" --body-file <file>
```

It reads what is committed, and fails when the description names a ticket ("Issue: #12", "For #12", "closes #12") but nowhere the one in the title, or when its "Test cases" aren't the PR's:
every case that the PR adds to `docs/test-scripts/` has to be there. A case whose script or browser test it changes may be, and no other. Only a PR that adds a whole area's file says "No test cases" and why, as they would hardly fit. The check `ticket and test cases` does
the same on the PR, on each push and each edit of the title or description, and not on a batch PR or one that mends a batch.

- The Action labels it `risk: high` or `risk: low` and keeps one comment on it: the level, why, and what it waits for. The rules
  are in `scripts/batch/risk.mts`; the batch branch's copy counts.
- **"Look at"** in its description: one or two lines on what only a person can judge, such as an email's wording or a new screen, each with
  where to click and what should happen. Or "Nothing". The batch PR gathers them under that heading, so spell it like that.
  The owner looks on the live site, after the batch merges. If it can't be seen there (`/components` and `/test-email` are off), label the PR `risk: high`, so that they look on its own preview.
- **"Decisions logged"** in its description: a line for each row the PR adds to `docs/decisions/<ticket>.md`, its number first and then a colon, as in
  `- 467.1: the cursor moves when a form is answered`. Or "None". The check `decisions logged` fails when a new row's number is missing or another
  decision's is there, and its error names them. Numbers after the colon aren't read, nor is a line that starts with "None"; a list item or paragraph without a colon is read
  whole, so "219 (218 is used by #558)" fails. Each row has its own number there: "467.1 to 467.3" fails. A row that the PR only changes may be named. Rows that only the batch
  has aren't the PR's. It runs on each push and each edit of the description (`.github/workflows/pr-changed.yml`), so a corrected description needs no push. Edit it rather than
  run the check again, which reads the old one; an edit also starts a check that never ran, as when the PR was opened between two batches. Not on a
  batch PR, nor on one that mends a batch. GitHub doesn't require it: a high-risk PR shows it in red, and can still be merged.
- **"Criteria not met"** in its description: only when the PR leaves some of its ticket's acceptance criteria open. A line for each, its number first and then a
  colon, as in `- 2: needs the owner's key`, or `- 2, 4 and 5: …`. Count every checkbox under the ticket's "Acceptance criteria" from the top, those already ticked too. In a PR
  that closes several tickets, name the ticket before the number, `- #570 2: …`; a line without it counts for each of them. With every criterion met, leave the section out or write only "None".
  When the PR merges into the batch, the Action ticks the ticket's other criteria, and no box outside that section (`scripts/batch/criteria.mts`). It says so in a comment on the
  PR, which also keeps which boxes it ticked: don't edit or delete it. If a line isn't in this form, or names a number that isn't there, it ticks nothing and the comment says so: then tick
  them by hand. It reads the description once, as the PR merges, and a box that someone changes afterwards stays as they put it.
- **Preview**: only a high-risk PR into the open batch has one. Vercel deploys on the push, before the risk is known, so `vercel.json`
  turns every branch off but `main` and `pr-preview/**`, and the Action copies each of those PRs' newest commit to
  `pr-preview/<PR number>` (`scripts/batch/tick.mts`). Never push there yourself. The Action's comment on the PR gives the address,
  `https://helpdesk-git-pr-preview-<PR number>-m1-09fa.vercel.app`: it works once the Vercel check has passed, a few minutes after the
  push. To have a low-risk PR's preview, raise it.
- **Raise it** with `gh pr edit <n> --add-label "risk: high"` when the files don't show the risk, and always while its setup
  isn't finished. A raised level stays: taking the label off changes nothing.
- **Low** merges by itself once `checks`, `decisions logged` and `ticket and test cases` passed, the review says pass for the newest commit, nobody's comment is open and it has
  no conflicts. **High** waits for the owner: give them its merge command.
- The review's answer is the status `review verdict`. Fix each finding and push. If one is wrong, resolve its thread with a reply
  saying why, then `gh workflow run claude-code-review.yml -f pr=<n>`.
- When another PR merges and yours has conflicts, rebase it onto the batch. The session that opened a PR does it; if that session
  is closed, the next one to start a ticket does it first. How: "Conflicts", below.

## The review verdict

The ruleset "batch branches" requires `review verdict` beside `checks`, so a failed, running or missing one stops the owner's merge and
auto-merge too. The ruleset "main" doesn't: a batch PR isn't reviewed again.

- **Drafts** aren't reviewed. The review starts when the PR is marked ready.
- **No verdict and no review running**, as when a batch merged during the review: the Action starts it again, once for each commit, and says
  so on the PR. If that gives none either, start it by hand: `gh workflow run claude-code-review.yml -f pr=<n>`. A PR moved to the next batch
  keeps its verdict.
- **A PR that takes a ticket out** isn't reviewed. The Action records a passed verdict on the commit it made itself. A commit added
  to that PR is reviewed, and so is the PR when GitHub didn't take the verdict.

**When the review can't run**, for example at a usage limit, no PR merges into a batch. A review that ended in an error, or without a clear
answer, is recorded as a fail ("The review gave no verdict. Run it again."), and the Action doesn't start it again. Wait until it works
and start it by hand, as above. If a PR can't wait, the owner takes `review verdict` off the ruleset, and puts it back once the review
works. Claude gives the owner the command and never runs it unasked:

```bash
# Off: only `checks` is required
gh api repos/mhussain101/helpdesk/rulesets/30717988 --jq '{rules: (.rules | map(if .type == "required_status_checks" then .parameters.required_status_checks = [{context: "checks", integration_id: 15368}] else . end))}' | gh api -X PUT repos/mhussain101/helpdesk/rulesets/30717988 --input -
```

```bash
# On: `checks` and `review verdict`
gh api repos/mhussain101/helpdesk/rulesets/30717988 --jq '{rules: (.rules | map(if .type == "required_status_checks" then .parameters.required_status_checks = [{context: "checks", integration_id: 15368}, {context: "review verdict", integration_id: 15368}] else . end))}' | gh api -X PUT repos/mhussain101/helpdesk/rulesets/30717988 --input -
```

Either prints the ruleset as it then is. On the website: Settings → Rules → Rulesets → "batch branches" → "Require status checks to pass".

## Conflicts

Work with the skill `mattpocock-skills:resolving-merge-conflicts`: find out why each side made its change, and keep both. Two files have their
own way:

- **A migration** (`drizzle*/`): make yours again, on top of the batch's. Settle the schema file first, keeping both changes. Then put the
  migration folder back as it is on the batch, without your `.sql` file and its snapshot (never merge `_journal.json` or a snapshot by hand), and run that schema's `db:generate` command. Copy over anything written
  by hand in your old file, such as a safety note. If the preview's build then says that a table or column is there already, its databases
  still have your first version: delete the Neon branch `preview/pr-preview/<PR number>` and redeploy, which empties the preview of its test data. For the main
  schema, delete it in the project `helpdesk-main` only. For a region or workspace schema, delete it in all three projects, as
  `scripts/neon-preview-cleanup.sh` does: the list of workspaces is in `helpdesk-main`, and a list without its databases fails every build.
- **`docs/decisions.md`**, in a PR that still adds rows to its table: take the batch's table as it is, and move your rows to your ticket's own file
  (the top of `docs/decisions.md` says how). Give the new numbers to the PR's description and any comment, test or rule that cites them.

Then run the checks (`CLAUDE.md`, "Commands"), with the tests of every file that had a conflict, and push with `--force-with-lease`. The conflict is settled when
CI passes, and the PR's diff against the batch shows only your ticket.

## The batch PR

The Action writes what to look at, its tickets, the rules they changed, decisions and test cases between two marker lines, from the ticket PRs'
descriptions. Vercel makes no preview of a batch or of a low-risk PR ("Your ticket PR", above), so the owner looks at those things on the live site.
What to look at is at most five points, high-risk tickets first, and how many were left out. The test cases are a record, with the ticks
from the tickets' own previews: nobody ticks them here. Text outside the markers is left alone. So a ticket PR needs "(#<issue>)" at the end of its
title and its test cases as `npm run -s test-scripts:pr` prints them.

It also labels those tickets' issues `merged-into-batch` and takes `ready-for-agent`, `ready-for-human` and `needs-triage` off them. They stay
open until the batch merges into `main`, and then lose `merged-into-batch` as they close. Any other open issue loses it too. A ticket that was taken out doesn't get
its old label back, as the next batch opens a PR for it, or tells the owner that it can't.
The acceptance criteria that its PR had ticked are unticked, but not one that was ticked before, nor one that another PR for the ticket, still in the batch, meets too.

## Closing

At 12 tickets, or at 18:00 London time with at least one. When the owner says "close the batch": `gh pr ready <batch PR>`. The Action
then puts the label `batch-closed` on it, the owner's sign that this batch is the one to merge. The full suite runs, and the Action calls
the owner on the batch PR when it passes, with what to look at, the decisions, the merge command and the issues to tidy afterwards
(`/tidy-issues`; `docs/workflow.md`, "Ship"): GitHub refuses the merge until
then. A low-risk PR doesn't merge into a closed batch. To put a small fix into it, give the owner
that PR's merge command.

## Red

1. The failed jobs run once more, in case it was chance.
2. Claude gets one try, in the "Batch fix" Action. Its PR runs the full suite and the review. A low-risk one merges by itself; a
   high-risk one waits for the owner.
3. If that fails, a PR takes out the ticket behind each failing test: the one in its `@TC-<issue>-…` tag, else (always for an
   area's `@TC-101`) the only one that changed the failing file. It isn't reviewed, and merges by itself once the full suite passes without it.
4. If the ticket can't be told or taken out, or the suite still fails, the Action calls the owner and stops. Then find the cause
   and fix it with a PR into the batch: no new behaviour.

## After the merge

The Action opens the next batch and assigns it to the owner, moves the ticket PRs that missed the last one into it, and opens a PR for each
ticket that was taken out. That PR is always high risk and still has the fault: fix it there.

It also starts the workflow "Repeated mistakes", once for each batch: Claude reads the batch's PRs for a mistake made in more than one, and one
issue is filed if there is any (`docs/workflow.md`, "Ship"). Nothing waits for it. If its run failed, start it again:
`gh workflow run repeated-mistakes.yml -f batch=<batch>`.

Vercel puts the version live once `checks` passes on `main`, and the production smoke test opens an issue labelled
`production-smoke` if something is wrong. Then: `docs/runbooks/rollback.md`.

When starting on a new batch, read the Dependabot alerts
(`gh api "repos/mhussain101/helpdesk/dependabot/alerts?state=open"`) and offer the owner a ticket PR for any there are.

## Slack

The Action also tells the owner in Slack what happened and the one thing to do next, in one channel. 🔴 means that they have to do something, and tags them;
⚪ that they don't. The wording is the owner's (#559), in `scripts/batch/messages.mts`. Change it only if they ask.

| About | It tells when |
| --- | --- |
| A ticket PR | it opened (⚪) · a high-risk one can be tested and merged (🔴) · it merged into the batch (⚪) · CI failed (⚪), and still does an hour later (🔴) · it has a conflict (🔴) |
| A batch | it closed (⚪) · it can be merged (🔴) · its suite failed twice (⚪) · Claude's fix is high risk (🔴) · a ticket is taken out (⚪) · it is stuck (🔴) · it merged, with what to look at (🔴) |
| The live site | its smoke test failed, or CI failed on `main` (🔴) |
| Our other workflows | one failed, such as "Ticket in progress" or "Sync test sheet" (🔴). "Batch" itself: when it still does an hour later |
| Planning | a release's last spec closed (🔴) · an issue got the label `ready-for-human` (🔴) · a spec has had no tickets for an hour (🔴) |

- **A new comment that calls the owner** (`tellOwner` in `tick.mts`) goes to Slack by itself, as its first sentence and a link. Give it a message of
  its own if the owner has wording for it.
- **"Next"** comes from the same rules as a new session's and `/implement`'s (`scripts/claude-hooks/ticket-rules.mts`).
- **Once each.** What Slack was told is kept in one comment on the newest batch PR, "For the automation", and goes along to the next batch. Don't edit or
  delete it: without it, Slack starts afresh and isn't told of what there is by then. What Slack didn't take is tried again on
  each run, for as long as it is still so: what is over by then isn't sent.
- **A new workflow** goes in one of the two lists in `scripts/batch/workflow-news.mts`, and in `batch.yml` if it is watched: a test checks it. A failed
  workflow is told once, until it has worked again, and not if that began over a day ago. Nothing tells when "Batch" itself can't get as far as its script.
- **Nothing waits for it.** With Slack down, or `SLACK_WEBHOOK_URL` missing, the batches carry on.
- GitHub doesn't say when a PR gets a conflict, so that can come half an hour late, as can "still fails" and what is about planning.

Only the owner can set it up. None of these values is ever pasted into a chat:

1. Open <https://api.slack.com/apps>, press "Create New App", then "From scratch". Name it "Helpdesk" and choose your workspace. Under "Incoming Webhooks", switch
   it on, press "Add New Webhook to Workspace" and choose the channel. Copy the webhook's URL.
2. Save it at <https://github.com/mhussain101/helpdesk/settings/secrets/actions/new>, with the name `SLACK_WEBHOOK_URL`.
3. In Slack, open your own profile, press the three dots and "Copy member ID". Save it at
   <https://github.com/mhussain101/helpdesk/settings/variables/actions/new>, with the name `SLACK_OWNER_ID`.
4. In Slack, open the channel's notification settings and choose mentions only.
5. Try it: `gh workflow run batch.yml -f slack_test=true` sends two messages, and the second tags you.

## By hand, if the Action can't

- **Start**: `git switch -c <batch> --no-track origin/main`, where `<batch>` is `batch/<today>`, then `batch/<today>-2`…;
  `git commit --allow-empty -m "Start batch <today>"` and push; `gh pr create --draft --base main`, titled "Batch <today>" (or
  "… #2"), its body `firstBody` from `scripts/batch/rules.mts`, so the Action can fill it in. Then `gh pr edit --base <batch>` each
  PR that missed the last one.
- **Take a ticket out**: `git revert` its commit on a branch from the batch, and open a PR into the batch. This one is reviewed.

## Merge commands

When a high-risk PR's checks are green, or any PR's while `AUTO_MERGE` isn't on, give the owner its command in its own `bash`
block: `gh pr merge <n> --repo mhussain101/helpdesk --squash` into a batch, `--merge` for a batch into `main`. GitHub refuses it
until `checks` has passed, and into a batch the `review verdict` too. Never run it yourself.
