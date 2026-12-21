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
(email + password, its `organization` plugin = our "workspace"), Vitest, Playwright. Hosted on Vercel with Neon.

- `src/db/schema.ts`: all tables. After changing it run `npm run db:generate` and commit the new file in `drizzle/`.
- `src/db/client.ts`: `getDb()`. Uses `DATABASE_URL` if set, else PGlite (local Postgres in `.data/pglite`).
- `src/lib/auth.ts`: `getAuth()` / `createAuth(db)`.
- `src/features/<area>/`: the logic for a feature, its server actions and its tests, kept together.
  Pages in `src/app` stay thin and call into `src/features`.

## Commands

- `npm run dev`: app on http://localhost:3000, no setup needed
- `npm run check`: lint + typecheck + unit/integration tests. Run before every commit.
- `npm run test:e2e`: browser tests (builds the app first)

Locally, Claude Code runs commands in a macOS sandbox. Use these forms so nothing fails and has to be run twice:

- New branch: `git switch -c <branch> --no-track origin/main`. Push: `git push origin HEAD`, then
  `gh pr create --head <branch>`. The sandbox refuses writes to `.git/config`, which `-u` and tracking need.
- `gh` and `npm run test:e2e` can't run in the sandbox (TLS checks; Chromium won't start). The owner's
  `sandbox.excludedCommands` runs them outside it. If they still fail with a TLS or Chromium launch error,
  rerun outside the sandbox rather than debugging.

## Rules

- Every ticket is a vertical slice: the table, logic and screen a user needs, and nothing for later tickets.
- Test-first (`/tdd`). Integration tests use a real database: `createPgliteDb("memory://")`. Don't mock the database.
- Each slice adds or extends one Playwright test that clicks through what the user can now do.
- No new dependency, service, abstraction or infrastructure unless the ticket in hand needs it. Say why in the PR.
- Product decisions belong to the owner: if a ticket leaves a rule open, ask. Don't invent one.
- Work on a branch, open a PR, never push to `main`. Never merge: the owner merges after checking the Vercel preview.
- PR description: what a user can now do, how to check it on the preview, and the requirement IDs covered.
- Keep sessions short to save tokens. At each natural break (a ticket or PR done, a planning phase done, a switch to
  unrelated work, or a long session), tell the owner unasked: "Good point to start a new session", with a one-line
  prompt to paste into it. Keep everything a new session needs in the repo and GitHub, never only in the chat.
- After opening a PR, turn on Auto-fix for it (`ccd_pr` `set_monitor`, `auto_fix` and `address_comments` on), without asking.

## Test scripts

Every shipped ticket has a manual test script in `docs/test-scripts/`; layout and conventions in its `README.md`.

- Every slice adds or updates its `<NNN>-<slug>.md` in the same PR as its Playwright test, plus manual-only cases
  where a person adds value (a real inbox, a phone, Safari).
- Every new Playwright test gets its case's tag: `test("…", { tag: "@TC-<issue>-<nn>" }, …)`. `npm test` fails
  until tags and scripts match.
- Any PR that changes a covered behaviour updates that script in the same PR.
- The PR description lists the PR's new or changed cases as checkboxes, each with its title and a full link to the
  script on the PR's branch:
  `- [ ] [TC-10-01](https://github.com/mhussain101/helpdesk/blob/<branch>/docs/test-scripts/010-forgot-password.md) A forgotten password can be reset by email`.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues for mhussain101/helpdesk (gh CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

The five default roles, label = role name: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `CONTEXT.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
