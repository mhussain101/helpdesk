# #488 The daily clean-up removes old customer sign-ups, links and sessions
Release: R3 · Requirements: baseline §1k, portal "Getting a login", "What the daily clean-up removes" and "Links are stored so they can't be read back"

The daily job (047) also tidies customers' logins, in every workspace's own database. It deletes a sign-up that was never confirmed 7 days after it was
first sent, however often its email was sent again; reset links past their 60 minutes; sessions with no visit for 30 days; and what the limits no
longer need: the IP addresses of failed sign-ins after 15 minutes, those of "Send the email again" and "Forgot password?" after an hour, and the
addresses that had no email from the sign-up page for 24 hours. Nobody is emailed, and no login or customer is ever deleted.

No Playwright test: Playwright drives a running app on the real clock, where 7 days can't pass, and Vercel Cron runs only on production. No page shows
it either, as a sign-up's link stops working after 24 hours. The integration tests cover it with the clock moved: each of the above goes when its time is up
and stays just before; a link and a session that stay still work; logins, customers and everything of staff are exactly as they were; no
email is sent; and a workspace that fails is logged without a name or an address, and the others are cleaned.

## TC-488-01 — A customer's unfinished sign-up is deleted after 7 days
Type: Manual only

Preconditions: Owner only, with access to the Neon projects. Production. A verified account with subdomain qa-r{N}-tc48801, and an address you can read for
the customer, qa+r{N}-tc48801@<test mailbox>. This case takes 8 days: note the date of step 1. (How to look in Neon: see 075.)

Steps:
1. Open the account's /portal/sign-up and sign up with the customer's address. Don't open the link in the email.
2. In Neon's `helpdesk-main` project, on the branch `main`, on `neondb`, run
   `select data_region, database_name from workspace where subdomain = 'qa-r{N}-tc48801';`
3. In the project of that region (Frankfurt for `eu`, London for `uk`), on the branch `main`, choose that `ws_…` database and run
   `select email, created_at from customer_sign_up;` and `select email from customer_sign_up_emails;`
4. 8 days after step 1, run both queries of step 3 again, and look in the customer's mailbox.

Expected: Step 3 shows the customer's address in both. Step 4 shows no row in either, and no email came but the one of step 1.
