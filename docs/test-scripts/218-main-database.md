# #218 The workspace list is stored in the main database
Release: R2 · Requirements: TEN-01, baseline §1m (Where logins are stored; The per-IP limits), §1g (subdomains), ADR-0009, ADR-0010

The main database, in London, holds the workspace list: each workspace's ID, subdomain, data region, database name and the
date it was made. It also holds the subdomains left in the last 90 days, and how often "Forgot your subdomain?" was pressed
from each internet address, with the address scrambled. It holds nobody's name, email or readable internet address. Unfinished
sign-ups, verified staff emails and the other counts are in each data region's database (219). Nothing changes on screen, so the click-throughs of
earlier tickets cover it: signing up and in (0, 078, 215, 216), a customer's pages (141, 144), an email coming in (148),
changing the subdomain (152) and the reminder (area 6).

On Vercel it is a Neon project of its own, `helpdesk-main`, reached with `DATABASE_URL`; Frankfurt is reached with
`EU_DATABASE_URL`. A deployment without either, or with both on one server, stops while building. Locally it is the folder
`.data/main`.

The integration tests cover the rest: every table of the main database read after a sign-up, sign-in, change of subdomain and
reminder; two people racing for one subdomain; a step that fails between the two databases and is done again; subdomains let
go by the daily cleanup; and the deployment that stops.

## TC-218-01 — On a preview, the main database names the workspace and nobody in it
Type: Manual only

Preconditions: Owner only, with access to the Neon projects. The PR's Vercel preview. A fresh address you can read, e.g.
qa+r{N}-tc21801@<test mailbox>. (How to look in Neon: see 075.)

Steps:
1. On the preview, sign up with the address, subdomain qa-r{N}-tc21801 and "UK (London)" as the data region. Don't open the
   email yet.
2. In Neon, open the project `helpdesk-main`, choose the preview's branch and, in its SQL Editor on `neondb`, run
   `select * from workspace where subdomain = 'qa-r{N}-tc21801';`
3. Open the "Confirm your email address" email, click its link and go through "Set up your helpdesk" to the inbox.
4. Run the query from step 2 again.
5. Open Settings, Workspace, and change the subdomain to qa-r{N}-tc21801b.
6. In a private window, open the preview's sign-in page, click "Forgot your subdomain?" and send the address.
7. In `helpdesk-main`, on the same branch, run `select * from workspace;`, `select * from subdomain_change;` and
   `select * from reminder_press_by_ip;`

Expected: Step 2 shows one row with `data_region` `uk`, a date and an empty `database_name`. Step 4 shows the same row, with a
`database_name` starting `ws_`. In step 7 the workspace's `subdomain` is qa-r{N}-tc21801b, `subdomain_change` has a row with
qa-r{N}-tc21801, and `reminder_press_by_ip` has one whose `scrambled_ip` is 64 letters and digits, not an internet address. No
row in any of them shows the email address, your name or the workspace's name.
