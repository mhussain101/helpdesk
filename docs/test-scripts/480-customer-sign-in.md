# #480 A customer signs in on a sign-in page of their own and stays signed in for 30 days
Release: R3 · Requirements: baseline §1g and §1k, portal "Customer logins" and "Wording", DESIGN "Release 3c screens"

A business's customers sign in at /portal/sign-in on its subdomain with their email and password. Staff keep /sign-in. The link of a
sign-up, opened in a browser that isn't waiting for it, or opened again, leads there with "Email address verified" and signs nobody in.

Until later tickets: "Sign in" on the business's page is still for agents, so the customers' page is reached by typing its address or
from the sign-up page. The lock after 5 wrong passwords is in #485's cases. "Forgot password?" is in #483's cases.

The integration tests cover the rest, with the clock moved: a session with a visit 29 days ago still works and one with none for 30
days doesn't; the browser's cookie gets 30 days again on each page view; an address with no login does the same password work as a
wrong password; the link after 24 hours, and after another sign-up for the address made the login.

## TC-480-01 — Sign in as a customer
Type: Playwright
Playwright: a customer signs in on a sign-in page of their own

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc48001, on a preview. A customer's login there (steps 1
to 4 of TC-479-01), signed out. A phone, or a browser window about 390 px wide.

Steps:
1. Open the preview's address with /portal/sign-up at the end. Click "Sign in" under the card.
2. Click "Sign in" with both fields empty. Then type the customer's address and `wrong-password-1`, and click "Sign in".
3. Type `nobody@example.com` and `customers-horse-1`, and click "Sign in".
4. Type the customer's address in capitals, with a space each side, and `customers-horse-1`. Click "Sign in".
5. Open the address with /portal/sign-in at the end, then with /portal/sign-up.

Expected: Step 1: the tab reads "Sign in · qa-r{N}-tc48001"; under the title "See your requests to qa-r{N}-tc48001 Support and reply
to them."; under Password "Forgot password?"; under the card "New here? Sign up"; above "Powered by ChatNow" a small grey "Agent? Sign in here". Step 2: first "Enter your email and password" under Email. Steps 2 and 3: "Email or
password is wrong" under Password, with the password emptied and the email kept. Step 4: the business's page, with the round button in
place of "Sign in". Step 5: the business's page both times. Nothing sticks out at the side on any page.

## TC-480-02 — The link of a sign-up opened in another browser
Type: Playwright
Playwright: the link of a sign-up opened in another browser makes the login and signs nobody in

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc48002, on a preview. An address you can read, for the
customer, and two browsers (or a private window as the second).

Steps:
1. In the first browser, sign up at /portal/sign-up as `Tom` `Baker` with the customer's address and `customers-horse-1`.
2. Open the link in the email "Confirm your email address for qa-r{N}-tc48002 Support" in the second browser.
3. Type `customers-horse-1` and click "Sign in".
4. Open the same link in the first browser.

Expected: Step 1: "Check your email", with "Back to sign in" under the card. Step 2: "Sign in", with "Email address verified" at the
top of the card and the address filled in; nobody signed in. Step 3: the business's page, signed in. Step 4: the same sign-in page as
in step 2, nobody signed in.

## TC-480-03 — Staff and customer in one browser, each through its own sign-in page
Type: Playwright
Playwright: signing out as staff or as a customer leaves the other signed in

Preconditions: A verified account at qa+r{N}-tc48003@<test mailbox> with workspace name and subdomain qa-r{N}-tc48003.

Steps:
1. Sign out as the owner. In the same browser, sign up at /portal/sign-up as `Priya` `Shah` with the owner's email address and another
   password, and open the emailed link.
2. Sign in at /sign-in as the owner. Then sign out from the inbox's account menu.
3. Open /contact.
4. Sign out as the customer from the round button. Sign in at /sign-in as the owner, then at /portal/sign-in with the customer's
   password.
5. Open /contact, sign out as the customer, and reload.

Expected: Step 2: the inbox, then the staff sign-in page. Step 3: still signed in as the customer, with "PS" at the top right. Step 4:
both times the inbox. Step 5: still the inbox, signed in as the owner.
