# Workflow: which skill, when

Decided by the owner on 31 Dec 2026, after an audit of how the Matt Pocock skills (`mattpocock-skills`) are used here. This page says
which skill runs at each stage, what starts it and what it leaves for the next. The daily routine is in [`HOW-WE-WORK.md`](HOW-WE-WORK.md), and
batches, reviews and conflicts are in [`agents/batches.md`](agents/batches.md).

## Claude keeps the place

The owner doesn't have to remember this page. **Claude ends every stage by naming the next one, with the exact command to paste**, and
starts by itself every skill marked "Claude" below. The ones marked "Owner" only start when a person types them: the plugin
doesn't let Claude run them.

A new session also shows the owner what waits for them and the next command to paste, before they type anything. In a cloud session, which
starts with their first message, Claude's first reply begins with it. (`scripts/claude-hooks/next-ticket.mts`)

Slack tells the owner the same while they are away from Claude: what happened and the one thing to do next, with what to paste
([`agents/batches.md`](agents/batches.md), "Slack").

## The stages

| Stage | Starts when | Skill or step | Started by | Leaves | For |
| --- | --- | --- | --- | --- | --- |
| **Plan** | A release is too big and unclear for one session | `/wayfinder` | Owner | Decisions, one issue each | The grilling |
| | A release is next, and it relies on an outside service or a choice that is hard to undo | `research` | Claude | A cited file in `docs/research/` | The grilling |
| | The research is there, or isn't needed | `/grill-with-docs` | Owner | Rules, `CONTEXT.md`, ADRs | The brief |
| | The grilling ends | The one-page brief (below) | Claude | A page the owner approves | The spec |
| | The owner has typed "Brief approved" | `/to-spec` | Owner | A spec issue for at most about 12 tickets, with `## Brief` first | The tickets |
| | The spec is filed | `/to-tickets`, in the same session | Owner | Tickets, each with "Touches" and "Blocked by" | Build |
| **Build** | A batch is open and a ticket is ready | `/implement #<n>`, which works by `tdd` | Owner | One ticket, committed on its own branch | Review |
| **Review** | The ticket is committed | `mattpocock-skills:code-review`, then GitHub's own review | Claude | Fixes, "Review" in the PR, the `review verdict` | Ship |
| | The PR conflicts with the batch | `resolving-merge-conflicts`, with the rules in `batches.md` | Claude | A PR that merges | Ship |
| **Ship** | The batch PR calls the owner | They look at what it lists (below) | Owner | A merge into `main` | Maintain |
| **Maintain** | A test-pack row or a person finds a fault | Search the app for the same fault, then file it (below) | Claude | One ticket for each fault | Build |
| | A bug's cause isn't known | `diagnosing-bugs` | Claude | A test that fails on the bug, then the fix | Review |
| | A batch has merged | "What went wrong more than once?" (below) | The "Batch" Action | One issue for the owner, if anything was repeated | Build |
| | A batch has merged | `/tidy-issues` (below) | Owner | Issues in order, and questions for the owner | Build |
| | A release is finished | `/improve-codebase-architecture` | Owner | Refactoring tickets | The next Plan |

The planning commands run on Fable (`HOW-WE-WORK.md`, "Which model for what").

## Plan

**Research first, if** the release depends on something outside our code, or on a choice that is expensive to change later. Ask where the
service stores data, its limits, its price, and what it can't do, from its own documentation. 3a was built on Resend, and two days later
those four answers moved email to Amazon (ADR 0008).

**The one-page brief.** The owner approves this page instead of reading the spec. It lists only what is hard to undo, one line each, with what
was turned down:

- where each new kind of data is stored, and in which region;
- who can see or open it;
- each outside service, and what it costs;
- what is deleted, and when;
- the wording of new emails.

Claude writes it as one message with the heading `# Brief: <name>`, and asks the owner to type **Brief approved**, as a message of its own.
A line the owner changes goes back to the grilling, and then Claude writes the whole page again under the same heading, to be approved again.
The approved page is the spec's first section, `## Brief`.

