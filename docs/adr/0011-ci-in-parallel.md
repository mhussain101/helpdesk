# CI runs its checks side by side

Amends [ADR 0003](0003-a-daily-batch-into-main.md) and [ADR 0005](0005-a-batch-stays-a-draft-until-green.md). Asked for by
the owner on 28 Dec 2026: a ticket PR took about 6 to 9 minutes and a full suite about 21, one step after another on one machine.

## The decision

- **Separate jobs at once.** Lint and typecheck, the unit tests (3 machines) and the browser tests (up to 8 machines: 1 for
  every 5 changed tests on a ticket PR, all 8 for a full suite). One last job, `checks`, passes only if every one of them did.
  `hold` and `release` work as before.
- **The browser tests are split by test**, one at a time on each machine. Two at once on one machine would share an app and
  its databases, which some tests count.
- **Test databases start as copies.** The migrations run once, before the unit tests. Each test's databases start as copies of
  the result, and the app's migrator then finds nothing left to do. A test with migrations of its own starts from an empty one.
- **`main` doesn't repeat a batch's suite.** When a batch's full suite passes, `checks` notes the exact files it passed on
  (git's tree ID) as a commit status, "full suite", on the batch's newest commit. A push to `main` with the same files runs
  nothing again. With any difference, or no such status, everything runs.

## Consequences

- A test must not depend on another having run before it, since they may be on different machines.
- A batch merged before its suite finished still gets the full suite on `main`.
- The traces of a failed browser test are in the artifact `playwright-traces-<n>`, one for each machine with a failure.
