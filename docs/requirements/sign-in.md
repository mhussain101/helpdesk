# Signing up, signing in and staff logins

Current rules only. The tag in square brackets is the section of the old baseline a rule came from; where it came
from and what it replaced: `docs/requirements/archive/`.

## Signing up

- Sign-up page asks for email and password on the same page, plus workspace name, subdomain and timezone (D74, PRD
  TEN-01). After submitting, the person sees only a **holding page** until the email is verified (D74, D30). [§3 Slice
  1]
- Sign-up words: title "Let's set up your helpdesk", no line under it. Panel: "Every customer conversation in one place"
  with "**Email**, **web form** and **live chat** in one shared inbox", "Connects to your own product with
  **webhooks**", "Your data stored **in the EU or UK**". Link "Already with us? Sign in". Button "Create workspace".
  [§1c]
- **Subdomain** (TEN-01): lowercase letters, numbers and hyphens, 3 to 30 characters; pre-filled from the workspace
  name, editable, live availability check; when two people race for a name exactly one wins. On screen it is
  "subdomain". A taken one shows "That subdomain is taken". Reserved: `admin, api, app, dev, help, mail, preview,
  staging, status, support, www`. [§1a]
- A long subdomain is cut off before ".chatnow.help", never under it, and written out in full below the field. An
  "Available" (green) or "Taken" (red) pill sits on the label row; when taken, the field error shows too. Every pill and
  badge has a 1 px outline in its text colour. [§1c]
- **Workspace name**: 3 to 60 characters, trimmed, on sign-up and in Settings: "Enter your workspace name" when empty, "Use at
  least 3 characters", "Use 60 characters or fewer" (owner, 30 Dec 2026, #343).
- A workspace is at `<subdomain>.chatnow.help`, with **no `www.`** (D81). [§3 Slice 1]
- **Timezone** is asked on sign-up (D74), the browser's timezone pre-selected. [§1a]
- **Password**: at least 10 characters and at most 128, no character-type rules, refused if in Have I Been Pwned's leaked-password list
  ("This password has appeared in a data breach. Choose a different password"), checked before anything reveals whether
  the email has an account. Only a 5-character hash prefix leaves the server. The sign-up and reset pages list the
  length rule and tick it as it is met; the breach check is not listed as a rule (owner, 20 Dec). [§1a]
- **Password rule list**: from the first key, a red X and red text until met, then a green tick. This list is live
  guidance, not a field error, so the "errors appear on submit" rule (D61, D62) doesn't apply to it. [§1c]
