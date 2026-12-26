# #184 The app runs in London
Release: R3 · Requirements: baseline §1l and §1m (the app runs in London), ADR-0009

The app runs in London (`lhr1`) for every workspace, set in `vercel.json`. No database moves: where logins are stored is
settled in baseline §1m and ADR-0010, and built by its own tickets.

No Playwright test: nothing a browser test can see changes.

## TC-184-01 — The app runs in London
Type: Manual only

Preconditions: The preview, or production. On a preview, a browser signed in to Vercel (without it a preview shows Vercel's
own sign-in, not the app).

Steps:
1. In the browser, open its developer tools on the Network tab, then open the app's /api/cron/daily-cleanup page. It says
   only "Unauthorized".
2. In the Network tab, click daily-cleanup and find `x-vercel-id` under Response Headers. (On production,
   `curl -sI https://chatnow.help/api/cron/daily-cleanup` in a terminal shows it too.)

Expected: The header's second part, between the first and second `::`, is `lhr1`, e.g. `lhr1::lhr1::abcde-…`. (Before this
ticket it was `fra1`. The first part depends on where you are.)
