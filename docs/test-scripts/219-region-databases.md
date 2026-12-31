# #219 A region database in each data region
Release: R2 · Requirements: baseline §1m (Where logins are stored; Signing up, signing in and the emailed links; "Forgot your subdomain?"; The per-IP limits), ADR-0010, D82, D87

What is kept of a person outside their workspace's own database is now in the data region picked at sign-up: the unfinished
sign-up, the email count of "Check your email", and, once verified, the email address that "Forgot your subdomain?" looks up.
The link in "Confirm your email address" names its region; with the region changed or removed it says "That link has expired
or is no longer valid." and verifies nothing. Someone with helpdesks in both regions gets a reminder from each (area 6).

Each region also counts for itself: the holding page's 3 emails a day to an address, the reminder's one-minute wait and 3 a
day, and per internet address the failed sign-ins (012), the holding page's presses (045) and the web form's sends (145). The
5 presses an hour of "Remind me" are counted once for both regions.

On Vercel each region's database is `neondb` in that region's Neon project, Frankfurt or London. Locally they are the folders
`.data/region-eu` and `.data/region-uk`.

The integration tests cover the rest: which database holds what, for a sign-up in either region; the limits across a region's
workspaces and not another's; the daily cleanup (047) in every region, also when one can't be reached; and a third region
added to the list.

## TC-219-01 — One email signs up in the UK and in the EU, and a reminder comes from each region
Type: Playwright
Playwright: one email signs up in the UK and in the EU, each verified through its own link, and a reminder comes from each region

Preconditions: Signed out. One fresh address you can read, e.g. qa+r{N}-tc21901@<test mailbox>. Two private windows. Fewer than
5 presses of "Remind me" on your network in the last hour.

Steps:
1. In your normal window, sign up with the address, subdomain qa-r{N}-tc21901uk and "UK (London)" as the data region. Don't
   open the email.
2. In the first private window, sign up with the same address, subdomain qa-r{N}-tc21901eu and "EU (Frankfurt)".
3. Copy the link from the older "Confirm your email address" email. In the second private window, paste it with `region=uk`
   changed to `region=eu`, then again with `region=uk&` deleted.
4. In the second private window, open sign-in at qa-r{N}-tc21901uk and sign in, then do the same at qa-r{N}-tc21901eu.
5. In your normal window, open the older email's link as it is, and go through "Set up your helpdesk".
6. In the first private window, open the newer email's link, and go through "Set up your helpdesk".
7. In the second private window, go to chatnow.help, click "Sign in", then "Forgot your subdomain?". Enter the address and
   click "Remind me".

Expected: In step 3 both links say "That link has expired or is no longer valid.". Step 4 opens "Check your email" with "Send
the email again" both times. Step 5 opens the inbox of qa-r{N}-tc21901uk, and step 6 that of qa-r{N}-tc21901eu. Step 7 shows
"If that email has a workspace, we've sent a reminder", and two emails "Your helpdesk's address" arrive: one names
qa-r{N}-tc21901uk and the other qa-r{N}-tc21901eu.

## TC-219-02 — On a preview, a UK login is stored in London and an EU one in Frankfurt
Type: Manual only

Preconditions: Owner only, with access to the Neon projects. The PR's Vercel preview. Two fresh addresses you can read, A and B,
e.g. qa+r{N}-tc21902a@<test mailbox> and qa+r{N}-tc21902b@<test mailbox>. (How to look in Neon: see 075.)

Steps:
1. On the preview, sign up with A, subdomain qa-r{N}-tc21902a and "UK (London)". In a private window, sign up with B, subdomain
   qa-r{N}-tc21902b and "EU (Frankfurt)". Don't open the emails yet.
2. In Neon, open the London project, choose the preview's branch and, in its SQL Editor on `neondb`, run
   `select email, workspace_name from unfinished_sign_up;`
3. Run the same in the Frankfurt project, on its branch with the same name.
4. Open both "Confirm your email address" emails, click each link in the window that signed up, and go through "Set up your
   helpdesk" to the inbox.
5. In both projects, on `neondb`, run the query from step 2 again, then `select * from verified_staff_email;`
6. In `helpdesk-main`, on the same branch, run
   `select subdomain, data_region, database_name from workspace where subdomain like 'qa-r{N}-tc21902%';`
7. In the London project choose A's `ws_…` database from step 6, and in the Frankfurt project B's. In each run
   `select email from "user";`

Expected: Step 2 lists A and not B, and step 3 B and not A. In step 5 neither is in `unfinished_sign_up` any more, and
`verified_staff_email` has A in London only and B in Frankfurt only. Step 6 shows `uk` for qa-r{N}-tc21902a and `eu` for
qa-r{N}-tc21902b. In step 7 London's database shows A and Frankfurt's shows B.
