# #93 Deleted tickets are gone for good after 30 days
Release: R2 · Requirements: TKT-09, baseline §1d

A deleted ticket (#92) can be restored for 30 full days, until the date and time its bar and its row in Deleted tickets
show. At that moment it leaves Deleted tickets, and its address, or Undo or Restore on a page left open, shows "404 This
page could not be found." The next daily job (#47, 03:00 UTC) erases it with its messages, history and files (#195), in every
workspace's own database. Its customer stays, and its number is never used again. If one workspace's database fails, the
others are still done; the job then answers 500 with how many failed (`failedWorkspaces`), logs which, and tries it again
the next day.

No Playwright test: Playwright drives a running app on the real clock, where 30 days can't pass, and Vercel Cron runs only
on production. The integration tests cover it with a fake clock: at 30 days and 1 minute the ticket, its messages and its
history are gone and its customer isn't; at 29 days it stays and can be restored; two workspaces are both cleaned; with
three, the middle one failing, the other two are; the next ticket never takes an erased number, even the highest; the
route refuses a request without the right secret and still does its #47 work. The dates on screen are in TC-92-01.

## TC-93-01 — A deleted ticket is gone after 30 days, and its number isn't used again
Type: Manual only

Preconditions: Production. A verified account at qa+r{N}-tc9301@<test mailbox> with workspace name and subdomain
qa-r{N}-tc9301. This case takes 31 days: note the date and time of step 1.

Steps:
1. Sign in. Create a ticket for `sam@example.com` (Customer name Sam Lee), Subject `Broken lamp`, with any message. Click
   "Delete". Note the ticket's number and the date and time in the bar, and copy the page's address.
2. On the day before that date, sign in, click "Status: All" and choose Deleted tickets.
3. The day after that date, sign in, click "Status: All" and choose Deleted tickets. Then open the address from step 1.
4. Click the Customers icon in the rail and click Sam Lee.
5. Create another ticket for `sam@example.com`, with any subject and message.

Expected: Step 2 still lists Broken lamp, with the date and time you noted. Step 3: "No deleted tickets.", and the address
shows "404 This page could not be found." Step 4: Sam Lee is still a customer, with "No tickets yet". Step 5: the new
ticket's number is one higher than Broken lamp's.

## TC-93-02 — The daily job has no failures
Type: Manual only

Preconditions: Owner only, with access to the Vercel project. Production has this release.

Steps:
1. In Vercel, open the project's Settings → Cron Jobs. Next to /api/cron/daily-cleanup, press "Run", then open the job's
   logs.

Expected: The run has status 200. (If a workspace's database couldn't be reached it is 500, with a line "Daily cleanup:
deleted tickets not erased; tomorrow's job tries again. Workspace:" and the workspace's ID.)
