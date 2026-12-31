# CI runs its checks side by side

Amends [ADR 0003](0003-a-daily-batch-into-main.md) and [ADR 0005](0005-a-batch-stays-a-draft-until-green.md). Asked for by
the owner on 28 Dec 2026: a ticket PR took about 6 to 9 minutes and a full suite about 21, one step after another on one machine.
On 31 Dec 2026, when the tests had doubled in two days, the owner chose more machines and sharing the browser tests out by time.

## The decision

- **Separate jobs at once.** Lint and typecheck, the unit tests (5 machines) and the browser tests (1 machine for every
  5 changed tests on a ticket PR, up to 8, and 12 for a full suite). One last job, `checks`, passes only if every one of them did.
  `hold` and `release` work as before.
- **The browser tests are split by test**, one at a time on each machine. Two at once on one machine would share an app and
  its databases, which some tests count.
- **They are shared out by how long each takes**, not by number (`scripts/browser-tests/`), so that the machines finish together.
  In the full suite measured on 31 Dec 2026 (167 tests) the busiest of 8 machines ran tests for 7 minutes and the least busy for 4, as six tests wait
  out real one-minute limits. The times are in `e2e/times.json`. A test that isn't in it counts as an average one, so a new
  test needs nothing. Every machine works out the same shares and takes its own, and fails if Playwright doesn't find each of its tests.
- **The browser is installed without Playwright's `--with-deps`**. GitHub's machines already have the libraries it needs. What that
  option added was mostly spare fonts, from an Ubuntu server that is sometimes very slow: on 31 Dec 2026 it held one or two machines of 12
  for up to 8 minutes, and `checks` waits for the slowest. Stopping it after 90 seconds and trying again didn't help, as the
  next try was as slow. Text in a script those fonts cover, such as Japanese or Thai, may look different in CI's screenshots.
- **Test databases start as copies.** The migrations run once, before the unit tests. Each test's databases start as copies of
  the result, and the app's migrator then finds nothing left to do. A test with migrations of its own starts from an empty one.
- **`main` doesn't repeat a batch's suite.** When a batch's full suite passes, `checks` notes the exact files it passed on
  (git's tree ID) as a commit status, "full suite", on the batch's newest commit. A push to `main` with the same files runs
  nothing again. With any difference, or no such status, everything runs.

## Consequences

- A test must not depend on another having run before it, since they may be on different machines.
- A batch merged before its suite finished still gets the full suite on `main`.
- The saved times go out of date. When a batch's machines finish more than about 2 minutes apart, save them again from a full suite
  that passed: `node scripts/browser-tests/save-times.mts <run>`.
- More than 12 machines gain nothing while one test takes 3 minutes 24 seconds. A full suite uses up to 18 at once, and other runs may wait.
- The traces of a failed browser test are in the artifact `playwright-traces-<n>`, one for each machine with a failure.