**`/to-spec` and `/to-tickets` check this by themselves** (`scripts/claude-hooks/require-brief.mts`). They are refused until this session has
a brief and the owner has approved it. `/to-tickets #<spec>` also runs, in any session, when that issue has the section `## Brief`. If GitHub doesn't answer
within 10 seconds, it runs and says that it wasn't checked. `/to-spec anyway` and `/to-tickets anyway` skip the check, but still need Fable. The check can't tell
whether a brief is any good, only that the owner has approved one.

**Size.** A spec holds at most about 12 tickets. Split a bigger release into specs that each give the owner something to use.

**`/wayfinder`** is first needed for Release 6, live chat.
**`prototype`** is for behaviour that pictures can't settle; how a screen looks is decided in a design session, as for 3a and 3b.

## Build: sessions side by side

1. **One ticket a session**, in a worktree and on a branch of its own. When its PR is open, the session looks after that PR and nothing else.
2. **At most three building sessions** at once.
3. **Before naming the next ticket, compare its "Touches" with the open PRs and the tickets in progress.** "Blocked by" says which ticket needs
   another; "Touches" says which ones change the same code. An old ticket without it: work it out from the ticket and `agents/code-map.md`.
   - For each schema (main, region, workspace), one ticket at a time changes it: each makes the next numbered migration.
   - Two that touch the same area or shared screen go one after the other.
   - When nothing ready fits beside what is running, say so, and name what to wait for.
   - Example: #149 and #151 didn't block each other, and their PRs changed eight of the same app files, the workspace schema among them.
4. **`/implement #<n>` checks this by itself** (`scripts/claude-hooks/next-ticket.mts`; the rules are in `ticket-rules.mts` there). It refuses, and names
   another ticket or what to wait for, when a ticket that blocks it isn't built, an open PR has a migration for a schema in its "Touches", this
   session already started another ticket, or 12 high-risk PRs, with CI and the review passed, wait for the owner. It only warns when the ticket has no "Touches" or
   shares an area with an open PR: compare them before building. A blocker labelled `merged-into-batch` is built.
   `/implement #<n> anyway` always runs. If GitHub doesn't answer within 10 seconds, the command runs and says that it wasn't checked.
   When the command runs, it also assigns the ticket to the owner and moves it to In progress on the board (`agents/issue-tracker.md`, "Project board").
   The next ticket it names, as a new session and Slack do, is never one that is started: assigned, In progress, In review or Done on the board, or with an
   open PR. With three being built it names none. A cloud session can't read the board, so there the other two signs count.
   Neither it nor a new session suggests building a spec (an issue titled "Spec: …"), even one labelled `ready-for-agent`: the work is in its tickets.

## Ship

The owner merges a batch once its suite passes, and tests its cases later, in the test pack's sheet. This replaces what ADR 0013 says
about ticking every case on the batch's preview. High-risk ticket PRs are still tested and merged one by one by the owner.

**What to look at** is at the top of the batch PR, and in the comment that calls the owner: at most five things, high risk first. Each comes
from a ticket PR's section "Look at", which says in one or two lines what only a person can judge (an email's wording, a new screen), with
where to click and what should happen, or "Nothing". The owner looks at them on the live site once the batch is out: a batch and a
low-risk ticket have no preview (ADR 0013), and a high-risk one's stops working when its PR closes. If no ticket names anything, the batch PR says that it can be merged.

**"What went wrong more than once?"** When a batch has merged, the "Batch" Action has Claude read its PRs' "Review" sections and review
comments (`.github/workflows/repeated-mistakes.yml`). If a mistake was made in more than one PR, it files one issue for the batch, labelled
`admin` and `ready-for-human`, with each mistake, its PRs and the check that would stop it: lint, a type or a test before a rule in a
document. The owner decides which checks to add. If nothing was repeated, it files nothing.

**`/tidy-issues`** is for after each merge, in a new session: the comment that says a batch can be merged asks for it, and names the issues a
script found something wrong with (`scripts/batch/issues.mts`). Claude puts labels, types, sections, links and milestones right, and asks the
owner about anything that changes what gets built (`.claude/skills/tidy-issues/SKILL.md`). GitHub Actions only checks, and never has Claude
change issues: this repository is public, so anyone can write an issue for it to read.

## Maintain

