# #76 Sign-up says "Subdomain"
Release: R2 · Requirements: TEN-01, baseline §1g (subdomain)

What sign-up called the "workspace address" is now the "subdomain", in the field's label and its messages. The rules,
limits, live check and pills are as before. Wording about the *email* address is unchanged.

## TC-76-01 — Sign-up asks for a subdomain, and says when it is reserved or taken
Type: Playwright
Playwright: the owner chooses their subdomain and sees it in the inbox

Preconditions: The subdomain of a workspace that already exists. Signed out. (The Playwright test is TC-7-01's.)

Steps:
1. Open sign-up and read the page.
2. Type "support" as the subdomain.
3. Type the existing workspace's subdomain.

Expected: Step 1 shows a field labelled "Subdomain", and nothing on the page says "workspace address". Step 2 shows
"That subdomain is reserved". Step 3 shows "That subdomain is taken" and the red "Taken" pill.

## TC-76-02 — A subdomain held by a sign-up with a known email is taken too, and the email wording is unchanged
Type: Playwright
Playwright: signing up with a known email holds the subdomain, and changing to a new address opens that workspace

Preconditions: A verified account on address K, last emailed more than a minute ago. Signed out, in a private window.
(The Playwright test is TC-44-01's.)

Steps:
1. Sign up with K, any password, workspace name qa-r{N}-tc7602 and subdomain qa-r{N}-tc7602.
2. On "Check your email", click "Change email address".
3. In a second private window, open sign-up and type qa-r{N}-tc7602 as the subdomain.

Expected: Step 1 shows "Check your email". Step 2 opens "Change email address", with the field still labelled "Email
address". Step 3 shows "That subdomain is taken" and the red "Taken" pill.
