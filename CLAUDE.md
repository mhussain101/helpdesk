# Helpdesk

A multi-tenant help desk (shared inbox for email, web form and live chat) for support teams of 2–25 agents.
Built by one founder, shipped one vertical slice at a time.

@AGENTS.md

## Where things are

- What to build next: GitHub Issues labelled `ready-for-agent`. Order and scope: `docs/ROADMAP.md`.
- Product rules (password rules, link lifetimes, wording, limits): `docs/requirements/baseline.md`.
- How screens look (colours, fonts, buttons, forms, layout): `docs/DESIGN.md`. Read it before building or changing a screen.
  Rules cite IDs like `D73` or `TKT-09`. Follow the rule; if a ticket and the baseline disagree, ask.
- How we work day to day: `docs/HOW-WE-WORK.md`.

## Stack

Next.js 16 App Router (`src/app`), TypeScript, Tailwind 4, Drizzle ORM on Postgres, Better Auth
(email + password), Vitest, Playwright. Hosted on Vercel with Neon.

- Three schemas (ADR-0002, ADR-0010), each with its own migrations: after changing one, run its command and commit the new file.
  `src/db/main-schema.ts`: the **main database** in London (the workspace list, old subdomains, one limit count): never a
  person's name, email or readable IP address. `npm run db:generate:main`, `drizzle-main/`.
  `src/db/schema.ts`: a **region database** in each data region (its unfinished sign-ups, verified staff emails, limit counts;
  no staff login). `npm run db:generate`, `drizzle/`.
  `src/db/workspace-schema.ts`: each **workspace database** (its name and settings, staff logins and sessions, customers,
  tickets, messages, history). `npm run db:generate:workspace`, `drizzle-workspace/`.
