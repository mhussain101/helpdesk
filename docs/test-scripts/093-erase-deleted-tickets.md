# #93 Deleted tickets are gone for good after 30 days
Release: R2 · Requirements: TKT-09, baseline §1d

A deleted ticket (#92) can be restored for 30 full days, until the date and time its bar and its row in Deleted tickets
show. At that moment it leaves Deleted tickets, and its address, or Undo or Restore on a page left open, shows "404 This
page could not be found." The next daily job (#47, 03:00 UTC) erases it with its messages, history and files (#195), in every
workspace's own database. Its customer stays, and its number is never used again. If one workspace's database fails, the
others are still done; the job then answers 500 with how many failed (`failedWorkspaces`), logs which, and tries it again
the next day.

No Playwright test: Vercel Cron runs only on production. What the job erases, and what the owner sees until then, are in
`area-11-deleting-and-restoring.md`, with the integration tests that check the 30 days with a fake clock. The route also
refuses a request without the right secret, and still does its #47 work. This case moves to area 24 with the other jobs.

## TC-93-02 — The daily job has no failures
Type: Manual only

Preconditions: Owner only, with access to the Vercel project. Production has this release.

Steps:
1. In Vercel, open the project's Settings → Cron Jobs. Next to /api/cron/daily-cleanup, press "Run", then open the job's
   logs.

Expected: The run has status 200. (If a workspace's database couldn't be reached it is 500, with a line "Daily cleanup:
deleted tickets not erased; tomorrow's job tries again. Workspace:" and the workspace's ID.)
