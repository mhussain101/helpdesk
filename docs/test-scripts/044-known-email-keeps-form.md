# #44 Sign-up with a known email keeps its form
Release: R1b · Requirements: Baseline §1b (changing away from an existing account's address), ADR-0001 (20 Dec amendment)

A sign-up with an email that already has an unfinished sign-up (#215) keeps its form and holds its subdomain, as any
sign-up does. "Change email address" then works for that browser exactly as for anyone: a change to a new address
makes the sign-up with the workspace and password first typed, so nothing on screen tells who has an account.

## TC-44-01 — Signing up with a known email holds the subdomain, and changing to a new address opens that workspace
Type: Playwright
Playwright: signing up with a known email holds the subdomain, and changing to a new address opens that workspace

Preconditions: A sign-up with a fresh address K, made in your normal window, whose emailed link you haven't opened. A
fresh address M you can read, e.g. qa+r{N}-tc4401@<test mailbox>. More than a minute since K was last emailed. A private window.

Steps:
1. In the private window, sign up with K, a different password you note, workspace name qa-r{N}-tc4401 and subdomain qa-r{N}-tc4401.
2. In a second private window, open the sign-up page and type qa-r{N}-tc4401 as the subdomain.
3. In the first window, click "Change email address", enter M and click "Save and send email".
4. Open the link in M's email in the first window.
5. In a third private window, sign in with M and the password from step 1.
6. In your normal window, open the link in K's "Confirm your email address" email.

Expected: Step 1 shows "Check your email" with K, as for any sign-up; K receives "You already have an account".
Step 2 says "That subdomain is taken". Step 3 opens "Change email address" with K filled in, then returns to "Check your
email" showing M, and M receives "Confirm your email address". Step 4 opens "Set up your helpdesk" (onboarding, #77), which ends in the inbox
of qa-r{N}-tc4401. Step 5 opens the same inbox. Step 6 opens "Set up your helpdesk" at the workspace K first signed up for.

## TC-44-02 — From a known email, a change to another account's address looks the same and counts towards the 3
Type: Manual only

Preconditions: Two sign-ups with fresh addresses K and E you can read, whose emailed links you haven't opened. Fresh
addresses P and Q. More than a minute since K and E were last emailed. Signed out, in a private window.

Steps:
1. Sign up with K, workspace name qa-r{N}-tc4402.
2. Change the address to E.
3. Change the address to P.
4. Change the address to Q.
5. Look at the holding page.

Expected: Each step shows "Check your email" with the new address, exactly as for any change. E receives "You already
have an account" and no link that opens a workspace. P and Q each receive "Confirm your email address". After step 4
the "Change email address" button is gone and the page says "You've changed the address 3 times. To use another
address, sign up again.". Q's link opens "Set up your helpdesk" (onboarding, #77) for qa-r{N}-tc4402;
P's link no longer works.
