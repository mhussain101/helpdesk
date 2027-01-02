# Roadmap: releases a real team could use

Source for every rule: the area files listed in [`docs/requirements/baseline.md`](requirements/baseline.md), which also says where each § cited below went.
Each release from 3 to Go-live is a GitHub milestone, due on its date in [The dates](#the-dates). Each bullet is roughly one ticket: one PR, one preview link, at most a day.
Before each release: `/grill-with-docs` → `/to-spec` → `/to-tickets`. The bullets below are a starting point for that grilling, not a fixed spec.

The old MVP was about 90 stories across 11 epics. That's months of work. The order below gets something **usable by a 3-person email support team** first (Releases 0–3), then adds what makes it better than the alternatives. Selling starts at version 1, once everything is in, webhooks included (baseline §1c).

---

## The dates

Predicted on 1 Jan 2027 from the pace of merged tickets, plus 2 days to plan each release that has no spec yet. Each is an even
chance: as likely to be early as late. The weeks in the headings below are the original plan, counted from 19 Dec 2026. Nothing
else waits on these dates. Releases 11b and 12 come after go-live and have none yet.

| Release | Original plan | Predicted | Tickets left | Still to plan (2 days) |
| --- | --- | --- | --- | --- |
| 1 | 25 Dec | Done 20 Dec | 0 | |
| 1b | Not in it | Done 21 Dec | 0 | |
| 2 | 1 Jan | Done 24 Dec | 0 | |
| 3 | 15 Jan | **6 Jan** | 35 | Nothing |
| 4 | 22 Jan | **13 Jan** | about 34 | Brief, spec |
| 5 | 29 Jan | **20 Jan** | about 36 | Brief, spec |
| 6 | 19 Feb | **30 Jan** | about 50 | `/wayfinder`, research (what carries live messages), brief, spec |
| 7 | No date | **5 Feb** | about 32 | Research (what runs jobs every 5 minutes), brief, spec |
| 8 | No date | **13 Feb** | about 38 | Brief, spec |
| 9 | No date | **17 Feb** | about 18 | Research (the AI service), brief, spec |
| 9b | No date | **21 Feb** | about 12 | Brief, spec |
| 10 | No date | **25 Feb** | about 18 | Brief, spec |
| 11 | No date | **3 Mar** | about 22 | Research (Slack), brief, spec |
| Go-live | No date | **8 Mar** | about 24 | Research (payments, virus scanner), brief, spec |

The order is research, the grilling, the brief, the spec, then the tickets (`workflow.md`, "The stages"). "Research" is named where a
release relies on an outside service that `docs/research/` doesn't cover; 9b uses the AI service chosen for 9. What Zendesk does is
already there for every release but Go-live. The grilling can still find a choice that is hard to undo, which needs research too.

**How they are predicted**

1. **Pace:** count the merged PRs that built a release's ticket, for every full day since 20 Dec. Bugs, tests and admin don't count
   as pace, but the days they took do: 102 tickets in 13 days, or 7.8 a day (9 on 20 Dec, 9.6 a day on 21–29 Dec, 2.3 a day on 30 Dec–1 Jan).
2. **Work left:** the open tickets of a release that has them. For one that doesn't, an estimate from its bullets and
   `requirements/later/`. Every "about" is a guess until `/to-tickets` has run.
3. **Planning:** 2 days for each release that has no spec (No. 219), counted as if no ticket merges in them.
4. **Dates:** replay those 13 days at random, 20,000 times, until the work is done, with each "about" anywhere from 20% fewer tickets to
   45% more, and Release 3 up to 20% more. The middle result is the date.
5. **Check the order:** "Blocked by", at most three sessions at once, and one ticket at a time that changes the database.
   Release 3's 35 tickets need 14 to 17 rounds.

If every later release has 45% more tickets than estimated, go-live is about 20 Mar; with 20% fewer, about 24 Feb. The planning
days add 20 days to go-live: a release planned while the one before it is being built gets its 2 days back. Waits
outside the code, such as legal pages and a payment provider's checks, aren't counted.

**Predict again** when a release is finished or its tickets are written: update this table and the milestones' due dates, and say which
dates moved and why.

---

## Release 0: Walking skeleton (target: day 1–2)
*Proves the pipeline end to end: code → PR → CI → preview → production.*

- [x] Next.js app deployed on Vercel at a real URL (https://chatnow.help), with a landing page
- [x] CI (lint, typecheck, unit and browser tests) required on `main` (since 28 Dec 2026, ADR 0012)
- [x] Drizzle set up with a first migration (auth + workspace tables); PGlite locally and in CI
- [x] Neon connected on Vercel (Frankfurt, functions in `fra1`)
- [x] Sign up (email, password, workspace name) → lands on an **empty inbox page** showing the workspace name
- [x] Sign in / sign out
- [x] One Playwright smoke test: sign up → see empty inbox

## Release 1: Safe sign-up (≈ week 1)
*Spec: issue #3. Tickets #4–#13. Decisions from the Release 1 grilling (19 Dec) are in `docs/requirements/baseline.md` §1a.*

- [x] #4 Verify your email before the inbox (D72, D74, D77, D84)
- [x] #5 Send the email again: 1-minute wait, 3 per 24 hours, only the newest link works (D82)
- [x] #6 Don't reveal existing accounts at sign-up
- [x] #7 Choose your workspace address (TEN-01, D81)
- [x] #8 Timezone on sign-up (D74)
- [x] #9 Password rule: 10+ characters, leaked passwords refused
- [x] #10 Forgot password: 60-minute single-use link (IAM-01)
- [x] #11 Lock after 5 wrong passwords for 15 minutes, email at each lock
- [x] #12 Per-IP sign-in limit: 20 failed per 15 minutes
- [x] #13 12-hour idle sign-out (D65)

## Release 1b: Sign-up tidy-up (after Release 1)
*Spec: issue #39. Tickets #40–#47, plus the restyle #49–#50 (design decisions, baseline §1c). Decisions from the Release 1b grilling (20 Dec) are in `docs/requirements/baseline.md` §1b.*
*Can start at once: #40, #41, #42, #43. "3 sign-ups per email per day" (D65) needs no ticket: emails are capped at 3 a day per address.*

- [x] #40 "Demo environment" notice on sign-up, off at go-live via `DEMO_NOTICE` (PRIV-03)
- [x] #41 Support email line on the holding page, from `SUPPORT_EMAIL` (D82). *Mailbox set up (21 Dec).*
- [x] #42 Change email address on the holding page: 3 changes max, 3 emails a day per address (D79, D84)
- [x] #43 Your recent sign-ins: audit rows for sign-in, failed sign-in and sign-out (D8, D9)
- [x] #44 Sign-up with a known email keeps its form, so changing away looks the same (amends #6, ADR-0001). *After #42.*
- [x] #45 At most 5 holding-page presses an hour per IP (D87). *After #42.*
- [x] #46 Email suggestion on sign-up and change email: provider predicted as you type, typos corrected (D67, amended 21 Dec). *After #42.*
- [x] #47 Daily cleanup: unfinished sign-ups deleted after 7 days, idle sign-outs recorded (D65). *After #43, #44. Owner: add `CRON_SECRET` in Vercel before merge.*
- [x] #49 The new look on every screen, light and dark, following the device (§1c, DESIGN.md)
- [x] #50 The new sign-up page: violet panel, address pill (§1c). *After #49.*

## Release 2: Tickets (≈ week 2)
*An agent can run their support from this. Spec: issue #73. Tickets #75–#94. Decisions are in `docs/requirements/baseline.md` §1d to §1g and §1j, and ADR-0002; the layout is in `docs/DESIGN.md` "The app (Release 2)".*
*Can start at once: #75, #76, #77.*

- [x] #75 Each workspace gets its own database (TEN-02, ADR-0002, §1d).
- [x] #76 Sign-up says "Subdomain" (TEN-01, §1g).
- [x] #77 Onboarding: name, phone and team size (§1e).
- [x] #78 Work and sign in at your own subdomain (§1g, IAM-01, D16, D81). *After #75.* *Owner: add the wildcard domain `*.chatnow.help` in Vercel before merge.*
- [x] #79 "Forgot your subdomain?" sends a reminder (§1g). *After #78.*
- [x] #80 The app frame: rail, avatar menu and phone bar (§1d, WS-01). *After #77.*
- [x] #81 "Your details" in the avatar menu (§1e). *After #80.*
- [x] #82 Customers list and New customer (WS-08, §1d, §1e). *After #75, #80.*
- [x] #83 Edit a customer (WS-08, §1e, §1f). *After #82.*
- [x] #84 Create a ticket and open it (TKT-01, TKT-02, WS-01, §1d). *After #82.*
- [x] #85 A customer's tickets on their page (WS-08, §1d). *After #84.*
- [x] #86 Change a ticket's status, priority, assignee and subject (TKT-01, TKT-02, §1d, §1e). *After #84.*
- [x] #87 Reply to a ticket or add an internal note (WS-03, TKT-01, TKT-02, §1d). *After #86.*
- [x] #88 Customer panel and Change customer (WS-08, TKT-02, §1d). *After #86.*
- [x] #89 Inbox status filter, sorting and pages (WS-01, §1d). *After #86.*
- [x] #90 Sample ticket and guided first reply (§1e). *After #77, #87.*
- [x] #91 Search tickets and customers (TKT-08, §1d). *After #84.*
- [x] #92 Delete a ticket, undo and restore (TKT-09, TKT-02, §1d). *After #89.*
- [x] #93 Deleted tickets are gone for good after 30 days (TKT-09, §1d). *After #92.*
- [x] #94 Choose your data region at sign-up (§1d, ADR-0002). *After #75.* *Owner: create the London Neon project and add its connection string in Vercel before merge.*

## Release 3: Email in and out (≈ weeks 3–4). **First version a team could use.**
*Decisions from the Release 3 grilling (24 Dec) are in `docs/requirements/baseline.md` §1k. It is built as three parts, in this order, each with its own spec and tickets.*

**3a: Email both ways on the built-in address, and the web form**
*Spec: issue #139. Tickets #140–#154. The screens were decided in a design session on 24 Dec: `docs/DESIGN.md` "Release 3a screens", and baseline §1k "Design session for 3a's screens".*
*Can start at once: #140, #141, #142.*

- [x] #140 Settings: the Workspace page (§1g, §1k).
- [x] #141 What a subdomain opens: the business's page (§1g, §1k).
- [x] #142 Public replies are emailed, with a delivery line (EML-03, §1k). *Owner: in Resend, add the domain `mail.chatnow.help` for sending and add its DNS records before merge.*
- [x] #143 At most 100 reply emails a day (§1k). *After #142.*
- [x] #144 Web form: send a request, confirm it by email, get a receipt (WEB-01, §1g, §1k). *After #141, #142.*
- [x] #145 Bot check and limits on the web form (WEB-01, §1k). *After #144.* *Owner: create a free Cloudflare account and a Turnstile widget for `chatnow.help`, and add its two keys in Vercel before merge.*
- [x] #146 "One more thing": a phone number after confirming (§1k, §1j). *After #144.*
- [x] #147 The Held list: read a held message, make a ticket of it, or delete it (EML-04, §1k). *After #144.*
- [x] #148 An email to the built-in address becomes a ticket (EML-01, §1k). *After #144.* *Owner: in Resend, switch on receiving for `mail.chatnow.help`, create the webhook for received and bounced emails, and add its signing secret in Vercel before merge.*
- [x] #149 A reply by email joins its ticket and reopens it (EML-02, §1e, §1k). *After #148.*
- [x] #150 Automatic replies, delivery failures, own and staff mail, and loops are held (EML-04, §1k). *After #147, #149.*
- [x] #151 A reply that couldn't be delivered reopens the ticket (EML-03, §1k). *After #148.* *Owner: in Resend, add `email.suppressed` to the webhook's events, beside `email.received` and `email.bounced`, before merge.*
- [x] #152 Change the subdomain (§1g, §1k). *After #140, #148.*
- [x] #153 Settings: the Email page (§1k). *After #140, #143, #144.*
- [x] #154 Emails to staff about a new ticket, a customer reply and a bounce (§1k). *After #149, #151.*

**3b: Make it yours**
*Spec: issue #183. Tickets #184–#207, in the build order of baseline §1l. The screens and wording were decided in a design session on 26 Dec: `docs/DESIGN.md` "Release 3b screens", and baseline §1l "Design session for 3b's screens" and "Wording for part 3b".*
*Can start at once: #184, #185.*
*Changed on 26 Dec, after #209's review: logins are stored in each workspace's data region, not in London (baseline §1m, ADR-0010). #184 is now only "The app runs in London".*

- [x] #184 The app runs in London (§1l, §1m, ADR-0009).
- **Logins in each workspace's data region** (§1m, ADR-0010). *Spec: issue #212. Tickets #213–#221, built now, while only test data exists. #213 to #220 merge in one batch; until the move (#220) has run on production, today's test workspaces can't be signed in to. Can start at once: #213, #214.*
  - [x] #213 The "Data region" menu follows the visitor's country, and the regions are one list (§1m).
  - [x] #214 A workspace's name and settings are stored in its own database (§1m).
  - [x] #215 Staff logins are stored in their workspace's database (§1m, ADR-0010). *After #214.*
  - [x] #216 Sign up again with the same email: unfinished sign-ups stand alone, and "You already have an account" goes (§1m). *After #215.*
  - [x] #217 "Forgot your subdomain?" names every helpdesk (§1m). *After #215.*
  - [x] #218 The workspace list is stored in the main database, in London (§1m, ADR-0010). *After #213, #216.* *Owner: create the main database's Neon project in London. In Vercel, for previews first and for production just before the batch merges, point `DATABASE_URL` at it and give Frankfurt's connection the name `EU_DATABASE_URL`. Give previews a branch of the new project. The PR's guide has each step.*
  - [x] #219 A region database in each data region: sign-ups, staff email lists and limits (§1m, ADR-0010). *After #217, #218.*
  - [x] #220 Move today's test logins into their workspaces' databases (§1m). *After #219.* *Owner: once the batch is on production, run the move following the PR's guide and check its counts.*
  - [x] #221 Remove the old accounts tables (§1m). *After #220, in the next batch.* *Owner: before merging it, confirm the move was run on production and the test workspaces open.*
- [x] #185 Suspend a customer and lift the suspension (§1e, §1k, §1l).
- [x] #186 What a suspended customer sends is held (EML-04, §1l). *After #185.*
- [x] #187 Mark as spam (§1k, §1l). *After #186.*
- [x] #188 Emails go out through Amazon SES, in the workspace's own region (EML-03, §1l, ADR-0008). *After #184.*
- [x] #189 Emails come in through Amazon SES, and spam and viruses are held (EML-01, EML-02, EML-04, §1l, ADR-0008). *After #188, #186.*
- [x] #190 A bounce from Amazon names the address that failed (EML-03, §1l). *After #189.* *Owner: in each region, switch on bounce notices to the app for the emails ChatNow sends (guide: `docs/runbooks/190-amazon-bounces.md`), then TC-190-02, both as part of #191.*
- [x] #191 Amazon works end to end on previews, tested with real emails; the live site stays on Resend until go-live (§1l, ADR-0008). *After #188, #189, #190.* *Owner: the rest of the Amazon setup, on this ticket's preview (guides: `docs/runbooks/188-amazon-email.md`, `docs/runbooks/189-amazon-receiving.md`, `docs/runbooks/190-amazon-bounces.md`), then TC-188-02, TC-189-02, TC-190-02 and TC-191-02. Once it is merged, set `MAIL_SERVICE` and `AMAZON_ACCOUNT_ID` for all of Preview. Leave `MAIL_SERVICE` out of Production.*
- [x] #250 What became of a reply's email: a mark by its time, its details, and toasts (EML-03, §1k). *After #191.* *Owner: update the Amazon stack in each region (guide: `docs/runbooks/190-amazon-bounces.md`, part 3), then TC-1465 and TC-1466. In Resend, add `email.delivered` to the webhook's events.*
- [x] #192 CCs: add and remove them in the reply box, and a reply goes to everyone (TKT-05, §1k, §1l). *After #191, #185, #250.*
- [x] #193 People copied in on an email become CCs, and a CC's reply joins the ticket (TKT-05, EML-01, EML-02, §1l). *After #192.*
- [x] #194 Change customer: keep the old customer as a CC (TKT-05, §1l). *After #192.*
- [x] #195 Attach files to an internal note or a new ticket, and open them on the ticket (TKT-04, §1h, §1k, §1l, ADR-0008). *After #191.* *Owner: on the two stores, add the rule that lets the app's pages upload to them, and give the access key the right to their files folder; then set `AMAZON_ACCOUNT_ID` for Production, so that files work on the live site too. Guide: `docs/runbooks/195-amazon-files.md`.*
- [x] #196 The Files sheet: every file on a ticket in one place (TKT-04, §1l). *After #195.*
- [x] #197 Files on a reply: the customer gets attachments, or links over 20 MB (TKT-04, EML-03, §1l). *After #195, #192.*
- [x] #198 Files on a customer's email are attached to their message (TKT-04, EML-01, EML-02, §1k, §1l). *After #195.*
- [x] #199 Files on the web form (WEB-01, TKT-04, §1l). *After #195, #198.*
- [x] #200 HEIC pictures become JPEG (TKT-04, §1l). *After #197, #198, #199.*
- [x] #201 Each workspace can store 1 GB of files (TKT-04, §1l). *After #197, #198, #199.*
- [x] #202 Ask for details: email a customer a link to add their phone number (§1k, §1l, §1j). *After #191, #185.*
- [x] #203 Support addresses: forward your own addresses in, and test them (EML-01, §1k, §1l). *After #191.*
- [x] #204 Google's confirmation code is shown in Settings (§1l). *After #203.*
- [x] #205 Your own domain: add it, see its 3 records and check them (§1k, §1l, ADR-0008). *After #203.* *Owner: give the access key the right to add, read and remove domains in SES, in both regions. Guide: `docs/runbooks/205-own-domains.md`.*
- [x] #206 Emails to customers come from your reply address (EML-03, §1k, §1l). *After #205, #202.* *Owner: let the access key send from businesses' own domains. Guide: `docs/runbooks/206-send-from-own-domains.md`.*
- [x] #207 A domain that stops being verified falls back, and comes back by itself (§1k, §1l). *After #206.*

**AWS setup**
*Planned with the owner in #249 on 28 Dec: ADR-0014 and `docs/agents/aws.md`. Beside 3b, in any order the blockers allow. The rest is under Go-live.*

- [x] #283 Email and files in London and Frankfurt come from one template, with descriptions and tags (ADR-0014). *Owner: say yes to AWS's list of changes.*
- [x] #284 The app's access to Amazon, and a look-only role for Claude, come from a template (ADR-0014). *After #283.* *Owner: say yes to AWS's list of changes, and add the role to the CLI profile.*
- [x] #285 Amazon's account settings: email only from its own region, the lower price, and the locks (`email.md`, ADR-0014). *Owner: say yes before they are changed.*
- [x] #286 AWS cost alerts: a $10 monthly budget, and tags in cost reports (ADR-0014). *After #283.* *Owner: say yes to AWS's list of changes, and confirm the alerts' email address.*
- [x] #304 Everything about emailing customers is in one place in the code; nothing changes for a user (EML-03). *Before #206 and #207, which change what it holds.*
- [x] #287 Count each workspace's emails, day by day (EML-01, EML-03, `email.md`).
- [x] #292 A script shows each workspace's emails and files together (`email.md`, `files.md`). *After #287, #201.*
- [x] #306 Who has which subdomain is in one place in the code; nothing changes for a user. *Before Release 4's "Delete workspace", which adds to it.*

**3c: Customer portal**
*Planned with the owner on 1 Jan 2027 (#168): the rules are in `docs/requirements/later/portal.md`, the screens in `docs/DESIGN.md` "Release 3c screens". Three specs, one after another.*

- [ ] Customer logins: sign up, sign in, forgot password, with separate customer and agent sign-in pages (baseline §1g, §1k, ADR-0007, ADR-0015). *Spec: issue #458.*
- [ ] The portal: My requests with search, a request and replying, new request, mark one as solved, CCs, files, and a profile with a phone number, a personal time zone, the password and recent sign-ins (WEB-03, WEB-05, baseline §1g, §1i, §1k). *Spec: issue #500.*
- [ ] An upload link an agent sends, for a customer to add files to a ticket: one page, no view of the ticket, works for 4 days and until the customer submits or an agent replies (baseline §1l "Design session for 3b's screens"); the Settings page "Customer portal"; and what staff can do about a customer's login. *Spec: issue #498.*

## Release 4: A team (≈ week 5)
- [ ] Invite agents (7-day link), roles (owner, admin, agent), deactivate (IAM-07)
- [ ] Two-factor (TOTP) for staff, recovery codes (IAM-02, D75)
- [ ] Groups and per-agent ticket scope (ADM-01, IAM-06)
- [ ] Your devices, new-device emails, signing others out, and admins resetting or setting an agent's password (baseline §1g)
- [ ] A personal time zone and date format in "Your details" (baseline §1g)
- [ ] Collision detection (WS-04) and followers (baseline §1e)
- [ ] The bell: the assignee is notified in ChatNow of a new ticket, a customer reply and a reply that couldn't be delivered (baseline §1k)
- [ ] Transfer ownership, and Delete workspace with 30 days to restore (baseline §1f)

## Release 5: Work the queue faster (≈ week 6)
- [ ] Views (starter set + personal/shared) (RUL-01)
- [ ] Macros (RUL-02)
- [ ] Custom fields for tickets and customers; admins choose which forms and screens show each one, including what the web form's "One more thing" page asks (ADM-03, baseline §1d, §1k)
- [ ] Bulk update (TKT-06)
- [ ] Merge tickets (TKT-07) and merge customers; organisations; manual tags (baseline §1e)
- [ ] Import customers, organisations and tags from a spreadsheet (baseline §1g)
- [ ] Tags on customers and organisations, copied to their new tickets; drop-down choices that add a tag (baseline §1f)
- [ ] Formatting in the reply box, and incoming emails shown with their own formatting (baseline §1k)

## Release 6: Live chat (≈ weeks 7–9)
Your differentiator ("chat in every plan"). The Zendesk chat research questions were answered on 22 Dec (baseline §1h, `docs/research/zendesk/chat.md` §6); the Release 6 grilling covers what they leave open, then a design session for the widget and the chat tabs.

- [ ] Widget: one script tag, brand colour, title, logo, launcher left or right, hide-launcher setting, domain allowlist, live preview, "This chat is recorded", "Powered by ChatNow" (CHT-01, baseline §1h)
- [ ] Customers chat in real time: plain text up to 4,000 characters, typing indicators, attachments (50 MB), card numbers masked (CHT-05, baseline §1h)
- [ ] Chats and tickets in one inbox: "Waiting" or the agent's name, an Ended filter, no conversation statuses (WS-09, baseline §1h)
- [ ] Agent statuses Online, Transfer only, Away, Offline; offers with Accept or Pass; Take chat; new-chat sound and notification (CHT-04, baseline §1h)
- [ ] Open chats as tabs across the top of the open item, with ticket tabs (baseline §1e, §1h)
- [ ] Pre-chat form: name, email and up to 3 custom fields; a drop-down choice can pick the group (C2a, baseline §1h)
- [ ] Offline form: name, email, message and up to 3 custom fields, confirmed by email, becomes a ticket (CHT-08, baseline §1h)
- [ ] Ending: by the agent, "End chat" in the widget, silence (3 to 15 minutes), visitor left after 10 minutes; rating (C5a, CHT-12, baseline §1f, §1h)
- [ ] Turn a chat into one or more tickets, each with the whole transcript; "Ask for email" (C1a–C1c, CHT-11, baseline §1h)
- [ ] Transfers to an agent or a group, with a note; chat routed to a group (baseline §1h)
- [ ] Customer panel: pages viewed during the chat, browser, device, country; signed identity links the customer (IAM-08, baseline §1h)
- [ ] Widget JavaScript API: open, close, show, hide, identify, prefill, setGroup, unread count (baseline §1h)
- [ ] Block a customer's IP for 30 days; suspended customers flagged; macros with "/" in chat (CHT-09, baseline §1h)

## Release 7: Rules, business hours, SLAs
Also follow-up tickets and satisfaction surveys (baseline §1e). Its rules route by tag (set the group) (baseline §1f). From the chat research (baseline §1h): the widget goes offline outside business hours. From the Release 3 grilling (baseline §1k): access modes, allow and block lists, and editable signatures.

## Release 8: Knowledge base and help centre
The Zendesk Knowledge research questions were answered on 22 Dec (baseline §1i, `docs/research/zendesk/knowledge.md` §6); the Release 8 grilling covers what they leave open.

- [ ] Categories and sections (no nesting), each public, signed-in customers or agents only; manual order with drag and Move up/down (KB-01, baseline §1i)
- [ ] "Can edit the help centre": admins always, agents by a per-agent switch, on by default; only admins change structure and languages (baseline §1i)
- [ ] Write and publish an article in Markdown with a preview: tables, code, Note and Warning callouts, YouTube (no-cookie) and Vimeo embeds, images and files (50 MB, 20 per article) (KB-02, baseline §1i)
- [ ] Archive with restore, and delete for good from the Archived list (KB-02, baseline §1i)
- [ ] Revisions: every save kept, compare, restore as a new draft (KB-03, baseline §1i)
- [ ] The public help centre: logo and colour, "Popular articles" (up to 6 promoted), other articles in the section, "Powered by ChatNow", sitemap; a "Help centre" switch, off until an admin turns it on (KB-06, baseline §1i)
- [ ] Search: results with a category filter, and up to 5 titles as you type (KB-05, baseline §1i)
- [ ] "Was this helpful?" once per IP per day, with a "No" comment only editors see; views, votes and comments in the article list (KB-07, baseline §1f, §1i)
- [ ] Languages: human translations with statuses, a language menu, URL then profile then browser, "not available in your language" notice, hreflang (KB-04, baseline §1i)
- [ ] Articles from the reply box: insert a link or the text (KB-08)
- [ ] Create an article from a ticket; "Article requests" list for requests and flags (baseline §1i)
- [ ] Web form suggests up to 3 articles (WEB-02)
- [ ] "Show chat on your help centre", on by default (baseline §1h)

## Release 9: AI assist · Release 9b: AI agent for customers · Release 10: Privacy/audit/retention · Release 11: Reports, webhooks, Slack, onboarding
In that order unless customer conversations say otherwise. Release 11 also brings external IDs (baseline §1e) and "Searches with no results" in the reports (baseline §1i). Release 9b answers customers only from published help-centre articles, chat first, with onboarding's "Tell us about your business" step (baseline §1f). From the chat research (baseline §1h): Release 10 lets an admin delete a single conversation and masks card numbers in tickets; Release 11 brings chat reports and the three conversation webhooks without message text.

## Go-live (after Release 11). **Selling starts here.**
*Its own grilling first. "Version 1" means this release (baseline §1g).*

- [ ] Plans and payment, owner only; no trial, a business pays from day one; prices and any limits; legal pages. The Pro plan can remove "Powered by ChatNow" from the widget (baseline §1h)
- [ ] Test workspaces deleted (30 days' notice); unpaid workspaces deleted 30 days after sign-up
- [ ] Operator dashboard on `chatnow.help`: counts only, each workspace's emails by month (#287) and the size of its files among them
- [ ] Operator access to a workspace, granted by its owner for a limited time
- [ ] Virus scanner for attachments
- [ ] Vercel moves from Hobby to Pro (commercial use; jobs that run every minute, so failed emails are retried on a schedule). *(Email moves to Amazon SES at go-live, below.)*
- [ ] #281 Previews and the live site each have their own AWS setup (ADR-0014). *After #284, and before the live site moves to Amazon.* *Owner: add the DNS records of the previews' mail domains, and say yes before old test files are deleted.*
- [x] #282 Keep a record of changes made in AWS, for 1 year (ADR-0014). *After #283.* *Owner: say yes to AWS's list of changes.*
- [ ] AWS before the first customer (ADR-0014): raise the $10 budget; decide whether each workspace becomes an Amazon "tenant", so that one sender can be paused alone (about $0.005 a month each, and $0.005 per 1,000 emails); decide whether deleted files can be recovered for a few days; compare the files Amazon stores with our records (`later/releases.md`); go through the account's safety again
- [ ] The live site moves to Amazon for email (baseline §1l, ADR-0008): set `MAIL_SERVICE=amazon` and `AMAZON_ACCOUNT_ID` for Production, and point the calls of the live site's own AWS setup (#281) at it, in both regions. Before that, check that `chatnow.help` has the configuration set `chatnow` in both regions, so that a bounced sign-up email is told of (#274). Every workspace's address then names its region, and `mail.chatnow.help` stops receiving
- [ ] Then remove `MAIL_SERVICE` and all of Resend: its adapter, webhook handling and settings in the code, its DNS records and those of `mail.chatnow.help`, its webhook, and its key in Vercel
- [x] ~~An automatic spam filter for incoming email~~ *(Amazon's spam and virus verdicts hold email once the live site is on Amazon, baseline §1l.)*
- [ ] Must a paying business verify its own email domain before emailing customers? (optional until then, baseline §1k)
- [ ] Does switching off "Powered by ChatNow" on emails need the Pro plan? (a free switch until then, baseline §1k)

After go-live: Google, Microsoft and single sign-on for agents and admins; help-centre review and approval, custom domain, machine translation and AI writing help (baseline §1i); a public API, including a conversations API like Zendesk's and webhooks with message text, opt-in (baseline §1h); a record of who viewed what, as a paid extra.

Also after go-live, online seller integrations (added 24 Dec; not grilled yet). Customer requests can move any of them up.

**Planned**
- [ ] Shopify: connect a store, see the customer's orders beside their ticket
- [ ] eBay: buyer messages become tickets, replies go back to eBay (its Message API reads and sends)
- [ ] Amazon: buyer messages become tickets. Amazon's Messaging API can't answer buyers' messages, so check whether its buyer email relay can do it before planning this
- [ ] WooCommerce: the same order panel as Shopify, with its own store connection

**Check demand and API access first:** Etsy, TikTok Shop.

**Only if paying customers ask:** BigCommerce, Wix, Squarespace, Walmart, OnBuy, Zalando.

## Release 11b: A copy of the app in each data region
*Its own small release; firm up closer to the time (baseline §1m, ADR-0010). It doesn't hold up go-live: until it ships, the privacy page says that EU passwords and pages pass through the app in London.*

- [ ] Try whether one Vercel project can forward requests to another, before choosing how `acme.chatnow.help` reaches the app copy in its workspace's region (a lookup in front of every request, or a DNS entry per workspace)
- [ ] A copy of the app in the EU, so an EU workspace's pages and passwords stay in the EU. Staff still go straight to their own subdomain

## Release 12: More data regions
*Firm up closer to the time (ADR-0002, ADR-0010).* The other Neon regions in the sign-up list: US East (N. Virginia, Ohio), US West (Oregon), Asia Pacific (Singapore, Sydney), South America (São Paulo). A region is offered only together with a copy of the app near it (Release 11b), because an app in London with a distant database is slower, not faster. Each is one entry in the list of regions, with its database, and gets its own home for email, as the EU and UK have (baseline §1l, ADR-0008).

---

## Decisions you need to make (and when)

| Decision | Needed by | Default if you don't decide |
| --- | --- | --- |
| Product name and domain | Decided (24 Dec, baseline §1k) | **ChatNow** on `chatnow.help`. "Axon" was considered and dropped (trademark risk). |
| Owner must set up two-factor before first use? | Decided | No. Two-factor arrives for everyone in Release 4. |
| Hosting region | Decided (26 Dec, baseline §1l and §1m) | The app in London (ADR-0009). Workspace data and staff logins in EU or UK, chosen at sign-up (ADR-0002, ADR-0010), with its email through Amazon in the same region from go-live, and through Resend until then (ADR-0008). Until Release 3b ships: Vercel `fra1`, Neon Frankfurt. |
| Pricing | Go-live release grilling | Not needed before it |
| Chat open questions (baseline §8, items 5–7) | Decided (22 Dec, baseline §1h) | |
