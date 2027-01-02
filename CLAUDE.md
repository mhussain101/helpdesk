# Helpdesk

A multi-tenant help desk (shared inbox for email, web form and live chat) for support teams of 2–25 agents.
Built by one founder, shipped one vertical slice at a time.

@AGENTS.md

## Read when you need it

| For | Read |
| --- | --- |
| What to build next | GitHub Issues labelled `ready-for-agent`; order and scope: `docs/ROADMAP.md` |
| Which skill comes next, planning a release, choosing a ticket to run beside others, filing a bug | `docs/workflow.md` |
| Product rules (wording, limits, behaviour) | The file for your area, from the index `docs/requirements/baseline.md`. Never `archive/`: it holds replaced rules |
| Building or changing a screen | `docs/DESIGN.md` |
| Changing the database, sign-in, workspaces or files | `docs/agents/code-map.md` |
| Risk labels, the review verdict, a PR with conflicts, batches, merge commands | `docs/agents/batches.md` |
| Writing test scripts | `docs/test-scripts/README.md` |
| The owner's manual test pack: write or automate an area, file their failures | `docs/agents/test-pack-prompt.md` |
| Issues, labels, the board | `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md` |
| Product words | `CONTEXT.md` |
| Any AWS task or question | `docs/agents/aws.md` first (London and Frankfurt; CLI profile `helpdesk-look`; `helpdesk` only for what the owner has just approved). This project's rules win |

Stack: Next.js 16 App Router, TypeScript, Tailwind 4, Drizzle on Postgres, Better Auth, Vitest, Playwright; Vercel and
Neon. Pages in `src/app` stay thin; a feature's logic, server actions and tests sit together in `src/features/<area>/`.

## Decisions

1. Search the area's rules, `docs/DESIGN.md`, the decision log (`docs/decisions.md` and `docs/decisions/`) and the ticket. If there is a rule,
   follow it and cite it (`D73`, `TKT-09`, `§1k`).
2. No rule, and easy to undo: take your own recommendation, add a row to your ticket's own file, `docs/decisions/<ticket>.md`
   (how: the top of `docs/decisions.md`), in the same PR, carry on.
   Easy to undo means on-screen wording, layout, sort order, empty states and the like.
3. Otherwise ask, all at once before building (AskUserQuestion, your recommendation first): the wording of emails,
   limits, what is stored or deleted, who can see what, security, money, and anything that contradicts a rule or where
   the ticket and a rule disagree.

## Rules

- Every ticket is a vertical slice: the table, logic and screen a user needs, and nothing for later tickets.
- Test-first (`/tdd`), on a real database: `testDatabases()` (`src/test/databases.ts`). Don't mock the database.
- Each slice adds or extends one Playwright test in its feature's `e2e/<feature>.spec.ts`, tagged with its case in
  `docs/test-scripts/`: in the area's file if it has one (`@TC-101`), else in the issue's own (`@TC-<issue>-<nn>`). No test may
  need another to run first. A PR that changes a covered behaviour updates that script. The merge into `main` puts
  new and changed cases in the owner's sheet: don't write them there by hand, or tell the owner beyond "Test cases".
- No new dependency, service, abstraction or infrastructure unless the ticket in hand needs it. Say why in the PR.
- A migration must work with the version of the app before it, which is live while the databases migrate and comes back in a
  rollback: remove, rename or require something only in a later batch than the one that stopped using it.
  `src/db/migration-safety.test.ts` checks it; `docs/adr/0012-production-needs-less-watching.md` says how.
- Work on a branch, open a PR into the open batch, never push to `main` or a batch branch. Never merge a PR yourself.
- When a ticket is built and committed, and before its PR is opened, run the skill `mattpocock-skills:code-review` (its full
  name: plain `code-review` is another skill) against `origin/<batch>`, without asking. This is the review `/implement` ends
  with: commit first, and run it once. Fix the findings that are right, then open the PR. How: `docs/agents/batches.md`,
  "Review it first".
- PR description: what a user can now do, how to check it (on the preview if it is high risk: a low-risk PR has none),
  the requirement IDs, "Decisions logged" (`- <number>: …` for each row added, or "None": a check reads it), "Look at" (one or two lines on what only a person can judge, or "Nothing": `batches.md`, "Your ticket PR"),
  "Review" (as `batches.md` says), and "Test cases": the pasted output of
  `npm run -s test-scripts:pr -- TC-<issue> …`, never written by hand (or "No test cases" and why). Write it in a new file and, before
  `gh pr create`, check it with `scripts/batch/check-ticket.mts` (`batches.md`, "Your ticket PR").
- After opening a PR, turn on Auto-fix for it (`ccd_pr` `set_monitor`, `auto_fix` and `address_comments` on), without
  asking. A ticket is done when its CI is green.
- Do a ticket's setup yourself with the AWS and Vercel CLIs. Leave the owner only what those can't do, with steps.
  While any is left, label the PR `risk: high`.
- One ticket a session. Once its PR is open, say "Good point to start a new session", with a one-line prompt for the next
  ticket that can run beside the open ones (`docs/workflow.md`, "Build"), or say what to wait for; none while 12 PRs wait for
  the owner. This session then only looks after its PR. Keep what a new session needs in the repo and GitHub, never only in the chat.
- End every other stage of `docs/workflow.md` by naming the next one, with the exact command for the owner to paste.

## Commands

- `npm run dev`: the app on http://localhost:3000, no setup needed.
- `npm run check`: lint, typecheck, and every unit and integration test. Before every commit, in a cloud session or GitHub Actions.
- **On the owner's Mac**, before every commit: `npm run lint && npm run typecheck`, then `npx vitest run <files>` with the tests of what you
  changed (for a migration, `src/db/migration-safety.test.ts` too), or no tests if none cover it. **Never every test there**, by
  `npm run check`, `npm test` or `vitest` without files, even where a skill says to run the full suite: it fills the Mac's memory, and CI
  runs them all on the PR.
- `npm run test:e2e`: browser tests. **Never on the owner's Mac** unless they ask: CI runs them. If one fails, work from
  the CI log and its `playwright-traces-<n>` artifacts.
- After changing a schema, generate and commit its migration: `npm run db:generate:main` (main database),
  `npm run db:generate` (region), `npm run db:generate:workspace` (workspace).

Claude Code's macOS sandbox refuses writes to `.git/config`, so branch without tracking:
`git fetch origin <batch>`, `git switch -c <branch> --no-track origin/<batch>`, `git push origin HEAD`, then
`gh pr create --base <batch> --head <branch>`. If `gh` fails with a TLS error, rerun it outside the sandbox.
