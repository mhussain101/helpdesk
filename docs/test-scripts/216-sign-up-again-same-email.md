# #216 Sign up again with the same email
Release: R2 · Requirements: baseline §1m (One email, several workspaces; Signing up, signing in and the emailed links), §1a, §1b, ADR-0010, D65, D73, D82, D84, D87

Every sign-up stands alone. An email that already has a workspace, or another sign-up waiting on its link, signs up again
like any new one: the usual "Confirm your email address" email, its own "Check your email" page, subdomain and link, and in
the end its own workspace, login and password. "Change email address" takes any address the same way. The sign-ups of one
address in one data region share its 3 emails a day; the email sent at sign-up doesn't wait for the minute between emails.

Until it is verified a sign-up isn't a login: its email and password, at the subdomain it holds, only open "Check your
email". Wrong passwords there never lock it and send no email, and "Forgot password?" there sends nothing. When the link is
opened, everything about the sign-up leaves its region's database (#219) but its email.

The integration tests cover the rest: a finishing step that fails and is done again, with one login in the end; an address
changed while an email is on its way; the same password work for a wrong email and a wrong password, counted per IP address;
a sign-up whose email can't be sent; and the daily cleanup (047).

## TC-216-01 — One email signs up for two workspaces before verifying either, and each is its own
Type: Playwright
Playwright: one email signs up for two workspaces before verifying either, and each is its own

Preconditions: Signed out. One fresh address you can read, e.g. qa+r{N}-tc21601@<test mailbox>. Two different passwords, A
and B. Two private windows.

Steps:
1. In your normal window, sign up with the address, password A and subdomain qa-r{N}-tc21601a. Don't open the email.
2. In the first private window, sign up with the same address, password B and subdomain qa-r{N}-tc21601b.
3. In the second private window, open sign-up and type qa-r{N}-tc21601b as the subdomain.
4. There, open sign-in at qa-r{N}-tc21601b. Sign in with the address and password A, then with password B.
5. In your normal window, open the link in the older "Confirm your email address" email, and go through "Set up your
   helpdesk".
6. In the first private window, open the link in the newer one, and go through "Set up your helpdesk".
7. Close the second private window and open a new one. Sign in at each of the two subdomains, with the other's password and
   then its own.

Expected: Step 2 shows the usual "Check your email", and a second "Confirm your email address" arrives; no email says that
you already have an account. Step 3 says "That subdomain is taken". In step 4 password A says "Email or password is wrong",
and password B opens "Check your email" with "Send the email again". Step 5 opens the inbox of qa-r{N}-tc21601a, and step 6
that of qa-r{N}-tc21601b. In step 7 the other's password says "Email or password is wrong" and its own opens the inbox.

## TC-216-02 — Before verifying, wrong passwords never lock and "Forgot password?" sends nothing
Type: Manual only

Preconditions: Signed out. A fresh address you can read, e.g. qa+r{N}-tc21602@<test mailbox>, signed up with subdomain
qa-r{N}-tc21602 and its emailed link not opened. A private window.

Steps:
1. In the private window, open sign-in at qa-r{N}-tc21602 and sign in with the address and a wrong password 6 times.
2. Sign in with the right password.
3. Click "Sign out". On the sign-in page click "Forgot password?", enter the address and click "Send link".
4. Look in the address's inbox.

Expected: Step 1 says "Email or password is wrong" each time. Step 2 opens "Check your email". Step 3 says "If an account
exists for that email, we've sent a link". Step 4 shows only "Confirm your email address": no "Your account was locked" and no
"Reset your password".
