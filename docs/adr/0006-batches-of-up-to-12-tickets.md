# Batches of up to 12 tickets

**Replaced on 28 Dec 2026 by [ADR 0011](0011-risk-levels-and-batches-that-run-themselves.md).** Kept as history.

Amends [ADR 0003](0003-a-daily-batch-into-main.md) and [ADR 0004](0004-several-batches-a-day.md). Decided by the
owner on 23 Dec 2026.

## The decision

- **At most 12 ticket PRs wait for the owner at once** (was 3). Claude doesn't open a 13th.
- **Claude suggests closing a batch once 12 ticket PRs have merged into it** (was 2). The owner can still say "close
  the batch" sooner.

Everything else in ADRs 0003, 0004 and 0005 stands.

## Consequences

- Fewer batches a day, so the full suite runs less often, and a ticket can wait longer between its merge into the
  batch and production.
- A failing batch has more tickets in it to search for the cause, though the revert-the-ticket rule still applies.
- More open ticket PRs rebase onto the batch after each merge into it, so conflicts between them are more likely.