- Email checks: format check, spaces around it left out ("Enter a valid email address") and a suggestion for typos after the @ only ("Did you mean
  gmail.com?"), never for the part before it. A mailbox-verification service is V1, not MVP (D67, D68). [§3 Slice 1]
- **Email typo suggestion** (D67), after the @ only, on the sign-up and change-email pages, for these providers:
  gmail.com, googlemail.com, outlook.com, hotmail.com, hotmail.co.uk, live.com, yahoo.com, yahoo.co.uk, icloud.com,
  me.com, aol.com, proton.me, protonmail.com, btinternet.com, sky.com. It never blocks submitting. [§1b]
  - **Prediction as you type**: from the third letter after the @, the rest of a provider's domain shows in grey inside
    the field ("@gma" → "il.com"), as far as the providers starting that way agree; never into an ending two of them
    disagree on ("@hot" → "mail", since hotmail is .com or .co.uk). Tab, or the right arrow at the end, fills it in.
  - **Correction** of a finished domain, also as you type: "Did you mean gmail.com?" under the field when the domain is
    one letter off a provider, or two for a provider whose name is six letters or more (googlemail, outlook, hotmail,
    icloud, protonmail, btinternet); a swap of two letters counts as one. Nothing while the domain is still the start of
    a provider. Clicking it fills the field in.
- **Demo notice** (PRIV-03): "Demo environment, do not enter real customer data" as a banner at the top of the sign-up
  page only, on while the `DEMO_NOTICE` setting is on (the default); turned off at go-live with no code change. [§1b]
- Sign-up creates the unfinished sign-up in the region database of the region picked, and holds its subdomain in the
  main database. The workspace's database is made when the email is verified, as before (§1d); the login then moves into
  it and leaves the region database. [§1m]
- Signing up with an email that already has a workspace makes a second workspace. Inviting someone who works at another
  business works like any invitation. [§1m]
- Nothing limits how many workspaces one verified email can open, beyond the limits already there (3 emails a day per
  address, and per IP). [§1m]
- A held subdomain's row in the main database also carries its region's code (no email). Two unfinished sign-ups with
  one email share that address's 3 emails a day in a region. A hold with no sign-up behind it is let go after 8 days.
  The key that scrambles an IP address is derived from the app's existing secret. [§1m]

## Verifying the email, and the holding page

- An **unfinished sign-up** is one whose email address has not been verified. [§1b]
- Confirmation link lasts **24 hours** (D72). In the browser that signed up, the link signs you straight in. In another
  browser or device it shows "Email address verified", then a sign-in form with the email pre-filled; nobody chooses a
  password again, and the account opens only with link plus correct password (D77, D84). [§3 Slice 1]
- The email that carries the link, "Confirm your email address", says: "Thanks for signing up to ChatNow, the shared inbox for
  your team's customer emails. Before we open your helpdesk, we need to know that this email address is yours."; the link
  "Confirm your email address"; "The link works for 24 hours. If you didn't sign up, you can ignore this email: nothing will be
  opened in your name."; "Questions? Write to support@chatnow.help and we'll help." (the `SUPPORT_EMAIL` address). Apple refused
  a shorter version, so test any new wording on a real iCloud inbox first. (owner, 29 Dec 2026, #274)
- Holding page: heading "Check your email"; shows the address in full; "The link works for 24 hours."; buttons "Send the
  email again" (enabled one minute after each email, D82) and "Change email address"; a support email line; "Sign out".
  Up to **3 emails per address per 24 hours** (counting the first) and **3 address changes** (D79). Each new email makes
  earlier links stop working. Signed out, it says "Sign in to continue" with the email pre-filled (D84). [§3 Slice 1]
- **When the newest verification email bounces** (its address doesn't exist, or its mail server refused it, for good or
  not), the holding page says so in place of "We sent a link to …" and "The link works for 24 hours.": "Our email to
  sam@example.com couldn't be delivered. Check the address is right, or use a different one." An open page shows it by
  itself within the first 3 minutes. Both buttons stay; after 3 address changes the second sentence goes and the "changed
  the address 3 times" line is there as usual; after 3 emails in a day the line about them, which points to the spam folder,
  goes. It goes once another email is sent or the address is changed. Only a browser that waits on the sign-up sees it, and it
  says nothing about who has an account. (owner, 28 Dec 2026, #274)
- Offered to whoever sees "Send the email again": signed in, or in the browser that signed up. A "Change email address"
  button opens a page of its own: one email field with the same checks as sign-up, no password asked (D84), and a "Back"
  link. After a change the holding page shows the new address, a new email goes to it, and every earlier link stops
  working. [§1b]
- At most **3 changes** for the whole life of the unfinished sign-up. When they are used up the button goes and the page
  says "You've changed the address 3 times. To use another address, sign up again." [§1b]
- The limit of 3 emails a day counts **per address**: each new address starts its own count of 3 in 24 hours. Changing
  back to an earlier address continues that address's count. [§1b]
- At most **5 presses an hour per IP**, counting only presses that would send an email: "Send the email again" and
  submitting a new address. Refused presses do not count. The hour starts at the first counted press (as #12). Over the
  limit: "That's too many tries for now. Try again in an hour." [§1b]
- **Support email line** on the holding page (D82): "Need help? Email support@chatnow.help", from a `SUPPORT_EMAIL`
  setting. The owner makes sure that mailbox reaches them before the ticket merges. [§1b]
- The verification link and the holding page's cookie carry the region's code. Every other emailed link (reset, lockout,
  reminder) is already at the person's own subdomain. [§1m]
- **A helpdesk that can't be set up when the link is pressed**: the login lives in the workspace's database, so the
  email can't count as verified before that database exists. The person lands on the root site's sign-in page with "We
  couldn't set up your helpdesk just now. Open the link in your email again in a few minutes.", and the link keeps
  working. [§1m]
- An unfinished sign-up is deleted **7 days after it was first submitted** (D65), whatever resends or changes happened
  since. Its subdomain is freed; no email is sent. [§1b]
- Runs once a day as a Vercel Cron job, protected by a `CRON_SECRET` setting the owner adds in Vercel. [§1b]
- **3 sign-ups per email per day** (D65) needs nothing of its own: emails are capped at 3 a day per address. [§1b]
- Until it is deleted it holds its subdomain. Support can release a held one by runbook (D86). [§3 Slice 1]
- Before verification the workspace's public surfaces (help centre, web form, widget, inbound email) answer "not found",
  exactly like a workspace that does not exist (D16); only the sign-in related operations work (six in D60; the resend
  button of D79 is in addition). [§3 Slice 1]

## Signing in

- At `acme.chatnow.help`, sign-in looks up "acme" in the workspace list, then checks the password and keeps the session
  in Acme's database. "Sign in" on the root site asks for the subdomain, as now. [§1m]
- "Sign in" on `chatnow.help` asks for the subdomain: a field with a read-only ".chatnow.help" after it, then that
  subdomain's agent sign-in page. [§1g]
- **Lockout**: 5 wrong passwords in a row lock the account for **15 minutes**; an email is sent at each lock; a success
  or a reset restarts the count, a reset ends the lock. The screen says the account is locked even when that email
  couldn't be sent (#463). Per-IP limit: **20 failed sign-ins per 15 minutes**. [§1a]
- **Never reveal who has an account**: password reset always says "If an account exists for that email, we've sent a
  link". Sign-up looks no email up. [§1a]
- **A staff login belongs to one workspace. The same email in two workspaces is two logins**, each with its own
  password, lockout and sign-in history, as customer logins are. [§1m]
- There is no "You already have an account" email, no kept sign-up form, and no special case on the holding page for an
  address that has an account. [§1m]
- **Signing in before the email is verified** still leads to "Check your email", in any browser: the email and password
  are checked against the unfinished sign-up, at its held subdomain. Wrong passwords count towards the per-IP limit only
  (20 in 15 minutes). An unfinished sign-up has no lockout, no lock email, no password reset ("Forgot password" answers
  as always and sends nothing) and no sign-in history; "Your recent sign-ins" starts at the first sign-in after
  verifying. [§1m]
- **A subdomain that doesn't exist**: "There's no helpdesk at this address", as the field's error and as the page. [§1j]
- **An unfinished sign-up's subdomain**: sign-in works there and leads to the holding page (D16 kept; the spec's
  "unverified answers not found" doesn't apply to signing in). [§1j]
- **Vercel previews** have no subdomain per workspace: there only, the "enter your subdomain" page remembers the choice
  in a cookie. [§1j]
- **Sessions**: staff stay signed in across browser restarts, signed out after 12 hours idle (D65 kept). [§1a]
- Sessions: secure, HttpOnly, SameSite=Lax cookie scoped to the workspace host (PRD IAM-01). Stay signed in after
  closing the browser; idle limit 12 hours for staff, 30 days for customers (D65, PRD IAM-01). [§3 Slice 1]
- Agents and admins stay signed out after 12 hours idle: fixed, no hard cap, no warning. [§1g]
- **Two-factor**: not before Release 4. [§1a]
- Password reset link: 60 minutes, single use (PRD IAM-01). The audit actor of a reset is the person who requested it
  (D29). [§3 Slice 1]
- Asking for a new reset link cancels that login's earlier ones. One login is emailed at most one a minute; within the minute the
  answer is the same, nothing is sent and the link already sent goes on working (owner, 30 Dec 2026, #343).

## Limits per IP address

- **In the region database**, one count per IP address across that region's workspaces: failed sign-ins, the holding
  page's presses (the sign-up's region is known) and web form sends. [§1m]
- **In the workspace's own database**, for each workspace by itself: "Forgot password?" presses on the staff page. At
  most **5 presses an hour** from one IP address, then "That's too many tries for now. Try again in an hour." and
  nothing is sent. [owner, 2 Jan 2027, #555] The hour starts at the first counted press. Every press with a valid email
  counts, whether or not there is a login and whether or not an email goes, so that the limit doesn't tell who has one;
  an email that isn't valid and a refused press count nothing. The customer page has the same limit, counted apart
  (`later/portal.md`). At the subdomain of an unfinished sign-up, which has no workspace database yet, the page answers
  as always and sends nothing. [#555]
- **In the main database**: "Forgot your subdomain?" presses, the only count with no region. The IP address is stored
  scrambled with a secret key, so it can't be read back, and the row is deleted within the hour. [§1m]

## "Forgot your subdomain?"

- Under the subdomain field, "Forgot your subdomain?" opens a page titled "Send reminder": "Fill in your email below and
  we'll send you a quick reminder of the unique web address you chose when setting up your account.", a work email field
  and a "Remind me" button. It is on the root site and looks in every region's list of verified staff emails. [§1m]
- It always answers "If that email has a workspace, we've sent a reminder". It covers agents, admins and owners, not
  customers. [§1g, §1m]
- **One email per region**: each region that finds the address sends its own reminder, through its own Amazon, and
  counts it against that region's limit (a one-minute wait, 3 in 24 hours). Someone with helpdesks in both regions gets
  two emails. [§1m]
- With one helpdesk in a region the email is as now. **With several**, the subject is "Your helpdesks' addresses" and
  the email reads: "You asked for a reminder of your helpdesk's address. This email address signs in at 2 helpdesks."
  then, for each, A to Z by subdomain, its address on one line (`acme.chatnow.help`) and "Sign in:" with its link on the
  next; then "If this wasn't you, you can ignore this email. Nothing has changed." In the formatted version the address
  is bold with a "Sign in" link under it. On a preview, which has no address per workspace, the address line is the
  subdomain alone (`acme`). [§1m]
- **Subdomain reminder limits**: per address a one-minute wait and 3 in 24 hours, past which the page gives its usual
  answer; per IP 5 presses an hour, then "That's too many tries for now. Try again in an hour." [§1j]

## "Your recent sign-ins"

- A row for each of: "Signed in" (password sign-in or the verification link, including the sign-in after a password
  reset), "Wrong password", "Sign-in refused: account locked", "Signed out" (pressing Sign out), "Signed out after 12
  hours idle", "Signed out: password reset" (each other session a reset ends). Each row has its time, IP address and
  browser. [§1b]
- Every session that ends gets a sign-out row, so there are never two sign-ins without a sign-out between them. An idle
  sign-out is written, once per session and timestamped at the moment the session expired, whichever comes first: when
  that person next signs in, or by the daily cleanup job. [§1b]
- A failed sign-in with an email that has no account writes no row; the per-IP limit covers it. [§1b]
- Rows are kept until Release 10 sets a retention period. [§1b]
- **"Your recent sign-ins"** page, linked from the inbox header: your own **last 10** events, newest first, each with
  date and time in the workspace timezone, the event, the IP address and the browser ("Chrome on macOS"; "Unknown
  browser" when not recognised, with no new dependency). The workspace-wide audit view stays in Release 10. [§1b]

## Onboarding, "Set up your helpdesk"

- The sign-up form no longer asks for names. After verifying, a staff member goes through onboarding before the app
  opens: a centred card like sign-in, titled "Set up your helpdesk", with a progress bar, Back (not on the first step)
  and Next. No trial wording ("14-day trial", "no credit card") and no agreement line until go-live. [§1e]
- Steps, in order: (1) **"What's your name?"**: First name and Surname, required, trimmed, at most 50 characters each
  ("Enter your first name", "Enter your surname", "Use 50 characters or fewer"). (2) **"Thanks, <first name>. What's
  your phone number?"**: optional, with Skip and Next, a country and a number checked for it (`customers.md`), kept on
  the staff login. (3) **"How many people will answer customers at <workspace name>?"**: one of 1, 2–5, 6–10, 11–25,
  26+, as buttons; Next stays disabled until one is chosen. Stored in the workspace's own database, for the operator
  only: not shown or changeable in the app. The button reads "Go to your inbox". [§1e]
- Not asked: company name (the workspace name is asked at sign-up), "customers or employees" (we only do customer
  support), and a business description for an AI agent (waits for Release 9). [§1e]
- Until onboarding is finished the app is closed to that person; their next visit resumes at the first unfinished step.
  Sign out is reachable from every step. Every login that hasn't finished it goes through it once, including accounts
  made before Release 2. [§1e]
- The avatar menu's "Your name" becomes **"Your details"**: first name, surname and phone, with the same rules. [§1e]
- Invited agents (Release 4) get the name and phone steps only; team size and the sample ticket are for the owner who
  sets up the workspace. [§1e]

## Emails about signing in

- Sign-in emails (verification, reset, lockout, the reminder) come from `ChatNow <accounts@chatnow.help>` (the
  `EMAIL_FROM` setting). They go through Amazon in the login's own region; the live site uses Resend until go-live.
  `chatnow.help` is verified for sending in Frankfurt and London (#188). [§1a, §1m]
