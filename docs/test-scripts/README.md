# Manual test scripts

One file per issue, `<NNN>-<slug>.md` (e.g. `010-forgot-password.md`), with one case per scenario.
Each case has an ID `TC-<issue>-<nn>`. Release 0 had no issue, so its cases are `TC-0-nn`.

- **`Type: Playwright`**: mirrors exactly one Playwright `test()`, which carries the tag, e.g.
  `test("…", { tag: "@TC-10-01" }, async …)`. The `Playwright:` line is that test's exact title.
- **`Type: Manual only`**: what Playwright can't check, such as the real email in a real inbox, a phone or Safari.

`npm test` (so `npm run check` and CI too) fails when a Playwright test has no `@TC-…` tag, a tag has no case,
a Playwright case has no test or names another title, or two cases share an ID.
`npm run test-scripts:export` prints every case as rows for the Google Sheet's Scripts tab.

## Layout

The export and the check parse this layout, so keep the heading, the `Release:` line, the `## TC-…` headings
and the field labels exactly as shown. What you write after each label is free prose and may run over several lines.

```markdown
# #10 Forgot password
Release: R1 · Requirements: IAM-01

## TC-10-01 — <scenario title>
Type: Playwright
Playwright: <exact test title>

Preconditions: <state and test data, e.g. fresh address qa+r{N}-tc1001@…>

Steps:
1. …
2. …

Expected: …
```

## Running a case

- **The app**: the Vercel preview link on the PR before merging; https://chatnow.help in a release run.
- **Email addresses**: in a release run use `qa+r{N}-tc<case>@<test mailbox>`, where `{N}` is the release
  number and `<case>` is the TC ID without dashes (TC-4-01 → `tc401`). A fresh address for each case keeps the
  per-email sign-up and per-IP sign-in limits from blocking the run. On a preview, any fresh address you can read works.
- **Workspace names and addresses** start with `qa-`, e.g. `qa-r{N}-tc401`.
- **Password**: any password of 10 or more characters that you note for the case.
- **"A private window"** means a new private or incognito window, which shares no sign-in with your other windows.
