# #4 Verify your email before the inbox
Release: R1 · Requirements: D72, D74, D77, D84

A new owner sees "Check your email" until they click the link in the verification email. The link works for
24 hours (the integration tests cover the expiry). Also covers the signed-out holding page from PR #22.

## TC-4-01 — The link opened in another browser verifies but still needs the password
Type: Playwright
Playwright: the link opened in another browser verifies but still needs the password

Preconditions: Signed out. A fresh address you can read, e.g. qa+r{N}-tc401@<test mailbox>.
Workspace name qa-r{N}-tc401.

Steps:
1. Sign up with the address in your normal window. "Check your email" shows.
2. Copy the link from the "Confirm your email address" email and open it in a private window.
3. In the private window, go to /inbox, then go back.
4. Enter the password and click "Sign in".

Expected: Step 2 opens the workspace's sign-in page (#78) with "Email address verified" and the address already
filled in.
Step 3 goes to the sign-in page, not the inbox. Step 4 opens "Set up your helpdesk" (onboarding, #77).

## TC-4-02 — Signing in before verifying shows the holding page
Type: Playwright
Playwright: signing in before verifying shows the holding page

Preconditions: Signed out. A fresh address you can read, e.g. qa+r{N}-tc402@<test mailbox>.
Workspace name qa-r{N}-tc402.

Steps:
1. Sign up with the address in your normal window. Don't click the emailed link yet.
2. In a private window, sign in with the same email and password.
3. In the private window, go to /inbox.
4. Click the emailed link in your normal window.
5. In the private window, go to /inbox again, and sign in with the same email and password.

Expected: Step 2 shows "Check your email", not the inbox. Step 3 stays on "Check your email", showing the address.
Step 5 shows the sign-in page: the sign-up it waited on is finished (#216). Signing in opens "Set up your helpdesk"
(onboarding, #77).

## TC-4-03 — The holding page asks a signed-out visitor to sign in to continue
Type: Playwright
Playwright: the holding page asks a signed-out visitor to sign in to continue

Preconditions: A private window, signed out.

Steps:
1. Go to /check-email?email=someone@example.com.
2. Click "Sign in to continue".
3. Go to /check-email with nothing after it.

Expected: Step 1 shows "Check your email" with someone@example.com and no "Sign out" button.
Step 2 opens sign-in, which asks for the Subdomain first (#78). Step 3 opens the sign-in page.

## TC-4-04 — The verification email reaches a real inbox and its link works on a phone
Type: Manual only

Preconditions: Signed out on a computer. A fresh address you read on your phone, e.g. qa+r{N}-tc404@<test mailbox>.
Workspace name qa-r{N}-tc404.

Steps:
1. Sign up with the address on the computer.
2. On the phone, find the "Confirm your email address" email and look at it.
3. Tap the link on the phone.
4. Sign in on the phone with the same email and password.

Expected: The email arrives within a few minutes, in the inbox rather than spam, from the app's sender address.
It reads well, and the link is clickable. Step 3 shows "Email address verified" with the address filled in.
Step 4 opens "Set up your helpdesk" (onboarding, #77).
