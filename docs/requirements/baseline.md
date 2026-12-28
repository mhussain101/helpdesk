# Helpdesk + Live Chat: requirements baseline for the rebuild

Distilled on 19 Dec 2026 from the first attempt (the old `ProjectsPortfolio101/helpdesk` repo). The
original files cited below (`docs/prd/PRD.md`, `docs/planning/...`) are kept outside this repo in
`~/Documents/helpdesk-archive/helpdesk-docs-and-plan.tar.gz`. This keeps the product rules and drops the process. Where the old PRD and a later decision disagree, the later
decision wins and both are cited.

How to read the sources:

- `PRD` = `docs/prd/PRD.md` (6,989 lines, last revised 13 Dec). Story IDs such as `TKT-03` are stable.
- `D##` = `docs/planning/step2-decisions.md` (D1 to D90, 11 to 18 Dec). These are newer than the PRD,
  and many were never written back into it (e.g. the PRD still says "12+ character password" and
  "resend option"; D73 and D79 replace both).
- `C##` = chat redesign and design decisions 1a to 27 in `docs/planning/chat-redesign-decisions.md`.
- `FM` = `docs/prd/feature-map.md` (MVP / V1 / Later / Won't tags for about 180 features).

---

## 1a. Release 1 decisions (grilling, 19 Dec 2026)

These replace the older rules where they differ. Spec: GitHub issue #3.

- **Password** (replaces D73): at least 10 characters, no character-type rules, refused if in Have I Been Pwned's leaked-password list ("This password has appeared in a data breach. Choose a different password"), checked before anything reveals whether the email has an account. Only a 5-character hash prefix leaves the server. The sign-up and reset pages list the length rule and tick it as it is met; the breach check is not listed as a rule (owner, 20 Dec).
- **Lockout** (replaces D71): 5 wrong passwords in a row lock the account for **15 minutes**; an email is sent at each lock; a success or a reset restarts the count, a reset ends the lock. Per-IP limit: **20 failed sign-ins per 15 minutes**.
- **Never reveal who has an account**: sign-up with a known email shows the normal holding page and emails "You already have an account"; password reset always says "If an account exists for that email, we've sent a link". Amends ADR-0001. *(Sign-up no longer looks an email up, so that email is removed: §1m. The reset answer stays.)*
- **Workspace address**: TEN-01 rules plus a **maximum of 30 characters**; pre-filled from the workspace name, editable, live availability check. ~~On screen it's "workspace address", never "subdomain"~~ *("subdomain" on screen, §1g)*; a taken one shows ~~"That address is taken"~~ *"That subdomain is taken" (§1g)*. Reserved names add `dev`, `preview` and `staging` to TEN-01's list, kept for our own test sites: `admin, api, app, dev, help, mail, preview, staging, status, support, www`. Reserved and displayed in Release 1, serving pages from ~~Release 3~~ *Release 2 (§1g)*.
- **Timezone** asked on sign-up (D74), browser's timezone pre-selected.
- **Sessions**: staff stay signed in across browser restarts, signed out after 12 hours idle (D65 kept).
- **Two-factor**: not before Release 4 (answers open question 2).
- **Email**: Resend, sender from the `EMAIL_FROM` setting (`ChatNow <accounts@chatnow.help>`); ~~Postmark only reconsidered for inbound mail in Release 3~~ *(Resend receives too, §1k)*.
- **Name and domain**: ~~working name ChatNow on test domain `chatnow.help`; choose the real ones before Release 3 (answers open question 1 for now)~~ *ChatNow on `chatnow.help`, for good (§1k)*.
- **Release 0 accounts** are marked verified when verification ships.
- **Moved to Release 1b**: change email address (D79), 5 presses an hour per IP (D87), deleting unfinished sign-ups after 7 days (D65), sign-in audit rows (D8, D9).

## 1b. Release 1b decisions (grilling, 20 Dec 2026)

These replace the older rules where they differ. An **unfinished sign-up** is one whose email address has not been verified.

**Change email address on the holding page (D79, D84)**

- Offered to whoever sees "Send the email again": signed in, or in the browser that signed up. A "Change email address" button opens a page of its own: one email field with the same checks as sign-up, no password asked (D84), and a "Back" link. After a change the holding page shows the new address, a new email goes to it, and every earlier link stops working.
- At most **3 changes** for the whole life of the unfinished sign-up. When they are used up the button goes and the page says "You've changed the address 3 times. To use another address, sign up again."
- The limit of 3 emails a day counts **per address**: each new address starts its own count of 3 in 24 hours. Changing back to an earlier address continues that address's count.
- **Changing to an address that already has an account** behaves like #6: the holding page shows the new address as usual, that address is emailed "You already have an account", and the unfinished sign-up stays as it was until it is deleted after 7 days. *(Removed, §1m: it is an ordinary change.)*
- **Changing away from an existing account's address** (the browser signed up with an email that already had an account, #6) must look exactly like a normal change, or the difference would reveal who has an account. So from Release 1b a sign-up with a known email keeps its form (workspace name, workspace address, timezone; the password only as a hash) and holds its workspace address from the first submit, so others see "That address is taken". A change to a new address then creates the sign-up for that address, as if it had been the original. Amends #6 and ADR-0001. *(Removed, §1m: the kept form goes.)*

**Holding-page limit per IP (D87)**

- At most **5 presses an hour per IP**, counting only presses that would send an email: "Send the email again" and submitting a new address. Refused presses do not count. The hour starts at the first counted press (as #12). Over the limit: "That's too many tries for now. Try again in an hour."

**Deleting unfinished sign-ups (D65)**

- An unfinished sign-up is deleted **7 days after it was first submitted**, whatever resends or changes happened since: the person, the workspace, the membership, pending rows, a kept sign-up form (above) and the person's audit rows. Its workspace address is freed. No email is sent.
- Runs once a day as a Vercel Cron job, protected by a `CRON_SECRET` setting the owner adds in Vercel.
- **3 workspace sign-ups per email per day** (D65) needs no ticket: a known email already creates nothing (#6) and its emails are capped at 3 a day (#5).

**Sign-in audit rows (D8, D9)**

- A row for each of: "Signed in" (password sign-in or the verification link, including the sign-in after a password reset), "Wrong password", "Sign-in refused: account locked", "Signed out" (pressing Sign out), "Signed out after 12 hours idle", "Signed out: password reset" (each other session a reset ends). Each row has its time, IP address and browser.
- Every session that ends gets a sign-out row, so there are never two sign-ins without a sign-out between them (owner, 20 Dec). An idle sign-out is written, once per session and timestamped at the moment the session expired, whichever comes first: when that person next signs in (their expired sessions are closed first), or by the daily cleanup job.
- A failed sign-in with an email that has no account writes no row; the per-IP limit covers it.
- Rows are kept until Release 10 sets a retention period.
- **"Your recent sign-ins"** page, linked from the inbox header: your own **last 10** events, newest first, each with date and time in the workspace timezone, the event, the IP address and the browser ("Chrome on macOS"; "Unknown browser" when not recognised, with no new dependency). The workspace-wide audit view stays in Release 10.

**Smaller items**

- **Support email line** on the holding page (D82): "Need help? Email support@chatnow.help", from a `SUPPORT_EMAIL` setting. The owner makes sure that mailbox reaches them before the ticket merges.
- **Email typo suggestion** (D67), after the @ only, on the sign-up and change-email pages, for these providers: gmail.com, googlemail.com, outlook.com, hotmail.com, hotmail.co.uk, live.com, yahoo.com, yahoo.co.uk, icloud.com, me.com, aol.com, proton.me, protonmail.com, btinternet.com, sky.com. It never blocks submitting. Amended by the owner, 21 Dec 2026 (#46), because "one or two letters off" flagged real company domains (acme.com is two off me.com):
  - **Prediction as you type**: from the third letter after the @, the rest of a provider's domain shows in grey inside the field ("@gma" → "il.com"), as far as the providers starting that way agree; never into an ending two of them disagree on ("@hot" → "mail", since hotmail is .com or .co.uk). Tab, or the right arrow at the end, fills it in.
  - **Correction** of a finished domain, also as you type: "Did you mean gmail.com?" under the field when the domain is one letter off a provider, or two for a provider whose name is six letters or more (googlemail, outlook, hotmail, icloud, protonmail, btinternet); a swap of two letters counts as one. Nothing while the domain is still the start of a provider. Clicking it fills the field in.
- **Demo notice** (PRIV-03): "Demo environment, do not enter real customer data" as a banner at the top of the sign-up page only, on while the `DEMO_NOTICE` setting is on (the default); turned off at go-live with no code change.

## 1c. Design decisions (design consultation, 20 Dec 2026)

These replace the older design rules (C14 to C27 where they differ, and the "Keep only the outcome" line in §6).
Full rules: `docs/DESIGN.md`. Pictures: the sign-up canvas, rows "Combined design" and "States"
(https://claude.ai/artifact/KM5etHbxf6jNkRA26qqemA).

- **Selling starts at version 1**, once every feature is in, webhooks included (they let a business build ChatNow
  into its own product without its users signing in to ChatNow). Releases 0 to 3 are no longer "the first version
  you could sell". Public words such as the sign-up panel describe the product as it will be at version 1.
- **Colour** (replaces C14's emerald accent; amends C26): violet `#6D28D9` is the one accent and means "needs you":
  primary buttons, links, focus, the 3 px bar on a selected row (row background grey `#F1F5F9`), and the Waiting
  badge (fill `#EDE9FE`, text `#5B21B6`, dot `#6D28D9`). This drops the old rule that a status colour is never the
  accent. Open stays emerald; Pending, Solved, Due soon and Overdue are unchanged.
- **Shapes** (replaces direction A's flat 8 px): pill buttons, 12 px fields with a `#8B84A3` edge (3.5:1), cards
  16 to 20 px. A soft shadow only on a card alone on a page (sign-up, sign-in, reset, holding page, dialogs);
  cards in the app stay flat with a border.
- **Type** (amends C15): Inter for everything, plus Space Grotesk 700 for the one page title of each screen and the
  sign-up panel headline; both bundled with the app. Never in rows, buttons, badges, labels or messages. Widget and
  emails keep system fonts. Page titles outside the app are centred on phone and desktop.
- **Layout**: sign-up only is a split page with a deep violet (`#2E1065`) panel; on phones the panel sits under the
  page title and above the fields. Sign-in, forgot password, reset password and the holding page are one centred card.
- **Name**: ChatNow in the logo (the working name of §1a).
- **Sign-up words**: title "Let's set up your helpdesk", no line under it. Panel: "Every customer conversation in
  one place" with "**Email**, **web form** and **live chat** in one shared inbox", "Connects to your own product with
  **webhooks**", ~~"Your data hosted **in the EU**"~~ *"Your data stored **in the EU or UK**" (§1d)*. Link "Already with us? Sign in". Button "Create workspace".
- **Workspace address**: a long address is cut off before ".chatnow.help", never under it, and written out in full
  below the field. An "Available" (green) or "Taken" (red) pill sits on the label row; when taken, the field error
  ~~"That address is taken"~~ *"That subdomain is taken" (§1g)* shows too. Every pill and badge has a 1 px outline in its text colour.
- **Password rule list** (amends §1a): from the first key, a red X and red text until met, then a green tick. This
  list is live guidance, not a field error, so the "errors appear on submit" rule (D61, D62) doesn't apply to it.
- **Buttons**: label always centred; hover `#4C1D95` with a soft glow; pressed `#2E1065`, 1 px lower; busy is grey
  `#6B7280` with the -ing label and no spinner or dots ("Creating workspace"), and ignores a second press.
- **Dark mode** (decided 20 Dec): kept. It follows the device's light/dark setting; a System / Light / Dark switch,
  saved per person, comes later with its own ticket. Same violet accent, lightened where it is text (`#C4B5FD`); the
  button is `#7C3AED` with white text. Every pair meets the same contrast as light mode. Cards alone on a page get a
  1 px border instead of the shadow. Values in `docs/DESIGN.md`.
- **Landing page** (`/`): ChatNow logo, title "ChatNow", the same sentence and buttons, in the new look.
- **Not decided yet**: colours for Closed, whether every string must still be externalised (§4, i18n). New and
  On-hold colours, the app's layout and the dark mode switch's place were settled on 21 Dec (§1d, `docs/DESIGN.md`).

## 1d. Release 2 decisions (grilling, 21 Dec 2026)

These replace Slice 2 (§3) and §4 where they differ. Release 2 is specced now and built once the Release 1b PRs are
merged. The design session (21 Dec) chose the four-pane layout agreed on 10–11 Dec, in the 20 Dec look; its
decisions are in `docs/DESIGN.md` ("The app (Release 2)") and change the points marked *(design, 21 Dec)* below.

**Not in Release 2**

- Lists updating live within 2 s (WS-01) wait for Release 4, when a second person can be looking.
- Attachments (TKT-04) stay in Release 3. Ticket **type** goes to Release 5 (custom fields), **group** to
  Release 4 (groups). Organisations in search wait until organisations exist.

**Data separation and region** (ADR-0002, replaces §4's shared database with row-level security)

- Each workspace has its own database, made when its email is verified, in one Neon project per region. ~~A shared
  accounts database in Frankfurt keeps logins, workspaces, addresses, unfinished sign-ups, sign-in audit rows,
  rate limits and the map from each workspace to its database.~~ *(Replaced, §1m: no accounts database. Staff
  logins are in the workspace's database, the map is the workspace list in the main database, and the rest is in
  a region database.)*
- **Data region** is chosen at sign-up: EU (Frankfurt) or UK (London) for now. The field says "Data region", with
  ~~"Where your customers' conversations are stored. You can't change this later."~~ under it *(new line, §1m)*.
  It is pre-selected ~~from the browser's timezone (Europe/London picks UK, anything else EU)~~ *(from the visitor's
  country, or not at all: §1m)* and can be changed before submitting.
  Workspaces made before it are EU. No change of region on screen; a move is an operator runbook.
  *(owner, 24 Dec)* It is the last field, after Timezone. A region that isn't on the list: "Choose a data region
  from the list".
- The promise is exactly what's true: a workspace's customers, tickets, messages and history are **stored** in
  its region. The sign-up panel line becomes "Your data stored **in the EU or UK**". Before go-live the privacy
  page and DPA say ~~that logins are stored, and the app runs, in the EU~~ *that the app runs in London, and what
  passes through it (§1m)*.
- The region picker ships after the workspace-database ticket and after #50. Before it merges, the owner creates
  the London Neon project and adds its connection string in Vercel.
- The other Neon regions (US East in Virginia and Ohio, US West in Oregon, Singapore, Sydney, São Paulo) come in
  Release 12, firmed up closer to the time. Until then the list shows only EU and UK, with no "coming later" entries.

**Who works tickets**

- Until Release 4 the owner is a workspace's only staff member. The assignee field still exists ("Unassigned" plus
  the workspace's staff members) and is sortable. Only the owner can delete tickets; the admin rights of TKT-09
  come with roles in Release 4.

**Customers**

- Email is required and unique within a workspace, ignoring case; name is required too, at most 100 characters
  *(owner, 23 Dec: it was optional)*. The same email in two workspaces is two people.
- *(owner, 23 Dec)* A business has records of whoever writes in, so staff always give a customer's name: in New
  customer, on the customer's page, and for a new customer in New ticket and Change customer. Empty: "Enter a name"
  in the first two, "Enter the customer's name" in the others. Customers saved before then without one show by email,
  and need a name the next time their page is saved.
- The customer page shows name, email and an optional phone, all editable, then their tickets, newest first: by when
  they were created, Solved ones too *(owner, 23 Dec)*.
  Changing to another customer's email is refused: "Another customer has that email". Merging comes later.
- A Customers list in the navigation, sorted by name. Customers can't be deleted until Release 10.
- *(design, 21 Dec)* A **New customer** button in the Customers list header opens a form: email (required, unique
  as above), name (required, at most 100 characters) and phone (optional). A used email is refused with "Another
  customer has that email" and a link to that customer. After adding, their customer page opens.
- Custom fields (Release 5, ADM-03) cover customers as well as tickets: admins add fields and choose which forms
  and screens show each one (new-ticket form, ticket page, customer page; later the web form and portal).

**Tickets**

- Numbers: gapless per workspace, starting at #1, kept in a counter that rises in the same transaction that makes
  the ticket. A deleted ticket keeps its number; numbers are never reused. No chosen starting number yet.
- New-ticket form: customer email (a known one picks that customer, a new one makes one, with a required name field),
  subject (1 to 250 characters), the customer's message, priority (default Normal), assignee (default you). The
  ticket starts as New. Its first message is the customer's, marked "Added by <staff name>".
- A "New ticket" button sits in the list header at all times *(design, 21 Dec: there is no app header)* and on the
  empty inbox, under today's empty-inbox line. No sample tickets *(amended in §1e: onboarding makes one sample
  ticket)*.
- Statuses: New, Open, Pending, On-hold, Solved, Closed (TKT-01). A status menu on the ticket page changes it at any
  time to anything but Closed *(amended in §1e: never back to New once it has left New)*. The public-reply button carries a status choice defaulting to **Pending**; an
  internal note leaves the status alone. Replying to a Solved ticket is allowed and sets the chosen status.
  **On-hold** means waiting on someone other than the customer. **Closed** is never reached in Release 2 (automatic
  closing comes with rules in Release 7), so it isn't shown.
- New takes the violet "needs you" meaning that `DESIGN.md` gave to Waiting; **Waiting** stays a chat status
  (Release 6). New uses Waiting's violet and On-hold is cyan (design, 21 Dec; values in `docs/DESIGN.md`).
- Priority: Low, Normal, High, Urgent; sorting puts Urgent first.
- Public reply and internal note are unmistakable (WS-03). Until Release 3 a public reply is labelled "Not emailed";
  Release 3 never sends earlier replies.
- Messages are plain text: line breaks kept, web addresses made into links. 1 to 20,000 characters ("Keep it under
  20,000 characters"). They can't be edited or deleted. ~~Rich text comes with email in Release 3.~~ *(Rich text waits
  for Release 5, §1k.)*
- Subject, customer, status, priority and assignee are editable. Every change, plus creating, deleting and
  restoring, is a small line in the ticket's timeline between the messages: who, what, before and after, when (TKT-02).

**Inbox, search, deleting**

- Inbox: tickets that are not Solved, Closed or deleted, most recently updated first. A status filter (All, or one
  status). Sortable by updated, priority, requester, status, assignee and number (WS-01); the sort is in the URL.
  *(owner, 23 Dec)* Each sort has one direction (`docs/DESIGN.md` "The list pane"), and in every sort the ticket
  with the higher number comes first in a tie. The status, the page and the open ticket are in the URL too (#89).
  *(design, 21 Dec)* The status filter also offers Solved, and Deleted tickets as its last choice. Its default,
  "All statuses", still leaves out Solved.
  50 per page with Next and Previous.
- Search: one box in the list header, always on screen *(design, 21 Dec)*. Matches ticket number (`12` or `#12`), subject, message text including
  internal notes, and customer name and email. Results grouped as Tickets and Customers; deleted tickets never
  appear. Postgres's own search, no new service.
  *(owner, 24 Dec)* Results show as you type, after a short pause; Enter searches at once. A ticket matches when every
  word is somewhere in its subject and messages, in any order, ignoring case; the start of a word is enough ("refu"
  finds "refunds", "fund" doesn't). A customer matches on any part of their name or email. Tickets come most recently
  updated first, with an exact ticket number on top, Solved ones too; customers A to Z. Each group shows its first 50.
- Deleted tickets: a list with restore, showing "Deleted for good in N days". Deleting has no confirm dialog:
  an alert bar offers Undo *(design, 21 Dec)*. After 30 days the daily job (#47)
  deletes the ticket, its messages and its history for good.
  *(owner, 24 Dec)* The last deleted comes first, with no Sort menu. A day is a full 24 hours since the ticket was
  deleted. Undo and Restore open the ticket as it was; deleting and restoring don't move its Updated time.
  *(owner, 24 Dec, #93)* The alert bar gives the days left and the date and time it is gone for good; each row in the
  list gives the date and time, on a line of its own, in place of "in N days". At that moment the ticket leaves the
  list and can't be restored; the next daily job, at 03:00 UTC, erases it.

---

## 1e. Decisions from the Zendesk Support research (grilling, 21 Dec 2026)

Answers to the open questions in `docs/research/zendesk/support.md` §6, and the onboarding steps after email
verification (from the owner's "Zendesk - First steps" notes). These replace §1d and Slices 3 to 12 where they
differ. Each later release still has its own grilling; these are the starting points.

**Release 2: ticket rules**

- Statuses stay the fixed six (New, Open, Pending, On-hold, Solved, Closed); no admin-defined statuses.
- A ticket never goes back to **New** once it has left it. The status menu offers New only while the ticket is New.
- The customer page also shows **Created** and **Updated** times. Verification, access, notes, language and time
  zone wait for Release 3 (portal, and the customer's own time zone, §1g) and Release 5 (custom fields). Customers and staff are kept apart: no "user type".
- The ticket page keeps the layout agreed on 21 Dec (`docs/DESIGN.md`); no three-column properties layout. Ticket
  tabs, and recently viewed tickets, come in Release 6. No "+" menu: New ticket, New customer and search are in the
  list headers.

**Release 2: onboarding after email verification** (replaces the "Staff names" fields on the sign-up form)

- The sign-up form no longer asks for names. After verifying, a staff member goes through onboarding before the
  app opens: a centred card like sign-in, titled "Set up your helpdesk", with a progress bar, Back (not on the first
  step) and Next. No trial wording ("14-day trial", "no credit card") and no agreement line until go-live.
- Steps, in order:
  1. **"What's your name?"**: First name and Surname, required, trimmed, at most 50 characters each ("Enter your
     first name", "Enter your surname", "Use 50 characters or fewer").
  2. **"Thanks, <first name>. What's your phone number?"**: optional, with Skip and Next. ~~Digits, spaces and
     `+ ( ) -`, 7 to 20 characters; otherwise "Enter a phone number, like +44 20 7946 0000".~~ *(A country and a
     number checked for it, §1j.)* Kept on the staff member's login.
  3. **"How many people will answer customers at <workspace name>?"**: one of 1, 2–5, 6–10, 11–25, 26+, as
     buttons; Next stays disabled until one is chosen. ~~Stored on the workspace in the accounts database~~ *Stored in
     the workspace's own database (§1m)*, for the operator only: not shown or changeable in the app. The button reads "Go to your inbox".
- Not asked: company name (the workspace name is asked at sign-up), "customers or employees" (we only do customer
  support), and a business description for an AI agent (waits for Release 9).
- Until onboarding is finished the app is closed to that person; their next visit resumes at the first unfinished
  step. Sign out is reachable from every step. Every login that hasn't finished it goes through it once, including
  accounts made before Release 2.
- The avatar menu's "Your name" becomes **"Your details"**: first name, surname and phone, with the same rules.
- Invited agents (Release 4) get the name and phone steps only; team size and the sample ticket are for the owner
  who sets up the workspace.

**Release 2: the sample ticket**

- Finishing onboarding makes one sample ticket, a real ticket numbered **#1** (so the first real ticket is #2; a
  deleted sample keeps #1). Customer "Sample customer", `sample.customer@example.com` (`example.com` never gets mail,
  so in Release 3 a reply to it stays "Not emailed"). Subject "SAMPLE: Unable to sign in after a password reset",
  a customer message asking for help, status New, priority Normal, assigned to the owner. Its first message is
  marked "Added by ChatNow", and its "created" history line names ChatNow, not a staff member.
- The inbox then opens with a **"Reply to a sample ticket"** side sheet (full screen on phones): "See how answering a
  customer works before real tickets come in. Write a reply and add it. Everything is saved on the ticket." beside
  the sample ticket's message and a reply box with "Add reply"; "Close" and "Open ticket" at the foot. Adding a
  reply is an ordinary public reply (status Pending by default) and opens the ticket; Close changes nothing.
- *(owner, 23 Dec, #90)* The sample message, four paragraphs: "Hi, this is a sample message so you can try replying." /
  "I reset my password this morning, but the new one doesn't work: the sign-in page says my email or password is
  wrong. I've tried three times." / "Can you help me get back into my account?" / "Thanks". In the sheet the reply box
  is labelled "Reply" and has only "Add reply" with it: no status menu (the reply sets Pending) and no "Replies aren't
  emailed yet.". The sheet opens once; a refresh or a later sign-in doesn't open it again. The sample ticket is only
  ever a workspace's first ticket, made by the request that finishes the owner's onboarding; if it can't be made the
  owner still reaches their inbox, without it.
- No "Your trial is ready" checklist (it lists AI work we don't do).

**Later releases**

- **Release 3**: a customer reply to a Pending or Solved ticket reopens it as **Open**, keeping its assignee
  (unassigned stays unassigned). CCs. "Mark as spam" deletes the ticket and suspends the customer, alongside the
  suspended queue; an admin can lift the suspension. The portal shows a customer's own tickets only.
- **Release 4**: collision detection (WS-04), moved from chat. Followers (internal watchers).
- **Release 5**: TKT-07 "mark as duplicate" is a Zendesk-style **merge** of tickets. **Merging customers**, which is
  how a customer gets a second email. **Organisations**: a name and optional email domains; a customer belongs to at
  most one, joined by email domain; an organisation page lists its customers and tickets; the portal's
  "my organisation's tickets" comes with it. **Manual tags** on tickets, used by views and macros. **Views**: up to
  10 columns, no group-by at first, and "after update: stay / next in view" (no play mode). Admins make shared
  views and macros, agents personal ones. **Custom fields**: "required to solve", yes; conditional fields, later.
- **Release 6**: automatic routing, for chat only.
- **Release 7**: follow-up tickets for replies to Closed tickets (a new ticket linked to the closed one). Tags set
  by rules. **Satisfaction surveys** sent by a rule after Solved, with chat's 3 faces; the customer can change their
  rating until the ticket closes. **SLAs**: first reply, next reply and resolution only; each policy uses business
  hours or calendar hours for all its targets.
- **Release 10**: redaction, with erasure.
- **Release 11**: external IDs on tickets and customers, with webhooks.

**Out** (revisit only if customers ask)

Custom statuses; making a public reply private; a cap on messages per ticket; search keywords (`status:` and the
like: one box, and views filter); problem/incident linking and task due dates; side conversations and child
tickets; light agents; seeing the portal as a customer; several brands per workspace; archiving old tickets;
several organisations per customer and merging organisations; printing a ticket; automatic routing of tickets.

---

## 1f. Contradictions settled from the Zendesk research (grilling, 21 Dec 2026)

Answers to the contradictions that §5 of each file in `docs/research/zendesk/` found, and their follow-ups. These
replace §1e and Slices 1 to 12 where they differ. Each later release still has its own grilling.

**Release 2**

- **Send email**: on the customer page the email address opens a small menu: "Send email" (a `mailto:` link that
  opens the agent's own mail app) and "Copy email address". Not on the ticket page's customer panel, so replies
  there go through the ticket once Release 3 emails them. Editing stays in the customer form; "Verify now" and
  "Resend verification" wait for the portal (Release 3).

**Release 4**

- **Transfer ownership** (replaces §8 q9's "runbook until V1"): a screen for the owner only. The new owner must be
  an active admin (two-factor is mandatory from Release 4). The owner re-enters their password and a two-factor
  code; the old owner becomes an admin; both get an email; it is audited. Slice 5's "Ownership must be transferred
  first" points here.
- **Delete workspace** (replaces §8 q9's runbook): a **Delete workspace** button in a "Danger zone" at the bottom
  of workspace settings, owner only (admins don't see it). Confirming takes the workspace address typed in, the
  password and a two-factor code; it is audited.
  - At once the workspace closes: staff can't sign in; the web form, portal, widget and inbound email stop.
  - For **30 days** the owner can sign in and sees only a "Restore workspace" page.
  - After 30 days the workspace's database is dropped and its workspace address freed.
  - Every staff member gets an email when it closes; the owner gets another when it is gone for good.
  - No "export first" step until data export exists (Release 10).

**Release 5**

- **Tags on customers and organisations** (replaces Support q6's "none inherited from customers"): an admin or
  agent tags a customer or an organisation from its page. Each **new** ticket from that customer, or from anyone
  in that organisation, gets those tags copied when it is created, shown in the ticket's history. Changing a
  customer's or organisation's tags later doesn't touch existing tickets, and editing a ticket's tags doesn't
  change the customer. No setting to switch it off. Example: tag your VIP customers `vip`, and every ticket they
  send arrives tagged `vip`.
- **Organisations** (ADM-02 amended; Slice 9's line moves here): a name, optional email domains, and tags. No
  "tier". Free-mail domains (gmail.com and the like) can't be mapped.
- **Drop-down custom fields**: each choice can carry a tag, added to the ticket when that choice is picked (for
  example a web form's "What's it about?" choice "Billing" adds `billing`).

**Release 6 (chat)**

- **When a chat ends** (C5a and CHT-03 reconciled): a page unloading (a page change or a closed tab look the same)
  does not end the chat. It ends as "visitor left" when no page of the site has reconnected within the visitor's
  reconnect grace (10 minutes, CHT-10). Visitor silence (default 5 minutes) still ends it first if that comes
  sooner. Ending by the agent is unchanged.
- **What the widget stores** (PRV-05 reworded): nothing until the visitor sends their first message; then one chat
  token for 24 hours, which is strictly necessary for the chat the visitor started, so no consent banner. PRV-05
  now reads "nothing stored before a visitor starts a chat; no consent banner needed". C2c's "earlier chats from
  the same browser" reaches only chats within those 24 hours.

**Release 7**

- **Routing by tag**: rules use tags as conditions ("tag is", "tag isn't") and actions ("add tag", "remove tag"),
  and can set the group. Example: "if tag is `billing`, set group to Finance"; the ticket then shows in Finance's
  "Unassigned in my group" view and a Finance agent takes it. Nobody is assigned automatically (automatic routing
  of tickets stays out, §1e). Rules can also test the customer's organisation.
- **Keyword rules**: a rule can add a tag when the subject or message contains given words.

**Release 8**

- **"Was this helpful?" votes** count once per IP address per article per day, not per visitor (no browser
  identifier, see Release 6).

**Release 9b: AI agent for customers (new release, straight after Release 9)**

- §1's "never answers customers on its own" and the V1 list's "customer-facing AI agent first" are reconciled:
  there will be a customer-facing AI agent, in its own release after Release 9's AI assist, reusing its gateway.
- It answers only from published help-centre articles, on the chat widget first, and a person is always one tap
  away.
- The pitch line becomes "AI that drafts for your agents, and answers customers only from your help centre, handing
  over to a person whenever asked".
- Onboarding's "Tell us about your business" step (from the owner's "Zendesk - First steps" notes) arrives with
  this release, not Release 2.
- Channels, procedures, limits and the rest go to its own grilling, which may still move it (for example behind
  Release 10's privacy work). Questions waiting on it: `ai-agents.md` §6, `chat.md` q47, `knowledge.md` q35,
  `admin-center.md` q40.

**Not settled here**

- ~~The other Admin Center questions wait for the Release 4 and Release 10 grillings.~~ **Answered in §1g.** ~~Chat C10a vs WS-09 statuses (§8 q5) waits for Release 6.~~ **Answered in §1h.**

---

## 1g. Decisions from the Zendesk Admin Center research (grilling, 21 and 22 Dec 2026)

Answers to `docs/research/zendesk/admin-center.md` §6, and the last contradictions this round touched. These replace
§1a to §1f and Slices 1 to 12 where they differ. Each later release still has its own grilling.

**Who is who**

- **Agent**: manages tickets. **Admin**: an agent who also has Settings (agents, groups, fields, rules, shared views
  and macros). **Owner**: one per workspace, an admin who alone changes the workspace's name, time zone and subdomain,
  sets how long data is kept, handles billing, adds or removes admins, transfers ownership, deletes the workspace,
  downloads all its data and grants the operator access. Admins see the owner's settings read-only, except the
  workspace's time zone and Delete workspace (§1f), which they don't see.
- ~~**One email belongs to one workspace**, whether owner, admin or agent (amends ADR-0001). An admin who invites an
  email already used in another workspace isn't told; that person is emailed that they need a different address.~~
  *(Dropped, §1m and ADR-0010: a staff login belongs to one workspace, and the same email in two workspaces is two
  logins.)*

**Subdomain** (replaces "workspace address", §1a and §1c)

- On screen it is "subdomain". The sign-up page, built with "Workspace address", changes its label and messages.
- Agents, admins and the owner work at `<subdomain>.chatnow.help`, from Release 2. The landing page, sign-up and,
  later, the operator dashboard are on `chatnow.help`.
- From Release 3 the owner can change it. The old one redirects everyone for 90 days and stays reserved meanwhile.

**Release 2: signing in**

- "Sign in" on `chatnow.help` asks for the subdomain: a field with a read-only ".chatnow.help" after it, then the
  agent sign-in page of that subdomain. Under the field, **"Forgot your subdomain?"** opens a page titled "Send
  reminder": "Fill in your email below and we'll send you a quick reminder of the unique web address you chose when
  setting up your account.", a work email field and a "Remind me" button. The email names their subdomain
  *(or each of them, §1m)*.
- The reminder page always answers "If that email has a workspace, we've sent a reminder" (never reveal who has an
  account, §1a). It covers agents, admins and owners, not customers.
- Until Release 3 a subdomain opens the agent sign-in page, or the inbox for someone already signed in.
- No Settings page, no trial wording and no emailed sign-in codes in Release 2.

**Release 3**

- **Settings**: a full page at `<subdomain>.chatnow.help/settings` with its own menu and no tickets on screen, opened
  from a Settings icon, left with "Back to inbox". Owner and admins only. Opens on "Workspace" (name, subdomain, data
  region read-only, and the time zone, shown to the owner only). No home page and no settings search. Personal things stay in the avatar menu.
- **What a subdomain opens**: a simple page with "Contact us" (the web form) and "Sign in" at the top right, until the
  help centre replaces it ~~in Release 8~~ *(once an admin switches it on, Release 8, §1i)*. The help centre needs no sign-in; signing in shows a customer the articles
  their login gives them access to. An agent already signed in goes straight to the inbox until Release 8, then sees
  the help centre *(once switched on, §1i)* with "Open inbox" in place of "Sign in".
- **Separate sign-in pages** for customers and for agents, as Zendesk has; the customer page links to the other with
  "Agent? Sign in here". The same email can be an agent's login and a customer's.
- **Customer logins**: the same password rule as agents, no two-factor, signed out after 30 days idle.
- **The workspace's time zone** is still asked at sign-up (D74). Only the owner sees or changes it. It is for business
  hours, SLAs and rules (Release 7), never for showing times to other people.
- **Personal time zone for customers**, chosen in their profile; their browser's time zone until they choose.
- **Email**: several addresses can forward in; all replies come from one address, sender "Acme Support", with the
  agent's first name in the footer. Automatic emails have fixed wording. No Gmail connector.
- **Web form**: the sender confirms their email before the request becomes a ticket. "Check your email to send your
  request"; until then it waits in the suspended queue, where an admin can let it through; deleted after 7 days.
  Signed-in customers skip this.
- **Too-large email** (replaces Slice 4's "suspended: Too large"): the ticket is always made, files that are too big
  are left out, and the ticket says so.

**Release 4**

- Admins invite agents; only the owner adds or removes admins. Nobody is deleted, only deactivated.
- A deactivated agent's **unfinished** tickets become unassigned in the same group (replaces "Assignee deactivated",
  IAM-07). Solved and closed ones keep their name.
- Admins can sign an agent out of every device, and the owner anyone. Everyone sees their own devices, and is emailed
  when a new one signs in.
- An admin can send an agent a password reset email, or set a password, which the agent must change at their next
  sign-in. Setting one emails the agent, signs them out everywhere and is recorded.
- **Personal time zone for agents, admins and the owner** in "Your details"; their browser's time zone until they
  choose. It changes only how times are shown to them ("Your recent sign-ins" included, amending §1b): business
  hours, SLAs and rules use the workspace's. One 24-hour clock for everyone.
- *(owner, 23 Dec)* **Personal date format** beside it in "Your details": the owner, admins and agents each choose how
  dates are written for them, such as UK or US order. Until then everyone sees "23 Dec 2026, 09:31". The list of
  formats is settled in the Release 4 grilling.
- Agents and admins stay signed out after 12 hours idle: fixed, no hard cap, no warning (answers §8 q13).
- No agent aliases: customers see the first name only.

**Releases 5 to 11**

- **Release 5**: customers, organisations and their tags imported from a spreadsheet (CSV).
- **Release 7**: the wording of automatic emails becomes editable.
- **Release 10, audit log**: the owner and admins see it, filter by date, person and action, and download it as CSV.
  Kept 400 days. It records changes, not views.
- **Release 10, download everything**: the owner only; from then on it is offered before Delete workspace.
- **Release 10, erasing a customer** (amends PRV-02): their tickets must be solved first. The request shows its due
  date, one month from the request; the owner and admins are reminded 14, 7 and 1 days before. On the due date ChatNow
  solves any ticket still open and erases the customer. The emptied tickets stay for reports as "Erased user".
- No separate deletion settings for inactive customers or attachments: ticket retention covers attachments.
- **Release 11**: webhooks get a "Send test" button and a 30-day delivery log; no custom headers.

**Go-live (new release, after Release 11)**

- "Version 1" (§1c) means this release; selling starts with it. What older text calls "V1" comes after go-live.
- **Billing**: plans and payment, the owner only. No trial and no free plan: a business pays from day one (the owner
  may revisit this). Prices and any storage or usage limits are decided here, with the legal pages.
- **Deleting workspaces**: those made before go-live are test data and are deleted, each owner emailed 30 days before.
  After go-live, one that never pays is deleted 30 days after sign-up, warned by email 7 days before.
- **Operator dashboard** on `chatnow.help` (replaces D83's "after the first real customer"): number of workspaces, and
  for each its owner's name and email, its numbers of agents and customers, tickets raised and solved per month, and
  features in use (such as AI assist; voice only if it is ever built). Counts only, never customers' names or
  messages. Only the operator's own login, with two-factor.
- **Operator access to a workspace**: only when its owner grants it, for a limited time, with everything recorded.
- A **virus scanner** for attachments, beside the allowed file types and 5-minute private links.

**After go-live**

- Google, Microsoft and company single sign-on, for agents and admins only. The public API. A record of who viewed
  which ticket or customer, as a paid extra.

**Out**

- IP address allow-lists; agent aliases; a choice of 12 or 24-hour clock.

---

## 1h. Decisions from the Zendesk chat research (grilling, 22 Dec 2026)

Answers to `docs/research/zendesk/chat.md` §6 (each answer sits under its question there). These replace §1a to §1g
and Slices 1 to 12 where they differ, and settle §8 q5 to q7. Release 6 still has its own grilling for anything
these leave open. The 10 Dec decisions cited as C## are in the old `docs/planning/chat-redesign-decisions.md`.

**Conversations** (§8 q5, q6)

- **No conversation statuses** (C10a as finally decided on 10 Dec, which the baseline had quoted in its paused
  four-status form): an open chat shows **Waiting** (violet, wait time, its queue once groups route chat) or the name
  of the agent who has it. Ended chats leave the open list and are found with an **Ended** filter; "Ended", never
  "Closed". No On hold: a chat that must wait on someone becomes a ticket set to On-hold. Any agent can open a
  colleague's chat read-only and add an internal note.
- One chat, several tickets: each gets the **whole transcript** as its internal note.
- The customer sees only the current chat in the widget (C8b), one conversation at a time per browser. A returning
  customer starts a new one (C5b).
- **Ending**: an **"End chat"** in the widget's menu ("End this chat?"; the agent sees "Ended by customer"; the
  rating is offered). Silence end: no reminders; the admin picks 3 to 15 whole minutes, default 5; the widget says
  "This chat ended because we didn't hear from you. Write again to start a new one."
- Nobody writes in an ended chat. To carry on, the agent turns it into a ticket and answers there. An email reply to
  a transcript becomes a new ticket linked to the conversation (C5c).

**Messages**

- Plain text (line breaks kept, links made clickable), **4,000 characters** both ways ("Keep it under 4,000
  characters"); the transcript note in a ticket isn't capped by it.
- Typing indicators both ways; no read receipts; no emoji picker (keyboard emoji work).
- **Attachments** both ways, with the ticket rules. **50 MB a file** for every attachment (chat, web form, portal,
  ticket replies), amending TKT-04's 20 MB (Slice 2); still 10 per message. Shared with tickets, not copied (C1b).
- **Card numbers** are masked to their last 4 digits before they are stored, always, both ways ("•••• •••• •••• 4242").
- Macros insert public text only (CHT-09); typing "/" in the chat reply box searches them by name.
- One built-in **"Ask for email"** form the agent can send into a chat. No other in-chat forms.

**Offline form and pre-chat questions**

- The widget is **offline** when no agent is Online (Away and Transfer only don't count); from Release 7, also
  outside business hours.
- **Offline form**: name (optional, at most 100 characters), email (required), message (required, 4,000), then
  **up to 3 custom fields** (Release 5; text or drop-down) the admin picks. Each custom field gets a "Customers can
  see and fill this in" switch; required on the form means required on the ticket; a drop-down choice sets the field
  and its tag (§1f), so Release 7 rules route by tag. Like the web form (§1g): "Check your email to send your
  message", waiting in the suspended queue until confirmed, deleted after 7 days; signed-in or signed-identity
  customers skip it. It becomes a ticket with channel `chat_offline`. (Research, 22 Dec: Zendesk, Help Scout and
  Salesforce reuse the ticket's own custom fields on such forms.)
- **Pre-chat form** (C2a): name and/or email as now, plus up to 3 customer-visible custom fields, picked separately.
  Answers are saved on the conversation and copied to its tickets. A pre-chat drop-down choice can name a **group**
  for chat routing.
- Editable texts, at most 300 characters each: the **greeting** ("Hi! How can we help?") and the **offline line**
  ("We're away right now. Leave a message and we'll reply by email."). Every other automatic line has fixed wording.
- No estimated wait or queue position: "An agent will be with you shortly".

**Widget**

- Look: brand colour; a **title** (default the workspace name, at most 40 characters); an optional square **logo**;
  the launcher bottom right (default) or bottom left. A setting hides the default launcher. No embedded mode. A live
  **preview** beside the settings.
- **Domain allowlist**: optional, empty means any site; listed domains include their subdomains.
- English only in Release 6, every widget string in one file.
- Always shows "This chat is recorded.", with "Privacy notice" linking to the business's notice if the admin adds one.
- "Powered by ChatNow" in the footer, linking to `chatnow.help`; the **Pro plan** can remove it (Go-live).
- An unread count on the closed launcher; a soft sound for an agent message only when the widget is closed or the
  page is in the background. Neither can be turned off.
- One widget per workspace (the same script on several sites). Agents' messages show their first name and an
  initial; photos when profile photos exist.
- **JavaScript API**: `open`, `close`, `show`, `hide`, `identify(token)`, `prefill({ name, email })`,
  `setGroup(name)`, and the event `onUnreadChange(count)`.
- **Signed identity** (IAM-08): `external_id` (required), `email`, `name`. A signed email links the chat to that
  customer automatically, or makes one: the one exception to C2b's "never auto-link".

**Agents: status, offers, routing** (§8 q7)

- Statuses **Online / Transfer only / Away / Offline**. **Transfer only** gets no new chats from routing, only chats
  transferred to them by name or to their group; anyone can choose it (meant for team leads). Missing 2 offers in a
  row sets Away ("You missed 2 chats, so we set you to Away"); all ChatNow tabs closed beyond the 2-minute grace sets
  Offline. No idle Away.
- **Offers**: Accept within 30 s, or Pass; then the next eligible agent (least busy, then longest idle); nobody gets
  it again until every other eligible agent has had it; repeated until accepted or ended.
- **Take chat** on a waiting chat works above capacity; routing never goes over it.
- **New-chat alert**: a sound at the offer and again at 15 s if not accepted; a browser notification when the tab
  isn't in front; "Alert sound" on/off in "Your details", on by default.
- Open chats are **tabs across the top of the open-item pane** at 1,280 px, mixed with ticket tabs, each with the
  customer's name and an unread pill (look for the Release 6 design session).
- **Groups**: the admin picks the group that answers chat (default all agents); `setGroup` or a pre-chat choice can
  pick another. **Transfers** to an agent or a group with an optional note; the receiver gets an offer; the customer
  sees "You're being connected to another agent"; unaccepted, it goes back to Waiting in that group. A group transfer
  goes to its Online and Transfer-only members.
- No inviting a colleague into a chat, no join or whisper, no supervisor screen: the Chats filter is the live list.
- Customer panel: current page and pages viewed **during this chat**, browser, operating system, device type and
  country from the IP (the IP isn't shown). No "on the site now" list, no proactive messages.

**Abuse**

- Suspended customers (Release 3): offline messages from their email go to the suspended queue; a linked chat shows
  "Suspended customer". A **Block** button ends a chat and blocks that IP from the widget for 30 days; admins see and
  lift blocks in Settings.
- The invisible bot check on the offline form only, and at most 100 new chats a minute per workspace.

**Rating**: changeable while the ended chat is still in the widget (24-hour token); agents can't ask for it mid-chat.

**Later releases**

- **Release 7**: "offline" also outside business hours, with the offline line.
- **Release 8**: "Show chat on your help centre", on by default.
- **Release 10**: an admin can permanently delete a single conversation (C8d); card numbers masked in ticket messages.
- **Release 11**: chat reports with C7a's core set, apart from ticket figures (C7b); the three conversation webhooks
  without message text.
- **Go-live**: the Pro plan removes "Powered by ChatNow".
- **After go-live**: a **conversations API** like Zendesk's, with the public API: customers, conversations,
  participants, messages (list, send, delete one), attachments, webhook management; no switchboards or channel
  integrations. Webhooks with message text (message, typing, read) come with it, opt-in per webhook. This replaces
  C1d's read-only API and keeps C11's opt-in.

**Out** (revisit only if customers ask)

Embedded widget; transcript download in the widget; several widgets per workspace; a "customers on the site now"
list; proactive messages; WhatsApp and other social channels (after go-live at the earliest); estimated waits;
read receipts; an emoji picker; inviting a colleague into a chat; join or whisper.

---

## 1i. Decisions from the Zendesk Knowledge research (grilling, 22 Dec 2026)

Answers to `docs/research/zendesk/knowledge.md` §6 (each answer sits under its question there). These replace §1a to
§1h and Slices 1 to 12 where they differ, and settle two parts of §8 q12 (help centre cookies; agents editing the
help centre). Release 8 still has its own grilling for anything these leave open. Several answers confirm what the
old PRD's KB-01 to KB-08 and the feature map had already decided; those are cited. q35 (AI answers in help-centre
search) waits for the `ai-agents.md` grilling.

**Structure** (KB-01)

- Category, section, article; no nested sections, and an article lives in one section.
- **Visibility stays on sections**: public, signed-in customers, or agents only. An agents-only section is "not
  found" to customers; a signed-in one asks them to sign in. No custom audiences (organisation, tag, named people)
  and no "require sign-in" switch: an admin who wants that sets every section to signed-in customers.
- Manual order only, by dragging or with Move up and Move down; new articles go to the end of their section.
- **Promoted articles**: an editor ticks "Promote"; the home page shows up to 6 under "Popular articles", in manual
  order.
- No labels or public content tags.

**Who edits**

- One right, **"Can edit the help centre"**, covering writing and publishing. Admins always have it; for agents it is
  a per-agent switch an admin sets, **on by default**. Only admins change categories, sections and languages.
- No review and approval until after go-live; no scheduled publishing; no article owners or verification
  reminders. Editors see "Updated <date>" on each article.

**Articles** (KB-02, KB-03)

- **Markdown** with a preview, no visual editor: headings, lists, links, images, tables, code blocks, and one callout
  syntax (Note and Warning, a tinted box). No accordions, tabs or raw HTML; no reusable content blocks.
- **Embeds**: YouTube from `youtube-nocookie.com` and Vimeo with "do not track" on; scripts and every other iframe are
  removed. Never an "unsafe HTML" switch.
- **Files**: inline images (PNG, JPEG, GIF, WebP) and downloadable files with the ticket rules (allowed types, 50 MB a
  file, §1h), at most 20 per article; not served publicly until the article is published.
- **Revisions**: every save kept, no cap, while the article exists; compare side by side. **Restore loads the old
  version as a new draft**, published like any other (amends KB-03's "revision 8 is created").
- **Removing**: Archive takes it off the help centre and search (its address answers 410) into an Archived list, where
  it can be restored at any time. "Delete for good" only from the Archived list, with a confirm dialog. Nothing is
  deleted automatically.
- **Limits**: 5,000 articles per workspace, 50 categories, 50 sections per category, 10 enabled languages; titles up
  to 150 characters, bodies up to 100,000.

**Languages** (KB-04)

- Human translations only until after go-live, when machine translation and AI writing help in the editor (expand,
  tone, summary) come through the AI gateway.
- The visitor's language: the URL, the signed-in customer's preference, the browser, then the workspace default, with
  hreflang alternates. A missing translation shows the default-language article with a "not available in your
  language" notice. A **language menu** in the header when more than one language is enabled; the choice lives in the
  URL (`/fr/…`), never a cookie. Help centre text is English only at launch.

**The public help centre** (KB-05, KB-06, KB-07)

- **On and off**: a "Help centre" switch in Settings, **off** for a new workspace. While off, the subdomain keeps
  Release 3's simple "Contact us" and "Sign in" page (§1g), and editors can preview the help centre while signed in.
  An admin can turn it off again at any time.
- **Branding**: logo and brand colour only. "Powered by ChatNow" in the footer, linking to `chatnow.help`; the Pro plan
  removes it with the widget's (Go-live). Custom domains after go-live.
- **Search**: a results page with full-text search per language, title matches weighted higher, and a category
  filter. As the visitor types, up to 5 article titles after a 400 ms pause and at least 3 characters. No search
  operators.
- An article page lists the other articles in its section, up to 10. No "related" guesses, recently viewed list,
  follows or subscription emails, community forum (never) or public customer profiles.
- **No public comments.** A visitor who votes "No" can add a plain-text comment of up to 1,000 characters that only
  editors see (KB-07).
- **Cookies and tracking** (§8 q12): no Google Analytics or any other third-party script, ever, and no way for a business
  to paste tracking code in. The only cookie is a signed-in customer's session, strictly necessary, so **no cookie
  banner**.
- **Privacy**: votes, views and "No" comments store no customer and no login, so erasure and export (PRV-01, PRV-02)
  have nothing to include. The IP address behind a vote or view is kept only as a one-way hash, deleted after that day.

**Agents' side** (KB-08)

- KB-08 stands: search from the reply box; insert as a link in the customer's language or as editable text; a warning
  when a public reply links to an agents-only article; drafts never offered; each use recorded.
- **Create an article from this ticket**, for agents with "Can edit the help centre": a new draft with the ticket's
  subject as title and the agent's latest public reply as body, both editable. A section must be picked before
  publishing. The draft remembers its ticket (editors only); the ticket's history gets "Article drafted: <title>".
- **Article requests**, a list in the help centre's editor screens with a count beside its name, never tickets (our
  tickets need a customer with an email, §1d, and customers and staff are kept apart, §1e):
  - **Request an article**: any agent, from a ticket, with a topic (at most 150 characters) and an optional note.
  - **Flag an article**: any agent, from the article panel or the article page, with a required note saying what's
    wrong; marked "Fix", linking the article and the ticket.
  - An editor closes each as Done (linking the article) or Dismissed. No emails.
- Automatic article suggestions come only with Release 9's AI drafts (AI-02).

**Reports**

- **Release 8**: each article in the editors' list shows its views, its Yes and No votes and its "No" comments. Views
  count once per IP address per article per day, like votes.
- **Release 11**: "Searches with no results" (recorded from Release 8, KB-05) joins the reports dashboard.

**Other releases**

- **Release 3**: a customer can **"Mark as solved"** an open request in the portal; the history says "Solved by
  customer", and a later reply reopens it as Open (§1e).
- No email after a web form request suggesting articles; automatic emails keep fixed wording until Release 7.

**Out** (revisit only if customers ask)

Article-level visibility and custom audiences; a "require sign-in" switch; nested sections; an article in several
sections; date or alphabetical sorting; labels and content tags; accordions, tabs and raw HTML; reusable content
blocks; scheduled publishing; article owners and verification; follows; related-article guesses and recently viewed;
public comments; public profiles; third-party analytics; an article-suggestion email. Never: a community forum.

---

## 1j. Release 2 ticket decisions (owner, 22 Dec 2026)

Settled while writing the Release 2 tickets (#75 to #94). These replace §1a, §1e and the Release 2 spec (#73) where
they differ.

- **Phone numbers**, for staff and customers alike: a country dropdown on the left, the number on the right, checked
  against that country's format. Error: "Enter a valid phone number". The country pre-selected is the one the
  visitor's IP address comes from, or United Kingdom when unknown.
  *(owner, 23 Dec)* The dropdown shows the country's flag and code (🇬🇧 +44), never its name; the list it opens names
  them, "United Kingdom (+44)". A saved number shows beside it without the code, "020 7946 0000"; where no dropdown is
  beside it, as in a ticket's customer panel, it keeps it: "+44 20 7946 0000".
- **A subdomain that doesn't exist**: "There's no helpdesk at this address", as the field's error and as the page.
- **An unfinished sign-up's subdomain**: sign-in works there and leads to the holding page (D16 kept; the spec's
  "unverified answers not found" doesn't apply to signing in).
- **Vercel previews** have no subdomain per workspace: there only, the "enter your subdomain" page remembers the
  choice in a cookie.
- **Subdomain reminder limits**: per address a one-minute wait and 3 in 24 hours, past which the page gives its usual
  answer; per IP 5 presses an hour, then "That's too many tries for now. Try again in an hour."
- **Times on tickets** are in the workspace's time zone until personal time zones (Release 4).

---

## 1k. Release 3 decisions (grilling, 24 Dec 2026)

These replace §1a to §1j and Slices 3 and 4 where they differ. The grilling is in rounds; a line marked **open** is
still being settled.

**Name and domain** (answers §8 q1)

- The product is **ChatNow** and its domain is `chatnow.help`, for good: no longer a working name or a test domain.

**Three parts, each with its own spec and tickets, built in this order**

- **3a, Email both ways on the built-in address, and the web form**: the Settings page, what a subdomain opens, the
  web form with email confirmation and a bot check, the receipt and reply emails, emails to staff, and the basics of
  receiving: an email to the built-in address becomes a ticket, a reply threads onto its ticket and reopens it, and
  automatic replies and loops are held. So a customer who answers a reply email always reaches the ticket.
- **3b, Make it yours**: a business's own sending domain, forwarding from its own support address, CCs, marking
  as spam and suspending customers, attachments, asking a customer for their details.
- **3c, Customer portal**: customer logins, my requests, reply, mark as solved, personal time zone.

**Services**

- **Email: Resend both ways**, kept behind one adapter. It receives any address at a domain pointed at it and hands
  each email to us by webhook. Postmark is dropped. Two things follow:
  - ~~Email for a UK-region workspace passes through Resend in Ireland and is kept there for 30 days.~~ *(Wrong: Resend
    keeps it in the United States, so email moves to Amazon SES before go-live: §1l, 26 Dec.)* The privacy page
    and DPA say so before go-live (§1d's promise covers what is **stored** in the workspace's database).
  - Resend's Pro plan allows 10 sending domains. **Once more than 10 businesses send from their own domain we move
    to Amazon SES**, which is much cheaper; nothing may depend on a feature only Resend has.
- **Attachments: Vercel Blob**, two private stores, Frankfurt and London, picked by the workspace's data region.
  The owner creates both stores before the first attachments ticket merges.
- **Vercel stays on the Hobby plan until go-live.** Its scheduled jobs run once a day at most, so nothing in
  Release 3 may need a job that runs more often. Moving to Pro is a Go-live question (`docs/ROADMAP.md`).

**Addresses**

- Every workspace has a **built-in address**, `<subdomain>@mail.chatnow.help` (Acme's is `acme@mail.chatnow.help`),
  from the moment it is verified. Email sent to it becomes a ticket. It follows a change of subdomain, and the old
  address keeps receiving for the same 90 days as the old subdomain redirects (§1g).
- **Own domain is optional.** A new workspace's emails to customers go from its built-in address at once:
  "Acme Support <acme@mail.chatnow.help>". Until the business verifies its own domain, a workspace can send at most
  **100 customer emails a day**, which protects the shared domain from someone who signs up to send spam.
- **What counts** *(round 8)*: the 100 counts only emails an agent causes: public replies and, from 3b, "ask for
  details". The automatic ones, the confirm email and the receipt, have their own limit of **200 a day** per
  workspace, so nobody can use up a business's replies by filling in its form. Past the 200, a form request is held
  with no confirm email, and an emailed ticket is still made but gets no receipt. ~~Both counts start again at
  midnight in the workspace's time zone.~~ *The 100 start again at midnight UTC, whatever the workspace's timezone, so
  changing the timezone can't start the count early, and so that it starts again when Resend's own daily quota does
  (owner, 25 Dec; https://resend.com/docs/knowledge-base/account-quotas-and-limits). So do the 200 (owner, 25 Dec,
  #145).* "37 used today" in Settings counts the replies.
- **Send from your own domain** (3b): a section of Settings, Email, where the owner or an admin enters the domain,
  sees the DNS records to add, and presses "Check now"; ChatNow does the checking and shows what is still missing.
  One domain per workspace. Once it passes, emails go from the business's own address and the daily limit goes.
  Whether a paying business must do this is a Go-live question.
- **Sender name**: its own field in Settings, Email, pre-filled with "<workspace name> Support", at most 60
  characters.

**Messages**

- **Plain text stays** (amends §1d's "rich text comes with email"). Agents write plain text, sent as a simple, tidy
  email. An incoming email is shown as its text, with quoted history removed and inline pictures kept as
  attachments. Formatting in the reply box, and showing an email's own formatting, wait for Release 5.
- **No editable signatures** (amends WS-07, Slice 3): a reply ends with the agent's first name and the sender name
  (§1g). Company and personal signatures arrive with editable email wording in Release 7.

**Emails that go out by themselves**

- To customers: a **receipt** ("we've got your request", with `[#101]`) for a ticket that came from the web form or
  by email, and **every public reply**. No receipt for a ticket a staff member types in, and no separate "solved"
  email (amends Slice 3's "on receipt, public reply and solve").
- To staff: a new ticket and each customer reply email the assignee, or every staff member when the ticket is
  unassigned, but only those who switched it on in "Your details". **The switch is off by default** *(owner, round
  6)*: ChatNow itself is where staff learn about tickets. One switch covers all three emails (new ticket, customer
  reply, bounce). Until the bell exists, the owner can switch the emails on.
- **The bell** *(owner, round 7)* arrives in **Release 4**, with the team (it moves the ticket notifications of
  WS-06 forward from Release 6). It lists, for the assignee: a new ticket, a customer reply, and a reply that
  couldn't be delivered. An unassigned ticket notifies every staff member. It refreshes when a page opens and about
  once a minute; instant arrives with chat (Release 6). It is personal: an owner or admin is not notified about a
  ticket assigned to someone else. They see every assignee's tickets in the inbox, as now; there is still no home
  dashboard (C3b). The bell's details are for the Release 4 grilling.

**Sending** (amends EML-03's five attempts)

- **A reply email** holds only the new reply: no earlier messages, since the customer's mail app threads them.
  Subject "Re: <ticket subject> [#101]". It ends with the agent's first name and the sender name. From 3c it also
  links to the request in the portal.
- **When an email can't be handed to Resend**, we try three times within a few seconds. If all three fail, the reply
  shows that it wasn't sent, with a "Send again" button. Retries on a schedule (1, 5, 15, 30 minutes) come back at
  go-live, with Vercel Pro. "Send again" goes to the address the ticket's customer has now, so a corrected address
  works and a ticket moved off the wrong person never emails them *(owner, 24 Dec, #142)*.
- **A bounce** (the address doesn't exist, or the mailbox refuses it): the reply shows that it couldn't be delivered,
  the ticket goes back to Open, and the assignee is emailed as for a customer reply.
  *(Owner, 25 Dec, #151: after an address has bounced, Resend refuses to send to it and says "suppressed": to us that is a
  bounce too. On a deleted ticket only the reply's line changes: its status, history and updated time stay.)*
- **Emails to staff** carry the customer's message in full and an "Open ticket" button, and come from ChatNow
  itself. Replying to one does nothing in Release 3, and the email says so. Nobody is emailed about something they
  did themselves.

**Web form** (WEB-01, extends §1g)

- Fields: first name and surname (both required, at most 50 characters each as for staff, saved as the customer's
  one name, "Tom Baker": customers keep a single Name field, whose limit grows from §1d's 100 characters to 101 so
  the longest pair fits), email, subject (1 to 250) and message (1 to 20,000), the limits of New ticket.
  Attachments join in 3b, custom fields in Release 5.
- **Nothing typed is lost**: the form keeps what was typed through any error or reload. It is kept in that browser
  tab only and cleared once the request is sent. A failed bot check is tried again in place, with no reload.
- **Confirming**: the emailed link works once, for the 7 days the request is kept. Opening it creates the ticket,
  shows the reference and sends the receipt. One click does it: a company mail scanner that opens links may send
  the request before the person clicks, which is accepted, since they asked to send it.
- **One more thing** *(owner, round 6)*: the page the link opens also asks for a phone number, optional, with the
  country dropdown of §1j, whenever the customer has none saved, new customer or not. It shows on any opening of the
  link, for the 7 days, until a number is saved. It never shows details already saved. The form's name fills an
  empty customer name but never replaces one a staff member saved. The page is the same for every business, with no
  off switch; choosing what it asks arrives with custom fields (Release 5).
- **Limits**: 10 submissions per IP per minute; at most 3 confirmation emails per address per 24 hours, past which
  the page looks the same and the request is held with no email sent. A hidden trap field catches simple bots.
  *(owner, 25 Dec, #145)* Past the 200 automatic emails a day the page looks the same too, and the confirm email never
  goes, not even the next day: the request can only be let through from the Held list, so a flood can't use up the next
  day's 200. A confirm email that failed and waits for the daily job counts towards both limits, so a flood while Resend
  is down can't pile up either.
- **A bot check on the form page** *(owner, 24 Dec)*: **Cloudflare Turnstile** (WEB-01), checked on the server.
  Chosen over Google reCAPTCHA because it is free, usually shows no puzzle, and its terms use visitor data only to
  detect bots; reCAPTCHA sets a Google cookie, against "no third-party trackers" (§4) and "no cookie banner" (§1i).
  The owner creates a free Cloudflare account and adds its two keys in Vercel before the ticket merges; the privacy
  page names Cloudflare before go-live. Its box sits above the "Send request" button: it ticks itself for most
  people and asks for a click when it isn't sure *(confirmed over Google's again, round 6)*.
  *(owner, 25 Dec, #145)* Cloudflare's box is on the live site only, whose two keys are set in Vercel for Production.
  Locally, in CI and on previews a stand-in tick box, "I'm not a robot", takes its place. Without its keys the live site
  refuses every send with "We couldn't check you're not a robot. Try again in a moment."; none goes through unchecked.

**What a subdomain opens** (extends §1g)

- For a signed-out visitor: the workspace name as the title, a "Contact us" button leading to the form on its own
  page, "Sign in" at the top right (the agent sign-in until 3c adds the customer one), and "Powered by ChatNow" in
  the footer. No logo or brand colour until Release 8.

**Settings in 3a** (extends §1g)

- Two pages: **Workspace** (name, subdomain, data region read-only, time zone) and **Email** (built-in address,
  sender name; own domain from 3b). Built for the owner, the only staff member until Release 4; the read-only view
  for admins arrives with roles.
- **Changing the subdomain**: the owner re-enters their password; the naming rules and availability check of
  sign-up apply. It takes effect at once: everyone is signed out and signs in at the new address, and every staff
  member is emailed. The built-in address changes with it, for sending and receiving, at once; the old address keeps
  receiving, and the old subdomain keeps redirecting and stays reserved, for 90 days. The owner can switch back to
  it. At most 2 changes in any 30 days.

**Receiving** (EML-01, EML-02; 3a)

- **Which ticket an email joins**: first by the email's own reply headers, then by `[#101]` in the subject, and
  only when the sender is that ticket's customer (or, from 3b, one of its CCs). A reply from anyone else, such as a
  colleague the customer forwarded it to, becomes a new ticket from that person, with a history line naming the
  ticket it answered. A reply to a deleted ticket becomes a new ticket.
  *(Owner, 25 Dec, #149: a reply to a deleted ticket gets the same history line; its number is a link until that ticket
  is gone for good, then plain text. A new ticket made from a reply loses the "Re:" and the other ticket's "[#101]" from
  its subject, and its sender gets the usual receipt; only a reply that joins its ticket gets none. Quoted earlier
  messages are removed only from an email that answers one of the workspace's tickets: any other email, and every
  forward, is kept whole. Every message a customer sent by email says "By email", not only a ticket's first, so that
  other ways to write in, such as WhatsApp and iMessage, can say theirs later.)*
- **An email to an address no workspace owns** (a mistyped built-in address, or an old one after its 90 days) is
  dropped with no answer *(round 8)*: answering strangers would let spammers use ChatNow to send mail to forged
  senders.
- **An email with gaps still becomes a ticket** (every field stays required on the web form, where we can ask): a
  missing sender name becomes the part of the address before the @, a missing subject "(No subject)", an empty
  message "(No message)". The customer's name is otherwise the sender's display name. An email longer than 100,000
  characters is cut there, with a note saying so.
  *(Owner, 25 Dec, #148: the note is "This email was cut at 100,000 characters." An email that has only a formatted
  (HTML) version shows its words as plain text, and "(No message)" is only for one with no words in either. A subject
  past 250 characters is cut to 250, ending "…", and a sender's name past 100 to 100, ending "…"; what was cut is
  written whole at the top of the message, the subject, then the name on the next line, then an empty line.)*
- **Held automatically**: automatic replies (out-of-office), delivery-failure notices, anything from the workspace's
  own addresses, email from a staff member's address (reason "From a staff member": creating tickets by forwarding
  waits until customers ask), and a sender past 20 emails in an hour (a loop). No receipt is ever sent in answer to
  held or automatic mail.
  *(Owner, 25 Dec, #150: "Automatic reply" is any email whose headers mark it as automatic or as bulk: out-of-office
  replies, systems' notifications and most newsletters. One marked only as a mailing list still becomes a ticket, because
  Google Groups puts that mark on every customer email it forwards. Every email from a sender counts towards the 20, held
  ones too, so a loop stays stopped. The receipt and the web form's confirm email carry the standard mark
  "Auto-Submitted", so that other systems don't answer them; agents' replies don't.)*
- **No automatic spam filter in Release 3.** Resend gives no spam score, and mail forwarded from Gmail or
  Microsoft 365 is already filtered; "Mark as spam" is the tool. A filter is a Go-live question (Amazon SES has one).

**Held messages** (renames the "suspended queue" of EML-04, §1e and §1g)

- The queue of messages waiting is called **Held**: a web form request not yet confirmed, an automatic reply, a
  mail loop, and from 3b spam and mail from a suspended customer. **Suspended** is kept for customers only.
- **The Held list**: seen by the owner, and admins from Release 4; never agents. Each row shows the sender, subject,
  reason and time, with "Make a ticket" and "Delete". Unconfirmed form requests are kept 7 days (§1g), everything
  else 14, then deleted for good by the daily job. Letting a form request through sends its receipt. Where the list
  sits in the inbox is for the design session. *(Decided: the Status menu. See "Design session for 3a's screens" below.)*

**The business's own address and domain** (3b)

- In Settings, Email, the owner or an admin adds a support address (`support@acme.com`) and is told to forward its
  mail to the built-in address. "Send test email" reports whether the forward arrived. Up to 5 addresses can
  forward in.
- The one address replies come from must be on the verified domain **and** have passed the forwarding test, or
  customers' answers would vanish into the old mailbox.
- **When a verified domain breaks** (its DNS records are removed), sending falls back to the built-in address with
  its daily limit, the owner is emailed, and Settings shows which record is missing. The owner or an admin can also
  remove the domain on purpose, with the same result.

**CCs** (TKT-05; 3b)

- People a customer copies in on an email become CCs on the ticket, each a customer record, created if new. Agents
  add and remove CCs from the reply box. At most 10 per ticket.
- CCs are copied on every public reply, not on the receipt. A CC's reply joins the ticket and reopens it. CCs never
  see the ticket in the portal (§1e).

**Mark as spam and suspending** (extends §1e; 3b)

- Whoever may delete tickets can mark one as spam: the ticket is deleted and its customer suspended. An Undo bar,
  as for deleting; Undo restores the ticket and lifts the suspension.
- The customer's page shows "Suspended" with "Lift suspension", and a "Suspend customer" button suspends without a
  spam ticket. Their other tickets stay as they are. Anything new from them is held, and they are sent nothing.

**Attachments** (TKT-04 as amended by §1h; 3b, the portal in 3c)

- On agent replies and internal notes, incoming emails and the web form. The types, 50 MB a file, 10 per message
  and 5-minute private links are as decided.
- **Outgoing**: files travel as real email attachments, up to 20 MB in total for one reply; over that the agent is
  told before sending. Once the portal exists, bigger files become a link to the request.
- **Incoming**: a file that is too big or of a type we don't allow is left out, and the message lists what was left
  out and why (§1g). Pasted pictures are kept as attachments; inline images under 5 KB (signature logos) are dropped.
- Pictures show as thumbnails, other files as a name and size. An attachment can't be deleted until Release 10.

**Customer portal** (WEB-03, WEB-05, extends §1e, §1g and §1i; 3c)

- **Words**: customers see "requests"; staff see "tickets".
- **Getting a login**: "Sign up" on the customer sign-in page asks for name, email and password, then sends a link
  that works for 24 hours, as for staff. Anyone may sign up; a customer record is made on confirming if none exists,
  and someone who already wrote in then sees their earlier requests. Every receipt and reply email carries a "View
  your request" link, which leads to sign-in or sign-up with the email filled in. Forgot password as for staff
  (60-minute link). Unfinished sign-ups are deleted after 7 days. Nothing ever reveals whether an email has a login.
- **Sign-in protection** is the staff rule (§1a): 5 wrong passwords lock the login for 15 minutes, with an email at
  each lock; 20 failed sign-ins per IP per 15 minutes.
- **Customer logins are stored in the workspace's own database**, in its data region, apart from staff logins
  (ADR-0007).
- **My requests**: the subject, reference, status ("Open", "Awaiting your reply", "Solved": Slice 3) and last
  update, most recently updated first. Tickets a staff member created for the customer are included; CC'd and
  deleted ones are not.
- **A request page**: the public messages only, oldest first, with a reply box. Never internal notes or history
  lines.
- **New request**: a button opens the form with their name and email filled in. No confirmation email and no bot
  check, since they are signed in.
- **A reply in the portal** behaves exactly like a reply by email: it joins the ticket, reopens it by the rule
  below, and emails staff. The customer gets no copy by email. Replying to a Solved request is allowed.
- **Mark as solved** (§1i): a button on any request not yet solved, with no confirm dialog. The request then shows
  as solved, with a line saying a reply reopens it. Staff are not emailed.
- **Profile**: name, time zone and password. Not their email (a second email arrives with merging customers,
  Release 5), and no "delete my account" until Release 10.
- **What staff see**: the customer page gets one line, whether the customer has a login and since when. "Verify
  now" and "Resend verification" (§1f) are dropped: a customer can send themselves a new link.
- **A suspended customer** can still sign in and sees their old requests. Anything new they send is held and looks
  sent to them, so nothing tells them they are blocked.

**Who may write in**

- Anyone can email or use the web form, and an unknown sender becomes a new customer. Suspending a customer (§1e)
  is the only block. Access modes (TEN-05) and allow and block lists (EML-05) wait for Release 7.

**A customer's reply and the ticket's status** (extends §1e)

- Pending, Solved and **On-hold** become Open, keeping the assignee. **New stays New.**

**Wording for part 3a** (round 5; 3b's and 3c's wording is settled when each is specced)

Examples use the workspace Acme, the sender name "Acme Support", the customer Tom Baker (`tom@example.com`), the
agent Aisha and ticket #101, "Where is my parcel". The layout of 3a's new screens (Settings, the subdomain page, the
web form, the Held list, the delivery line on a reply) is for a short design session before 3a's spec; the words
below stay. *(Held on 24 Dec: `docs/DESIGN.md` "Release 3a screens", and the block after this one.)*

- **Confirm email**: subject "Confirm your request to Acme Support". Body: `You wrote to Acme Support about "Where
  is my parcel". Confirm your email address to send your request:`, a button "Send my request", then "The link works
  for 7 days, once. If this wasn't you, ignore this email and nothing is sent."
- **Receipt**: subject "Where is my parcel [#101]", with "Re: " in front when the ticket came by email. Body: "We've
  got your request and we'll reply by email." then "Your reference is #101. To add anything, reply to this email."
  Signed "Acme Support".
- **Reply email**: subject "Re: Where is my parcel [#101]". Body: the reply, then "Aisha" and "Acme Support" on two
  lines.
- **"Powered by ChatNow" on emails** *(owner, round 6)*: a small last line on the confirm, receipt and reply
  emails, linking to `chatnow.help`: only the word "ChatNow" is the link, and an email's plain-text version writes it
  on one line, "Powered by ChatNow: https://chatnow.help" *(owner, 24 Dec, #142)*. A switch in Settings, Email turns it off: `Show "Powered by ChatNow" on
  emails`, on by default. The subdomain's page and the web form always show it. Whether switching it off needs the
  Pro plan is a Go-live question, as for the chat widget (§1h).
- **Subdomain changed**, to every staff member: subject "Acme's helpdesk has a new address". Body: "<Owner's name>
  changed the subdomain from acme to acme-help." then "Sign in at acme-help.chatnow.help. The old address takes you
  there for 90 days." then "Your helpdesk's email address is now acme-help@mail.chatnow.help. The old one keeps
  receiving for 90 days."
- **Web form**: title "Contact Acme"; fields "First name", "Surname", "Email", "Subject", "Message"; button "Send
  request", "Sending request" while busy. Errors: "Enter your first name", "Enter your surname", "Use 50 characters
  or fewer", "Enter a valid email address", "Enter a subject", "Use 250 characters or fewer", "Enter a message",
  "Keep it under 20,000 characters".
  The bot check box not ticked: "Tick the box to show you're not a robot". Past the limit of 10 sends a minute from
  one internet address *(owner's words, round 6)*: "There are too many people trying to send us a message from your
  location. Try again in a minute." The bot check can't be reached: "We couldn't check you're not a robot. Try
  again in a moment."
- **After sending the form**: title "Check your email to send your request"; "We sent a link to tom@example.com.
  Your request is sent when you open it. The link works for 7 days."
- **When the confirm email can't be handed to Resend** *(owner, 25 Dec, #144)*: after the usual three tries the request
  is kept all the same, so the sender never has to send it twice. The page has the same title and says "Our email isn't
  working right now, so your link to tom@example.com may take a day or so to arrive. We've kept your request: you don't
  need to send it again." The daily job sends the link once Resend is back, and its 7 days count from then; a request
  whose link still hasn't gone 7 days after it was sent is given up.
- **The confirm email's plain-text version** has the bare link on its own line where the button is *(owner, 25 Dec,
  #144)*.
- **A customer name past 101 characters** is refused with "Use 100 characters or fewer": the round number stays *(owner,
  25 Dec, #144)*.
- **The link, opened**: title "Request sent"; "Your reference is #101. We'll reply by email to tom@example.com."
  When the customer has no phone number saved, then: heading "One more thing"; field "Phone number (optional)"
  with the help "In case our emails don't reach you, we'll call or message you instead."; buttons "Save number" and
  "No thanks"; after saving, "Thanks, we've saved your number."; error "Enter a valid phone number" (§1j).
  *(owner, 25 Dec, #146)* Save number with nothing typed gives that same error; while saving, the button says "Saving".
  A number saved meanwhile, by staff or in another tab, is never replaced: the card just goes away, with no message.
- **The link, opened again**: title "Request sent"; "This request was already sent. Its reference is #101.", with
  "One more thing" below it while no number is saved.
  **An old or unknown link**: title "This link no longer works"; "Send your request again." with a "Contact us"
  button.
- **The subdomain's page**: title "Acme", the line "How can we help?", a "Contact us" button, "Sign in" at the top
  right, "Powered by ChatNow" in the footer.
- **On the ticket** *(changed by the owner, 27 Dec, #250)*, beside each public reply's date and time, a mark whose
  details say one of: "Sending"; "Emailed to tom@example.com" (a grey tick); "Delivered to tom@example.com" (the tick
  turned green: their mail server took it); "Not sent"; "Not sent: today's limit of 100 emails is used up"; "Couldn't be
  delivered to tom@example.com"; "Not emailed" (replies from before Release 3, and the sample customer). Only a reply that
  wasn't sent also has a line under it, in the same words, with "Send again". Toasts, gone after 5 seconds, say "Emailed
  to tom@example.com", "Not sent" with its reason, and "Couldn't be delivered to tom@example.com" (several: "… to
  tom@example.com and sam@example.com"); none when the tick turns green. Nothing stands under the reply box unless the
  reply won't be emailed. The first message is labelled "By email" or "From the web form". History lines:
  "Tom Baker replied, so status changed from Pending to Open" and "A reply couldn't be delivered, so status changed
  from Pending to Open".
- **The Held list**: called "Held" (in the Status menu, see "Where Held sits"); buttons "Make a ticket" and "Delete"; each row ends "Deleted for good in N
  days"; empty, "Nothing is held." Reasons: "Waiting for the sender to confirm", "Automatic reply", "Delivery
  failure notice", "From one of your own addresses", "From a staff member", "Too many emails from this sender".
- **Settings, Workspace**: title "Settings"; menu "Workspace" and "Email"; "Back to inbox". Fields "Workspace
  name", "Subdomain" with "Change subdomain", "Data region" with "Can't be changed", ~~"Time zone"~~ "Timezone"; "Save
  changes", then "Changes saved". *(Owner, 24 Dec, #140: the field is "Timezone", one word, here and on sign-up, whose
  label, "Choose a timezone" and "Choose a timezone from the list" stay as they are. While saving: "Saving". While the
  page opens: "Loading your settings…".)*
- **The Change subdomain dialog**: "Your helpdesk moves to the new address straight away. Everyone is signed out
  and signs in there. The old address takes people to the new one for 90 days, and your helpdesk's email address
  changes with it." Fields "New subdomain" and "Your password"; button "Change subdomain", "Changing subdomain"
  while busy. Errors: "That subdomain is taken", "That password is wrong", "You've changed the subdomain twice in
  30 days. You can change it again on 23 Jan 2027."
  *(Owner, 25 Dec, #152: an empty password says "Enter your password". Typing the subdomain they already have says "That's
  already your subdomain", with no Available or Taken pill, and uses up no change. A wrong password here counts towards
  the account lock like one at sign-in: 5 in a row, sign-in's included, lock the account for 15 minutes and send the usual
  "Your account was locked" email. The owner stays signed in, and the dialog says "This account is locked for 15 minutes
  after too many wrong passwords." In "Your recent sign-ins" each wrong try is a "Wrong password" line, and the change
  itself shows as "Signed out: subdomain changed".)*
- **Settings, Email**: "Your helpdesk's email address", `acme@mail.chatnow.help`, with "Copy" and the help "Email
  sent to this address becomes a ticket, and your replies come from it." "Sender name", with the help "The name
  customers see on your emails." The limit: "You can email customers 100 times a day. 37 used today."
  *(Owner, 25 Dec, #153: until the owner types a sender name of their own, it is "<workspace name> Support" and follows
  the workspace's name, also after the page was saved with it untouched; untouched, it is accepted even over 60
  characters. Renaming the workspace then asks first, in a dialog: "Change the sender name too?" / "The name customers
  see on your emails will also change, from Acme Support to Bolt Support." / "Proceed" / "Cancel". Proceed saves both;
  Cancel saves nothing and keeps what was typed. A sender name the owner typed stays, and nothing is asked.)*
- **The switch in "Your details"**, off by default: "Email me about new tickets and customer replies". It covers
  the bounce email too.
- **Emails to staff about tickets**. New ticket: subject "New ticket #101: Where is my parcel"; body "Tom Baker
  (tom@example.com) wrote:" then the message. Customer reply: subject "Tom Baker replied on #101: Where is my
  parcel"; the same body. Bounce: subject "Your reply on #101 couldn't be delivered"; body `Your reply on #101,
  "Where is my parcel", couldn't be delivered to tom@example.com. Check the address is right. The ticket is Open
  again.` Each has an "Open ticket" button and ends "You can't answer by replying to this email. To stop these
  emails, open Your details."
  *(Owner, 26 Dec, #154: "The ticket is Open again." is left out when the bounce didn't reopen the ticket, as it was New or
  already Open. A customer with no name is their address, once: "tom@example.com wrote:". "Your details" is plain words, not
  a link. A signed-out staff member who opens a ticket's link, from an email or anywhere else, lands on that ticket once
  they have signed in, not on the inbox.)*

**Design session for 3a's screens** *(owner, 24 Dec; where things sit is in `docs/DESIGN.md` "Release 3a screens")*

- **Where Held sits**: the last choice in the inbox's Status menu, under Deleted tickets, for the owner only (and
  admins from Release 4). Choosing a row opens the whole message, so it can be read before deciding; "Make a
  ticket" and "Delete" are on the row and above the open message.
- **Delete on a held message** deletes it for good at once: no dialog and no Undo. A customer whose form request
  was deleted sees "This link no longer works" when they open their link.
- **Make a ticket** handles the message as if it had never been held. An email that answers a ticket, from that
  ticket's customer, joins it and reopens it by the usual rule; anything else becomes a new ticket, whose history
  says "Priya Shah made the ticket from a held message". Either way that ticket opens. A form request let through
  still sends its receipt; a held email never gets one. Busy labels: "Making ticket", "Deleting". With no message
  chosen: "No message open." / "Choose one from the list." *(Owner, 25 Dec, #147: a form request's ticket has both
  history lines, "Tom Baker created the ticket from the web form", then Priya's. A message its sender confirmed
  meanwhile opens its ticket; one that is gone just leaves the list. While one opens: "Loading this message…".)*
- **The Settings icon** is at the bottom of the rail, above the avatar; on a phone, under More.
- **Switching back to the old subdomain counts** as one of the 2 changes in any 30 days. It is done in the same
  dialog, by typing the old subdomain, which only its own workspace can take while it is reserved.
- **The Change subdomain dialog** is titled "Change subdomain" and has a "Cancel" button. At the limit it shows
  only the limit sentence and "Close". After a change the owner lands on the new address's sign-in page with "Your
  subdomain is now acme-help. Sign in to carry on."
- **A ticket a customer started** says how it came: the header reads "#101 · created 24 Dec from the web form" or
  "#101 · created 24 Dec by email", and its first history line "Tom Baker created the ticket from the web form" or
  "Tom Baker created the ticket by email".
- **A reply from someone who isn't the ticket's customer** becomes a new ticket with the history line "Sam Lee sent
  this in reply to ticket #101", the number a link to that ticket.
- **Under the reply box**: nothing as a rule *(owner, 27 Dec, #250; it said "Emailed to tom@example.com")*. When today's 100 are used up:
  "Today's limit of 100 emails is used up. Your reply is saved, and you can send it again tomorrow." On the sample
  ticket: "Replies to the sample customer aren't emailed."
- **Small wording**: Sender name errors "Enter a sender name" and "Use 60 characters or fewer". After "Copy" the
  button reads "Copied" for 2 seconds. An email cut at 100,000 characters ends "This email was cut at 100,000
  characters." ~~Sign-up's label "Timezone" becomes "Time zone", as in Settings.~~ *(Kept as
  "Timezone", one word, on both: owner, 24 Dec, #140.)*
- **Browser tab titles**: a customer's pages end with the business, not ChatNow: "Acme", "Contact Acme", "Check
  your email · Acme", "Request sent · Acme", "This link no longer works · Acme". Settings is "Settings · ChatNow".

**Asking a customer for their details** *(owner, rounds 6 and 7; 3b)*

- Customers who write in by email never see "One more thing". Until 3b an agent asks for the number in a reply and
  types it in.
- **The button** is on the customer's page, for any agent, when no phone number is saved and the address is known
  to be theirs: they have opened a web form link, or we have received an email from it, or (from 3c) they have a
  login. A customer a staff member typed in, who has never written, gets no button.
- **What it sends**: an email from the business with one button. The link works for 7 days, once. The form asks
  only for what is missing: the phone number, plus the name when the saved one is just the start of their email
  address. It never shows saved details.
- **Limits**: one ask per customer every 7 days, and the customer's page shows "Asked for details on 24 Dec 2026".
  It counts towards the 100 emails a day and is never sent to a suspended customer. Its wording is settled when 3b
  is specced. *(Settled: §1l "Wording for part 3b".)*

## 1l. Release 3b decisions (grilling, 26 Dec 2026)

These replace §1a to §1k where they differ. The grilling took six rounds, and nothing is left open; 3b's wording and
screens were settled in its design session on 26 Dec: the last two blocks of this section, and `docs/DESIGN.md`
"Release 3b screens". The spec is issue #183 and its tickets #184 to #207.
What Resend and Vercel Blob allow was checked against their own documentation on 26 Dec 2026.

**Build order** *(rounds 1, 2 and 6)*

- **The app and the logins move to London**, then mark as spam and suspend, then **the move of email to Amazon**,
  then CCs, then attachments, then "Ask for details", then support addresses that forward in, then the own domain.

**Names** *(round 1; in `CONTEXT.md`)*

- **Support address**: one of the business's own addresses that forwards in (`support@acme.com`), up to 5.
  **Reply address**: the one support address replies come from. **Own domain**: never "custom domain" or "sending
  domain". **CC**: a person copied on a ticket, who is a customer record.

**Where Resend keeps data** *(round 1; corrects §1k "Services")*

- Resend sends from Ireland but keeps its account data, email details and logs in the United States, whatever region
  is chosen (https://resend.com/docs/dashboard/domains/regions). §1k's "kept there for 30 days" in Ireland was wrong.
- **So email moves to Amazon SES** *(owner)*, no longer tied to the tenth own domain. See "Amazon for email and
  files" below.

**Amazon for email and files** *(owner, round 2; amends §1k "Services"; prices checked 26 Dec 2026)*

- **Email moves from Resend to Amazon SES now** *(built now; the live site moves at go-live, "Built and tested now, live at
  go-live" below)*, right after "Mark as spam and suspend" and before any other email
  work in 3b, so that CCs, incoming files, support addresses and the own domain are each built once and no business
  ever redoes its DNS records. About four tickets: send, receive, bounces, switch over. Resend's paid plan is never
  bought.
- **Why**: about $0.10 per 1,000 emails each way with no monthly fee (Resend Pro: $20 a month, 10 domains); 10,000
  own domains at no charge each; it sends and receives in London and Frankfurt; a bounce names each address that
  failed; every incoming email has a spam and a virus verdict.
- **What it costs us**: Amazon must approve the account before it emails strangers (first answer within 96 hours);
  it hands over each email raw, so ChatNow reads emails itself, with one new library; and Amazon gives **no written
  promise** that email is handled only in the chosen region. The stored copy sits where we choose.
- **Attachments: Amazon S3**, not Vercel Blob: two private stores, London and Frankfurt, picked by the workspace's
  data region. About $0.024 per GB a month, no monthly fee, and nothing locks when a ceiling is passed (Vercel's free
  plan holds 1 GB in all and locks file storage for 30 days when it is passed). Cloudflare's storage can't keep files
  in the UK only.
- **Each workspace may store 1 GB of files until go-live** sets the plans' limits, so no test workspace runs up a
  bill. The guard is ours: Amazon has no limit and charges for each GB. At 1 GB *(round 4)* staff can't attach more,
  and the box says why; files on incoming email and the web form are left out, and the message lists them as left
  out because storage is full; Settings, Workspace shows a line, "Files: 310 MB of 1 GB used"; nobody is emailed.
- **Owner**: open the Amazon account **on the paid plan** (a free-plan account closes by itself after 6 months or
  when its credits run out), and ask for approval to send while spam and suspending are built.
- **Each workspace's email goes through Amazon in its own data region** *(owner, 26 Dec, after round 4; replaces
  round 3's "one region, Frankfurt")*: Frankfurt for an EU workspace, London for a UK one, for sending, receiving and
  Amazon's raw copy. An own domain is verified in that region. Amazon approves each region separately, so the owner
  asks twice. A domain's incoming email has one home, so UK and EU workspaces have built-in addresses at different
  mail domains.
- **The built-in address names its region** *(owner, round 5; amends §1k "Addresses")*: `acme@eu.mail.chatnow.help`
  for an EU workspace, `acme@uk.mail.chatnow.help` for a UK one. Every existing address changes. At the switch a UK
  workspace's address changes at once, and email to its old address is dropped with no answer, so nothing of theirs
  is stored in Frankfurt; no 90 days, since only test workspaces exist.
- **`mail.chatnow.help` stops receiving for everyone at the switch** *(round 6)*, EU workspaces included, with no
  90 days.
- **ChatNow's own emails come from `chatnow.help`** *(owner, round 5)*, as now (`accounts@chatnow.help`), with no
  region in the address. Emails to staff about tickets carry the customer's message, so they go through the
  workspace's own region; sign-in emails go through ~~London, where the logins are *(round 6)*~~ *the login's own
  region, where the logins now are (§1m)*.

**The app and the logins run in London** *(owner, rounds 5 and 6; amends ADR-0002; ADR-0009)*
*(Changed the same day, §1m: the app runs in London, and the logins are stored in each workspace's data region.)*

- **The app runs in the UK**, for every workspace: Vercel's free plan runs an app in one region only, and its paid
  plan sends a visitor to the nearest region, not to their workspace's.
- ~~**The accounts database moves to London with it**: logins, workspaces and sign-in history. Only test logins
  exist; they are copied across, so no test workspace is lost.~~ *(§1m.)*
- **Now**, as a small ticket of its own at the start of 3b, while only test data exists.
- **EU workspaces**: their customers, tickets and files stay stored in Frankfurt and their email goes through
  Amazon in Frankfurt, and the app that reads them is in London, until Release 12 adds an app region near each data
  region. It is what UK workspaces had until now, the other way round.
- **Owner**: ~~set the app's region to London in Vercel, and add the London accounts database's connection
  string.~~ *(Nothing for #184: the region is set in `vercel.json`. The main database comes with §1m's tickets.)*
- **Amazon's raw copy of an incoming email is deleted after 7 days** *(round 3)*: long enough to recover email if
  something of ours breaks.
- **Amazon's spam and virus verdicts are used from the day email moves** *(round 3; amends §1k "No automatic spam
  filter in Release 3")*: an email it marks as spam, or as carrying a virus, is held, each with its own reason, for
  14 days. "Make a ticket" recovers a mistake.
- Recorded in ADR-0008.
- **Built and tested now, live at go-live** *(owner, 27 Dec 2026, on #191; settles their note on #189, "I keep the primary
  email sender as resend")*: Amazon is the mail service ChatNow goes live with, for sending and receiving. Resend is only
  the free stand-in on the live site until then: fewer than 100 emails a day are needed. So the addresses that name a region
  stand, and so does ADR-0008. The setting `MAIL_SERVICE` picks the service, with no change of code: previews run on Amazon,
  and the live site leaves it empty, which means Resend and `acme@mail.chatnow.help`. "The switch" above is go-live, and
  Resend's code is removed after it.
- **Only Amazon's plain "fail" holds an email** *(#189)*: a verdict it isn't sure of, or couldn't reach, doesn't.

**The own domain** (extends §1k "Addresses" and "The business's own address and domain")

- **Three states**: (1) no own domain: emails go from the built-in address, 100 a day. (2) The domain is verified but
  no tested reply address is on it: still the built-in address and 100 a day, and Settings says what is missing.
  (3) Both: every email to customers (confirm, receipt, reply, "ask for details") goes from the reply address.
  Emails to staff stay from ChatNow.
- **In place of the 100 a day**: a safety ceiling of **1,000 agent emails a day**, since every workspace shares one
  mail account. Settings mentions it only when a business nears it. The 200 a day for confirm emails and receipts
  stay, whatever the domain.
- **A half-finished setup**: a domain not verified after 7 days is removed, and its owner is emailed. Amazon has
  room for 10,000 domains, so there is no "no room" case.
- **Which domains** *(round 2)*: a domain or a subdomain is accepted (`acme.com` or `help.acme.com`); the reply
  address must be at exactly the domain that was verified; free mail domains such as `gmail.com` are refused, and so
  is a domain another workspace has. The business's own mail stays where it is: the records only say that ChatNow's
  mail service may send for the domain.
- **Checking**: "Check now" shows each record as found or not found, and the page updates by itself while the check
  runs. When a verified domain stops being verified, sending falls back to the built-in address at once, and comes
  back by itself when the records return. The owner gets one email when it breaks and one when it works again. The
  daily job checks too.
- **DNS records** *(round 3)*: the business adds the 3 that prove the domain, and no more. If the domain has no DMARC
  record, Settings says so as advice and never blocks.

**Support addresses** *(round 2)*

- **Which one a customer wrote to** is always recorded, and shown on the ticket's first message ("By email to
  billing@acme.com") only when the workspace has more than one support address.
- **Forwarding isn't tested again by itself** after it passed. "Send test email" stays available at any time.

**Google's confirmation email** *(owner, round 1)*

- When a business sets Gmail or Google Workspace to forward its support address, Google first sends a confirmation
  email with a code to the built-in address. It is **caught and shown in Settings, Email, beside the address**,
  never made a ticket or held. Microsoft 365 sends none.

**CCs** (extends §1k "CCs")

- **Who becomes a CC**: everyone else on an email's To and Cc lines, except the workspace's own addresses, staff
  members and suspended customers. A later email from the customer or a CC that copies in someone new adds them. An
  email never removes a CC: only an agent does. Past 10, the first 10 in the order written are kept, and a history
  line names who was left out.
- **One email** carries a reply to the customer with the CCs on its Cc line, so everyone sees who is copied and
  "reply to all" works. **Each person counts** towards the day's emails: a reply to a customer and two CCs is 3. If
  fewer are left than the reply needs, it isn't sent at all.
- **A CC's address bounces** *(round 2)*: as for the customer's own bounce. The reply's line names the address, the
  ticket goes back to Open and the assignee is emailed.
- **When a CC writes** to the helpdesk only, the message joins the ticket and reopens it, and is **not** emailed on to
  the customer or the other CCs: ChatNow never passes one customer's words to another. The agent's next reply goes
  to everyone.

**Suspending** (extends §1k "Mark as spam and suspending" and "Held messages")

- **Held as spam** *(round 3 changes round 1)*: a ticket a staff member marks as spam is deleted, not held. What is
  held as spam is an email Amazon judged spam on arrival. So 3b adds three reasons to the Held list: from a suspended
  customer, spam, and a virus.
- **A suspended customer's new mail**: an email, new or answering their own ticket, is held as "From a suspended
  customer" for 14 days. The web form looks the same to them ("Check your email"), but no confirm email goes and
  the request is held with that reason. "Make a ticket" lets that one message through and the suspension stays.
- **A confirm link opened after its sender was suspended** *(owner, 27 Dec, #186)*: the request is held as "From a
  suspended customer", for 14 days from then, and no receipt goes. The page looks sent: title "Request sent"; "We'll
  reply by email to tom@example.com.", with no reference, as there is no ticket yet, and no "One more thing". Opened
  again, it says the same.
- **Lifting a suspension lets through everything held from that customer** *(owner, round 2)*, as if "Make a
  ticket" were pressed on each, oldest first. So does Undo after "Mark as spam". A suspension is nearly always lifted
  because it was a mistake.
- **A reply to a suspended customer is saved but not emailed** *(round 2)*, with a warning before it is sent. It
  arises because marking a ticket as spam deletes that ticket only, and "Suspend customer" deletes none: their other
  tickets stay as they are (§1k). One rule: a suspended customer is never emailed.

**Attachments** (extends §1k "Attachments")

- **The web form**: files upload only when "Send request" is pressed, after the bot check passes. It allows **5 files
  and 20 MB in total** (amends §1h's 50 MB a file, for the form only), because a stranger can send the form before
  confirming anything. A held request's files are deleted with it. A held email keeps its files, so "Make a ticket"
  brings them along.
- **File types** *(round 2; extends TKT-04's list)*: video is added, MP4, MOV and WebM, shown as a name and size.
  ZIP, old Word and Excel files, SVG and HTML stay out until the virus scanner.
- **How a customer gets files** *(owner, round 2; amends §1k "Outgoing")*: real attachments up to 20 MB in total. Over
  that, the reply's files go as **links**, and the agent is told so but never stopped or asked to remove any.
- **A file link** works for anyone who has it, for 30 days. From 3c it leads to the request in the portal, behind
  sign-in. No Dropbox or Google Drive: files stay in ChatNow's own store, in the workspace's data region.
- **New ticket**: a staff member can attach files when typing in a ticket for a customer, with the limits of a reply.
- **HEIC pictures are converted to JPEG** *(owner, rounds 3 and 4)*, since only Safari can show them: when they
  arrive, from staff, the web form or email. Only the JPEG is kept, shown and sent, so "photo.heic" becomes
  "photo.jpg". One that can't be converted is kept as a file, with its name and size. It needs one new library.
- **A file link stops working when its ticket is deleted**, and works again if the ticket is restored *(round 3)*.
- **Emails to staff carry no files** *(round 4)*. They list each by name and size: "2 files: photo.jpg (2 MB),
  invoice.pdf (300 KB). Open the ticket to see them."

**Small rules** *(round 3)*

- Whoever may delete tickets may mark as spam, suspend and lift a suspension: the owner only until Release 4
  (amends §1e's "an admin can lift").
- The sample ticket has no "Mark as spam", and the sample customer can't be suspended.
- Restoring a ticket from Deleted tickets later doesn't lift the suspension. Only Undo or "Lift suspension" does.
- CCs are added from the reply box of an existing ticket, not on New ticket.
- A CC's reply emails staff as a customer's reply does. A reply sent again goes to the customer and CCs the ticket
  has now.
- **A customer's page lists the tickets they are CC'd on**, in the same list, each marked "CC".
- **When a ticket's customer is changed, the old customer becomes a CC** *(owner, round 3)* unless the agent removes
  them: the Change customer sheet has a tick box, "Keep Tom Baker copied in as a CC", ticked to start with *(round
  4)*, so a ticket moved off the wrong person needn't email them (§1k, #142). A suspended customer and the sample
  customer are never made a CC this way, nor is the old customer when the ticket already has 10. Changing to one of
  the ticket's CCs takes that person off the CCs.
- Mail sent from a support address is held as "From one of your own addresses". A support address can be at any
  provider, `gmail.com` included; only the reply address needs the own domain.
- "Send test email" watches for 2 minutes. A test that arrives later still passes.
- Replying to an "ask for details" email makes an ordinary new ticket.

**Ask for details** (extends §1k "Asking a customer for their details")

- The button is on the customer's page and in the ticket's customer panel. "Once" means until the details are
  saved, as for "One more thing", so a mail scanner that opens the link can't use it up.

**Design session for 3b's screens** *(owner, 26 Dec; where things sit is in `docs/DESIGN.md` "Release 3b screens")*

- **Mark as spam** is its own button in the ticket's header, between Edit and Delete. No menu.
- **CCs sit in a "To / CC" row above the reply box.** Adding or removing one is saved at once and written in the
  history; it doesn't wait for a reply to be sent.
- **"Suspended" shows everywhere the customer appears**: on their page (with "Lift suspension"), in the ticket's
  customer panel and in the Customers list.
- **Settings, Email stays one page**, with three parts: the built-in address, "Your own support addresses" and "Send
  from your own domain". No new menu entries.
- **The reply address is chosen by itself**: the first support address at the verified domain that passes its test
  becomes the reply address at once. With several, the owner switches with "Use for replies".
- **A dialog asks first** before the own domain is removed, and before the support address that is the reply address
  is removed. Removing any other support address asks nothing.
- **A reply that wasn't emailed because its customer was suspended** gets "Send again" once the suspension is lifted.
- **A held email that may contain a virus, made a ticket**: its files come along, like any held email's.
- **"Ask for details": the phone number is required** on the form. A customer who would rather not ignores the email.
- **A CC an agent adds** needs only an email address. A new address becomes a customer with no name, shown by its
  address; the name can be added on their page.
- **A file link opens the file directly.** Only a link that has stopped working shows a page.
- **The wording** below is approved as drawn on the canvas.
- **A customer's email keeps every allowed file, however many** *(amends §1k's "10 per message", for incoming email
  only)*: what counts is size, and Amazon takes no email over 40 MB in all (its quotas page, checked 26 Dec 2026), so
  nothing is left out for being the 11th file. A reply, an internal note and New ticket keep their 10.
- **A ticket's files are also in one place**: the ticket's header has "Files (4)", with a paperclip, before Edit,
  when the ticket has files. It opens a side sheet listing every file on the ticket, newest first; pressing one
  shows it there. In the store, a ticket's files sit together in that ticket's own folder.
- **For 3c: an upload link** *(owner; its screens, limits and wording are settled when 3c is planned, #168)*. An
  agent sends the customer a link to a page for that one ticket, where they only choose files and press submit,
  without seeing the ticket; afterwards they land on their requests in the portal. The link works for whoever has
  it, for 4 days, and stops once the customer has submitted or an agent has replied on the ticket. Anything too big
  for email goes this way.

**Wording for part 3b** *(owner, 26 Dec)*

Examples use the UK workspace Acme (`acme@uk.mail.chatnow.help`, sender name "Acme Support", own domain `acme.com`,
support addresses `support@acme.com` and `billing@acme.com`), the owner Priya Shah, the customer Tom Baker
(`tom@example.com`), the CCs Sam Lee and Ana Diaz, and ticket #101, "Where is my parcel". A file's size is written
"300 KB", "2.4 MB", "18 MB".

- **Mark as spam**: the button "Mark as spam", "Marking as spam" while busy. The bar: "Ticket #101 marked as spam
  and deleted, and Tom Baker is suspended. It's deleted for good in 30 days, on 25 Jan 2027, 14:05." with "Undo".
  When the customer was suspended already: "Ticket #101 marked as spam and deleted. It's deleted for good in 30 days,
  on 25 Jan 2027, 14:05." Its row in Deleted tickets: "#101 · Tom Baker · Marked as spam". History: "Priya Shah
  marked the ticket as spam", then "Priya Shah restored the ticket" as now.
  After Undo the ticket is back and nothing more is said, even when held messages became tickets *(owner, 27 Dec, #187)*.
- **Suspending**: the pill "Suspended". Buttons "Suspend customer" ("Suspending" while busy) and "Lift suspension"
  ("Lifting suspension"). On a suspended customer's page: "**Tom Baker is suspended.** Anything new they send is
  held, and they are emailed nothing." After lifting: "Suspension lifted. 2 held messages from Tom Baker are now
  tickets." ("1 held message from Tom Baker is now a ticket."), or just "Suspension lifted."
- **The Held list's new reasons**: "From a suspended customer", "Looks like spam", "May contain a virus".
- **A reply to a suspended customer**. Under the reply box: "Tom Baker is suspended, so this reply won't be
  emailed." The reply's line: "Not emailed: the customer was suspended", with "Send again" once the suspension is
  lifted.
- **CCs in the reply box**: the row "To **Tom Baker** CC", each CC by name with a remove button ("Remove Sam Lee
  from the CCs"), then "Add CC". Add CC opens the field "CC's email" with "Add CC" and "Cancel". Under the field:
  "Known customer: **Ana Diaz**", or "New customer: they're added when you add the CC." Errors: "Enter a valid email
  address", "Tom Baker is this ticket's customer", "Sam Lee is already a CC", "A ticket can have at most 10 CCs", "A
  staff member can't be a CC", "That's one of your helpdesk's own addresses", "Ana Diaz is suspended, so they can't
  be a CC".
- **CCs under the reply box** *(changed by the owner, 27 Dec, #250)*: only a warning. When fewer of the day's
  emails are left than the reply needs: "This reply needs 3 emails and only 2 of today's 100 are left. Your reply is
  saved, and you can send it again tomorrow." With one left: "… only 1 of today's 100 is left. …"; with none, §1k's
  sentence.
- **CCs on a reply** *(changed by the owner, 27 Dec, #250)*: the mark's details have a line per person ("Delivered to
  tom@example.com", "Couldn't be delivered to sam@example.com"), and the toast says "Emailed to tom@example.com and 2 CCs"
  ("… and 1 CC"). The line of one that wasn't sent: "Not sent: it needs 3 emails and only 2 of today's 100 are left" ("only 1
  of today's 100 is left") with "Send again".
- **More for CCs** *(owner, 27 Dec, #192)*: the sample customer's address is refused with "The sample customer can't be a
  CC"; Add CC says "Adding CC" while it saves; screen readers hear the chips as a list named "CCs".
- **CCs, decided while building** *(owner, 28 Dec, #192)*: with no CCs the row reads "To **Tom Baker**" and "Add CC", without the
  word "CC". A CC who is suspended stays on the ticket with "Suspended" on their chip; replies leave them out of the
  email, the count and the details, and say nothing more. When a second address of the same reply bounces later, only the
  mark and a toast say so: the ticket isn't reopened and the assignee isn't emailed again.
- **Two more rules for CCs** *(proposed to the owner while building #192, 28 Dec, with no objection)*: the sample ticket never has
  CCs, also once it is moved to a real customer, nor does any ticket of the sample customer; and changing a ticket's
  customer to one of its CCs takes them off the CCs.
- **CCs by email, decided before building** *(owner, 28 Dec, #193)*: an email never brings back a CC whom a staff member took off
  that ticket: only a staff member can. Each person left out past 10 gets their own line, once per ticket however often emails
  list them, and isn't made a customer for it; a later email that lists them adds them once there is room. A CC whose email gives
  no name is shown by their address. A name given later, by an email that copies them in or comes from them, fills an empty saved
  name and never replaces one; so for any email's sender. A CC's message keeps their name and the "CC" tag after they are taken
  off the CCs, and when the ticket moves to another customer.
- **CCs in the ticket**: a CC's message carries a "CC" tag beside their name, and "By email". History: "Tom Baker
  copied in Sam Lee and Ana Diaz"; "Priya Shah added Sam Lee as a CC"; "Priya Shah removed Sam Lee from the CCs";
  "Lee Wong wasn't added as a CC: a ticket can have at most 10"; "Sam Lee replied, so status changed from Pending to
  Open". On a customer's page, a ticket they are CC'd on carries the "CC" tag after its subject.
- **Change customer**: the tick box "Keep Tom Baker copied in as a CC". History when it stays ticked: "Priya Shah
  changed customer from Tom Baker to Ana Diaz and kept Tom Baker as a CC".
- **Change customer, decided before building** *(owner, 28 Dec, #194)*: there is no tick box either on the sample ticket, also once
  it is moved to a real customer, when the ticket goes to the sample customer, or when the old customer's address is a staff
  member's or the helpdesk's own. A ticket with 10 CCs shows it only when the new customer is one of them, which makes room. An old
  customer who is kept keeps their messages on the ticket, with the "CC" tag; otherwise those become the new customer's, as before.
  Once a staff member has unticked the box, an email never makes the old customer a CC of that ticket: only a staff member can.
- **Attaching files** (reply, internal note, New ticket): the button "Attach files"; while one uploads, "Uploading
  lid-photo.jpg"; each file has a remove button ("Remove lid-photo.jpg"). Errors: "order.zip wasn't attached: that
  type of file isn't allowed.", "unboxing.mov wasn't attached: it's over 50 MB.", "You can attach at most 10 files to
  one message.", "lid-photo.jpg couldn't be uploaded. Try again.", "Your helpdesk's 1 GB of file storage is full, so
  files can't be attached."
- **Attaching files, decided before building** *(owner, 28 Dec, #195)*: a message with files still needs its text. "Add note" or
  "Create ticket" pressed during an upload waits for it, with the button's usual busy words; if that upload fails nothing is
  added and the text stays. Switching between Reply and Internal note keeps the files, as it keeps the text *(owner, 28 Dec, #197)*. Choosing 12 files attaches the first 10 and shows
  the error about 10. A file that is empty, or isn't what its name says, gets "… that type of file isn't allowed." Each refused
  file has its own line. A file whose upload fails goes from the row; trying again means choosing it again. Sizes read "1 KB" (the
  least), "300 KB", "2.4 MB", "2 MB", "18 MB". Screen readers hear a list named "Files", and "lid-photo.jpg attached" when an
  upload finishes.
- **A reply whose files are over 20 MB together**. Under the reply box: "These files are over 20 MB together, so
  Tom Baker gets links to them, not attachments. The links work for 30 days." The reply's toast and details (#250): "Emailed to
  tom@example.com, with its files as links". In the email, under the sign-off: the heading "Files", each file's name
  as a link with its size, "fitting-the-lid.mp4 (18 MB)", then "The links work for 30 days, until 25 Jan 2027." An
  email whose files travel as real attachments says nothing more.
- **A reply's files, decided before building** *(owner, 28 Dec, #197)*: with CCs the notice says "so Tom Baker and 2 CCs get links to
  them" ("and 1 CC get"); it isn't shown when the customer is emailed nothing (the sample customer, or a suspended one). With CCs the
  toast says "Emailed to tom@example.com and 2 CCs, with its files as links"; the mark's details say it on each line that went:
  "Emailed to sam@example.com, with its files as links", then "Delivered to sam@example.com, with its files as links". In the email's
  plain-text version each file is "fitting-the-lid.mp4 (18 MB)" with its link on the next line. "Send again" sends new links, which
  work for 30 days from then.
- **A file link that has stopped working** (after 30 days, or its ticket was deleted): title "This link no longer
  works"; "Ask Acme Support to send the file again."; a "Contact us" button.
- **Files that were left out** of a customer's message, as a line under it: "Left out: unboxing.mov (over 50 MB),
  order.zip (that type of file isn't allowed)"; when storage is full, "Left out: lid.jpg (your file storage is
  full)". While Amazon takes no email over 40 MB, "over 50 MB" can't arise from an email; the reason stays for the
  day it can.
- **Files on a customer's email, decided before building** *(owner, 28 Dec, #198)*: an open held message names its files under its
  text and opens none, "2 files: lid.jpg (2 MB), invoice.pdf (300 KB). Make a ticket to open them." (one: "1 file: lid.jpg (2 MB).
  Make a ticket to open it."), then the "Left out" line. A file with no name is "image.png" (or .jpg and so on) when it is a picture,
  else "file.pdf"; an attached email is its subject, "Where is my parcel.eml", or "email.eml"; one of a type we can't name is "file".
  Digital signatures ("smime.p7s", "signature.asc") are dropped with no line, as signature logos are.
- **The Files sheet**: the button "Files (4)"; the sheet's title "Files", with "Close". Each file's second line:
  "2.4 MB · Tom Baker · 26 Dec 2026, 09:14". A file opened: "All files" to go back, the same two lines, the file
  shown, and "Download". One that can't be shown: "This file can't be shown here. Download it to open it."
- **The web form's files**: the field "Files (optional)", the button "Choose files", the help "Up to 5 files, 20 MB
  in total. Photos, videos, PDFs and documents." Each chosen file has a remove button. Errors: "You can attach at
  most 5 files", "Your files are over 20 MB in total. Remove one or more.", "order.zip can't be sent: that type of
  file isn't allowed", "We couldn't upload your files. Try again."
- **File storage**, in Settings, Workspace, under Timezone: "Files: **310 MB of 1 GB used**". When full: "Files: **1
  GB of 1 GB used.** New files can't be attached, and files customers send are left out."
- **Emails to staff** about a message with files end the message with "2 files: lid.jpg (2 MB), invoice.pdf (300
  KB). Open the ticket to see them." One file: "1 file: lid.jpg (2 MB). Open the ticket to see it."
- **Which address a customer wrote to**, on the first message when the helpdesk has more than one support address:
  "By email to billing@acme.com".
- **Ask for details, for staff**: the button "Ask for details", "Sending email" while busy. Its help: "Emails Tom a
  link to add their phone number." *(owner, 28 Dec, #202: "their", not "his", after the first word of the saved name)*; when the name is missing too, "Emails tom@example.com a link to add their name and
  phone number." After sending, in the button's place for 7 days: "Asked for details on 26 Dec 2026". Errors: "The
  email couldn't be sent. Try again.", "Today's limit of 100 emails is used up. Try again tomorrow."
- **Ask for details, the email**: subject "Acme Support would like your phone number"; body "So that Acme Support
  can reach you if an email doesn't, please add your phone number:". When the name is missing too: subject "Acme
  Support would like your details"; body "So that Acme Support knows who you are and can reach you if an email
  doesn't, please add your name and phone number:". Then the button "Add my details" and "The link works for 7 days.
  If you'd rather not, ignore this email."
- **Ask for details, the form**: title "Your details"; "Acme Support asked for these, so they can reach you about
  your requests."; the fields "Your name" (only when it is missing) and "Phone number", with the help "In case our
  emails don't reach you, we'll call or message you instead."; the button "Save details", "Saving" while busy.
  Errors: "Enter your name", "Use 100 characters or fewer", "Enter a phone number", "Enter a valid phone number".
  After saving: title "Details saved"; "Thanks. Acme Support has your details." A used or old link: title "This link
  no longer works"; "Your details were saved already, or the link is more than 7 days old."
- **Ask for details, decided before building** *(owner, 28 Dec, #202)*: the link still works for a customer suspended since it was
  sent, and nothing tells them they are. It stops working once a staff member changes the customer's email address, as someone
  else may have the old mailbox; the new address can be asked once an email comes from it or it opens a web form link.
- **Settings, Email: the built-in address** keeps its help while it is where replies come from. Once a reply address
  is in use: "Email sent to this address becomes a ticket. Your replies come from support@acme.com."
- **Settings, Email: support addresses**: the heading "Your own support addresses"; "Forward your own addresses,
  like support@acme.com, to **acme@uk.mail.chatnow.help** and email sent to them becomes a ticket. Up to 5."; the
  field "Support address" with "Add address". Each address has "Send test email" and "Remove", and one of: "Not
  tested yet"; "Waiting for the test email. This can take 2 minutes."; "Forwarding works · tested 26 Dec 2026,
  14:02"; "The test email didn't arrive", with "It didn't arrive within 2 minutes. Check the forwarding, then send
  it again. If it arrives later, this changes by itself." Under one just added: "In your email provider, forward
  support@acme.com to acme@uk.mail.chatnow.help. Then press Send test email." Errors: "Enter a valid email address",
  "You've already added that address", "That's your helpdesk's own address", "Another helpdesk already uses that
  address", "You can add at most 5 support addresses. Remove one first."
- **Google's code**, under its address: "Google sent a code to confirm forwarding from billing@acme.com: **482 913
  075**", then "Enter it in Gmail's forwarding settings, or open Google's confirmation link. Then send a test
  email.", "open Google's confirmation link" being the link.
- **The reply address**: the pill "Reply address" on the one in use; "Use for replies" on each other tested address
  at the verified domain. After pressing it: "Your emails to customers now come from **billing@acme.com**."
- **Settings, Email: the own domain**: the heading "Send from your own domain"; "Your emails to customers come from
  **acme@uk.mail.chatnow.help**. To send them from your own address, like support@acme.com, show that the domain is
  yours."; the field "Your domain" with the help "For example acme.com or help.acme.com." and "Add domain". Errors:
  "Enter a domain, like acme.com", "That isn't a domain. Enter it like acme.com", "Free email domains like gmail.com
  can't be used. Enter a domain your business owns.", "Another helpdesk already uses that domain".
- **A domain being set up**: the pill "Not verified yet", and "Remove domain". "Add these 3 records where you manage
  acme.com's DNS, then press Check now. They only say that ChatNow's mail service may send for acme.com: your own
  email stays where it is." The table's columns are "Type", "Name" and "Value", with "Copy name" and "Copy value"
  ("Copied" for 2 seconds) and each record "Found" or "Not found". "Check now", "Checking" while it runs, with "This
  page updates by itself." Then "Last checked 26 Dec 2026, 14:05. New records can take up to an hour to show." No
  DMARC record: "acme.com has no DMARC record. Your emails are still sent, but mail providers trust a domain more
  when it has one. Whoever manages your DNS can add it." Last: "A domain that isn't verified within 7 days is
  removed. 5 days left." ("1 day left.")
- **A verified domain**: the pill "Verified"; when Check now finds all three, "acme.com is verified." With no tested
  address at it yet: "**One step left.** Add a support address at acme.com and send it a test email. Until then your
  emails to customers come from acme@uk.mail.chatnow.help." With a reply address: "Your emails to customers come
  from **support@acme.com**." and "Last checked 26 Dec 2026, 03:00. All 3 records found."
- **A verified domain that breaks**: the pill "Not verified", and "acme.com is no longer verified, so your emails to
  customers come from acme@uk.mail.chatnow.help, at most 100 a day. Put back the records marked Not found and it
  works again by itself."
- **Remove domain**, a dialog: "Remove acme.com?" / "Your emails to customers will come from
  acme@uk.mail.chatnow.help again, at most 100 a day. Your support addresses stay, and customers can still write to
  them." / "Remove domain" / "Cancel". While either Remove dialog runs, its button reads "Removing".
- **Remove, on the reply address**, a dialog: "Remove support@acme.com?" / "It's your reply address. Your emails to
  customers will come from billing@acme.com instead, and email sent to support@acme.com will no longer become a
  ticket." / "Remove address" / "Cancel". When no other tested address is at the domain: "It's your reply address.
  Your emails to customers will come from acme@uk.mail.chatnow.help again, at most 100 a day, and email sent to
  support@acme.com will no longer become a ticket."
- **The daily limit with a reply address in use**: nothing is shown until 800 of the day's 1,000 are used; from
  then, "You can email customers 1,000 times a day. **850 used today.**" The reply box and a reply's line say
  "1,000" where they said "100".
- **Emails to the owner about the domain**, from ChatNow. It broke: subject "acme.com is no longer verified for
  Acme's helpdesk"; "ChatNow can no longer send email as acme.com, because its DNS records have changed." then
  "Until they are back, Acme's emails to customers come from acme@uk.mail.chatnow.help, at most 100 a day. Settings
  shows which record is missing."; the button "Open email settings". It works again: subject "acme.com is verified
  again"; "Acme's emails to customers come from support@acme.com again." Removed after 7 days: subject "acme.com was
  removed from Acme's helpdesk"; "acme.com wasn't verified within 7 days, so we removed it. Acme's emails to
  customers still come from acme@uk.mail.chatnow.help." then "You can add it again at any time."; the button "Open
  email settings".
- **Browser tab titles**: "Your details · Acme", "Details saved · Acme", "This link no longer works · Acme".

## 1m. Logins in each workspace's data region (grilling, 26 Dec 2026)

These replace §1a to §1l where they differ. The owner changed the design while reviewing #209 (the decisions comment
on issue #184), and the grilling the same day took three rounds; nothing is left open. Why, and the ways turned
down: ADR-0010. Spec: issue #212, tickets #213 to #221; #184 itself is now only "The app runs in London".

**Where logins are stored** *(owner, in #184's comment and round 1)*

- **A staff login is stored in its workspace's own database**, in that workspace's data region: email, password,
  sessions, lockout, reset links, role and sign-in history. So are the workspace's name and settings (timezone, team
  size, sender name, the "Powered by" switch) and each person's onboarding answers and ticket-email switch.
- **The main database** is ChatNow's own, in London, in a Neon project of its own. It holds the **workspace list**
  (each workspace's ID, subdomain, data region, database name and the date it was made), the subdomains held by
  unfinished sign-ups (the subdomain and a date, no email) and old subdomains for their 90 days. Nothing in it names
  a person. No workspace's staff or customers reach it.
- **A region database** in each data region, shared by that region's workspaces (the default database of the
  region's Neon project): unfinished sign-ups for their 7 days (email, password as a hash, workspace name, timezone),
  the list of verified staff emails with their workspace, and the counts below.
- **The app runs in London for now**, for every workspace (ADR-0009). Until the next step an EU password and every
  EU page pass through it; they are stored in, and checked against, the EU workspace's database. The privacy page
  says so before go-live.
- **No region is hard-coded.** The regions are one list: an entry has the region's code (`eu`, `uk`), its label,
  the countries it is suggested for, its database connection and its mail domain. Adding a region is adding an entry
  and its database.

**One email, several workspaces** *(round 2; replaces §1g "One email belongs to one workspace" and ADR-0001)*

- **A staff login belongs to one workspace. The same email in two workspaces is two logins**, each with its own
  password, lockout and sign-in history, as customer logins are.
- Signing up with an email that already has a workspace makes a second workspace. Inviting someone who works at
  another business works like any invitation.
- **Removed**: the "You already have an account" email, the kept sign-up form and the holding page's special case
  for an address that has an account (#6, #42, #44; §1a, §1b). Sign-up looks no email up, so there is nothing to
  reveal. Password reset still answers "If an account exists for that email, we've sent a link".
- Nothing limits how many workspaces one verified email can open, beyond the limits already there (3 emails a day
  per address, and per IP).

**Signing up, signing in and the emailed links**

- Sign-up creates the unfinished sign-up in the region database of the region picked, and holds its subdomain in
  the main database. The workspace's database is made when the email is verified, as before (§1d); the login then
  moves into it and leaves the region database.
- The verification link and the holding page's cookie carry the region's code. Every other emailed link (reset,
  lockout, reminder) is already at the person's own subdomain.
- At `acme.chatnow.help`, sign-in looks up "acme" in the workspace list, then checks the password and keeps the
  session in Acme's database. "Sign in" on the root site asks for the subdomain, as now.
- **Sign-in emails** (verification, reset, lockout, the reminder) go through Amazon in the login's own region, still
  from `accounts@chatnow.help` *(replaces §1l "through London")*. Resend on the live site until go-live (#191). Owner:
  `chatnow.help` is verified for sending in Frankfurt as well as London (#188).

**"Forgot your subdomain?"** *(rounds 2 and 3)*

- It stays, on the root site. It looks in every region's list of verified staff emails.
- **One email per region**: each region that finds the address sends its own reminder, through its own Amazon, and
  counts it against that region's limit (a one-minute wait, 3 in 24 hours). Someone with helpdesks in both regions
  gets two emails.
- With one helpdesk in a region the email is as now. **With several**, the subject is "Your helpdesks' addresses"
  and the email reads: "You asked for a reminder of your helpdesk's address. This email address signs in at 2
  helpdesks." then, for each, A to Z by subdomain, its address on one line (`acme.chatnow.help`) and "Sign in:" with
  its link on the next; then "If this wasn't you, you can ignore this email. Nothing has changed."
  In the formatted version the address is bold with a "Sign in" link under it. On a preview, which has no address per
  workspace, the address line is the subdomain alone (`acme`) *(owner, 27 Dec, #217)*.
- The page's answer stays "If that email has a workspace, we've sent a reminder".

**The per-IP limits** *(rounds 1 and 2)*. The numbers don't change.

- **In the region database**, one count per IP address across that region's workspaces: failed sign-ins, the
  holding page's presses (the sign-up's region is known) and web form sends.
- **In the main database**: "Forgot your subdomain?" presses, the only count with no region. The IP address is
  stored scrambled with a secret key, so it can't be read back, and the row is deleted within the hour.

**The "Data region" menu on sign-up** *(rounds 1 and 3; replaces §1d's timezone rule)*

- It is pre-selected from the visitor's country, which Vercel reports from their IP address. Each region names the
  countries it is suggested for. **UK**: United Kingdom, Isle of Man, Jersey, Guernsey, Gibraltar. **EU**: the 27 EU
  countries, plus Iceland, Liechtenstein, Norway and Switzerland.
- **Any other country, or none**: nothing is pre-selected. The menu's first line reads "Choose a data region" and the
  person must pick; submitting without one shows "Choose a data region from the list" (§1d).
- The line under the field: "Where your customers' conversations and your team's sign-in details are stored. You
  can't change this later." The panel line "Your data stored **in the EU or UK**" stays.
- The region is fixed after sign-up, as now.

**Today's test logins** *(rounds 1 and 2)*

- A one-off script moves every login into its own workspace's database, EU ones too, with its sign-in history, and
  shows the row counts on both sides. No test workspace is lost.
- A verified workspace with no database yet gets one made by the move. Sign-ups still unfinished at that moment are
  deleted. Everyone signs in again once. The old accounts database in Frankfurt ends up holding no logins.

**#184 and #209** *(round 1)*

- #184 becomes "The app runs in London": `vercel.json` and its one test case. The copy script, its guide and the
  separate EU connection leave PR #209 and come back with this section's tickets.
- This section is built now, at the start of 3b, while only test data exists. #188 doesn't wait for it: it reads the
  region from the workspace.

**The next step, not in this spec** *(owner, in #184's comment and round 2)*

- A copy of the app in each data region, starting with the EU. Staff still go straight to `acme.chatnow.help` and its
  own sign-in page; the root site is ChatNow's own (the landing page, sign-up, later the operator's pages) and nobody
  passes through it to reach a workspace. How `acme.chatnow.help` reaches the right copy is chosen then, after trying
  whether one Vercel project can forward requests to another.
- A region far from London is offered only together with an app copy near it (Release 12).

**Names** *(rounds 2 and 3; in `CONTEXT.md`)*: staff login, root site, workspace list, main database, region
database. "Accounts database" names nothing current.

**Settled while writing the spec** *(owner, 26 Dec; spec #212)*

- **Signing in before the email is verified** still leads to "Check your email", in any browser: the email and
  password are checked against the unfinished sign-up, at its held subdomain. Wrong passwords count towards the
  per-IP limit only (20 in 15 minutes). An unfinished sign-up has no lockout, no lock email, no password reset
  ("Forgot password" answers as always and sends nothing) and no sign-in history; "Your recent sign-ins" starts at
  the first sign-in after verifying. *(Replaces §1a's lockout for a login that isn't verified yet.)*
- **A helpdesk that can't be set up when the link is pressed**: the login lives in the workspace's database, so the
  email can't count as verified before that database exists. The person lands on the root site's sign-in page with
  "We couldn't set up your helpdesk just now. Open the link in your email again in a few minutes.", and the link
  keeps working. *(Replaces #75's "the email still counts as verified and the database is made on first use".)*
- **Better Auth's organization tables are dropped.** The role (owner now; admin and agent in Release 4) is a field
  on the staff login, and the workspace's name and settings are one row in its database. Release 4 builds
  invitations as a table of our own in the workspace database.
- **One batch.** #213 to #220 merge in the same batch, so production changes once, and the owner runs the move
  straight after it. Until the move has run, today's test workspaces can't be signed in to; none is lost. #221,
  which deletes the old tables, is in the next batch, after the owner has checked the move.
- **Filled in by the spec, for the owner to overrule**: a held subdomain's row in the main database also carries its
  region's code (no email); two unfinished sign-ups with one email share that address's 3 emails a day in a region;
  a hold with no sign-up behind it is let go after 8 days; the key that scrambles an IP address is derived from the
  app's existing secret.

---

## 1. The product in one paragraph

A multi-tenant help desk with live chat for small and medium businesses with 2 to 25 support agents
(ecommerce, SaaS, agencies), aimed at UK and EU customers first (GDPR from day one). A business signs up,
gets its own workspace at `name.<product-domain>`, connects its support email, puts a chat widget on its
site, and its agents work every email, web form request and chat from one shared inbox. The pitch: Zendesk's
admin model (groups, custom fields, views, macros, triggers, automations, an SLA policy) with its sharp
edges removed, live chat included in every plan rather than a paid extra, a versioned multilingual
knowledge base, and ~~AI that drafts and summarises for agents but never answers customers on its own
(PRD §1, C9)~~ **replaced by §1f**: AI that drafts for your agents, and answers customers only from your help
centre, handing over to a person whenever asked. The old plan's phases: **MVP** = everything tagged MVP in the feature map (about 90 stories
in 11 epics, PRD §4), built in phases P0 Foundations, P1 Core ticketing, P2 Real-time chat, P3 Automation
and SLAs, P4 Knowledge base, P5 AI, P6 Integrations, privacy and reporting, over 8 to 12 weeks. **V1** = the
2 to 3 months after MVP (customer-facing AI agent first *(Release 9b, §1f)*, Google/Apple sign-in, passkeys, WhatsApp, ~~CSAT
on tickets, merge tickets~~ *(Releases 7 and 5, §1e)*, agent SSO, public API keys, operator console). **Later / Won't** are listed in FM.
No billing, plans or seat limits in the MVP *(they come in the Go-live release, §1g)*. Demo data only until a "go to EU cloud" step.

## 2. Roles and personas (PRD §2, §17)

| Persona | Role in product | What they need |
| --- | --- | --- |
| Priya | **Owner** of a workspace (founder / head of ops, 12-person ecommerce brand) | Set up in an afternoon; trust data is safe; see whether support improves. Only role that can change retention, transfer ownership, delete the workspace, and the rest of §1g's list. |
| Marco | **Admin** (support lead, 8 agents) | Build predictable rules, test them before saving; manage agents, groups, fields; privacy requests. |
| Aisha | **Agent** (40 to 80 tickets a day, email and chat at once) | One queue, fast replies, customer context, no collisions with colleagues, chats that never drop. |
| Tom | **End user / customer** of the business | Quick answer (ideally self-service), no repeating himself, chat that survives reloads, one place to see his requests. |
| Developer at the business | Integrator | One script tag for the widget, signed visitor identity, signed webhooks. |
| Mohsin | **Platform operator** | A list of workspaces and their user counts (D80). ~~Deferred to after the first real customer (D83)~~ In the Go-live release (§1g); until then support tasks run from written runbooks (D68, D86). |

Roles are bundles of capabilities (PRD §17 matrix). Agent ticket scope is one of: all tickets, my groups'
tickets, tickets assigned to me (IAM-06). Admins cannot change retention or delete the workspace (security
rule, PRD §17 note).

## 3. Features as vertical slices, thinnest first

Each slice is something a real person can use end to end. Order is a recommendation for the rebuild, not
the old phase order. Rules listed are the ones already decided; cite before changing.

### Slice 1: Sign up, verify, sign in (one owner, one workspace, empty inbox)

User story: *As Priya, I sign up with my email and a password, name my workspace, confirm my email, and land
in my own (empty) inbox at `acme.<domain>`; I can sign out and back in, and reset a forgotten password.*

- Sign-up page asks for email and password on the same page, plus workspace name, subdomain and
  timezone (D74, PRD TEN-01). After submitting, the person sees only a **holding page** until the email is
  verified (D74, D30).
- Workspace address *("subdomain", §1g)* is `WorkspaceName.myDomain.com`, **no `www.`**; the marketing site may be
  `www.myDomain.com` (D81).
- ~~Subdomain: lowercase letters, numbers and hyphens only; reserved names `admin, api, app, help, mail,
  status, support, www` and anything under 3 characters; two people racing for the same name: exactly
  one wins, the other sees "Subdomain unavailable" (PRD TEN-01, accepted with Defaults 1 to 14).~~
  **Replaced by §1a**: "workspace address", at most 30 characters, reserved names add `dev`, `preview` and
  `staging`, a taken one shows ~~"That address is taken"~~ *"That subdomain is taken" (§1g)*.
- ~~Password: at least 8 characters with a capital, a number and a symbol, and not on a bundled list of
  the 100,000 most common breached passwords (D73).~~ **Replaced by §1a**: at least 10 characters, no
  character-type rules, leaked passwords refused.
- Email checks: format check ("Enter a valid email address") and a suggestion for typos after the @ only
  ("Did you mean gmail.com?"), never for the part before it. A mailbox-verification service is V1, not
  MVP (D67, D68).
- Confirmation link lasts **24 hours** (D72). In the browser that signed up, the link signs you straight
  in. In another browser or device it shows "Email address verified", then a sign-in form with the email
  pre-filled; nobody chooses a password again, and the account opens only with link plus correct password
  (D77, D84).
- Holding page (exact words in `docs/planning/design-notes/2026-12-17-holding-page-words.md`, as amended by
  D84): heading "Check your email"; shows the address in full; "The link works for 24 hours."; buttons
  "Send the email again" (enabled one minute after each email, D82) and "Change email address"; a support
  email line; "Sign out". Up to **3 emails per address per 24 hours** (counting the first) and **3 address
  changes** (D79). Both buttons together: at most **5 presses an hour per IP**; over that, "That's too
  many tries for now. Try again in an hour." (D87, D84). Changing the address there does not ask for the
  password again (D84). Each new email makes earlier links stop working. Signed-out holding page says "Sign
  in to continue" with email pre-filled (D84).
- Unfinished sign-ups are deleted after 7 days (and hold the workspace name until then); at most 3
  workspace sign-ups per email address per day (D65). Support can release a held name by runbook (D86).
- Before verification the workspace's public surfaces (help centre, web form, widget, inbound email)
  answer "not found", exactly like a workspace that does not exist (D16); only the sign-in related
  operations work (six in D60; the resend button of D79 is in addition).
- ~~Sign-in: 3 wrong passwords in a row lock the account until the person resets the password; a
  success or a reset restarts the count; no time window; an "account locked" email is sent at the third
  failure; a separate per-IP limit stays (D69, D71).~~ **Replaced by §1a**: 5 wrong passwords lock it for 15
  minutes; 20 failed sign-ins per IP per 15 minutes.
- Password reset link: 60 minutes, single use (PRD IAM-01). The audit actor of a reset is the person who
  requested it (D29).
- Sessions: secure, HttpOnly, SameSite=Lax cookie scoped to the workspace host (PRD IAM-01). Stay signed in
  after closing the browser; idle limit 12 hours for staff, 30 days for customers (D65, PRD IAM-01).
- Form errors: no error-summary box. The field gets a 2 px red outline with an icon and a plain-words
  message beneath it; errors appear on submit and clear when fixed; focus goes to the first bad field;
  nothing typed is lost (D61, D62 R1 to R10).
- Every sign-in, failed sign-in and sign-out is written to the audit log (D8, D9).
- "Demo environment, do not enter real customer data" shown on sign-up until real-customer go-live (PRD PRIV-03).

### Slice 2: Tickets an agent can create and work

User story: *As Aisha, I create a ticket for a customer, see it in my inbox, reply publicly or add a private
note, and move it through its statuses.*

- Statuses: New, Open, Pending, On-hold, Solved, Closed (PRD TKT-01). Ticket has priority, ~~type~~, assignee,
  ~~group~~ *(type in Release 5, group in Release 4, §1d)*. Ticket numbers are a gapless per-workspace sequence (ADR 0003); rows use UUIDv7.
- Public reply vs internal note must be unmistakable in the composer (WS-03); a public message never
  renders an internal note (PRD §20 audit decisions).
- Every change is in an append-only history: who or what, when, before and after (TKT-02).
- Inbox: lists update live within 2 s; sortable by updated, priority, requester, status, assignee, number
  (WS-01). Agents land in the shared inbox after signing in; no home dashboard (C3b).
- Status badge colours: Open emerald, Pending blue, ~~Waiting violet (the accent, §1c)~~ *(New takes the violet, On-hold cyan, §1d)*, Solved slate, Due soon
  amber, Overdue red; soft badge with an outline in its text colour plus 8 px vivid dot; never colour alone
  (C22 to C27 as amended by §1c, NFR A11Y-04). Values in `docs/DESIGN.md`.
- Soft delete with a 30-day "Deleted tickets" view and restore; hidden from every view, search, report and
  rule; admins and owner can delete, admins can grant it to agents (TKT-09).
- Attachments: checked by file signature (PNG, JPEG, GIF, WebP, HEIC, PDF, text, CSV, DOCX, XLSX, PPTX), ~~20 MB~~
  **50 MB** *(§1h)* per file, 10 per comment, signed download links valid 5 minutes, one upload per file (TKT-04, D31).
- Customer record page with all their tickets and chats; editable details (WS-08).
- Search across tickets, customers and organisations, results grouped by type (TKT-08).

### Slice 3: Customers reach you by web form and get email replies

User story: *As Tom, I fill in the help form on acme's site, get an email with my ticket reference, and the
agent's reply reaches my inbox from acme's own support address.*

- Web form with attachments, bot check (Cloudflare Turnstile, server-verified), 10 submissions per IP per
  minute (WEB-01); the sender confirms their email first (§1g).
- Outgoing email from the business's own address after SPF/DKIM verification of its domain; one domain per
  workspace; subject carries `[#101]`; 5 send attempts at 1, 5, 15, 30 minutes (EML-03, PRD §20).
- Requester-facing notifications on receipt, public reply and solve (starter triggers, TEN-03).
- An unverified workspace sends no invitation or reply email (D18, D30).
- ~~Company signature plus personal agent signature on replies (WS-07).~~ *(Editable signatures wait for Release 7; until
  then a reply ends with the agent's first name and the sender name, §1k.)*
- Customer portal: create an account, see all my requests, reply online; customer-facing statuses: New/Open/
  On-hold show "Open", Pending shows "Awaiting your reply", Solved/Closed show "Solved" (WEB-03, WEB-05).
  Portal accounts are per workspace: same email in two workspaces is two people (PRD §20).

### Slice 4: Bring in the existing support mailbox

User story: *As Priya, I forward support@mydomain to my workspace's inbound address and every email becomes
a ticket; replies land on the same ticket.*

- Each workspace gets an inbound address like `x123@inbound.<domain>`; mail to an unknown inbound address
  is dropped (EML-01). Ticket exists within 10 s of the provider's webhook.
- Threading by headers, then `[#101]` in the subject only from the requester or a CC; never across
  workspaces; quoted text stripped (EML-02). CCs stay copied (TKT-05).
- Spam, auto-replies and mail loops held in a "suspended" queue admins can recover (EML-04); allow/block
  lists of domains or addresses (EML-05). ~~Over 25 MB: suspended "Too large".~~ Files that are too big are left out and noted on the ticket (§1g).
- Access mode: Open, Restricted (allow-listed only) or Closed (known customers only); applies to email,
  web form and portal sign-up, never to live chat, and the admin screen says so (TEN-05). *(Release 7, with the
  allow and block lists; Release 3 is Open only, §1k.)*
- Provider: ~~Postmark first~~ *Resend (§1k)*, behind one adapter so it can be swapped (ADR 0001, INT-02).

### Slice 5: A team: invite agents, two-factor, roles, groups

User story: *As Marco, I invite agents by email, they set a password and two-factor, and I put them in
groups; I can deactivate someone who leaves.*

- Invitation: single-use link valid 7 days; accepting needs a password and two-factor enrolment;
  "This invite has expired" / "already been used" messages; ended invitations deleted after 30 days
  (IAM-07, D15).
- Two-factor is mandatory for owner, admins and agents (IAM-02, D75): TOTP, 30 s step, one step of drift;
  10 recovery codes shown once; 15-minute lock after 5 wrong codes; an admin resets an agent's lost
  factor after re-entering their own password (D10). QR code drawn in the browser (D14).
- Deactivation ends all sessions at once; ~~their tickets keep the assignee but are flagged "Assignee
  deactivated"~~ their unfinished tickets become unassigned in the same group (§1g); demotion ends sessions; the owner cannot be deactivated or demoted until ownership is
  transferred ("Ownership must be transferred first") (IAM-07); the transfer screen and Delete workspace are in
  §1f.
- See and end my sessions (IAM-04). Change my own email via a link sent to the new address, audited
  (D76, new scope).
- Groups: at least one per workspace, names unique; starter groups Support and Escalations (ADM-01, TEN-03).
- Ticket scope per agent: all / my groups / assigned to me (IAM-06).

### Slice 6: Views, macros, custom fields (working the queue efficiently)

- Views: starter views My open, Unassigned in my group, SLA at risk, Stalled 24h; personal and shared
  views; max 10,000 results; under 300 ms (RUL-01, TEN-03).
- Macros: one click fills a reply and sets fields; preview before applying; placeholders such as first
  name and ticket link; a missing value renders blank (RUL-02, RUL-06).
- Custom ticket fields (drop-down, checkbox, text, number...), archive and restore with stable option keys;
  arrange the form; drag also works with Move up / Move down buttons (ADM-03, ADM-04, A11Y-06).
- Bulk update up to 100 tickets ("Select 50 more matching") (TKT-06). Mark as duplicate (TKT-07), now a merge (§1e).

### Slice 7: Live chat

User story: *As Tom, I open the chat on acme's site and type straight away; an agent answers in real time,
and the chat survives page changes and network drops.*

*§1h (22 Dec 2026) settles this slice's open details and replaces the lines below where they differ: no
conversation statuses (an Ended filter), Transfer only, Accept or Pass offers, the offline form's fields and email
check, 4,000-character messages, 50 MB attachments, the widget's settings and JavaScript API.*

- Widget: one script tag; launcher visible within 1 s; under 60 KB gzipped; no cookie banner needed
  (nothing stored before a visitor starts a chat, §1f); brand
  colour on launcher, header, visitor's own messages and main button; text on it white or black,
  whichever contrasts more (CHT-01, PRV-05, C16, C21). Widget uses the system font; the app uses Inter,
  self-hosted, with Space Grotesk for page titles (C15 as amended by §1c).
- A chat is a **conversation**, a separate object from a ticket; agents turn it into a ticket by hand only
  (C1a, CHT-11). One conversation can make several tickets; each gets the transcript as one read-only
  internal note; files are shared, not copied; tags and converting agent carry over (C1b, C1c).
- Pre-chat form off by default; admin picks name/email and whether required (C2a, CHT-02). Unnamed visitor
  shows as "Visitor" + short number. A typed email matching an existing customer is suggested to the agent,
  who confirms; never auto-linked; earlier chats from the same browser linked one by one (C2b, C2c), only
  within the 24-hour chat token (§1f).
- Routing: least busy, then longest idle; 30 s offers; capacity 1 to 10 per agent, default 3; Online / Away /
  Offline *(plus Transfer only, §1h)*; Away gets no offers (C4, CHT-04, WS-05). Offline: the form creates a ticket (channel
  `chat_offline`), email required; 5 new chats or offline messages per IP per minute (CHT-08).
- Real time: agent-to-visitor under 500 ms p95; messages persisted before broadcast; ordered by sequence
  number; never lost or duplicated; reconnect grace 2 min agents, 10 min visitors (CHT-05, CHT-10).
- Resume after page change (chat token 24 h, stored only from the visitor's first message, §1f) (CHT-03). Ended-by-agent chats do not resume on reload.
- Ending: by agent, by visitor (~~"visitor left" when the tab closes~~ "visitor left" when no page has
  reconnected within 10 minutes, §1f), or automatic after visitor silence,
  default 5 minutes, admin-configurable *(3 to 15 minutes, §1h)*; agent alert when a visitor message has waited 2 minutes (C5a
  revised, CHT-07). A returning visitor always starts a new conversation (C5b).
- Shared inbox shows chats and tickets in one list, filter All / Chats / Tickets; a chat row shows "Waiting"
  with queue and wait time, or the agent who has it; unread count is a **pill** (WS-09, C3a, D90).
- Rating at end: three faces Great / Okay / Not good, optional comment up to 500 chars, on by default,
  score = % Great minus % Not good (C10b, CHT-12). Emailed transcript: admin setting, off by default, visitor
  ticks "Email me a copy"; 3 per address per 24 h; never includes internal notes (C8a, CHT-13).
- SLAs and triggers apply to tickets only, not conversations (C6a, C6b). Macros in chat insert only public
  text (CHT-09). Signed visitor identity from the business's site: HMAC-SHA256, expires within 10 min (IAM-08).
- Collision detection: "Aisha is viewing / replying" (WS-04) *(moved to Release 4, §1e)*. Notifications for assignment, mentions, new
  chats, SLA breaches within 2 s (WS-06).

### Slice 8: Knowledge base and help centre

- *Settled in detail in §1i.* Categories and sections with visibility; draft then publish; revisions with compare and restore *(restore makes a draft, §1i)*;
  human translations per enabled language with statuses missing/draft/published/outdated (KB-01 to KB-04).
- Public branded help centre, server-rendered, LCP 1.5 s on slow 4G, search 1 to 200 chars, "Was this
  helpful?" one vote per ~~visitor~~ IP address *(§1f)* per article per day, comment up to 1,000 chars *(only with a No vote, seen by editors only, §1i)* (KB-05 to KB-07).
- Web form suggests up to 3 articles after 400 ms pause and at least 3 words (WEB-02). Agents insert article
  links from the composer (KB-08), *plus create an article from a ticket and article requests (§1i)*.
- Cut order if late: KB languages first, then KB versioning (PRD §4).

### Slice 9: Rules, business hours, SLAs

- Triggers on create/update with ordering, cascade cap 10 passes per update (RUL-03). Time-based
  automations every 5 minutes, fire-once (RUL-04). Preview which tickets a rule matches before saving
  (RUL-05). Every rule change recorded with before/after (RUL-07). Clone a rule or view, second clone
  named "(copy 2)" (ADM-06).
- Starter pack (TEN-03): triggers notifying requester (receipt, public reply, solve), assignee (assignment,
  reopen), group (group assignment); automations Close 96h after solved (editable, not deletable), Pending
  reminder after 48 business hours, Auto-solve 72h after reminder, Pre-breach escalation 2h, Unassigned 2h
  alert; each workspace gets its own copy; agents cannot change them.
- Business hours default Mon to Fri 09:00 to 17:30 in the workspace timezone, plus holidays (ADM-05).
- One SLA policy: first reply / next reply / resolution: Urgent 1h/2h/8h, High 4h/4h/24h, Normal 8h/8h/48h,
  Low 24h/24h/120h; resolution pauses in Pending and On-hold; "at risk" under 25% left; full clock audit
  trail (SLA-01 to SLA-03).
- ~~Organisations by email domain with tags and tier; free-mail domains cannot be mapped (ADM-02).~~
  **Moved to Release 5 (§1e, §1f)**: name, optional email domains and tags copied to new tickets; no tier;
  free-mail domains can't be mapped. Rules use tags as conditions and actions and can set the group (§1f).

### Slice 10: AI assist (agent-only, human always sends)

*The customer-facing AI agent is its own release, 9b, straight after this one (§1f).*

- One gateway redacts personal data, logs calls (kept 30 days), 20 s timeout, monthly cap 2,000,000 tokens
  per workspace (admins can only lower), kill switch (AI-01).
- Reply draft grounded in the last 20 public messages and top 5 KB articles (AI-02); summary of tickets with
  4+ messages in at most 5 bullets (AI-03); suggested intent/sentiment/priority within 10 s, 10 seeded
  intents (AI-04); 50-ticket evaluation set with planted prompt-injection tickets (AI-05); agents see where
  AI helped (AI-06). Success target: 60% of drafts sent with light or no edits (PRD §1).

### Slice 11: Privacy, audit, retention

- Export everything about a person (JSON, ready in 5 min, link 24 h) (PRV-01). Erase a person: name, email,
  messages, attachments, AI logs redacted everywhere; tickets stay for reports as "Erased user" and must be solved first, within a month (§1g); also
  deletes never-accepted invitations (PRV-02, D17, J5).
- Ticket retention off or 6 to 120 months (PRV-03). Conversation retention 1 to 120 months, default 12,
  cannot be off; never-linked anonymous conversations deleted after 90 days fixed (PRV-06, C8c).
- Audit log append-only, kept 400 days; IP kept 30 days then removed/hashed; if the audit write fails the
  action rolls back (PRV-04, PRD §20).

### Slice 12: Reporting, webhooks, Slack, onboarding checklist, demo data

- Dashboard of volumes, first reply, resolution, SLA attainment, backlog, chat figures; ticket and chat
  figures never summed together (RPT-01, PRD §19, C7a, C7b). CSV export of a view, link 24 h (RPT-02).
- Webhooks in the Standard Webhooks format, retries 1m/5m/30m/2h/6h/24h, auto-disable after 50 failures,
  410 Gone disables at once, secret rotation with 24 h overlap; conversation events: started, ended,
  turned into ticket, rated; no message text (INT-01, C11).
- Slack alerts for urgent/breached tickets (INT-03, cut order 3).
- Getting-started checklist (goal: sign-up to working helpdesk in under 15 minutes) (TEN-06). Demo data
  generator, removable, `is_demo` flag (TEN-04).

---

## 4. Non-functional requirements that matter to users

- **Tenant isolation.** *Replaced by ADR-0002 (a database per workspace) and §1d.* Was: shared Postgres, `tenant_id` on every row, row-level security; a record from another
  workspace answers 404 (an ID of another workspace in a body answers 400); cross-tenant leak tests in CI
  on every merge (PRD goal 5, TEN-02, D2). Same email in two workspaces is two separate people.
- **Security basics.** Passwords argon2id; TOTP and webhook secrets encrypted (AES-256-GCM or XChaCha20);
  tokens stored hashed; strict CSP, HSTS; CSRF tokens; `Cache-Control: no-store` on signed-in answers;
  rate limits per IP, user and workspace on sign-up, sign-in, widget, forms and API; uploads checked by
  file signature; SSRF protection on webhooks (NFR SEC-01 to SEC-08, D11). OWASP ASVS 5 Level 2 is the
  checklist, with the D73 password exception.
- **Email deliverability.** Send from the business's own verified domain (SPF, DKIM shown in setup);
  bounces handled; loops and auto-replies suspended (EML-03, EML-04). Shared sending domain protected by
  never sending from unverified workspaces (D18).
- **Privacy / GDPR.** Data minimisation (IP hashed outside security logs), no third-party trackers,
  cookie-free widget, EU hosting before real data, sub-processor list and DPA before go-live (NFR PRIV-01
  to PRIV-04, PRV-05).
- **Accessibility.** WCAG 2.2 AA everywhere incl. widget; full keyboard; new chat messages announced
  politely; drag-and-drop always has button alternatives; axe checks with zero serious issues (NFR A11Y-01
  to A11Y-06).
- **Performance.** API reads p95 under 200 ms; chat under 500 ms p95; agent app LCP under 2.5 s; widget
  under 60 KB; help centre LCP under 1.5 s (NFR PERF-01 to PERF-08).
- **i18n.** UI English only at launch, every string externalised; KB content multilingual; customer's
  preferred language drives article language, AI draft language and a rule condition (discovery, WEB-04).
- **Reliability.** Workers idempotent with retries; zero-downtime migrations; 99.9% after cloud move;
  nightly encrypted backups with one restore drill (NFR OPS, SEC-09).
- **Browsers.** Last 2 versions of Chrome, Edge, Firefox, Safari; widget also iOS Safari 16+ (OPS-05).

## 5. Tech stack that was chosen (ADR 0001, 8 Dec 2026) and a one-line opinion each

| Area | Chosen | Opinion for a solo founder |
| --- | --- | --- |
| Language/runtime | TypeScript strict, Node 26 | Fine. |
| Web | One Next.js 16 app (agent app, admin, portal, help centre), Tailwind 4 + shadcn/ui | Good choice; keep one app. |
| API | Separate Fastify 5 REST API, Zod schemas generating OpenAPI | Overkill at first; Next.js route handlers/server actions are enough until a public API (V1). |
| Realtime | Socket.IO 4.8 with Valkey Streams adapter | Reasonable, but only needed from the chat slice; consider a hosted realtime service. |
| Jobs | BullMQ on Valkey fed by a Postgres outbox | Heavy; a Postgres-backed queue (pg-boss / Graphile Worker) avoids running Valkey early. |
| Database | PostgreSQL 18 + Drizzle 1.0 RC, RLS policies in raw SQL | Postgres + Drizzle good; RLS is worth it here but keep it to a simple policy per table. |
| Auth | Better Auth (password, sessions); own TOTP code (D1) | Better Auth reasonable; use its 2FA plugin rather than hand-writing TOTP. |
| Email | Postmark (inbound + outbound), later Amazon SES; Mailpit locally | Good. |
| Search | Postgres full-text + pg_trgm | Good, no extra service. |
| Files | SeaweedFS self-hosted | Unnecessary; use S3-compatible hosted storage (R2/S3). |
| AI | Claude models via a gateway; Ollama locally | Use the Claude API directly; skip local Ollama. |
| Widget | Preact + Vite, under 60 KB | Good. |
| Monorepo | pnpm 12 + Turborepo, 4 apps + 13 packages | Far too many packages; start with one app (+ widget later). |
| Tests | Vitest 5 + Testcontainers, Playwright + axe | Good; keep. |
| Lint/format | Oxlint (type-aware) + slim ESLint, Prettier | Fine; plain defaults suffice. |
| Hosting | Docker Compose on a home Mac mini via Cloudflare Tunnel until a cloud move | Avoid; use a managed host (e.g. Vercel/Render/Fly + managed Postgres, EU region) from day one. |
| Observability | grafana/otel-lgtm stack + Prometheus, Sentry (EU) | Drop the self-hosted stack; Sentry EU free tier is enough. |

## 6. Process and infrastructure items to DROP

None of these is product. The rebuild should knowingly leave them out.

- The orchestrator plus 12 sub-agents with model/effort assignments, turn limits and lanes (`.claude/agents/*`,
  BUILD-PLAN §1, D22, D58).
- Phase budgets and the Fable cap (`.claude/budget.json`, `docs/phase.json`), the `budget-gate.sh` hook,
  budget forecasts and the budget decisions (D3, D20, D28, D89).
- Spend telemetry: Prometheus, Grafana "Build spend" dashboard, otel-lgtm, `spend-dashboard` and
  `alert-reload` containers, alerts at 80%/100% (INFRA-05, INFRA-05b, INFRA-07, C13).
- Hooks `guard-bash.sh`, `guard-files.sh`, `guard-subagent-files.sh`, `no-merge.sh`; `scripts/merge-gate.sh`;
  CODEOWNERS on all files; the `pr-policy` check; board automation; weekly summary workflow (INFRA-14a/b/e/h).
- Gates G0 to G4 as signed files, the 920-line G0 checklist, "every PR needs Mohsin" (D52).
- The bot account, the GitHub queue runner (`~/.helpdesk-queue-runner`, `~/helpdesk-runner-src`), the GitHub
  App identity proofs and threat model (D19, D23, D27, D51 to D57, D59).
- Claude Code sandbox experiments, decoy files, worktree package-repair scripts and the pnpm store work
  (D33, D36 to D50, INFRA-21/22/25/26).
- 16 ADRs and a 139-operation API contract written before any feature code; migration-lint tooling with
  ~40 fixtures; scenario-per-story tagging with `@ci` levels; "Definition of Ready" checks (D32, D35).
- Four mood boards, design proposals per badge colour, and a 766-line DESIGN.md before any screen existed.
  Keep only the outcome, now replaced by §1c and `docs/DESIGN.md` (20 Dec): a violet accent, friendly
  rounded shapes, Inter with Space Grotesk titles, the status colours.
- `.plan/HANDOFF.md` (2,156 lines), numbered decision logs as a workflow, story `.num` files.

Keep (cheap, standard): one CI workflow (lint, typecheck, test), secret scanning and Dependabot/Renovate,
branch protection with PRs.

## 7. What code exists today

Honest summary: **nothing runs as a product.** There is no screen, no API endpoint and no worker.

- `apps/api`, `apps/web`, `apps/widget`, `apps/worker`: each a 2-line placeholder `export {}`.
- `packages/db`: 14 SQL migrations (with down files) creating the whole MVP schema with RLS (tenancy,
  identity, tickets, chat, rules, SLA, KB, integrations, email, AI, ticket events, outbox, audit), plus
  a migration runner and a migration linter with many fixtures. About 5,800 lines. Never exercised by an
  app; would need re-checking against later decisions (e.g. D63 to D87 changed sign-up).
- `packages/api-spec`: Zod schemas for 139 operations generating OpenAPI and a typed client. About 15,400
  lines; no server implements them.
- `packages/testing`: a two-tenant leak test harness (~1,100 lines). `packages/services`: 36 lines.
- Docker Compose for Postgres, Valkey, SeaweedFS, Mailpit, Ollama, otel-lgtm, spend dashboard, backup.
- CI and repo-policy workflows, Renovate, CodeQL.
- Worth salvaging as reference only: the data model (`docs/architecture/data-model.md`, migrations), the
  holding-page copy, DESIGN.md colour tokens, and the PRD's Gherkin scenarios as test ideas.

## 8. Open product questions the old docs left unresolved

1. ~~**Product name and domain.** Still open (PRD §20). Blocks the workspace address, sender domain, inbound
   address domain and support email shown on the holding page (D82).~~ **Answered in §1k**: ChatNow, `chatnow.help`.
2. Does the owner need two-factor before the first slice ships, or only once a second person is invited?
   (PRD J1.3 says forced before first ticket access.)
3. Where to host after the Mac mini plan (old open item: Render, Fly.io or AWS) and which EU region.
4. Ticket numbers: must they be gapless, and can a workspace choose a starting number? (ADR 0003 questions 1, 3)
5. ~~Conversation statuses: C10a lists Waiting / Active / On hold / Closed, but WS-09 says only "Waiting" or
   the agent's name, no On hold. Which stands?~~ **Answered in §1h**: WS-09 (C10a as finally decided on 10 Dec).
6. ~~When one chat makes several tickets, does each copy the whole transcript or only a selected part? (C1c)~~
   **Answered in §1h**: the whole transcript.
7. ~~New-chat alert (sound twice at 0 and 15 s?) and where open chat tabs sit at 1,280 px (ARCH-03 D4, D7;
   designer recommended option A for both, never decided).~~ **Answered in §1h**: sound at 0 and 15 s; tabs across
   the top of the open-item pane.
8. Error-message details still open: screen-reader count, wording of three sign-up sentences, scope of
   "undo where we can" (D62).
9. ~~Owner transfer and workspace deletion: runbook until V1, but the transfer story was never written (D21).~~
   **Answered in §1f**: both are screens in Release 4.
10. ~~Operator console scope (D80 "amongst other things")~~ **answered in §1g** (counts only, Go-live release); how it
    reads across workspace databases is still open.
11. Mailbox-verification service for V1: which vendor, what it stores (D67, D68).
12. ~~Help centre cookies~~ *(answered in §1i: a signed-in customer's session only, no banner)*; whether customers see an "AI-assisted" label; seeded AI intents generic or
    tailored; ~~whether agents may edit the KB by default~~ *(answered in §1i: yes, a per-agent switch, on by default)*; malware scanner choice (PRD §20).
13. ~~Session lengths (12 h staff / 30 days customers) to be "looked at again" before real customers (D65).~~
    **Answered in §1g**: both kept, fixed.
14. Which extra report metrics join the dashboard (RPT-01, "#110 question 3").
15. Pricing: chat included in every plan, but prices not set (C9). Decided in the Go-live release (§1g).

---

## Recommended first slice

Slice 1 above: owner sign-up with workspace subdomain, email verification with the holding page, sign-in
with the 3-strikes lockout, password reset, sign-out, and an empty inbox page, deployed to a real URL.
Defer two-factor, invitations and the audit-log screen to slice 5; still write audit rows from day one.