**One fault, one ticket.** Before filing a bug, search the whole app for the same fault. The ticket names every place it is in, and asks for
the fix that new code gets by itself, where there is one. Give it the type `Bug`, and label it `ready-for-agent` when the rule and the places are clear, or `ready-for-human`
when the owner has to decide something first. "A message stays after its field is changed" (decision 103) was fixed on the sign-up pages in
#343, then filed 12 more times, form by form.

**`diagnosing-bugs`** is for a bug whose cause isn't known. #274, the emails that Apple refused, is the example to follow: one thing changed
at a time, each result written on the issue. When the ticket already names the line, fix it test-first instead.

## Ending a planning or side chat

Nothing stays only in the chat. File each open question as an issue labelled `ready-for-human`, and commit or throw away every edit. #166
and #275 were rescued from chats days later.

## Skills not used here

| Skill | Why |
| --- | --- |
| `triage` | Only for issues other people open. Tickets from `/to-tickets` are ready already |
| `ask-matt` | This page answers it |
| `handoff`, `claude-handoff` | Issues, PRs and a one-line prompt carry a session's work |
| `grill-me` | `/grill-with-docs` does the same and keeps what was decided |
| `implement-spec` | One PR for a whole spec goes round the batches and risk labels |
| `pr` | Our PR description asks for more |
| `retro` | "What went wrong more than once?", after each batch, replaces it. The plugin doesn't install it, nor `claude-handoff`, `implement-spec`, `pr`, `loop-me` and others here |
| `loop-me` | It designs routines by interview; this page and the "Batch" Action are ours |
| `git-guardrails-claude-code`, `setup-pre-commit` | GitHub protects `main` and the batches, and `npm run check` and CI check the code |
| `setup-ts-deep-modules`, `migrate-to-shoehorn` | Each adds a dependency that no ticket needs |
| `to-questionnaire`, `teach`, `scaffold-exercises`, `writing-fragments`, `writing-shape`, `writing-beats` | Not about building this product |

`grilling`, `domain-modeling` and `codebase-design` run inside the skills above. `writing-for-agents` is for changing `CLAUDE.md` or a guide in
`docs/agents/`. `wizard` is for a setup that only the owner can do. `/wait-what` explains the last message again.

## Worked example: Release 3

**3a and 3b, as they would have run**

| Stage | What happened | With this workflow |
| --- | --- | --- |
| Research | Resend's storage in the US and its 10-domain limit were found after 3a was built on it | Found before the grilling, so #142 and #148 are built for Amazon, and much of #188 to #191 isn't a second pass |
| Brief | Where staff logins are stored changed in the review of #209: a new spec (#212) and 9 tickets | "Staff logins are stored in London" is a line on the page, and is changed there |
| Size | 3b was one spec with 24 tickets | Four: Amazon and hosting (#184, #188 to #191); suspending, spam and CCs (#185 to #187, #192 to #194); files (#195 to #201); "Ask for details" and a business's own addresses (#202 to #207) |
| Build | #140, #141 and #142 could start at once, but the PRs of #140 and #141 changed some of the same files | #142 beside one of the other two; then the third |
| Conflict | #299 and #301 were open together and changed three of the same app files | The second to merge keeps both: a HEIC becomes a JPEG first, then its size is counted |
| Maintain | Apple refused the sign-up email (#274) | `diagnosing-bugs`, much as it was done |

**3c, the customer portal, from here (#168)**

1. `research`: can Better Auth run customer logins beside staff logins in one workspace database, each with its own cookie? ADR 0007 leaves it
   open for this spec.
2. `/grill-with-docs` and a design session: the screens, and the upload link's limits and wording.
3. The brief. For example: customer passwords are stored in the workspace's own database; requests someone is only copied in on aren't shown; an
   upload link works for whoever has it, for 4 days at most.
4. `/to-spec` and `/to-tickets`, three times (the brief, 1 Jan 2027): customer logins; the portal (requests, the profile, CCs, search); then
   the upload link, Settings, Customer portal, and what staff can do about a customer's login.
5. Build: login tickets mostly one after another, as they share the schema and the sign-in code. Request pages can go side by side.
6. Ship: most login tickets are high risk. One thing to look at: signed in as one customer, another customer's request can't be opened.
