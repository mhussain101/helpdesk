# Manual test scripts

For testing Releases 0 to 3b by hand, use the sheet's "Run – …" tabs ([how](../agents/test-pack-prompt.md)), not these files. These say what
each Playwright test checks.

The cases are moving from one file per issue to one file per area of the app, an area at a time. Both kinds work side by side.

- **An area's file**, `area-<nn>-<slug>.md` (e.g. `area-01-landing-and-sign-up.md`): one check per case. Area 1's cases are `TC-101`
  to `TC-199`, area 24's `TC-2401` to `TC-2499`. They are the rows of the owner's test pack, in the "Run – 01 …" tab of the
  Google Sheet.
- **An issue's file**, `<NNN>-<slug>.md` (e.g. `010-forgot-password.md`), for the areas that haven't moved yet: cases
  `TC-<issue>-<nn>`. Release 0 had no issue, so its cases are `TC-0-nn`.

**A ticket that adds or changes something in an area that has a file** adds or changes cases there, at the next free number, and not
in a file of its own. Say so in the PR, as the sheet's "Run" tabs are changed by hand.

Each case has a type:

- **`Type: Playwright`**: mirrors exactly one Playwright `test()`, which carries the tag, e.g.
  `test("…", { tag: "@TC-10-01" }, async …)`. The `Playwright:` line is that test's exact title. One test may carry several cases' tags.
- **`Type: Manual only`**: what Playwright can't check, such as the real email in a real inbox, a phone or Safari. In an area's file it
  says why, on a `By hand because:` line.

`npm test` (so `npm run check` and CI too) fails when a Playwright test has no `@TC-…` tag, a tag has no case,
a Playwright case has no test or names another title, or two cases share an ID.
`npm run test-scripts:export` prints every case as rows for the Google Sheet's Scripts tab.
`npm run -s test-scripts:pr -- TC-10` prints an issue's cases as a PR description's "Test cases" list, steps included; `-- TC-101 TC-134` prints those two of area 1.
Where an area has a case with an issue's number (area 1's `TC-142` and issue 142), that is the one it prints: name the issue's cases in full (`TC-142-01`).

## The Google Sheet

On every merge to `main` the "Sync test sheet" GitHub Action (`npm run test-scripts:sync`) writes the sheet:

- **Scripts tab**: rewritten from the export, one row per case; leftover rows below are cleared.
- **Features tab**: one row per issue or area, matched by Issue ("#10", "Area 1"). Issue, Feature, Release, Requirement IDs and Cases follow
  the scripts. PR and Merged on are filled in once (from the merge that added the issue's script) and then left as
  they are. Status, Last release passed, Open bugs and Notes are for people and never written, except that a new
  issue's row starts with Status "Built — awaiting preview check" and Open bugs "0". If the header row is changed,
  the sync stops without writing.
- **"Run – …" tabs** are never touched.

It signs in as a Google Cloud service account whose JSON key is the `GOOGLE_SERVICE_ACCOUNT_JSON` Actions secret,
shared on the sheet as Editor (to set that up or rotate the key, run `bash scripts/setup-test-sheet-sync.sh`).
`npm run test-scripts:sync -- --dry-run` (with that variable set) prints what it would
write. Syncing by hand ("sync the test sheet" in a Claude session) is only a fallback for when the Action can't run.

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

An area's file starts and is numbered like this instead:

```markdown
# Area 1: Landing page and sign-up form
Release: R0 to R3b · Requirements: REQ-101 to REQ-111

## TC-168 — <scenario title>
Type: Manual only
By hand because: <what no browser test can check>
```

## Running a case

- **The app**: the Vercel preview link on the PR before merging; https://chatnow.help in a release run.
- **Email addresses**: in a release run use `qa+r{N}-tc<case>@<test mailbox>`, where `{N}` is the release
  number and `<case>` is the TC ID without dashes (TC-4-01 → `tc401`). A fresh address for each case keeps the
  per-email sign-up and per-IP sign-in limits from blocking the run. On a preview, any fresh address you can read works.
- **A workspace's own email address** (#191): previews use Amazon, where the address names the data region:
  <subdomain>@uk.mail.chatnow.help for "UK (London)", <subdomain>@eu.mail.chatnow.help for "EU (Frankfurt)". On a preview, wherever a
  case says @mail.chatnow.help, use the address in Settings, Email instead. TC-188-02,
  TC-189-02 and #191's cases name the address they mean, so type that one. Real emails come in only on the one preview that
  Amazon calls (docs/runbooks/189-amazon-receiving.md): on any other, send them in with /test-email. The live site has @mail.chatnow.help until go-live.
- **The test page, /test-email**: stands in for the mail service on a laptop and on previews; the live site has none. It says what
  the service would say, the way the service says it, to the code that the service's own calls go to (#313). For whoever builds the
  next one: a new thing the service can say (a domain verified, say) is added by teaching `WebhookCall` (`src/lib/mail-service.ts`)
  and its handler (`src/features/receiving/handle-call.ts`) about it, and giving the test page a form that builds that call. No
  feature gets a function "for the test page" that does the handler's work another way.
- **Workspace names and subdomains** start with `qa-`, e.g. `qa-r{N}-tc401`.
- **Password**: any password of 10 or more characters that you note for the case.
- **"A private window"** means a new private or incognito window, which shares no sign-in with your other windows.
- **Signing in** (#78): each workspace has its own address, its subdomain (qa-r{N}-tc401.chatnow.help). "Sign in"
  on chatnow.help first asks for the subdomain, then opens that workspace's sign-in page. A preview has no
  subdomains: there "Sign in" asks for the subdomain once and the browser remembers it, so the workspace opens on the
  preview's own address. To sign in to another workspace in that browser, click "Use another subdomain" on its
  sign-in page, or use a private window. "Open sign-in" in a case means this, at the case's own workspace. While a
  preview remembers a workspace, its own address opens that workspace's page (#141): use a private window for ChatNow's
  landing page.
- **Data region** (#213): sign-up selects it from your country, which only Vercel knows. With the app running locally,
  or from a country outside the UK and the EU, pick one yourself whenever a case signs up.
- **The avatar menu** (#80): your initials at the bottom of the rail, on the left of the app; on a phone, "More" in
  the bottom bar. It holds your name and email, the workspace name and subdomain, "Your recent sign-ins" and
  "Sign out"; on a phone, "Settings" too, for the owner. "Click "Sign out"" or "Click "Your recent sign-ins"" in the app means open it there first.
- **"A verified account"** in a case's preconditions has also finished "Set up your helpdesk" (#77): after opening
  its verification link, go through the steps (any first name and surname, Skip, any team size).
- **The sample ticket** (#90): a new owner's inbox opens with "Reply to a sample ticket". Click "Close" at its foot
  unless the case says otherwise. Their workspace starts with that ticket, #1 ("SAMPLE: Unable to sign in after a
  password reset"), and its "Sample customer", so the first ticket a case creates there is #2.
