# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues. Use the `gh` CLI for all operations.

## Conventions

- **Create an issue**: `gh issue create --title "..." --type Feature --body "..."`, with the type it is ("Types", below). Use a heredoc for multi-line bodies.
- **Read an issue**: `gh issue view <number> --comments`, filtering comments by `jq` and also fetching labels.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` with appropriate `--label` and `--state` filters.
- **Comment on an issue**: `gh issue comment <number> --body "..."`
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **Close**: `gh issue close <number> --comment "..."`

Infer the repo from `git remote -v`; `gh` does this automatically when run inside a clone.

## Types

Every open issue has one of GitHub's own types, its state label aside. Whoever files an issue sets it, also when a skill's own command leaves it out:

| Type | For |
| --- | --- |
| `Feature` | Something new that a user can do, and every spec (`Spec: …`), whatever it is about |
| `Bug` | A fault: something that doesn't do what it should. It has the label `bug` too, but for the smoke test's issue, which has `production-smoke` |
| `Task` | Upkeep and everything else: refactoring, tests, the automation, a question for the owner, an issue of `/wayfinder` |

- **As you file it**: `gh issue create --type Bug …`. In a cloud session: `gh api repos/mhussain101/helpdesk/issues -f title="…" -f body="…" -f type=Bug -f "labels[]=bug"`.
- **Afterwards**: `gh issue edit <number> --type Bug`. In a cloud session: `gh api -X PATCH repos/mhussain101/helpdesk/issues/<number> -f type=Bug`.
- **An Action that files an issue** gives it the type itself, as "Batch" and the smoke test do.

## Relationships: write them in the body

Every ticket body has these two sections, and the "Link issue relationships" GitHub Action turns them into GitHub's
own sub-issue and "blocked by" links when the issue is opened or edited:

```markdown
## Parent

#39

## Blocked by

- #43
- #44
```

Write `None (can start immediately)` under "Blocked by" when nothing blocks it. One-line forms also work:
`Part of #39`, `Blocked by: #43, #44`. The Action only adds links; to remove one, use the issue page's sidebar.
When a parent's last sub-issue closes, "Close finished parent issues" closes the parent.

Tickets from `/to-tickets` also say what they change, between "Acceptance criteria" and "Blocked by":

```markdown
## Touches

workspace schema; tickets; receiving; the inbox screen
```

Name each schema that gets a migration (main, region, workspace), the areas (folders of `src/features/`) and any shared screen: no other file names.
It decides which tickets can run side by side (`docs/workflow.md`, "Build").

`node scripts/batch/check-issues.mts` lists the open issues without exactly one state label or without a type, the `ready-for-agent` tickets that lack
a section, and the issues whose parent or number of blockers differs between GitHub's links and their text. `/tidy-issues` puts them right after each batch.

The Action "Issue check" says the same of one issue at once, links aside: when an open issue that the owner, Claude or `github-actions[bot]` opened is
opened or edited, or its labels or type change, one comment names the section, state label or type it lacks (`scripts/batch/missing.mts`). Put that right and
the comment goes away by itself: never answer or delete it. It leaves links out, as "Link issue relationships" makes them at that moment.

- What an Action does starts no other, so an issue that one files itself, such as the smoke test's, is first looked at when the owner or Claude changes it.
  For the same reason "Batch" takes the comment away itself when its own labels put the issue right. It never adds one.
- A ticket that was taken out of its batch has no state label until the next batch brings it back. If it gets the comment meanwhile, leave both.

The label `blocked` looks after itself: never add or remove it by hand. On each run, at least every half hour while a batch is open, the Action "Batch" puts it on every
open ticket whose text names a blocker that is still to be built, and takes it off once each one is closed or merged into the open batch. If a
blocker is taken out of its batch, the label comes back. A ticket that is closed or merged into the batch itself loses it too.

- It stands beside the state label, so a ticket can be `ready-for-agent` and `blocked`.
- It goes by the ticket's "Blocked by", not by GitHub's links. The check above says so when the two differ in number.
- A spec, an issue of `/wayfinder`, and an issue that a stranger opened never get it (`labelIssues` in `scripts/batch/tick.mts`).

The boxes under "Acceptance criteria" look after themselves too: don't tick them as you build. When a ticket's PR merges into the batch, "Batch" ticks them, apart from those
that the PR says aren't met (the form: `docs/agents/batches.md`, "Your ticket PR", "Criteria not met"). If the ticket is taken out of the batch, it unticks what it ticked.

- The section ends at the next heading that isn't a smaller one. A checkbox anywhere else, in a code block or in a comment is never touched.
- It knows a box by its words: one that is reworded after it was ticked stays ticked when the ticket is taken out.
- It changes only an open issue that wasn't opened by a stranger, and nothing in it but the ticks.

## Project board

