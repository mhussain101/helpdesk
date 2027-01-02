# #489 Signing up with an address that already has a login
Release: R3 · Requirements: baseline §1k, portal "Signing up with an address that already has a login", "Their limits" and "The emails", DESIGN "Release 3c screens"

Someone who signs up at a business's customer pages (/portal/sign-up) with an address that already has a login sees "Check your email", as
anyone does. The owner of the address is emailed "You already have a login for Acme Support", and nothing of theirs changes.

The integration tests cover the rest, with the clock moved: the password, the open sessions and the customer's record stay as they were; "Send
the email again" sends the same email, or the link if the login has ended since; these emails and the confirm emails are 3 to one address in 24
hours, together, and count in the 200 login emails a day and in the daily counts; a suspended customer with a login is sent nothing; and the
page says the same each time.

## TC-489-01 — Sign up with an address that has a login
Type: Playwright
Playwright: signing up with an address that has a login shows the same page, and the email leads to the sign-in page

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc48901, on a preview. A customer's login there (steps 1
to 4 of TC-479-01) whose email you can read, still signed in. A private window about 390 px wide, or a phone. On a preview, which has one address for every workspace, first click "Sign in"
there and type the subdomain, so that it remembers the workspace.

Steps:
1. In the private window, open the preview's address with /portal/sign-up at the end. Sign up as `Mallory` `Moss` with the customer's
   address and the password `another-horse-2`.
2. Look in the customer's mailbox. Open the link of the newest email's "Sign in" button in the private window.
3. Type the customer's address and `another-horse-2`, and click "Sign in". Then open the address with /portal/sign-in at the end and do it with
   `customers-horse-1`.
4. Reload the page in the browser where the customer was signed in.

Expected: Step 1: "Check your email", with "We sent a link to" and the address in bold, and "The link works for 24 hours.", as for a new address.
Nothing sticks out at the side. Step 2: one new email, "You already have a login for qa-r{N}-tc48901 Support", and no second "Confirm your email
address". Its button opens the customers' sign-in page, with nobody signed in. Step 3: "Check your email" again (#490), with nobody signed in; then the
business's page, signed in, with the round button "TB". Step 4: still signed in, as Tom Baker.

## TC-489-02 — The email in a real Gmail and a real iCloud inbox
Type: Manual only

Preconditions: A preview (previews send through Amazon), with a verified account with workspace name and subdomain qa-r{N}-tc48902. A
customer's login there for a Gmail address and one for an ordinary iCloud address you can read: not a Hide My Email address. Both signed
out, in the browser where you signed in as the owner, so that the preview remembers the workspace. Try the iCloud one before this ticket's PR merges (#274).

Steps:
1. In that browser, open the preview's address with /portal/sign-up at the end, and sign up with the iCloud address.
2. Look in the iCloud inbox, then in Junk, for up to 5 minutes. Open the email and press "Sign in". Then go back to the email and press "Choose
   a new one".
3. Do the same with the Gmail address.

Expected: "You already have a login for qa-r{N}-tc48902 Support", from "qa-r{N}-tc48902 Support", is in both inboxes, once. Note on #274 if it is
in Junk or doesn't arrive. It says "Someone, probably you, tried to sign up with this email address. It already has a login for qa-r{N}-tc48902
Support, so nothing has changed.", has the button "Sign in", then "Forgotten your password? Choose a new one.", of which the last four words are
a link, then "If this wasn't you, you can ignore this email.", and ends "Powered by ChatNow". The button opens the customers' sign-in page and the
link "Forgot password".
