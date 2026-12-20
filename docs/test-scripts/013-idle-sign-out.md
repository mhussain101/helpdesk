# #13 12-hour idle sign-out
Release: R1 · Requirements: D65, baseline §1a (sessions), §2 sign-up and sign-in (sessions)

Staff stay signed in after closing the browser, but 12 hours without activity signs them out; the next page sends
them to sign-in. Opening any page restarts the 12 hours. Activity is noted at most every 5 minutes, so the sign-out
comes between 11 hours 55 minutes and 12 hours after the last page opened. The integration tests cover the
12 hours with a fake clock (still signed in just before, signed out just after, restarted by activity).

## TC-13-01 — Staff stay signed in after closing the browser
Type: Playwright
Playwright: staff stay signed in after closing the browser

Preconditions: A fresh sign-up with qa+r{N}-tc1301@<test mailbox> and workspace name qa-r{N}-tc1301, verified and
showing the inbox.

Steps:
1. Quit the browser completely (every window), then open it again.
2. Open the app's /inbox page.

Expected: The inbox opens with the workspace name, without asking to sign in.

## TC-13-02 — Twelve hours without activity signs you out
Type: Manual only

Preconditions: A verified account, e.g. qa+r{N}-tc1302@<test mailbox>. Note the time when you do step 1.

Steps:
1. Sign in and see the inbox. Then leave the browser alone: don't open or reload any page of the app.
2. Just over 12 hours later, reload the inbox.

Expected: Step 2 opens the sign-in page. Signing in again opens the inbox.

## TC-13-03 — Using the app keeps you signed in past 12 hours
Type: Manual only

Preconditions: A verified account, e.g. qa+r{N}-tc1303@<test mailbox>.

Steps:
1. Sign in and see the inbox.
2. About 8 hours later, reload the inbox.
3. About 8 hours after step 2 (16 hours after signing in), reload the inbox again.

Expected: Both reloads show the inbox without asking to sign in.
