# #343 Refused forms, reset links and workspace names
Release: R3b · Requirements: D61, D62, IAM-01

A refused sign-up, Forgot password or new password puts the cursor in the first bad field, and a message goes once its field is
changed. An email address may be typed with a space around it. A password has 10 to 128 characters and a workspace name 3 to 60. Asking for a
new password reset cancels the earlier links, and one login is emailed at most once a minute; the page never says so.

## TC-343-01 — A refused sign-up puts the cursor in the first bad field, and each message goes once its field is changed
Type: Playwright
Playwright: a refused sign-up puts the cursor in the first bad field, and each message goes once its field is changed

Preconditions: Signed out. A fresh address qa+r{N}-tc34301@<test mailbox>.

Steps:
1. Open the sign-up page and click "Create workspace" with nothing filled in.
2. Fill in the address with a space after it, the password "short", the workspace name "Ab" and the subdomain
   qa-r{N}-tc34301, and pick a data region if none is picked.
3. Click "Create workspace".
4. Paste a password of 129 characters, change the workspace name to "Abc" and click "Create workspace".
5. Type a password of 10 or more characters and click "Create workspace".

Expected: Step 1 shows "Enter a valid email address", "Use at least 10 characters", "Enter your workspace name" and "Use at
least 3 characters" under their fields, and the cursor is in Work email. In step 2 each message goes as its field is filled in.
Step 3 shows "Use at least 10 characters" under Password and "Use at least 3 characters" under Workspace name, and the cursor is
in Password. Step 4 shows "Use 128 characters or fewer" under Password only. Step 5 opens "Check your email" with the address.

## TC-343-02 — A password reset is emailed once a minute, only the newest link works, and a refused form puts the cursor in its field
Type: Playwright
Playwright: a password reset is emailed once a minute, only the newest link works, and a refused form puts the cursor in its field

Preconditions: A verified account, signed out, e.g. qa+r{N}-tc34302@<test mailbox> with subdomain qa-r{N}-tc34302.

Steps:
1. Open sign-in, click "Forgot password?", enter "not-an-email" and click "Send link".
2. Change it to the account's address and click "Send link".
3. Straight away, open "Forgot password?" again and send a link to the same address.
4. Wait a minute, and do step 3 again.
5. Open the link in the first "Reset your password" email.
6. Open the link in the second one. Paste a password of 129 characters and click "Set new password".
7. Type a new password of 10 or more characters and click "Set new password".

Expected: Step 1 shows "Enter a valid email address", with the cursor in the field; the message goes as you change the
address. Steps 2, 3 and 4 all show "If an account exists for that email, we've sent a link.", but step 3 sends no email. Step 5
shows "This link has expired, has already been used, or a newer one was sent. Links work once, for 60 minutes." Step 6 shows
"Use 128 characters or fewer", with the cursor in the field. Step 7 opens the inbox.
