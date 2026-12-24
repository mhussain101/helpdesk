# #0 Release 0: sign up, sign in, sign out
Release: R0 · Requirements: —

The walking skeleton: an owner signs up, lands in an empty inbox showing their workspace's name, and can sign
out and back in. Email verification (#4) now sits between sign-up and the inbox.

## TC-0-01 — A new owner can sign up, verify, sign out and sign back in
Type: Playwright
Playwright: a new owner can sign up, verify, sign out and sign back in

Preconditions: Signed out. A fresh address you can read, e.g. qa+r{N}-tc001@<test mailbox>.
Workspace name qa-r{N}-tc001.

Steps:
1. Open the app and click "Create your helpdesk".
2. Enter the address as Work email, a password, and the workspace name. Click "Create workspace".
3. Check the "Check your email" page.
4. In the same tab, go to /inbox.
5. Open the "Confirm your email address" email and click its link in the same browser.
6. Go through "Set up your helpdesk" (any first name and surname, Skip, any team size) and click "Go to your inbox".
7. Open the avatar menu and click "Sign out".
8. Sign in with the same email and password.

Expected: Step 3 shows "Check your email", the address in full and "The link works for 24 hours.".
Step 4 stays on "Check your email". Step 5 opens "Set up your helpdesk" (onboarding, #77), not the inbox, at the
workspace's own address (#78: qa-r{N}-tc001.chatnow.help; on a preview, the preview's address). Step 6 opens
the inbox, showing "Reply to a sample ticket" (#90: click "Close") over a list with the sample ticket and, in the avatar menu, the workspace name. Step 7 opens the sign-in page. Step 8 opens the inbox
with the workspace name in the avatar menu again, without onboarding.

## TC-0-02 — The inbox sends signed-out visitors to sign in
Type: Playwright
Playwright: the inbox sends signed-out visitors to sign in

Preconditions: A private window, signed out.

Steps:
1. Go to /inbox.

Expected: The sign-in page opens instead of the inbox.

## TC-0-03 — Sign up and sign in work on a phone
Type: Manual only

Preconditions: An iPhone with Safari (or an Android phone with Chrome), signed out.
A fresh address you can read on the phone, e.g. qa+r{N}-tc003@<test mailbox>. Workspace name qa-r{N}-tc003.

Steps:
1. On the phone, open the app and click "Create your helpdesk".
2. Fill in the form and click "Create workspace".
3. Open the email on the phone and tap its link, then go through "Set up your helpdesk".
4. Tap "More", then "Sign out", then sign in again.

Expected: Every page fits the screen without sideways scrolling, and every field and button can be tapped.
The Work email field brings up the email keyboard. Steps 3 and 4 end in the inbox, with the workspace name under "More".
