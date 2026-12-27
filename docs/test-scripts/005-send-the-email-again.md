# #5 Send the email again
Release: R1 · Requirements: D82

"Send the email again" on the holding page sends a fresh link a minute after each email, at most 3 emails
per address in 24 hours (counting the first). Only the newest link works. Sign-ups with
the same address share its 3 emails, and each has its own newest link (#216).

## TC-5-01 — The owner can send the email again after a minute, and only the newest link works
Type: Playwright
Playwright: the owner can send the email again after a minute, and only the newest link works

Preconditions: Signed out. A fresh address you can read, e.g. qa+r{N}-tc501@<test mailbox>.
Workspace name qa-r{N}-tc501.

Steps:
1. Sign up with the address. "Check your email" shows.
2. Look at "Send the email again" straight away.
3. Wait until the button is enabled, then click it.
4. Open the link in the first email.
5. Open the link in the second email.

Expected: Step 2: the button is disabled and "You can send it again in … seconds." counts down.
After about a minute the button is enabled. Step 3 shows "We sent a new link. Links in earlier emails no longer
work." and a second email arrives. Step 4 opens sign-in with "That link has expired or is no longer valid.".
Step 5 opens "Set up your helpdesk" (onboarding, #77), which ends in the inbox with the workspace name.

## TC-5-02 — After 3 emails in a day the page says to look in spam
Type: Manual only

Preconditions: Signed out. A fresh address you can read, e.g. qa+r{N}-tc502@<test mailbox>.
Workspace name qa-r{N}-tc502. About 3 minutes.

Steps:
1. Sign up with the address.
2. Wait for "Send the email again" to be enabled and click it.
3. Do step 2 once more.
4. Reload the page.

Expected: Three emails arrive in all. Step 3 shows "We sent a new link. Links in earlier emails no longer work.".
After step 4 the button is gone and the page says "We've sent 3 emails to this address in the last 24 hours, which
is the most we send. Look for the newest one in your spam or junk folder." The link in the third email opens "Set up your helpdesk" (onboarding, #77).
