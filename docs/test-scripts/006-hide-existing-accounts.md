# #6 Don't reveal existing accounts at sign-up
Release: R1 · Requirements: Baseline §1a (never reveal who has an account), ADR-0001

Signing up with an email that already has an account looks exactly like any sign-up. No account is created, and the
address gets "You already have an account" instead of a verification email. Since #44 the form is kept and its
workspace address held, as for any sign-up, so "Change email address" works the same (see 044).

## TC-6-01 — Signing up again with a known email looks like any sign-up, and that address is told it has an account
Type: Playwright
Playwright: signing up again with a known email looks like any sign-up, and that address is told it has an account

Preconditions: An account you verified more than a minute ago, e.g. from TC-0-01, with its address
qa+r{N}-tc001@<test mailbox> and password. Signed out, in a private window.

Steps:
1. Sign up again with that address, a different password, and workspace name qa-r{N}-tc601.
2. Open the email that arrives.
3. Wait until "Send the email again" is enabled (up to a minute) and click it.
4. Click the "Sign in" link in either email and sign in with the account's original password.

Expected: Step 1 shows the same "Check your email" page as a new sign-up: the address in full,
"The link works for 24 hours.", "Send the email again" and "Sign out". Nothing says the address is taken.
Step 2: the email is "You already have an account", with a sign-in link and a reset link, and no verification link.
Step 3 shows "We sent a new link. Links in earlier emails no longer work." and the same email arrives again.
Step 4: the sign-in link fills in the address, and the original password opens the original workspace's inbox, not qa-r{N}-tc601.

## TC-6-02 — The "You already have an account" email reads well in a real inbox
Type: Manual only

Preconditions: The "You already have an account" email from TC-6-01, read in a real mail app (ideally on a phone).

Steps:
1. Open the email.
2. Tap "Sign in".
3. Go back to the email and tap "Reset it".

Expected: The email is in the inbox rather than spam, from the app's sender address. It says someone tried to sign
up with this address and that you can ignore it if it wasn't you. "Sign in" opens sign-in with the address filled in.
"Reset it" opens the Forgot password page.