- `src/db/client.ts`: `getMainDb()`, and `getRegionDb(region)` for the data region of the sign-up or workspace in hand.
  With `DATABASE_URL` set (the main one's address) each region's is at its own setting; without it all are PGlite (local
  Postgres in `.data/main` and `.data/region-<code>`). Tests: `memoryRegionDbs()` (`src/test/region-dbs.ts`).
- `src/db/workspaces.ts`: the workspace directory (provision, open, migrate). Pages and actions never import it: they
  call `requireWorkspace()` (`src/features/workspaces/require-workspace.ts`), which gives the signed-in staff member
  and their own workspace's database. A customer's page or action calls `requirePublicWorkspace()`
  (`public-workspace.ts` there), which gives the subdomain's workspace with no staff session. Tests use
  `createWorkspaceDirectory` with `memoryServer()`.
- `src/lib/auth.ts`: `getStaffAuth(workspace)` / `createAuth(db, …)`, one workspace's staff logins (Better Auth).
  `src/features/auth/unfinished-sign-ups.ts`: sign-ups until their email is verified, in their region's database, without Better
  Auth. `src/features/auth/current-user.ts` says who is signed in. Tests make
  workspaces and verified owners with `src/test/workspaces.ts`.
- `src/lib/file-store.ts`: `createFileStore()`, where files on tickets are kept: Amazon's store of the workspace's data region on
  Vercel, `.data/files` locally. `src/features/files/files.ts` has the rules. Tests: `testFiles()` (`src/test/files.ts`).
- `src/features/<area>/`: the logic for a feature, its server actions and its tests, kept together.
  Pages in `src/app` stay thin and call into `src/features`.

## Commands

- `npm run dev`: app on http://localhost:3000, no setup needed
- `npm run check`: lint + typecheck + unit/integration tests. Run before every commit.
- `npm run test:e2e`: browser tests. **Never run them on the owner's Mac** (they slow it down) unless the owner asks.
  CI runs them once the PR is open: a ticket PR runs the tests its diff adds or changes (not those that only use a
  shared helper it changed), and each batch PR runs the full suite when it is closed. If one fails, work from the CI
  log and its `playwright-traces-<n>` artifacts, push the fix and let CI rerun it. Don't call a ticket PR done until its CI
  is green.

Locally, Claude Code runs commands in a macOS sandbox. Use these forms so nothing fails and has to be run twice:

- New ticket branch, from the open batch (see "Batches"): `git fetch origin <batch>` then
  `git switch -c <branch> --no-track origin/<batch>`. Push: `git push origin HEAD`, then
  `gh pr create --base <batch> --head <branch>`. The sandbox refuses writes to `.git/config`, which `-u` and tracking need.
- `gh` can't run in the sandbox (TLS checks). The owner's `sandbox.excludedCommands` runs it outside. If it still
  fails with a TLS error, rerun outside the sandbox rather than debugging.

## Rules

- Every ticket is a vertical slice: the table, logic and screen a user needs, and nothing for later tickets.
- Test-first (`/tdd`). Integration tests use a real database: `createPgliteDb("memory://")`. Don't mock the database.
- Each slice adds or extends one Playwright test that clicks through what the user can now do, in its feature's
  `e2e/<feature>.spec.ts` (shared steps in `e2e/helpers.ts`). CI runs them on several machines, so no test may need another.
- No new dependency, service, abstraction or infrastructure unless the ticket in hand needs it. Say why in the PR.
- Product decisions belong to the owner: if a ticket leaves a rule open, ask. Don't invent one.
- Wording is a product decision too. Before building, list every piece of text the screen will show (errors, labels,
  help, history lines, date and time formats) that the ticket, `docs/requirements/baseline.md` or `docs/DESIGN.md`
  doesn't give word for word, and ask the owner about all of it at once (AskUserQuestion, your recommendation first).
  Build with their answers. Never open a PR with wording left "to confirm".
- Work on a branch, open a PR into the open batch, never push to `main` or a batch branch. Never merge a ticket PR:
  the owner merges after checking the Vercel preview.
- Whenever a PR's checks are green and it waits for the owner to merge, give them its merge command in its own `bash`
  block, so they don't pick the method on GitHub: `gh pr merge <n> --repo mhussain101/helpdesk --squash` for a PR into
  a batch, `--merge` for a batch PR into `main`. It merges at once, even with failing checks, so never give it
  earlier, and never run it yourself.
- PR description: what a user can now do, how to check it on the preview, and the requirement IDs covered.
- Keep sessions short to save tokens. At each natural break (a ticket or PR done, a planning phase done, a switch to
  unrelated work, or a long session), tell the owner unasked: "Good point to start a new session", with a one-line
  prompt to paste into it. Keep everything a new session needs in the repo and GitHub, never only in the chat.
- After opening a PR, turn on Auto-fix for it (`ccd_pr` `set_monitor`, `auto_fix` and `address_comments` on), without asking.

## Batches

Why and the full design: `docs/adr/0003-a-daily-batch-into-main.md`, amended by
`docs/adr/0004-several-batches-a-day.md`, `docs/adr/0005-a-batch-stays-a-draft-until-green.md` and
`docs/adr/0006-batches-of-up-to-12-tickets.md`. Owner's view: `docs/HOW-WE-WORK.md`.

- **The open batch** is the open draft PR from a `batch/*` branch into `main`
  (`gh pr list --state open --search "head:batch/"`). Only one batch is open at a time. If there is none, ask the
  owner before cutting one.
- **"Start a batch"**: first deal with any closed batch still open (see "not green"); a new batch waits until it
  has merged. Then cut from `main`: `git switch -c <batch> --no-track origin/main`, where `<batch>` is
  `batch/<today>` for the day's first and `batch/<today>-2`, `-3`… after that. Add an empty commit
  (`git commit --allow-empty -m "Start batch <today>"`, or "… #2": GitHub won't open a PR with no commits), push, and
  `gh pr create --draft --base main` titled "Batch <today>" (or "Batch <today> #2"), with a body holding a "Tickets"
  list and a "Test cases" list. Then rebase any ticket PR that missed the last batch onto it and retarget it
  (`gh pr edit --base <batch>`).
- **Ticket PRs** target the open batch, and a ticket whose blockers are merged into `main` or the open batch can
  start. At most 12 ticket PRs wait for the owner at once: don't open a 13th. When the batch branch moves, rebase open
  ticket PRs onto it and resolve conflicts before the owner checks them.
- **When a ticket PR merges into the batch**, add to the batch PR body its `- closes #<issue>` line and its test
  cases with their steps (`npm run -s test-scripts:pr -- <cases> --ref main`, ticked as on the ticket PR). GitHub closes issues only on the batch merge.
  Once 12 tickets have merged into it, suggest to the owner that they close the batch.
- **"Close the batch"**: list any ticket PR still open into it and tell the owner they miss this batch. Then
  `gh pr ready`, bind the PR and turn on Auto-fix (`ccd_pr`). CI then labels it `batch-closed` and keeps it a draft
  until the full suite passes on its newest commit, then marks it ready (ADR 0005): never mark it ready again by hand.
  Fix CI failures and conflicts only; no new behaviour. Once CI has marked it ready, tell the owner it is ready to
  merge (merge commit, never squash: the test sheet reads each ticket's own squash commit). Auto-merge isn't allowed
  on this repository: never merge the batch yourself.
- **Not green**: find the ticket(s) behind each failing test (its `@TC-<issue>-…` tag, or `git log` on the failing
  file), `git revert` their squash commits on the batch, push, and tell the owner which tickets were pulled. Once the
  batch has merged, bring each back as a fresh PR into the next batch (a branch that reverts the revert), so the
  owner checks it again.

## Test scripts

Every shipped ticket has a manual test script in `docs/test-scripts/`; layout and conventions in its `README.md`.

- Every slice adds or updates its `<NNN>-<slug>.md` in the same PR as its Playwright test, plus manual-only cases
  where a person adds value (a real inbox, a phone, Safari).
- Every new Playwright test gets its case's tag: `test("…", { tag: "@TC-<issue>-<nn>" }, …)`. `npm test` fails
  until tags and scripts match.
- Any PR that changes a covered behaviour updates that script in the same PR.
- Every PR description has a "Test cases" section with the steps written out, so the owner can follow and tick each
  case without opening another page. Never write it by hand or list titles only: paste the output of
  `npm run -s test-scripts:pr -- TC-<issue> TC-<other>-<nn>`, naming every new or changed case. If a case's steps
  aren't clear enough to follow, fix the script, not the PR text. If the PR's cases change later, update the section
  and keep the ticks of the cases that didn't change. A PR with no cases says "No test cases" and why.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues for mhussain101/helpdesk (gh CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

The five default roles, label = role name: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `CONTEXT.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### AWS

Before any AWS task or question, read `docs/agents/aws.md`. Two Regions, London (`eu-west-2`) and Frankfurt
(`eu-central-1`); AWS CLI profile `helpdesk`.
This project's own rules win where the two conflict.
