# #215 Staff logins in their workspace's database
Release: R2 · Requirements: baseline §1m, §1a, ADR-0010, D8, D9, D65, D71

Opening the verification link moves the new owner's login, with its password, into their workspace's own database, in the
data region they chose, and out of that region's shared database (#219). Someone with a verified login can sign up again with
the same email: that makes a second login, at the new workspace, with its own password, lockout, reset and "Your recent sign-ins". At a
subdomain only that workspace's staff can sign in. If the workspace's database can't be made when the link is opened, the
sign-in page says "We couldn't set up your helpdesk just now. Open the link in your email again in a few minutes.", the
sign-up stays as it was and the same link finishes it later.

Logins made before this ticket aren't carried over until #220: those workspaces can't be signed in to until then.

The integration tests cover the rest: what is left in the region's database (only the email), a lock and a reset at one
workspace leaving the other alone, the same answer and the same password work for another workspace's staff and an
unknown email, counted per IP address, a database that can't be made and then can, sessions idle for 12 hours closed in
every workspace, "Forgot your subdomain?" for an email with several helpdesks, and `/api/auth` at a subdomain and on the
root site.

## TC-215-01 — One email signs up at two workspaces, and each has its own password and its own sign-ins
Type: Playwright
Playwright: one email signs up at two workspaces, and each has its own password and its own sign-ins

Preconditions: Signed out, in a private window. One fresh address you can read, e.g. qa+r{N}-tc21501@<test mailbox>. Two
different passwords, A and B.

Steps:
1. Sign up with the address, password A and subdomain qa-r{N}-tc21501a. Open the emailed link in the same window and go
   through "Set up your helpdesk" to the inbox.
2. In the same window, open sign-up again (on a preview, add /sign-up to its address). Sign up with the same address,
   password B and subdomain qa-r{N}-tc21501b. Open the newest emailed link in the same window and go through "Set up your
   helpdesk".
3. Sign out. Open sign-in at qa-r{N}-tc21501a, signing out there too if its inbox opens.
4. Sign in at qa-r{N}-tc21501a with the address and password B, then with password A.
5. Open "Your recent sign-ins" from the avatar menu.
6. Sign out. Sign in at qa-r{N}-tc21501b with password A, then with password B, and open "Your recent sign-ins".

Expected: Step 2 shows "Check your email" and sends a second "Confirm your email address", never "You already have an
account"; its link opens the second workspace. In steps 4 and 6 the other workspace's password says "Email or password is
wrong", and the workspace's own opens its inbox. Steps 5 and 6 each list only what happened at that workspace.

## TC-215-02 — A lock and a password reset at one workspace leave the other alone
Type: Manual only

Preconditions: The two workspaces from TC-215-01, with passwords A and B. A private window, signed out.

Steps:
1. At qa-r{N}-tc21501a, sign in with a wrong password 5 times.
2. At qa-r{N}-tc21501b, sign in with password B.
3. Open the "Your account was locked" email, click its link, ask for a reset and set a new password with the link in the
   "Reset your password" email.
4. Open qa-r{N}-tc21501b's inbox again (on a preview, "Use another subdomain" on the sign-in page, then sign in with
   password B).

Expected: Step 1 locks the login, with one email. Step 2 opens the inbox. Step 3 opens qa-r{N}-tc21501a's inbox: the
reset ended its lock. Step 4 opens qa-r{N}-tc21501b's inbox: its password is still B.

## TC-215-03 — The login is in the workspace's own database and gone from the region's shared one
Type: Manual only

Preconditions: Owner only, with access to the Neon projects. The PR's Vercel preview, and qa-r{N}-tc21501a from TC-215-01
made on it. (How to look in Neon: see 075.)

Steps:
1. In Neon's `helpdesk-main` project, on the preview's branch, on `neondb`, run
   `select id, data_region, database_name from workspace where subdomain = 'qa-r{N}-tc21501a';`
2. In the project of that region (Frankfurt for `eu`, London for `uk`), on the preview's branch, on `neondb`, run
   `select email from verified_staff_email where workspace_id = '<the id from step 1>';` and
   `select count(*) from "user" where email = '<the address>';`
3. In the same project and branch, choose the database named in step 1 and run `select email, role from "user";`

Expected: Step 1 shows one row. Step 2 shows the address, then 0. Step 3 shows one row: the address, with role
`owner`.
