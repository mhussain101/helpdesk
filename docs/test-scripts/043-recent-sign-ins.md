# #43 Your recent sign-ins
Release: R1b · Requirements: D8, D9, baseline §1b (sign-in audit rows)

Every sign-in, failed sign-in and sign-out is recorded with its time, IP address and browser: "Signed in" (password,
the verification link, or the sign-in after a password reset), "Wrong password", "Sign-in refused: account locked",
"Signed out", "Signed out after 12 hours idle" and "Signed out: password reset". A wrong password for an email with no
login at that workspace writes nothing. "Your recent sign-ins", in the avatar menu (#80), shows the signed-in person's own last 10,
newest first, with times in the workspace timezone: those at this workspace only, whatever their email does at another (#215). The integration tests cover every event through the real paths,
the 12 hours idle with a fake clock, the reset, the limit of 10 that no one sees another person's events, and one email's logins at two workspaces.

## TC-43-01 — The avatar menu links to your recent sign-ins, which lists sign-ins, a wrong password and a sign-out, newest first
Type: Playwright
Playwright: the avatar menu links to your recent sign-ins, which lists sign-ins, a wrong password and a sign-out, newest first

Preconditions: A fresh sign-up with qa+r{N}-tc4301@<test mailbox> and workspace name qa-r{N}-tc4301, in Chrome on
a Mac. Note the workspace timezone you pick.

Steps:
1. Open the verification link in the same browser, and go through "Set up your helpdesk" to the inbox.
2. Open the avatar menu and click "Sign out".
3. Enter the address and a wrong password, and click "Sign in".
4. Enter the right password and click "Sign in".
5. Open the avatar menu and click "Your recent sign-ins".

Expected: The page "Your recent sign-ins" says the times are in the workspace timezone and lists, newest first:
"Signed in", "Wrong password", "Signed out", "Signed in". Each row shows today's date and the time you did that step
in the workspace timezone, your IP address and "Chrome on macOS". "Back to inbox" returns to the inbox.

## TC-43-02 — A password reset signs out your other browser, and both show on the page
Type: Manual only

Preconditions: A verified account whose email you can read, e.g. qa+r{N}-tc4302@<test mailbox>, signed in on your
computer. A phone, signed out.

Steps:
1. On the phone, sign in to the same account and see the inbox.
2. On the computer, sign out, click "Forgot your password?", and reset the password with the emailed link.
3. On the computer, open the avatar menu and click "Your recent sign-ins".

Expected: Newest first: "Signed in" (the computer, after the reset), "Signed out: password reset" with the phone's
browser (e.g. "Safari on iOS") and IP address, then "Signed out" (the computer, step 2), then "Signed in" (the
phone, step 1).

## TC-43-03 — A locked account shows the refusal
Type: Manual only

Preconditions: A verified account, e.g. qa+r{N}-tc4303@<test mailbox>. A private window, signed out.

Steps:
1. In the private window, enter a wrong password 5 times, then the right password once.
2. Wait 15 minutes, then sign in with the right password.
3. Click "Your recent sign-ins".

Expected: Newest first: "Signed in", "Sign-in refused: account locked", then 5 rows "Wrong password", each with the
private window's browser and IP address.

## TC-43-04 — Twelve hours idle shows as a sign-out, timed when it happened
Type: Manual only

Preconditions: A verified account, e.g. qa+r{N}-tc4304@<test mailbox>. Note the time when you do step 1.

Steps:
1. Sign in and see the inbox. Then leave the app alone: don't open or reload any page of it.
2. Just over 12 hours later, sign in again (from any browser) and click "Your recent sign-ins".

Expected: Newest first: "Signed in" (step 2), "Signed out after 12 hours idle" timed about 12 hours after step 1
(not at step 2), then "Signed in" (step 1). Signing out and in again doesn't add a second idle row.

## TC-43-05 — No one sees another person's sign-ins
Type: Manual only

Preconditions: Two verified accounts in different workspaces, e.g. qa+r{N}-tc4305a@… and qa+r{N}-tc4305b@….

Steps:
1. Sign in as the first account, enter a wrong password for the second account in a private window, then open
   "Your recent sign-ins" as the first account.

Expected: The first account's page lists only its own sign-ins; the second account's wrong password isn't there.
