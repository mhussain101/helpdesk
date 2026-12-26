# #42 Change email address on the holding page
Release: R1b · Requirements: D79, D84, D61, D62

A new owner who mistyped their email can fix it from the holding page, up to 3 times, without their password. The
new address gets a link, every earlier link stops working, and the workspace is kept. Each address has its own
3 emails a day. A change to an address that already has an account looks the same, but that address is only told
"You already have an account". A browser that signed up with a known email gets the same change (#44, see 044).

## TC-42-01 — A new owner who mistyped their email can change it on the holding page and verify from the new address
Type: Playwright
Playwright: a new owner who mistyped their email can change it on the holding page and verify from the new address

Preconditions: Signed out. Two fresh addresses: one you don't read (the "typo"), and one you can read, e.g.
qa+r{N}-tc4201@<test mailbox>. Workspace name qa-r{N}-tc4201.

Steps:
1. Sign up with the typo address. "Check your email" shows it.
2. Click "Change email address".
3. Replace the address with `owner-at-example.com` and click "Save and send email".
4. Click "Back".
5. Click "Change email address" again, enter the address you can read and click "Save and send email".
6. Open the link in the email at the new address.

Expected: Step 2 opens "Change email address" with one field, "Email address", filled with the typo address, no
password field, and a "Back" link. Step 3 shows "Enter a valid email address" under the field, which keeps what you
typed. Step 4 returns to "Check your email" with the typo address. Step 5 returns to "Check your email" showing the
new address in full, and an email "Confirm your email address" arrives there. Step 6 opens "Set up your helpdesk" (onboarding, #77), which ends
in the inbox with the workspace name in the avatar menu.

## TC-42-02 — Signed in before verifying, the owner can change the address too, and the old link stops working
Type: Manual only

Preconditions: Signed out. Two fresh addresses you can read, A and B, e.g. qa+r{N}-tc4202a@ and
qa+r{N}-tc4202b@<test mailbox>. Workspace name qa-r{N}-tc4202.

Steps:
1. Sign up with A. Don't open its email yet.
2. In a private window, sign in with A and the password. "Check your email" shows A.
3. In the private window, click "Change email address", enter B and click "Save and send email".
4. Open the link in A's email.
5. Open the link in B's email in the private window.

Expected: Step 3 shows "Check your email" with B, and B receives "Confirm your email address". Step 4 opens sign-in
with "That link has expired or is no longer valid.". Step 5 opens "Set up your helpdesk" (onboarding, #77), which ends in
the inbox, whose avatar menu shows the workspace name and address chosen at sign-up. Signing in again later works with B and the same password, not with A.

## TC-42-03 — After 3 changes the button goes and the page says to sign up again
Type: Manual only

Preconditions: Signed out. Four fresh addresses, e.g. qa+r{N}-tc4203a@ … qa+r{N}-tc4203d@<test mailbox>.
Workspace name qa-r{N}-tc4203.

Steps:
1. Sign up with the first address.
2. Change the address to the second, then the third, then the fourth.
3. Look at the holding page.
4. Go to /change-email in the address bar.

Expected: Each change shows the new address on "Check your email" and sends it an email. After the third change the
"Change email address" button is gone and the page says "You've changed the address 3 times. To use another
address, sign up again.". Step 4 goes straight back to "Check your email".

## TC-42-04 — Changing to an address that already has an unfinished sign-up looks the same and changes no one
Type: Manual only

Preconditions: A sign-up in your normal window with a fresh address you can read, E, whose emailed link you haven't
opened (an email with only verified logins counts as new since #215). A fresh address F.
Workspace name qa-r{N}-tc4204. More than a minute since E was last emailed.

Steps:
1. In a private window, sign up with F.
2. Change the address to E.
3. Open E's inbox.
4. In your normal window, open the link in E's "Confirm your email address" email.

Expected: Step 2 shows "Check your email" with E, exactly as for any change. E receives "You already have an
account" and no link that opens a workspace. Step 4 opens "Set up your helpdesk" at the workspace E signed up for.

## TC-42-05 — A signed-out visitor isn't offered the change
Type: Manual only

Preconditions: A sign-up waiting on verification, made in another browser, on address G.

Steps:
1. In a private window, open /check-email?email=G (G written out, @ as %40).
2. Open /change-email in the same window.

Expected: Step 1 shows "Check your email" with G and "Sign in to continue", with no "Send the email again" and no
"Change email address". Step 2 opens the sign-in page.