Board: [Helpdesk](https://github.com/users/mhussain101/projects/1) (user project 1, owner `mhussain101`).
New issues in this repo are added to it automatically. After creating a ticket, fill in its fields:

| Field | Values |
| --- | --- |
| Status | Backlog (blocked, or not ready) · Ready (every blocker closed or merged into a batch) · In progress · In review (PR open) · Done |
| Kind | Feature · Bug · Chore · Spec |
| Size | S (an hour or two) · M (half a day) · L (a day; bigger means split it) |
| Requirement IDs | The baseline IDs the ticket covers, e.g. `D82, PRIV-03` |
| Owner to-do | Anything only the owner can do before merge, e.g. "Add `CRON_SECRET` in Vercel". Empty when none. |

Release is the issue's milestone; Parent issue and Sub-issues progress are GitHub's own fields.

```bash
item=$(gh project item-add 1 --owner mhussain101 --url <issue-url> --format json --jq .id)   # safe if already there
gh project field-list 1 --owner mhussain101 --format json   # field ids and option ids
gh project item-edit --project-id <project-id> --id "$item" --field-id <field-id> --single-select-option-id <option-id>
gh project item-edit --project-id <project-id> --id "$item" --field-id <field-id> --text "D82, PRIV-03"
```

`/implement #<n>` assigns its ticket to the owner and moves it to In progress by itself (`scripts/claude-hooks/next-ticket.mts`). When you
start a ticket any other way, or the command says it couldn't, do both. The assignee is always the owner, never Claude, whose part shows as
the commits' author or co-author. A cloud session can only assign: the Action "Ticket in progress" then moves the card, as it does for any
open issue the owner is newly assigned to. So never assign one that isn't being started. Only a new assignment does this: when the ticket is
the owner's already, unassign them first, as the command does. The board moves an issue to In review when a PR is linked to it,
and to Done when it closes.

On the board, a blocker is built once it closes or is labelled `merged-into-batch`: its code is going to `main`. Whoever is
working, or the next session to see it, moves each ticket with no blocker left unbuilt from Backlog to Ready, unless something
else keeps it from being ready. If a blocker is taken out of its batch, move those tickets back. A cloud session can't write
to the board itself: it tells the owner which tickets to move to Ready or Backlog.

`gh project` needs the `project` scope (`gh auth refresh -s project`).

### The board's token

The Action "Ticket in progress" needs the secret `BOARD_TOKEN`, and "Batch" reads with it which tickets are started, for Slack's "Next". Only the owner can make it, and again when it expires:

1. Open <https://github.com/settings/tokens/new?scopes=project&description=Helpdesk%20board>. Only `project` is ticked: leave it so. Choose an
   expiry and press "Generate token". It has to be a classic token: fine-grained ones can't reach a person's own board.
2. Save it at <https://github.com/mhussain101/helpdesk/settings/secrets/actions/new>, with the name `BOARD_TOKEN`. Never paste it into a chat.

Without it, or once it has expired, the Action fails, Slack says so, and cards started from a cloud session stay where they are. Slack's "Next" then goes by who is
assigned and the open PRs. Nothing else stops.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

When set to `yes`, PRs run through the same labels and states as issues, using the `gh pr` equivalents:

- **Read a PR**: `gh pr view <number> --comments` and `gh pr diff <number>` for the diff.
- **List external PRs for triage**: `gh pr list --state open --json number,title,body,labels,author,authorAssociation,comments` then keep only `authorAssociation` of `CONTRIBUTOR`, `FIRST_TIME_CONTRIBUTOR`, or `NONE` (drop `OWNER`/`MEMBER`/`COLLABORATOR`).
- **Comment / label / close**: `gh pr comment`, `gh pr edit --add-label`/`--remove-label`, `gh pr close`.

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gh pr view 42` and fall back to `gh issue view 42`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Run `gh issue view <number> --comments`.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `gh issue create --type Task --label wayfinder:map`.
- **Child ticket**: an issue linked to the map as a GitHub sub-issue (`gh api` on the sub-issues endpoint). Where sub-issues aren't enabled, add the child to a task list in the map body and put `Part of #<map>` at the top of the child body. Labels: `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Type: `Task`, as for the map. Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: GitHub's **native issue dependencies**, the canonical, UI-visible representation. Add an edge with `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`, where `<blocker-db-id>` is the blocker's numeric **database id** (`gh api repos/<owner>/<repo>/issues/<n> --jq .id`, _not_ the `#number` or `node_id`). GitHub reports `issue_dependencies_summary.blocked_by` (open blockers only, the live gate). Where dependencies aren't available, fall back to a `Blocked by: #<n>, #<n>` line at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Frontier query**: list the map's open children (`gh issue list --state open`, scoped to the map's sub-issues / task list), drop any with an open blocker (`issue_dependencies_summary.blocked_by > 0`, or an open issue in the `Blocked by` line) or an assignee; first in map order wins.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the session's first write.
- **Resolve**: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`, then append a context pointer (gist + link) to the map's Decisions-so-far.
