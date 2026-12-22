# #79 "Forgot your subdomain?" sends a reminder
Release: R2 · Requirements: baseline §1g

Under the Subdomain field on chatnow.help's "Sign in", "Forgot your subdomain?" opens "Send reminder": a work email
field and "Remind me". Every well-formed email gets the same answer, "If that email has a workspace, we've sent a
reminder", so nobody can find out who has an account. Only a verified staff login is emailed "Your helpdesk's
address", which names its subdomain and links to that subdomain's sign-in page with the email filled in. On a preview
the link opens the preview's "Sign in", which asks for the subdomain.

Limits, the reminder's own and apart from the holding page's: per address a one-minute wait and at most 3 reminders in
24 hours, past which nothing is sent and the answer is the same; per IP address at most 5 presses an hour with a
well-formed email, known or not, then "That's too many tries for now. Try again in an hour." The integration tests
cover the 3-a-day limit, an unfinished sign-up's email, the end of the hour, and that no IP address is kept past its
hour.

## TC-79-01 — A forgotten subdomain is emailed to its staff, with one answer for every email and 5 tries an hour
Type: Playwright
Playwright: a forgotten subdomain is emailed to its staff, with one answer for every email and 5 tries an hour

Preconditions: A verified account at qa+r{N}-tc7901@<test mailbox> with subdomain qa-r{N}-tc7901. Signed out, on a
network where no one has used "Remind me" in the last hour. Run this case last: it blocks "Remind me" on your
network for an hour.

Steps:
1. Go to chatnow.help and click "Sign in". Click "Forgot your subdomain?".
2. Enter `not-an-email` as Work email and click "Remind me".
3. Enter qa+r{N}-tc7901@<test mailbox> and click "Remind me".
4. Within a minute, click "Remind me" again with the same email.
5. Enter qa+r{N}-tc7901-nobody@<test mailbox>, an address with no account, and click "Remind me".
6. Click "Remind me" twice more with that address, then once with qa+r{N}-tc7901@<test mailbox>.
7. In a private window, open the link in the email from step 3 and sign in with the account's password.

Expected: Step 1 opens "Send reminder", saying "Fill in your email below and we'll send you a quick reminder of the
unique web address you chose when setting up your account.". Step 2 shows "Enter a valid email address". Steps 3, 4
and 5 each show "If that email has a workspace, we've sent a reminder". Step 3's address receives one email, "Your
helpdesk's address", saying "Your subdomain is qa-r{N}-tc7901, so your helpdesk is at qa-r{N}-tc7901.chatnow.help.";
steps 4 and 5 send nothing. The last press in step 6 says "That's too many tries for now. Try again in an hour." and
sends nothing. Step 7 opens https://qa-r{N}-tc7901.chatnow.help/sign-in with the email filled in, and signing in
opens the inbox.

## TC-79-02 — On a preview, the reminder's link asks for the subdomain it names
Type: Manual only

Preconditions: The PR's Vercel preview. A verified account on it with an address you can read and a subdomain such as
qa-tc7902. A browser that hasn't chosen a subdomain on this preview (a private window).

Steps:
1. On the preview, click "Sign in", then "Forgot your subdomain?". Enter the account's email and click "Remind me".
2. Open the email "Your helpdesk's address" in the real inbox, and check how it looks.
3. Open its "Sign in" link in the private window. Enter the subdomain the email names and click "Continue".
4. Sign in with the account's password.

Expected: Step 1 shows "If that email has a workspace, we've sent a reminder". Step 2's email says "Your subdomain is
qa-tc7902." and has a "Sign in" link; it reads well and isn't in spam. Step 3 opens the preview's "Sign in" asking
for the subdomain, then its sign-in page with the email filled in. Step 4 opens the inbox.
