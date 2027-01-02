# #479 Customer logins: sign up, open the link, be signed in, sign out
Release: R3 · Requirements: baseline §1k, portal "Customer logins", DESIGN "Release 3c screens"

**A customer's login** at a business's subdomain: they sign up with their name, email and a password, open the emailed link, and are
signed in, with a round button with their initials at the top right of every customer page. It stands apart from staff logins: one
browser can hold both, and signing out of one leaves the other.

Until later tickets: "Sign in" on the business's page is still for agents, so the customer pages are reached by typing their address.
Signing in, and the link opened in another browser: `480-customer-sign-in.md`.

An address that already has a login: `489-already-has-a-login.md`.

The integration tests cover the rest: a suspended customer's address and the sample customer's, which
look the same and are sent nothing, as is a sign-up past the 200 emails a day about
logins (#481), which has no browser test, like the web form's 200; two sign-ups for one address; a link after 24 hours, in another
browser, opened again, or opened twice at once;
a customer who is already known, with and without a name; a customer of two businesses; and that neither sign-in takes the other's
password, nor changes anything of the other's.

## TC-479-01 — Sign up as a customer, be signed in by the link, and sign out
Type: Playwright
Playwright: a customer signs up, is signed in by the emailed link, and signs out

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc47901, on a preview. An address you can read, for the
customer. A phone, or a browser window about 390 px wide. On a preview, which has one address for every workspace, sign in as the owner
first and sign out again, so that it remembers the workspace; then do the customer's steps in that same browser.

Steps:
1. Open the preview's address with /portal/sign-up at the end. Click "Sign up" with every field empty.
2. Type `Tom` and `Baker`, the customer's address and `password1234` as the password, tick the box and click "Sign up".
3. Type `customers-horse-1` as the password instead and click "Sign up".
4. In the customer's mailbox, open the email "Confirm your email address for qa-r{N}-tc47901 Support". Open its link in the same
   browser.
5. Click "Contact us", then the round button at the top right.
6. Click "Sign out".
7. Open the link in the email once more. Then open the preview's address with /portal/confirm?token=nothing at the end, and click
   "Sign up".

Expected: Step 1: the line "Create a login to see your requests to qa-r{N}-tc47901 Support and reply to them." is under the title, and
there is nothing at the top right. Under the fields: "Enter your first name", "Enter your surname", "Enter a valid email address", "Use
at least 10 characters" and "Tick the box to show you're not a robot", with the cursor in First name. Step 2: "This password has appeared
in a data breach. Choose a different password", with the cursor there and everything typed still there. Step 3: "Check your email", with
the customer's address in bold and "The link works for 24 hours." Step 4: the business's page, with a round button "TB" in place of
"Sign in". Step 5: "New request", with the button there too; it opens a menu with "Tom Baker", the address and "Sign out". Step 6: the
business's page, with "Sign in" again. Step 7: the customers' sign-in page, with "Email address verified" and the address filled in,
and nobody signed in; then "This link no longer works" and "Sign up again to get a new link.", whose button opens the sign-up page.
Nothing sticks out at the side on any page.

## TC-479-02 — Signed in as staff and as a customer in one browser
Type: Playwright
Playwright: one browser signed in as staff and as a customer stays signed in as staff when the customer signs out

Preconditions: A verified account at qa+r{N}-tc47902@<test mailbox> with workspace name and subdomain qa-r{N}-tc47902, signed in as its
owner.

Steps:
1. In the same browser, open the preview's address with /portal/sign-up at the end. Sign up as `Priya` `Shah` with the owner's own
   email address and another password.
2. Open the link in the email "Confirm your email address for qa-r{N}-tc47902 Support" in that browser.
3. Open the preview's address with /contact at the end. Click the round button at the top right, then "Sign out".
4. Reload. Then open /contact again.

Expected: Step 2: the inbox, as the business's page always sends its staff there. Step 3: the button says "PS"; after "Sign out" the
inbox opens. Step 4: still the inbox, signed in as the owner; on the form's page "Sign in" is back at the top right.

## TC-479-03 — Both logins on a preview, which runs on the real databases (Neon)
Type: Manual only

Preconditions: This ticket's own preview, whose databases are Neon's and not the tests' own. An address you can read.

Steps:
1. Sign up a helpdesk, confirm it and finish "Set up your helpdesk", so that you are signed in as its owner at the inbox.
2. In the same browser, do steps 1 to 4 of TC-479-02, with any address you can read.
3. Click the round button with your initials in the inbox, then "Sign out".

Expected: As in TC-479-02. Step 3: the staff sign-in page. If anything fails here, stop: customers' and staff logins can't be built
this way, and the owner decides what then (ADR 0015).

## TC-479-04 — The confirm email in a real Gmail and a real iCloud inbox
Type: Manual only

Preconditions: A preview (previews send through Amazon), with a verified account with workspace name and subdomain qa-r{N}-tc47904. A
Gmail address and an ordinary iCloud address you can read: not a Hide My Email address. Try the iCloud one before this ticket's PR
merges (#274).

Steps:
1. Open the preview's address with /portal/sign-up at the end and sign up with the iCloud address.
2. Look in the iCloud inbox, then in Junk, for up to 5 minutes. Open the email and press "Confirm my email address".
3. Do the same with the Gmail address.

Expected: "Confirm your email address for qa-r{N}-tc47904 Support", from "qa-r{N}-tc47904 Support", is in both inboxes. Note on #274 if it
is in Junk or doesn't arrive. It starts "You asked for a login to see your requests to qa-r{N}-tc47904 Support and reply to them.", has
one button, says that the link works for 24 hours and that you can ignore it if you didn't ask, and ends "Powered by ChatNow". The
button signs you in as the customer.
