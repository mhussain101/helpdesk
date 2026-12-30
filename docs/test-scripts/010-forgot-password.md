# #10 Forgot password
Release: R1 · Requirements: IAM-01

"Forgot password?" on sign-in emails a link that works once, for 60 minutes (the integration tests cover the
expiry), until a newer one is sent, at most once a minute (#343). It always answers the same way, whether or not the email has an account. A reset signs out the person's
other browsers and signs them in.

## TC-10-01 — A forgotten password can be reset by email, which signs out other browsers and opens the inbox
Type: Playwright
Playwright: a forgotten password can be reset by email, which signs out other browsers and opens the inbox

Preconditions: A verified account signed in in your normal window, e.g. a fresh sign-up with
qa+r{N}-tc1001@<test mailbox> and workspace name qa-r{N}-tc1001. A private window, signed out.

Steps:
1. In the private window, open sign-in and click "Forgot password?".
2. Enter the address and click "Send link".
3. Open the "Reset your password" email and open its link in the private window.
4. Enter "short" as the new password and click "Set new password".
5. Enter a new password of 10 or more characters and click "Set new password".
6. In your normal window, go to /inbox.
7. Open the emailed link again in the private window.

Expected: Step 1 shows "Forgot password". Step 2 shows "If an account exists for that email, we've sent a link.".
Step 4 says "Use at least 10 characters". Step 5 opens the inbox with the workspace name.
Step 6 opens the sign-in page: the earlier sign-in has ended. Step 7 says "This link has expired, has already been used,
or a newer one was sent." with a "Send a new link" link to the Forgot password page.

## TC-10-02 — The reset email reaches a real inbox, and an address with no account gets the same answer
Type: Manual only

Preconditions: A verified account whose address you read on your phone, e.g. qa+r{N}-tc1002@<test mailbox>.
A second address you can read that has no account, e.g. qa+r{N}-tc1002-none@<test mailbox>. Signed out.

Steps:
1. Ask for a reset link for the account's address.
2. On the phone, open the "Reset your password" email and tap its link. Set a new password.
3. Ask for a reset link for the address with no account.
4. Wait five minutes and check that address's inbox and spam folder.

Expected: The email in step 2 arrives within a few minutes, in the inbox rather than spam, from the app's sender
address, and its link opens a page with a "Set new password" button on the phone. Setting the password opens the inbox.
Step 3 shows exactly the same message as step 1. Step 4: no email arrives for the address with no account.
