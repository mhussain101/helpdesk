# #483 A customer who forgot their password chooses a new one
Release: R3 · Requirements: baseline §1g and §1k, portal "Customer logins" and "Wording", DESIGN "Release 3c screens"

A customer asks for a link on the page behind "Forgot password?" on their sign-in page, and the emailed link lets them choose a new
password, which signs them in. Staff keep /forgot-password and /reset-password.

The lock after wrong passwords, which a new password ends, is in #485's cases.

The integration tests cover the rest, with the clock moved: the same answer before anything is looked up, for a login, no login, an
unfinished sign-up, a suspended customer and the sample customer, with an email only to a login that may be emailed; one email a minute,
with the link already sent still working; the next ask at once when an email couldn't be handed over; the link until 60 minutes and not
after, and not once a newer one was sent; the 200 login emails a day; a reset that fails part way, which leaves the old password working
with its sessions; and staff logins with the same email left as they were, and the other way round.

## TC-483-01 — From a forgotten password to signed in
Type: Playwright
Playwright: a customer who forgot their password chooses a new one and is signed in

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc48301, on a preview. A customer's login there (steps 1
to 4 of TC-479-01), signed in on a laptop. A phone, or another browser with a window about 390 px wide.

Steps:
1. On the phone, open the preview's address with /portal/sign-in at the end. Click "Forgot password?" under Password.
2. Click "Send link" with the field empty. Then type `nobody@example.com` and click "Send link".
3. Reload the page, type the customer's address and click "Send link".
4. Open the link in the email "Choose a new password for qa-r{N}-tc48301 Support" on the phone.
5. Type `short` and click "Set new password". Then do the same with `password1234`.
6. Type `customers-new-horse-2` and click "Set new password".
7. On the laptop, reload the page. Then sign in at /portal/sign-in with the old password, and then with the new one.

Expected: Step 1: the tab reads "Forgot password · qa-r{N}-tc48301"; under the title "Enter your email and we'll send you a link to
choose a new password."; under the card "Back to sign in". Step 2: first "Enter a valid email address". Steps 2 and 3: the same message
at the top of the card, "If a login exists for that email, we've sent a link. The link works for 60 minutes." Step 4: "Choose a new
password". Step 5: "Use at least 10 characters", then "This password has appeared in a data breach. Choose a different password". Step 6:
the business's page, with the round button in place of "Sign in". Step 7: signed out; "Email or password is wrong" with the old password;
signed in with the new one. Nothing sticks out at the side on any page.

## TC-483-02 — A link that no longer works
Type: Playwright
Playwright: a link to choose a new password that no longer works offers a new one

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc48302, on a preview. A customer's login there (steps 1
to 4 of TC-479-01), whose email you can read. Two browsers.

Steps:
1. Ask for a link at /portal/forgot-password with the customer's address. Open the emailed link in both browsers.
2. In the first, type `customers-new-horse-2` and click "Set new password".
3. In the second, type `customers-new-horse-3` and click "Set new password".
4. Open the same link again. Then open the address with /portal/reset-password?token=nothing at the end.
5. Click "Send a new link".

Expected: Step 2: the business's page, signed in. Steps 3 and 4: every time "This link no longer works", with "This link has expired, has
already been used, or a newer one was sent. Links work once, for 60 minutes." and nowhere to type a password. Step 5: "Forgot password".

## TC-483-03 — The email in a real Gmail and a real iCloud inbox
Type: Manual only

Preconditions: A preview (previews send through Amazon), with a verified account with workspace name and subdomain qa-r{N}-tc48303. A
customer's login there for a Gmail address and one for an ordinary iCloud address you can read: not a Hide My Email address. Try the
iCloud one before this ticket's PR merges (#274).

Steps:
1. Open the preview's address with /portal/forgot-password at the end, type the iCloud address and click "Send link".
2. Look in the iCloud inbox, then in Junk, for up to 5 minutes. Open the email and press "Choose a new password".
3. Do the same with the Gmail address.

Expected: "Choose a new password for qa-r{N}-tc48303 Support", from "qa-r{N}-tc48303 Support", is in both inboxes. Note on #274 if it is
in Junk or doesn't arrive. It starts "You asked to choose a new password for your login to qa-r{N}-tc48303 Support.", has one button, says
that the link works for 60 minutes, once, and that your password stays as it is if you didn't ask, and ends "Powered by ChatNow". The
button opens "Choose a new password".
