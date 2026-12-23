# Playbook: how this repo is run

How the helpdesk is built: one owner, Claude Code agents, GitHub and CI. It is written to be copied into a new
repo (learnnow.design, a learning management system) and set up the same way. A reader needs no other file to follow
it; each section names the file in this repo that holds the full detail.

Tags on each item:

- **[generic]**: copy as it is. Only names change (repo, project board, sheet, domain).
- **[helpdesk-specific]**: rewrite for the new product, or leave out.

Written 23 Dec 2026, from the repo at batch `batch/2026-12-23` (72 commits on `main`, issues #1 to #119).

---

## 1. Philosophy [generic]

Three rules (`docs/HOW-WE-WORK.md`). They came out of a failed first attempt (section 12):

1. **Vertical slices only.** Every piece of work ends with something a user can click on a real URL. A slice adds
   the table, the logic and the screen it needs, and nothing for later tickets.
2. **Production from day one.** The first PR deployed a live app. Every PR gets a Vercel preview link. Batches of
   tickets reach production several times a day.
3. **The owner decides what, Claude decides how, CI decides whether.** The owner approves the spec and clicks through
   the preview. Claude writes the code and tests. GitHub Actions checks it. Only the owner merges.

Working rules that follow from them (all in `CLAUDE.md` → "Rules"):

- **Test-first** (`/tdd`). Integration tests use a real database, never a mock.
- **Each slice adds or extends one Playwright test** that clicks through what the user can now do.
- **No new dependency, service, abstraction or infrastructure** unless the ticket in hand needs it. The PR says why.
- **Product decisions belong to the owner.** If a ticket leaves a rule open, Claude asks and doesn't invent one.
  Wording counts as a product decision (PR #119, waiting to merge): before building, Claude lists every piece of text
  the screen will show that no doc gives word for word, asks about all of it at once, and never opens a PR with
  wording "to confirm".
- **A ticket is at most a day.** If it's bigger, split it again.
- **If a day ends with nothing merged,** the next morning's first job is to make the ticket smaller, not to add
  process.
- **Keep sessions short.** At each natural break, Claude says "Good point to start a new session" and gives a
  one-line prompt to paste. Anything a new session needs lives in the repo or on GitHub, never only in a chat.

---

## 2. Stack, and why [helpdesk-specific choices, generic reasoning]

"Boring on purpose": one app, managed services, no Docker.

| Need | Choice | Why |
| --- | --- | --- |
| App | Next.js 16 App Router + TypeScript, one app, no monorepo | One thing to deploy. The first attempt had 4 apps and 13 packages. |
| Styling | Tailwind 4 | Design tokens from `docs/DESIGN.md` |
| Database | Postgres on Neon + Drizzle ORM | Managed, free tier, a database branch per preview deploy |
| Local database | PGlite (Postgres inside Node, data in `.data/`) | `npm install && npm run dev` works with no setup. CI needs no database server and no secrets. |
| Auth | Better Auth (email + password); its `organization` plugin is our "workspace" | The first attempt had already chosen it, and "organization" maps onto "workspace" |
| Email | Resend in production; locally and in CI each email is saved as a file in `.data/emails` | Two-minute setup, and tests can read the emails |
| Hosting | Vercel (functions in `fra1`), with Neon added from Vercel's Storage tab | Preview URL per PR, production on merge, `DATABASE_URL` injected for you |
| Tests | Vitest (unit and integration), Playwright (browser, Chromium) | |
| Validation | zod | |
| Node | 24 (`.nvmrc`, `engines`) | |
| Only once a slice needs it | Background jobs (Inngest), realtime (Pusher or Ably), file storage (Vercel Blob), errors (Sentry), AI (Claude API) | Not added before a slice asks for it |

Two helpdesk-only design decisions to *not* copy blindly:

- **A database per workspace** (ADR 0002): one shared accounts database plus one Postgres database per tenant, in
  the region chosen at sign-up. Worth it for a helpdesk holding other businesses' customer data. An LMS may not need
  it; decide it in a grilling.
- **One login belongs to one workspace** (ADR 0001, amended).

Pattern worth copying from it: `src/db/client.ts` gives `getDb()`, which uses `DATABASE_URL` when set and PGlite
otherwise, so tests use `createPgliteDb("memory://")`.

### Environment variables (`.env.example`) [rewrite the list]

`DATABASE_URL`, `DATABASE_URL_UNPOOLED` (Vercel adds both with Neon), `BETTER_AUTH_SECRET`
(`openssl rand -base64 32`), `BETTER_AUTH_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, plus product switches such as
`DEMO_NOTICE`, `SUPPORT_EMAIL` and `CRON_SECRET` (Vercel cron in `vercel.json`). With nothing set, the app runs
locally on PGlite with a dev-only secret. `.env.local` is never committed or read by Claude.

---

## 3. Repo layout [generic shape]

```
CLAUDE.md                 Rules for Claude Code (imports AGENTS.md). The single most important file.
AGENTS.md                 Written by `next dev`: "this is not the Next.js you know, read node_modules/next/dist/docs".
CONTEXT.md                The glossary: product words, what to avoid saying, flagged ambiguities.
README.md                 Run it, check it, links to the docs.
docs/
  ROADMAP.md              Releases (one GitHub milestone each), tickets ticked as they ship.
  requirements/baseline.md  The product rules, with stable IDs (D73, TKT-09, §1d…). Grilling decisions are added as dated sections.
  DESIGN.md               How screens look: colours, type, buttons, forms, layout, words, accessibility.
  HOW-WE-WORK.md          The owner's view of the day, the skills, which model for what.
  PLAYBOOK.md             This file.
  adr/NNNN-*.md           Architecture and process decisions, short, amended in place with dated notes.
  agents/                 How Matt Pocock's skills use this repo: issue-tracker.md, triage-labels.md, domain.md.
  test-scripts/           One manual test script per shipped ticket, plus README.md for the format.
  research/               Research notes (e.g. how Zendesk does it) feeding grillings.
src/
  app/                    Pages, kept thin: they call into src/features.
  features/<area>/        A feature's logic, server actions and tests, together.
  db/                     Schemas, client, migrations helpers.
  lib/                    Auth and shared helpers.
  components/             Shared UI.
e2e/                      Playwright tests, each tagged @TC-<issue>-<nn>.
drizzle/, drizzle-workspace/  Generated migrations, committed.
scripts/
  migrate.mts             Runs migrations before each Vercel build ("vercel-build").
  claude-hooks/           Claude Code hooks (require-fable.mts) and their tests.
  test-scripts/           Parser, checker, PR checklist, sheet export and sync for docs/test-scripts.
  neon-preview-cleanup.sh Deletes a closed PR's Neon preview branches.
  setup-test-sheet-sync.sh  A /wizard that walks the owner through the Google service account setup.
.claude/settings.json     Project hooks (the Fable gate).
.github/workflows/        CI and the Claude workflows (section 9).
.github/scripts/          link-issue-relationships.sh
```

---

## 4. Planning documents [generic]

| File | What it holds | Who writes it |
| --- | --- | --- |
| `docs/ROADMAP.md` | Releases a real team could use, in order. Each release is a milestone; each bullet roughly one ticket. Bullets are a starting point for grilling, not a spec. | Claude, from grillings |
| `docs/requirements/baseline.md` | Every product rule, with an ID. New decisions go on top as dated sections ("1d. Release 2 decisions (grilling, 21 Dec 2026)"). A later decision wins over an earlier one and both are cited. | Claude, from the owner's answers |
| `docs/DESIGN.md` | The look and behaviour of screens, decided by the owner (with pictures in Claude artifacts). "If a screen needs something this file doesn't cover, ask the owner and add the answer here. Don't invent a rule." | Claude, from design sessions |
| `CONTEXT.md` | The glossary: each term, its meaning, and "_Avoid_:" synonyms. Code, issues and tests use these words. | `/domain-modeling`, during grillings |
| `docs/adr/` | One short file per decision that's hard to reverse or surprising: context, decision, consequences. Amended in place with a dated note at the top, never silently overridden. | Claude, when the owner decides |

Rules cite IDs like `D73` or `TKT-09`. If a ticket and the baseline disagree, Claude asks.

The helpdesk's baseline was distilled from a 6,989-line PRD of the first attempt. For a new product, start the
baseline small: a paragraph on the product, the roles, slices thinnest first, non-functional requirements, open
questions. Then let each grilling add a dated section.

---

## 5. Issues, labels and the board [generic]

**Tracker:** GitHub Issues, through the `gh` CLI (`docs/agents/issue-tracker.md` has every command).

**Triage labels** (`docs/agents/triage-labels.md`), the five roles Matt Pocock's skills use, label = role name:

| Label | Meaning |
| --- | --- |
| `needs-triage` | The owner needs to look at it |
| `needs-info` | Waiting on someone for more information |
| `ready-for-agent` | Fully specified: Claude can build it unattended |
| `ready-for-human` | The owner has to decide or do it |
| `wontfix` | Won't be done |

Also used: `bug` (bugs filed from a release test run), and `batch-closed`, which CI creates and manages (section 7).

**Spec and tickets.** A spec is one issue per release (e.g. #73 "Release 2"). `/to-tickets` splits it into tickets,
each a sub-issue of the spec. A ready-for-agent ticket body (e.g. #84):

```markdown
## Parent

#73

## What to build

<what a user can do, with every rule, wording and limit, and the doc sections it follows>

## Acceptance criteria

- [ ] <observable outcome>
- [ ] <the security / tenancy check, e.g. another workspace's ID answers 404>
- [ ] Integration tests on a real in-memory database, one tagged Playwright test, and the manual test script
      (with a manual case where a person adds value)

## Blocked by

- #82            (or: None (can start immediately))

Requirements: TKT-01, TKT-02, WS-01, §1d. Design: `docs/DESIGN.md`.
```

**Links come from the body.** The "Link issue relationships" Action turns `## Parent` and `## Blocked by` into
GitHub's own sub-issue and "blocked by" links on open or edit (one-line forms `Part of #39` and
`Blocked by: #43, #44` also work). "Close finished parent issues" closes a spec once its last sub-issue closes.

**Project board** (user project, "Helpdesk"): new issues are added automatically. Fields: Status (Backlog · Ready ·
In progress · In review · Done), Kind (Feature · Bug · Chore · Spec), Size (S · M · L; bigger means split), Requirement
IDs, and Owner to-do (anything only the owner can do before merge, e.g. "Add `CRON_SECRET` in Vercel"). Release is
the milestone. Claude moves a ticket to In progress when starting it; the board moves it to In review when a PR links
it and to Done when it closes. `gh project` needs `gh auth refresh -s project`. The board's "Needs me" view
(`ready-for-human`, `needs-info`, anything with an Owner to-do) is where the owner starts the day.

---

## 6. A feature's life [generic]

### The skills (Matt Pocock's `mattpocock-skills` plugin)

| Step | Typed by the owner | What happens |
| --- | --- | --- |
| Once per repo | `/setup-matt-pocock-skills` | Picks GitHub Issues as tracker, creates the triage labels, writes `docs/agents/*` |
| 1. Align | `/grill-with-docs` | Claude interviews the owner until the feature is unambiguous, updating `CONTEXT.md`, the baseline and `docs/adr/` as it goes. **The owner leads here.** |
| 2. Spec | `/to-spec` | The conversation becomes a spec issue |
| 3. Split | `/to-tickets` | Thin tracer-bullet tickets with Parent and Blocked-by sections, each at most a day |
| 4. Triage | `/triage` | Each ticket labelled `ready-for-agent` or `ready-for-human` |
| 5. Build | `/implement #<n>` (one session per ticket), or comment `@claude implement this` on the issue | Test-first, self-review, then a PR into the open batch |
| 6. Check | — | CI green, Vercel preview posted. The owner follows each test case in the PR body and ticks it. |
| 7. Merge | Owner runs the merge command Claude gives | Squash into the open batch |
| 8. Ship | "close the batch", then merge the batch PR once CI marks it ready | Full suite on the batch, then production |

Side skills: `/diagnosing-bugs` for a bug, `/prototype` when unsure what a screen should be, `/ask-matt` when unsure
which skill fits, `/research` for primary-source reading. Every Friday: `/improve-codebase-architecture`, then
`/retro`. Install or update with `claude plugin install mattpocock-skills@claude-plugins-official` (this setup uses
version 1.2.3).

### A ticket, step by step (what Claude does in `/implement`)

1. **Find the open batch**: `gh pr list --state open --search "head:batch/"`. If none, ask the owner before cutting
   one.
2. **Branch from it** (sandbox-safe forms, see section 11):

   ```bash
   git fetch origin <batch>
   git switch -c feat/<issue>-<slug> --no-track origin/<batch>
   ```

3. **Move the ticket to In progress** on the board.
4. **Ask about anything open** (rules, wording) before building, all at once, recommendation first.
5. **Test-first** with `/tdd`: integration tests at the feature's own functions on `createPgliteDb("memory://")`.
6. **One Playwright test** for what the user can now do, tagged:
   `test("…", { tag: "@TC-<issue>-<nn>" }, async ({ page }) => { … })`.
7. **The manual test script** `docs/test-scripts/<NNN>-<slug>.md`, with a case for that test and manual-only cases
   where a person adds value (a real inbox, a phone, Safari, a screen reader).
8. **Schema change?** `npm run db:generate` (and `db:generate:workspace` for the per-tenant schema); commit the new
   migration file.
9. **Check** before every commit: `npm run check` (lint, typecheck, unit and integration tests, and the test-script
   check). Then only the ticket's own browser tests: `npm run test:e2e -- --grep "@TC-<issue>-"`.
10. **Push and open the PR into the batch**:

    ```bash
    git push origin HEAD
    gh pr create --base <batch> --head <branch>
    ```

11. **PR description**: what a user can now do, how to check it on the preview, choices the owner should check,
    requirement IDs, "Closes #N (via the batch)", and a "Test cases" section pasted from
    `npm run -s test-scripts:pr -- TC-<issue> TC-<other>-<nn>` (every new or changed case, steps written out).
    Never written by hand or as titles only. No cases: say "No test cases" and why.
12. **Turn on Auto-fix** for the PR in the desktop app (`ccd_pr` `set_monitor`, `auto_fix` and `address_comments`
    on), without asking. It wakes Claude on CI failures, conflicts and review comments.
13. **When green**, give the owner the merge command in its own block, never earlier, never run it:

    ```bash
    gh pr merge <n> --repo <owner>/<repo> --squash
    ```

14. **"Good point to start a new session"**, with a one-line prompt for the next ticket.

The owner, meanwhile: opens the Vercel preview, follows each case, ticks its box, then merges. Ticked boxes on a
merged PR mean "passed on preview". If something's wrong, they comment with `@claude` saying what.

At most **12 ticket PRs** wait for the owner at once; Claude doesn't open a 13th.

---

## 7. Batches [generic]

Why: running the full Playwright suite on every ticket, locally and in CI, was the bottleneck. So tickets merge
into a batch branch, and the full suite runs once per batch. Decisions: ADR 0003, amended by 0004 (several a day),
0005 (a batch stays a draft until green) and 0006 (up to 12 tickets). Copy these four ADRs as they are.

**The open batch** is the open draft PR from a `batch/*` branch into `main`. Only one is open at a time.

**"Start a batch"** (owner says it):

1. Deal with any closed batch still open first (see "Not green"); a new batch waits until it has merged.
2. Cut from `main`:

   ```bash
   git fetch origin main
   git switch -c batch/2026-12-23 --no-track origin/main
   git commit --allow-empty -m "Start batch 2026-12-23"
   git push origin HEAD
   gh pr create --draft --base main --title "Batch 2026-12-23" --body "<Tickets list and Test cases list>"
   ```

   The day's first is `batch/<date>`; later ones `batch/<date>-2`, `-3`… titled "Batch <date> #2". The empty commit is
   there because GitHub won't open a PR with no commits.
3. Rebase any ticket PR that missed the last batch onto it and retarget it: `gh pr edit <n> --base <batch>`.

**When a ticket PR merges into the batch**: add its `- closes #<issue>` line to the batch PR body, and its test cases
with steps (`npm run -s test-scripts:pr -- <cases> --ref main`), ticked as on the ticket PR. GitHub only closes
issues on the merge into `main`. Rebase the other open ticket PRs onto the new batch tip and resolve conflicts before
the owner checks them. Once 12 tickets have merged, suggest closing the batch.

**"Close the batch"** (owner says it):

1. List any ticket PR still open into it: those miss this batch.
2. `gh pr ready <batch-pr>`, bind the PR in the app and turn on Auto-fix.
3. CI's `hold` job labels it `batch-closed` and turns it back into a draft within a minute; `checks` runs the full
   suite; `release` marks it ready when it passes. Never mark it ready again by hand.
4. Fix CI failures and conflicts only, no new behaviour. (The Claude code review skips `batch/*` PRs, so Auto-fix
   only wakes for failing checks and conflicts.)
5. Once CI has marked it ready, tell the owner, with the command (a merge commit, never squash, so `main` keeps one
   squash commit per ticket for the test sheet):

   ```bash
   gh pr merge <n> --repo <owner>/<repo> --merge
   ```

**Not green**: find the ticket behind each failing test (its `@TC-<issue>-…` tag, or `git log` on the failing file),
`git revert` its squash commit on the batch, push, and tell the owner which tickets were pulled. After the batch has
merged, bring each back as a fresh PR into the next batch (a branch that reverts the revert), so the owner checks it
again.

**Why the draft trick**: on a private repo on GitHub's free plan, `main` can't require a status check, so the merge
button is always open. GitHub never merges a draft, so CI keeps a closed batch a draft until green. Drop the `hold`
and `release` jobs once `main` can require `checks` (GitHub Pro, or a public repo). Auto-merge is off on the repo:
nothing merges itself, and Claude never merges.

**End of day**: close and merge the last batch if it has tickets, so nothing waits overnight.

---

## 8. Test scripts and the test sheet [generic]

Every shipped ticket has a manual test script, so a tester with no GitHub access can re-run every case against
production before a release. Format and conventions: `docs/test-scripts/README.md` (copy it). In short:

```markdown
# #10 Forgot password
Release: R1 · Requirements: IAM-01

## TC-10-01 — <scenario title>
Type: Playwright                      (or: Manual only)
Playwright: <exact test title>

Preconditions: <state and test data, e.g. fresh address qa+r{N}-tc1001@…>

Steps:
1. …

Expected: …
```

- Case IDs are `TC-<issue>-<nn>`. A `Type: Playwright` case mirrors exactly one tagged `test()`, by exact title.
- `npm test` fails when a Playwright test has no tag, a tag has no case, a case names a missing or wrong title, or two
  cases share an ID (`scripts/test-scripts/repo.test.mts`). So tags and scripts can't drift.
- `npm run -s test-scripts:pr -- TC-10` prints the PR "Test cases" list with steps; `npm run test-scripts:export`
  prints sheet rows.
- Any PR that changes a covered behaviour updates the script in the same PR. If a case isn't clear enough to follow,
  fix the script, not the PR text.

**The Google Sheet** ("<Product> — test scripts & results"): the "Sync test sheet" Action runs
`npm run test-scripts:sync` on every merge to `main`. It rewrites the Scripts tab, adds a Features row per new issue
(Status "Built — awaiting preview check", Open bugs "0") and refreshes generated columns. It never touches Status,
Last release passed, Open bugs, Notes, or any "Run – Release N" tab. Auth: a Google Cloud service account whose JSON
key is the `GOOGLE_SERVICE_ACCOUNT_JSON` secret, shared on the sheet as Editor; `bash scripts/setup-test-sheet-sync.sh`
walks you through it. The sheet ID is a default in `scripts/test-scripts/sync-sheet.mts`, overridable with
`TEST_SHEET_ID` [change it].

**Release test run**: copy the Scripts tab to "Run – Release N", fill its header (release, production commit,
Playwright CI run, tester, dates). The tester records Result, Tested by, Date and notes per case, using addresses
`qa+r{N}-tc<id>@…` and names starting `qa-`. Then "file bugs from Run – Release N": Claude opens one `needs-triage`
+ `bug` issue per failed case and links it in the sheet.

---

## 9. CI and GitHub Actions [generic]

| Workflow | Triggered by | What it does | Secrets / vars | Model |
| --- | --- | --- | --- | --- |
| `ci.yml` (CI) | Every PR (opened, synchronize, reopened, ready_for_review) and push to `main` | `checks`: `npm ci`, lint, typecheck, `npm test`, then Playwright. A ticket PR into `batch/*` runs only the `@TC-…` tags its diff adds or changes (none: skipped); everything else runs the full suite. Uploads traces on failure. `hold` and `release` manage closed batches (section 7). Drafts skip `checks`. | none (PGlite) | — |
| `claude.yml` (Claude Code) | `@claude` in an issue, issue comment, PR review or review comment | Runs `anthropics/claude-code-action@v1` in GitHub's cloud, after `npm ci` and Playwright install, allowed to run `npm run *`, `npx vitest`, `npx playwright test`, `npx drizzle-kit generate`. It reads CLAUDE.md, so it opens PRs into the open batch. | `CLAUDE_CODE_OAUTH_TOKEN` | The action's default (not pinned) |
| `claude-code-review.yml` (Claude Code Review) | Every PR except `batch/*` heads | Runs the `code-review@claude-code-plugins` plugin (`/code-review:code-review --comment`), posting inline comments. Reviews `@claude`'s own pushes too (`allowed_bots: "claude"`). | `CLAUDE_CODE_OAUTH_TOKEN` | Set by the plugin |
| `link-issue-relationships.yml` | Issue opened, edited, reopened | Parent and Blocked-by sections → GitHub links (`.github/scripts/link-issue-relationships.sh`) | `GITHUB_TOKEN` only | — |
| `close-finished-parent-issues.yml` | Issue closed | Closes the parent when all its sub-issues are closed, walking up the tree | `GITHUB_TOKEN` only | — |
| `neon-preview-cleanup.yml` | PR closed | Deletes the Neon branch `preview/<branch>` Vercel's integration made, in each Neon project (closed PRs had filled the free plan's 10 branches per project) | `NEON_API_KEY` secret, `NEON_PROJECT_IDS` variable | — |
| `sync-test-sheet.yml` | Push to `main`, or run by hand | Writes the Google Sheet (section 8) | `GOOGLE_SERVICE_ACCOUNT_JSON` | — |

