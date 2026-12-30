# #42 Change email address on the holding page
Release: R1b · Requirements: D79, D84, D61, D62

A new owner who mistyped their email can fix it from the holding page, up to 3 times, without their password. The
new address gets a link, every earlier link stops working, and the workspace is kept. Each address has its own
3 emails a day. A change to an address that already has a workspace, or another sign-up, is a change like any other (#216).
Area 2 checks the rest (TC-208 to TC-219, TC-228).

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

## TC-42-04 — Changing to an address that already has a workspace is a change like any other
Type: Manual only

Preconditions: A verified account on an address you can read, E, whose workspace's inbox is open in your normal window. A
fresh address F. Workspace name qa-r{N}-tc4204, subdomain qa-r{N}-tc4204. More than a minute since E was last emailed.

Steps:
1. In a private window, sign up with F.
2. Change the address to E.
3. Open E's inbox, and open the link in the new email in the private window.
4. In your normal window, reload the inbox.

Expected: Step 2 shows "Check your email" with E, exactly as for any change, and E receives "Confirm your email address".
Step 3 opens "Set up your helpdesk" at qa-r{N}-tc4204. Step 4 still shows E's first workspace, unchanged.
