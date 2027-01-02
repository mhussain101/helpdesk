# #47 Daily cleanup
Release: R1b · Requirements: D65, D8, D9, baseline §1b (deleting unfinished sign-ups, sign-in audit rows)

Once a day, at 03:00 UTC, Vercel Cron calls `/api/cron/daily-cleanup` with the `CRON_SECRET` setting; any other
request gets 401 and changes nothing. The job deletes every unfinished sign-up first submitted 7 or more days ago, in every data region (#219),
whatever resends or address changes happened since, and the subdomain it holds is
free again. A subdomain held for over 8 days with no sign-up behind it, one that failed half way, is let go too (#216). No email
is sent, and verified workspaces are never touched. It also closes, in every workspace's own database (#215), every expired session with its
"Signed out after 12 hours idle" row, timed when the session expired: once per session, whether the job or the
person's next sign-in gets there first. Then it deletes what customers' logins leave behind (#488) and
erases tickets deleted 30 days ago (#93), in every workspace.

No Playwright test: Playwright drives a running app on the real clock, where 7 days or 12 hours can't pass, and Vercel
Cron runs only on production. The integration tests cover it with a fake clock at the feature functions (deleted just
after 7 days, kept just before, counted from the first submit through changes and resends, a subdomain
held with no sign-up, verified workspaces untouched, one idle row per session either way round) and call the route's handler directly (401 without the
right secret, or with none set; with it, the job runs). The cases below check it on the real deployment.

## TC-47-01 — The cleanup address refuses anyone without the secret
Type: Manual only

Preconditions: None.

Steps:
1. In a browser, open the app's /api/cron/daily-cleanup page.

Expected: The page says only "Unauthorized" (status 401).

## TC-47-02 — The cleanup is scheduled daily and runs
Type: Manual only

Preconditions: Owner only, with access to the Vercel project. Production has this release (Vercel Cron runs only on
production), and `CRON_SECRET` is set in Vercel for Production.

Steps:
1. In Vercel, open the project's Settings → Cron Jobs.
2. Next to /api/cron/daily-cleanup, press "Run".
3. Open the job's logs.

Expected: Step 1 lists /api/cron/daily-cleanup with the schedule `0 3 * * *` (every day at 03:00 UTC). Step 3 shows
the run with status 200, and no line that starts "Daily cleanup: a workspace not all cleaned up".

## TC-47-03 — An unfinished sign-up is deleted after 7 days and its subdomain is free again
Type: Manual only

Preconditions: Production. A fresh address qa+r{N}-tc4703@<test mailbox>. This case takes 8 days: note the date of
step 1.

Steps:
1. Sign up with qa+r{N}-tc4703@<test mailbox>, workspace name qa-r{N}-tc4703 and subdomain qa-r{N}-tc4703.
   Don't open the verification email.
2. In a private window, start another sign-up with qa+r{N}-tc4703b@<test mailbox> and subdomain
   qa-r{N}-tc4703.
3. 8 days after step 1, in a new private window, sign in with qa+r{N}-tc4703@<test mailbox> and the password from
   step 1.
4. In a new private window, sign up with qa+r{N}-tc4703b@<test mailbox>, workspace name qa-r{N}-tc4703b and
   subdomain qa-r{N}-tc4703.

Expected: Step 2 says "That subdomain is taken". Step 3 says "Email or password is wrong". Step 4 reaches "Check your
email". No email about the deletion arrives at qa+r{N}-tc4703@<test mailbox>.