Lessons baked into `claude.yml`, keep them [generic]:

- **Push failed with 403** (#17, #18): `actions/checkout@v7` keeps its read-only token in a file pulled in with
  `includeIf.gitdir:`, which claude-code-action doesn't clear. The step "Let claude-code-action replace checkout's
  read-only git credential" moves it to `include.path` so the action can push with its App token.
- **`npm run check` denied on @claude's own PRs** (#23): the action never trusts a bot author, so
  `restrict_untrusted_prs` is lifted only for PRs by `claude[bot]`. Fork PRs stay skipped.
- **Review failed on bot pushes** (#21): `allowed_bots: "claude"` in the review workflow.

Vercel: `vercel-build` runs `node scripts/migrate.mts && next build`, so each deployment migrates its database(s)
first and fails by name if one can't be migrated. Vercel posts a preview link on every PR; production deploys on
merge to `main`.

---

## 10. Agents and models [generic]

There are **no custom subagents or agent files** in this repo, on purpose (section 12). The "agents" are:

| Agent | Where it runs | Started by | Model |
| --- | --- | --- | --- |
| Claude Code in the desktop app (Code tab), one session per ticket or planning job | Owner's Mac, macOS sandbox | Owner | Picked per session, see below |
| `@claude` in GitHub | GitHub Actions (`claude.yml`) | A comment with `@claude` | The action's default |
| Claude Code Review | GitHub Actions (`claude-code-review.yml`) | Every non-batch PR | Set by the code-review plugin |
| Auto-fix | Desktop app, watching a PR | Claude, after opening any PR | The session's model |
| Subagents Claude spawns itself (e.g. Explore, `/code-review`'s parallel reviewers) | Inside a session | Claude, when a skill calls for it | Their own defaults |

**Which model for what** (`docs/HOW-WE-WORK.md`). Mistakes in planning spread to every ticket, so planning gets the
strongest model:

| Work | Model | Effort |
| --- | --- | --- |
| Planning: `/grill-with-docs`, `/to-spec`, `/to-tickets`, `/improve-codebase-architecture` | Fable (enforced) | High |
| Tickets touching sign-in, tenant separation, database changes or deletion | Opus | High |
| Ordinary tickets | Opus | Medium |
| Wording, docs, small styling | Sonnet | Medium |
| Automatic PR review on GitHub | Set by its plugin | — |

**Enforced** means a project hook refuses those four commands on any other model:
`scripts/claude-hooks/require-fable.mts` (with `require-fable.test.mts`), wired in `.claude/settings.json` on
`UserPromptExpansion` (matcher `^(mattpocock-skills:)?(grill-with-docs|to-spec|to-tickets|improve-codebase-architecture)$`),
`PostModelSwitch` and `PreToolUse`. Claude Code doesn't tell `UserPromptExpansion` the model, so the hook notes each
model switch per session, falls back to the transcript's last model, and in a new session's first message stops at
the first tool call unless it's Fable. Subagents may use other models. The other rows are a guide. [generic: copy
both files; rename the temp folder `helpdesk-session-models`.]

User-level defaults (`~/.claude/settings.json`): default model `sonnet`, Opus 5.5 at effort `high`.

---

## 11. Claude Code setup [generic]

### CLAUDE.md

The project's `CLAUDE.md` is short and points to the docs instead of repeating them. Its sections: what the product
is (`@AGENTS.md` import); **Where things are**; **Stack** (with the schema/migration commands); **Commands** (with
the sandbox-safe forms); **Rules**; **Batches**; **Test scripts**; **Agent skills** (issue tracker, triage labels,
domain docs: pointers into `docs/agents/`). A starter for the new repo is in section 13.

### Sandbox notes (in CLAUDE.md → Commands)

Claude Code runs commands in a macOS sandbox locally. So nothing fails and runs twice:

- New branches with `--no-track` and push with `git push origin HEAD`: the sandbox refuses writes to `.git/config`,
  which `-u` and tracking need.
- `gh` (TLS checks) and `npm run test:e2e` / `npx playwright` (Chromium won't start) can't run in the sandbox. The
  owner's user settings list them in `sandbox.excludedCommands`; if they still fail with a TLS or Chromium error,
  rerun outside the sandbox rather than debug.
- `git worktree add/remove` writes to `.git/worktrees`, read-only in the sandbox: run outside it.

### User settings (`~/.claude/settings.json`, the owner's own; Claude doesn't edit it)

From `02-settings.recommended.json`, as now in use:

- `permissions.deny`: no reading SSH keys, AWS keys, `.npmrc`, `.netrc`, git credentials, Docker config, or
  `.env`, `.env.local`, `.env.production`; no editing `~/.claude/**`, `~/.claude.json`, `~/.ssh/**`.
- `permissions.allow`: `mcp__ccd_pr__set_monitor` (Auto-fix without a prompt).
- Sandbox on (`failIfUnavailable: true`), network limited to npm, GitHub, Node, Vercel, Neon, Resend and Google
  Fonts; `excludedCommands`: `gh *`, `npm run test:e2e`, `npm run test:e2e *`, `npx playwright *`;
  `credentials.preset: "standard"`; Apple Events off.
- `autoMode.environment`: plain lines describing the owner, the repo, protected branches, deploy targets, database,
  secrets management and "Docker: not used", so auto mode's checks know the setup. [rewrite for learnnow]
- `remoteControlAtStartup` and push notifications on, so the owner can follow from a phone.

### Plugins

- `mattpocock-skills` (planning, `/tdd`, `/implement`, `/triage`, `/diagnosing-bugs`, `/prototype`, `/wizard`,
  `/research`, `/code-review`, `/domain-modeling`…).
- `code-review@claude-code-plugins`, used only in the GitHub review workflow.

### Secrets and the owner's hands

Claude never sees passwords or API keys. Keys live in Vercel and GitHub settings, pasted by the owner. Owner-only
steps (adding a Vercel env var, a wildcard domain, a Neon project) go in the ticket's "Owner to-do" field and the PR.

### Memory and sessions

- One session per ticket or planning job; short sessions save tokens.
- At each natural break Claude says "Good point to start a new session", with a one-line prompt to paste.
- Everything a later session needs goes into the repo or GitHub, never only into the chat.

---

## 12. What was tried and dropped [generic, read before adding process]

The first attempt (`ProjectsPortfolio101/helpdesk`, archived) ran 11 days and 368 commits and produced no screen a
user could open. Every commit was planning, guardrails or infrastructure, because "P0 Foundations" (tenancy, RLS,
event log, outbox, realtime design, observability, backups) came before the first feature and never ended. Dropped
in the rebuild (baseline §6, `01-RESET-CHECKLIST.md`, `03-PLAN.md`):

- An orchestrator agent plus 12 subagents with model and effort assignments, turn limits and lanes.
- Phase budgets, a Fable spend cap, a `budget-gate.sh` hook and budget forecasts.
- Spend telemetry: Prometheus, Grafana "Build spend" dashboard, otel-lgtm, alerts. Use the Claude usage page.
- Guard hooks (`guard-bash.sh`, `guard-files.sh`, `guard-subagent-files.sh`, `no-merge.sh`), a merge gate,
  CODEOWNERS on all files, a `pr-policy` check, a weekly summary workflow.
- Signed gate files G0 to G4 and a 920-line G0 checklist.
- A bot GitHub account and a homemade "queue runner" (v8.4, 392 self-tests, four security reviews of itself) that
  made the owner approve every GitHub write. Replaced by the Claude GitHub App and the owner merging.
- Sandbox-escape experiments with decoy files, worktree package-repair scripts, a pnpm store.
- A 9-container Docker stack (Postgres, Valkey, SeaweedFS, Mailpit, Ollama, Grafana…). PGlite, Neon and Resend
  replace it.
- 16 ADRs and a 139-operation API contract before any feature code; migration-lint tooling; "Definition of Ready".
- Four mood boards and a 766-line DESIGN.md before any screen existed.
- A 2,156-line handoff file and numbered decision logs as a workflow.
- 21 GB of leftover agent worktrees, each with its own `node_modules`. Clean up worktrees.

**The lesson**: no process tooling until there are paying users. Keep one CI workflow, branch protection or the
draft hold, and the owner's merge. When something goes wrong, make the ticket smaller.

What *was* added in the rebuild, each because a real problem showed up, not in advance: the test-script check and
sheet (#27, #37), Auto-fix on every PR (#61), batches (#64, #71, #102, #115), test steps in PR bodies (#98), merge
commands for the owner (#100), the Fable gate (#108), Neon preview cleanup (#112). Each is one PR with a reason.

---

## 13. Bootstrap checklist for learnnow.design

Do these in order. Steps marked **Owner** need the owner's own login or browser approval.

### Day 0: accounts (free tiers)

1. **Owner**: GitHub (own account, not a bot), Claude Pro or Max, Vercel ("Continue with GitHub"), Neon (from
   Vercel's Marketplace, so `DATABASE_URL` is injected), Resend (one API key into Vercel).
2. **Owner**: `gh auth login --hostname github.com --git-protocol https --web`, then
   `gh auth refresh -s project`.
3. **Owner**: add the `sandbox.excludedCommands` and `autoMode.environment` lines for learnnow to
   `~/.claude/settings.json` (section 11).

### Day 1: the walking skeleton

4. **Claude**, after the owner says go: create the private repo and push a skeleton: Next.js app, `npm run dev` with
   PGlite and no setup, `npm run check`, one Playwright smoke test, `README.md`, `CLAUDE.md`, `CONTEXT.md`,
   `docs/` and the files below.
5. **Owner**: in the repo, run `claude`, then `/install-github-app`: choose the repo, accept the app's permissions,
   choose the OAuth token option (bills the subscription; it stores `CLAUDE_CODE_OAUTH_TOKEN`).
6. **Owner**: Vercel → Add New Project → import the repo; Storage → add Neon (region near users). Add
   `BETTER_AUTH_SECRET` and the Resend variables.
7. **Owner**, GitHub → Settings: allow merge commits and squash merges; auto-merge stays off. On a paid plan or a
   public repo, require the `checks` status on `main` (then the `hold`/`release` jobs can go).
8. **Owner** types `/setup-matt-pocock-skills`; Claude does it (labels, `docs/agents/*`).
9. **Claude**: create the project board with the fields in section 5; turn on "add new issues automatically".
10. **Owner + Claude**: `/grill-with-docs` on Release 1 (on Fable), then `/to-spec`, `/to-tickets`, `/triage`.
11. **Claude**: start the first batch, build the first ticket (sign up → empty dashboard, live on Vercel).

### Files to copy as they are [generic]

| File | Change only |
| --- | --- |
| `docs/adr/0003` to `0006` (batches) | Renumber after the new repo's own ADRs; drop the helpdesk PR numbers in the stories if you like |
| `docs/agents/issue-tracker.md`, `triage-labels.md`, `domain.md` | Board URL, owner, repo |
| `docs/test-scripts/README.md` | Production URL, test-data conventions (`qa+r{N}-tc…`), the helpdesk-only "Signing in" and "avatar menu" notes |
| `scripts/test-scripts/*` | The default sheet ID in `sync-sheet.mts`; the "workspace name and subdomain" line in `pr-checklist.mts` |
| `scripts/claude-hooks/require-fable.mts` + test, `.claude/settings.json` | The temp folder name |
| `scripts/setup-test-sheet-sync.sh` | Sheet name |
| `.github/workflows/ci.yml`, `claude.yml`, `claude-code-review.yml`, `link-issue-relationships.yml`, `close-finished-parent-issues.yml`, `sync-test-sheet.yml`, `.github/scripts/link-issue-relationships.sh` | Sheet name in comments; `claude.yml`'s allowed tools if the commands differ |
| `.github/workflows/neon-preview-cleanup.yml`, `scripts/neon-preview-cleanup.sh` | Only if using Vercel's Neon integration; set `NEON_API_KEY` and `NEON_PROJECT_IDS` |
| `playwright.config.ts`, `vitest.config.mts`, `eslint.config.mjs`, `.nvmrc` | The fixed client IP header and time zone are helpdesk choices; keep if useful |
| `docs/HOW-WE-WORK.md` | Board and sheet links, production URL |

### Files to write fresh [learnnow-specific]

`CONTEXT.md` (an LMS's words: course, lesson, learner, instructor…), `docs/requirements/baseline.md`,
`docs/ROADMAP.md`, `docs/DESIGN.md`, `README.md`, `.env.example`, product ADRs from 0001, `vercel.json` crons,
the database schema(s), `scripts/migrate.mts`.

### Secrets and variables

| Where | Name | For |
| --- | --- | --- |
| GitHub Actions secret | `CLAUDE_CODE_OAUTH_TOKEN` | `@claude` and the code review (set by `/install-github-app`) |
| GitHub Actions secret | `GOOGLE_SERVICE_ACCOUNT_JSON` | Test sheet sync |
| GitHub Actions secret / variable | `NEON_API_KEY` / `NEON_PROJECT_IDS` | Preview branch cleanup |
| Vercel | `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Added by the Neon integration |
| Vercel | `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `CRON_SECRET`, product switches | The app |

### A starter CLAUDE.md for learnnow

Copy this repo's `CLAUDE.md` and change these parts; keep the rest word for word:

- The first paragraph: what LearnNow is and who it's for.
- **Stack**: the schema files and their `db:generate` commands; drop the two-schema note unless ADR'd.
- **Rules**: the merge command's `--repo`.
- **Agent skills**: the repo name.

---

## Gaps found while writing this

- `docs/HOW-WE-WORK.md` says `/grill-with-docs` updates `GLOSSARY.md`; the repo uses `CONTEXT.md`.
- The Release 0 roadmap item "CI required on `main`" is still open: it needs GitHub Pro or a public repo. ADR 0005's
  draft hold stands in for it.
- The models behind `@claude` and the code review aren't pinned; they are the action's and plugin's defaults. Pin
  them with `claude_args: --model …` if you want them predictable.
- The repo still has GitHub's default labels (`enhancement`, `good first issue`, …) that nothing uses.
- Dependabot or Renovate and secret scanning are listed as "keep" in baseline §6 but aren't set up.
- The root files `01-RESET-CHECKLIST.md` to `05-REQUIREMENTS-BASELINE.md` are uncommitted drafts from the reset;
  `04` and `05` became `docs/ROADMAP.md` and `docs/requirements/baseline.md`, and `03`'s "at most 2 PRs open" and
  "branch protection on `main`" are superseded by batches.
- The wording rule in section 1 is in PR #119, not yet merged.
