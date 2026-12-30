# #11 Lock after 5 wrong passwords
Release: R1 · Requirements: D71 as replaced in baseline §1a (lockout)

Five wrong passwords in a row lock the account for 15 minutes, even against the right password, and email the
person each time it locks. Attempts during a lock change nothing: they aren't counted, the 15 minutes don't restart
and no further email is sent. When the lock ends the count starts again at 0. A successful sign-in restarts the
count; a password reset ends the lock. A lock is for one login, at one workspace: the same email's login at another isn't
locked (#215, see 215). The integration tests cover the 15-minute expiry, the fresh count and the reset.

## TC-11-01 — Five wrong passwords lock the account, even against the right password, until a password reset
Type: Playwright
Playwright: five wrong passwords lock the account, even against the right password, until a password reset

Preconditions: A verified account, e.g. a fresh sign-up with qa+r{N}-tc1101@<test mailbox> and workspace name
qa-r{N}-tc1101. A private window, signed out.

Steps:
1. In the private window, open sign-in, enter the address and a wrong password, and click "Sign in". Do this 4 times.
2. Enter a wrong password a 5th time and click "Sign in".
3. Enter the right password and click "Sign in".
4. Click "Reset your password" in the message, and set a new password with the emailed link.

Expected: Each attempt in step 1 says "Email or password is wrong". Step 2 says "This account is locked for 15
minutes after too many wrong passwords. Reset your password to sign in now.". Step 3 shows the same message and stays
on sign-in. Step 4 opens the Forgot password page, and the new
password opens the inbox although the 15 minutes aren't over.

## TC-11-02 — The lock email reaches a real inbox, and a reset ends the lock
Type: Manual only

Preconditions: A verified account whose address you read on your phone, e.g. qa+r{N}-tc1102@<test mailbox>. Signed out.

Steps:
1. Sign in with a wrong password 5 times in a row.
2. On the phone, open the "Your account was locked" email and tap its link.
3. Ask for a reset link, open the "Reset your password" email and set a new password.
4. Sign out, then sign in with the new password.

Expected: The email in step 2 arrives within a few minutes, in the inbox rather than spam, from the app's sender
address. It says the account was locked for 15 minutes, and its link opens the Forgot password page. Step 3 opens the
inbox. Step 4 opens the inbox: the reset ended the lock.
