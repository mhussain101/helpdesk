# #78 Each workspace at its own subdomain
Release: R2 · Requirements: baseline §1g, §1j (subdomains)

Each workspace works at its own address, its subdomain: acme.chatnow.help (locally acme.localhost:3000). Sign-up, the
holding page and the landing page stay on chatnow.help. Verifying in the browser that signed up opens the workspace
there, signed in, through a one-time hand-over link that works for 60 seconds in that browser only. "Sign in" on
chatnow.help asks for the subdomain first. A session belongs to one subdomain, and only that workspace's staff can
sign in there: anyone else gets "Email or password is wrong", which counts as a failed sign-in. Password reset,
account locked and "You already have an account" emails link to the person's own subdomain.

A preview has no subdomains: there "Sign in" remembers the chosen subdomain in the browser, and the workspace opens
on the preview's own address. Production ignores that.

The integration tests cover the rest: the hand-over refused after 60 seconds, in another browser or at another
workspace's subdomain; a refused sign-in counting towards the per-IP limit and the audit rows; and the email links.

## TC-78-01 — Each workspace works at its own subdomain, and sign-in on the main site asks which one
Type: Playwright
Playwright: each workspace works at its own subdomain, and sign-in on the main site asks which one

Preconditions: Run on chatnow.help once the wildcard domain is set up (on a preview, see TC-78-02 instead). Two fresh
addresses, qa+r{N}-tc7801a@<test mailbox> and qa+r{N}-tc7801b@<test mailbox>, with workspace names and subdomains
qa-r{N}-tc7801a and qa-r{N}-tc7801b. Two private windows.

Steps:
1. Sign up with the first address and subdomain, and open its verification link in the same browser.
2. Go through "Set up your helpdesk".
3. In the first private window, sign up with the second address and subdomain. Don't verify it.
4. In the second private window, go to https://qa-r{N}-tc7801b.chatnow.help/sign-in and sign in with the second
   address and its password.
5. In the second private window, open qa-r{N}-tc7801b's sign-in page again and sign in with the first address and
   its right password.
6. In your normal window, go to https://qa-r{N}-tc7801b.chatnow.help/inbox.
7. In the second private window, go to https://chatnow.help/sign-in. Enter qa-r{N}-nobody as Subdomain and click
   "Continue". Then try "admin".
8. Enter qa-r{N}-tc7801a and click "Continue". Sign in with the first address and password.
9. Go to https://qa-r{N}-nobody.chatnow.help/inbox.

Expected: Step 1 opens "Set up your helpdesk" at https://qa-r{N}-tc7801a.chatnow.help, already signed in. Step 2
opens its inbox there. Step 4 shows "Check your email". Step 5 shows "Email or password is wrong". Step 6 opens
qa-r{N}-tc7801b's sign-in page: the session at qa-r{N}-tc7801a doesn't count there. Step 7 shows "There's no helpdesk
at this address" under the field each time, keeping what was typed. Step 8 opens
https://qa-r{N}-tc7801a.chatnow.help/sign-in, then its inbox. Step 9 shows the page "There's no helpdesk at this
address".

## TC-78-02 — On a preview, sign-in remembers the subdomain and the workspace opens on the preview's address
Type: Manual only

Preconditions: The PR's Vercel preview. A verified account (any fresh address you can read) with workspace name and
subdomain qa-tc7802, and a second verified account with qa-tc7802b. A private window.

Steps:
1. In the private window, open the preview and click "Sign in".
2. Enter qa-tc7802 as Subdomain and click "Continue".
3. Sign in with the first account. Then open the avatar menu and click "Sign out".
4. Close the private window, open a new one, and go to the preview's /sign-in. Then click "Use another subdomain".
5. Enter qa-tc7802b, click "Continue", and sign in with the first account's address and password.
6. Sign in with the second account.

Expected: Step 1 asks for the Subdomain, with ".chatnow.help" after the field. Step 2 opens that workspace's sign-in
page (Email and Password) on the preview's own address. Step 3 opens the inbox of qa-tc7802, then its sign-in page.
Step 4 opens the subdomain question again in the new window, and again after "Use another subdomain". Step 5 shows
"Email or password is wrong". Step 6 opens the inbox of qa-tc7802b.

## TC-78-03 — Emails link to the person's own subdomain
Type: Manual only

Preconditions: On chatnow.help, once the wildcard domain is set up. A verified account whose inbox you can read, with
subdomain qa-r{N}-tc7803. A private window.

Steps:
1. In the private window, open qa-r{N}-tc7803's sign-in page, click "Forgot password?", enter the address and click
   "Send link".
2. Open the "Reset your password" email and click its link.
3. In the private window, sign up again with the same address and a new subdomain. After a minute, click "Send the
   email again", and open the "You already have an account" email.
4. On qa-r{N}-tc7803's sign-in page, enter the address and a wrong password 5 times, and open the "Your account was
   locked" email.

Expected: Every link in the three emails starts with https://qa-r{N}-tc7803.chatnow.help: Step 2 opens its new password
page there; Step 3's "Sign in" link opens its sign-in page with the address filled in.
