# Risk levels, and batches that run themselves

*1 Jan 2027: the decision stands, with changes the owner decided on 31 Dec 2026 (#434). The owner no longer tests a batch's cases on its preview before merging it, and no case is recorded as "not checked": they look at the things its PR lists, five at most, and test the cases later, in the test pack's sheet. When a batch has merged, Claude looks for mistakes made in more than one of its PRs, and one issue is filed if there are any: the workflow "Repeated mistakes", beside the three named under "Turning it on". `docs/workflow.md` is always high risk, and a batch PR names a change to it. High-risk ticket PRs are tested one by one, as before (`docs/workflow.md`, "Ship").*

*Amended 1 Jan 2027, by the owner: Vercel no longer makes a preview of a batch's branch. Each merge into a batch made one: 28 of the 83
deployments in 24 hours, and the free plan allows 100 a day, production's included. Ticket PRs kept their previews (only the high-risk ones do now: see the next note), and a batch's merge
into `main` deploys as before. The cost: what a low-risk ticket names to look at is first seen on the live site, after the merge, because a
ticket's preview loses its database when its PR closes. So low-risk work now reaches `main` without a person looking at it first. Where this page
says otherwise, or "the batch's preview", it is out of date.*

*Amended again 1 Jan 2027, by the owner: a low-risk ticket PR gets no preview either, as nobody has to look at it: 11 of the last 100 preview
deployments. Vercel deploys before the risk is known, so the "Batch" Action has it deploy the high-risk ones, from a branch `pr-preview/<PR
number>` (`docs/agents/batches.md`, "Your ticket PR"). The cost: a low-risk PR that runs no browser test is first built with its batch's full suite.*

Replaces [ADR 0003](0003-a-daily-batch-into-main.md), [ADR 0004](0004-several-batches-a-day.md),
[ADR 0005](0005-a-batch-stays-a-draft-until-green.md) and [ADR 0006](0006-batches-of-up-to-12-tickets.md). Decided by
the owner on 28 Dec 2026, after a review of the last 100 PRs (22 to 28 Dec). In that week work waited for the owner at 86
ticket merges, 66 question pop-ups (184 questions, about 79% answered with Claude's recommendation), 10 batch merges and
about 126 messages that only passed on a CI result, started the next ticket or updated the batch.

## The decision

**Batches.** Ticket PRs go into the open `batch/*` branch, squashed; the batch goes into `main` as a merge commit. One
batch is open at a time, always cut from `main`, so a ticket pulled from one batch never rides into the next. A ticket PR
runs lint, typecheck, unit tests and the browser tests it adds or changes; the full suite runs once per batch, when it
closes. At most 12 ticket PRs wait for the owner.

**Risk levels.** A script in CI labels every ticket PR from the files it changes, using the batch branch's copy of the
script, so a PR can't loosen its own rules. Claude or the owner can raise a level, never lower it.

- **High**: where a mistake is hard to undo or shows data to the wrong person. Sign-in with its pages, workspace separation, a
  migration that touches data already stored, who can open a file, who can see a request in the customer portal, automatic clean-up (the daily jobs and the code they delete with), money, new dependencies, the AWS templates in `aws/`, CI and the
  automation (with the settings files in the top folder, `CLAUDE.md`, `HOW-WE-WORK.md`, and `batches.md` and `aws.md` in `docs/agents/`), and anything raised by hand, always while a
  ticket's setup isn't finished. The owner tests it on its own preview and merges it.
- **Low**: everything else, including new tables and optional columns, the forms on sign-in pages (`*-form.tsx`), product rules,
  `DESIGN.md`, ADRs and the other guides in `docs/agents/`. It merges into the batch by itself once CI and the review pass, and its description names its own ticket and test cases (#597) and the decisions it logs (#542). The batch PR lists the rules
  that changed, so the owner reads them before merging.

Shortened by the owner on 29 Dec 2026. The first list also had any database change, deletion, privacy, every product rule and
runbook, and marked 39 of the last 40 ticket PRs high. On the same 40 this one
marks 35, of which 15 only touch CI, what the tests run on, and the automation.

**The review must say pass.** A clear pass for the newest commit is needed. No verdict, an error or an open finding
blocks the merge: 17 merged PRs in the 100 had a green review check and no verdict at all.

Note, 31 Dec 2026 (#438): at first only the automation looked at the verdict, so auto-merge put PR 431 into a batch two minutes after its
review failed. By the owner's decision GitHub itself now requires `review verdict` on a batch, for the owner's merges too. The
automation records it on a PR that only takes a ticket out, and starts a review again that ended without one. The cost: while
the review can't run, nothing merges into a batch (`docs/agents/batches.md`, "The review verdict").

**Decisions.** Claude searches the rules and cites the one it follows. If there is none and the choice is easy to undo,
it takes its own recommendation, logs it in the ticket's own file in `docs/decisions/` and carries on. The owner reads the batch's entries once,
on the batch PR. What must still be asked is listed in `CLAUDE.md`.

**A batch closes itself** at 12 merged tickets, or at 18:00 London time with at least one, or when the owner says "close
the batch". The owner tests once, on the batch's preview: low-risk cases to tick, high-risk ones shown as done. A case
left unticked is recorded as "not checked". Only the owner merges into `main`; the next batch then opens by itself.

**When a batch is red**, Claude gets one attempt at a fix in GitHub Actions. If that fails, the ticket behind the failure
is reverted and the suite runs again; it comes back in the next batch. If the ticket can't be told, it stops and tells the
owner. An automatic fix that touches a high-risk file waits for the owner.

**A problem found on the batch preview**: a small fix is a new PR into the same batch; anything bigger is reverted and
comes back in the next one.

**A closed batch can't be merged until its suite passes.** GitHub's own protection requires the check, on `main` and on the
batches ([ADR 0012](0012-production-needs-less-watching.md)), so CI no longer keeps a closed batch a draft. The free plan has
that protection only while the repository is public: ADR 0012 says what to do before making it private.

**Setup is Claude's job**, with the AWS and Vercel CLIs. Only what those can't do goes to the owner.

## Turning it on

The decision rule, the log and Claude doing the setup apply at once. The automatic parts come with their own PR. In
their first batch CI only labels each PR and says "would have merged"; if the owner agrees with every label, merging
starts with the next batch. The repository variable `AUTO_MERGE` turns it off at any time. Until then the batch is run by
hand, as `docs/agents/batches.md` says.

The automation is `scripts/batch/` and the workflows "Batch", "Batch fix" and "Claude Code Review". `docs/agents/batches.md` says
how it behaves.

## Consequences

- By the files changed, 27 of the 86 ticket PRs merged in that week (31%) would have been low. Counting purely additive
  database changes as low would make it about 40%: look again after three batches.
- Low-risk work reaches the batch without a person looking at it first, and `main` only after one has.
- A wrong logged decision costs a small fix PR. That is why anything hard to undo is still asked.
- No new service: GitHub Actions, and the Claude login it already has.
