# #215 Staff logins in their workspace's database
Release: R2 · Requirements: baseline §1m, §1a, ADR-0010, D8, D9, D65, D71

Opening the verification link moves the new owner's login, with its password, into their workspace's own database, in the
data region they chose, and out of that region's region database (#219). Someone with a verified login can sign up again with
the same email: that makes a second login, at the new workspace, with its own password, lockout, reset and "Your recent sign-ins". At a
subdomain only that workspace's staff can sign in. If the workspace's database can't be made when the link is opened, the
sign-in page says "We couldn't set up your helpdesk just now. Open the link in your email again in a few minutes.", the
sign-up stays as it was and the same link finishes it later.

The integration tests cover the rest: what is left in the region's database (only the email), a lock and a reset at one
workspace leaving the other alone, the same answer and the same password work for another workspace's staff and an
unknown email, counted per IP address, a database that can't be made and then can, sessions idle for 12 hours closed in
every workspace, "Forgot your subdomain?" for an email with several helpdesks, and `/api/auth` at a subdomain and on the
root site. What someone sees of one email at two helpdesks is in `area-04-signing-in-and-out.md` (TC-447 to TC-454).

## TC-215-03 — The login is in the workspace's own database and gone from the region database
Type: Manual only

Preconditions: Owner only, with access to the Neon projects. The PR's Vercel preview, and a verified account
made on it with subdomain qa-tc21503. (How to look in Neon: see 075.)

Steps:
1. In Neon's `helpdesk-main` project, on the preview's branch, on `neondb`, run
   `select id, data_region, database_name from workspace where subdomain = 'qa-tc21503';`
2. In the project of that region (Frankfurt for `eu`, London for `uk`), on the preview's branch, on `neondb`, run
   `select email from verified_staff_email where workspace_id = '<the id from step 1>';` and
   `select count(*) from unfinished_sign_up where id = '<the id from step 1>';`
3. In the same project and branch, choose the database named in step 1 and run `select email, role from "user";`

Expected: Step 1 shows one row. Step 2 shows the address, then 0. Step 3 shows one row: the address, with role
`owner`.
