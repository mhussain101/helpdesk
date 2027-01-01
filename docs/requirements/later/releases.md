# Starting points for later releases

Current rules only. The tag in square brackets is the section of the old baseline a rule came from; where it came
from and what it replaced: `docs/requirements/archive/`.

## Release 4: the team

- Collision detection (WS-04): "Aisha is viewing / replying". Followers (internal watchers). [§1e]
- **Transfer ownership**: a screen for the owner only. The new owner must be an active admin (two-factor is mandatory
  from Release 4). The owner re-enters their password and a two-factor code; the old owner becomes an admin; both get an
  email; it is audited. Slice 5's "Ownership must be transferred first" points here. [§1f]
- **Delete workspace**: a **Delete workspace** button in a "Danger zone" at the bottom of workspace settings, owner only
  (admins don't see it). Confirming takes the subdomain typed in, the password and a two-factor code; it is audited.
  [§1f]
  - At once the workspace closes: staff can't sign in; the web form, portal, widget and inbound email stop.
  - For **30 days** the owner can sign in and sees only a "Restore workspace" page.
  - After 30 days the workspace's database is dropped and its subdomain freed.
  - Every staff member gets an email when it closes; the owner gets another when it is gone for good.
  - No "export first" step until data export exists (Release 10).
- Admins invite agents; only the owner adds or removes admins. Nobody is deleted, only deactivated. [§1g]
- A deactivated agent's **unfinished** tickets become unassigned in the same group. Solved and closed ones keep their
  name. [§1g]
- Admins can sign an agent out of every device, and the owner anyone. Everyone sees their own devices, and is emailed
  when a new one signs in. [§1g]
- An admin can send an agent a password reset email, or set a password, which the agent must change at their next
  sign-in. Setting one emails the agent, signs them out everywhere and is recorded. [§1g]
- **Personal time zone for agents, admins and the owner** in "Your details"; their browser's time zone until they
  choose. It changes only how times are shown to them ("Your recent sign-ins" included): business hours, SLAs and rules
  use the workspace's. One 24-hour clock for everyone. [§1g]
- **Personal date format** beside it in "Your details": the owner, admins and agents each choose how dates are written
  for them, such as UK or US order. Until then everyone sees "23 Dec 2026, 09:31". The list of formats is settled in the
  Release 4 grilling. [§1g]
- No agent aliases: customers see the first name only. [§1g]
- **The bell** arrives in **Release 4**, with the team (it moves the ticket notifications of WS-06 forward from Release
  6). It lists, for the assignee: a new ticket, a customer reply, and a reply that couldn't be delivered. An unassigned
  ticket notifies every staff member. It refreshes when a page opens and about once a minute; instant arrives with chat
  (Release 6). It is personal: an owner or admin is not notified about a ticket assigned to someone else. They see every
  assignee's tickets in the inbox, as now; there is still no home dashboard (C3b). The bell's details are for the
  Release 4 grilling. [§1k]
- Invitation: single-use link valid 7 days; accepting needs a password and two-factor enrolment; "This invite has
  expired" / "already been used" messages; ended invitations deleted after 30 days (IAM-07, D15). [§3 Slice 5]
- Two-factor is mandatory for owner, admins and agents (IAM-02, D75): TOTP, 30 s step, one step of drift; 10 recovery
  codes shown once; 15-minute lock after 5 wrong codes; an admin resets an agent's lost factor after re-entering their
  own password (D10). QR code drawn in the browser (D14). [§3 Slice 5]
- Deactivation ends all sessions at once, and so does demotion. The owner cannot be deactivated or demoted until
  ownership is transferred ("Ownership must be transferred first") (IAM-07). [§3 Slice 5]
- See and end my sessions (IAM-04). Change my own email via a link sent to the new address, audited (D76, new scope).
  [§3 Slice 5]
- Groups: at least one per workspace, names unique; starter groups Support and Escalations (ADM-01, TEN-03). [§3 Slice
  5]
- Ticket scope per agent: all / my groups / assigned to me (IAM-06). [§3 Slice 5]

## Release 5: organising tickets

- **Release 5**: TKT-07 "mark as duplicate" is a Zendesk-style **merge** of tickets. **Merging customers**, which is how
  a customer gets a second email. **Organisations**: a name and optional email domains; a customer belongs to at most
  one, joined by email domain; an organisation page lists its customers and tickets; the portal's "my organisation's
  tickets" comes with it. **Manual tags** on tickets, used by views and macros. **Views**: up to 10 columns, no group-by
  at first, and "after update: stay / next in view" (no play mode). Admins make shared views and macros, agents personal
  ones. **Custom fields**: "required to solve", yes; conditional fields, later. [§1e]
- **Tags on customers and organisations**: an admin or agent tags a customer or an organisation from its page. Each
  **new** ticket from that customer, or from anyone in that organisation, gets those tags copied when it is created,
  shown in the ticket's history. Changing a customer's or organisation's tags later doesn't touch existing tickets, and
  editing a ticket's tags doesn't change the customer. No setting to switch it off. Example: tag your VIP customers
  `vip`, and every ticket they send arrives tagged `vip`. [§1f]
- **Organisations** (ADM-02): a name, optional email domains, and tags. No "tier". Free-mail domains (gmail.com and the
  like) can't be mapped. [§1f]
- **Drop-down custom fields**: each choice can carry a tag, added to the ticket when that choice is picked (for example
  a web form's "What's it about?" choice "Billing" adds `billing`). [§1f]
- Custom fields (Release 5, ADM-03) cover customers as well as tickets: admins add fields and choose which forms and
  screens show each one (new-ticket form, ticket page, customer page; later the web form and portal). [§1d]
- **Release 5**: customers, organisations and their tags imported from a spreadsheet (CSV). [§1g]
- Views: starter views My open, Unassigned in my group, SLA at risk, Stalled 24h; personal and shared views; max 10,000
  results; under 300 ms (RUL-01, TEN-03). [§3 Slice 6]
- Macros: one click fills a reply and sets fields; preview before applying; placeholders such as first name and ticket
  link; a missing value renders blank (RUL-02, RUL-06). [§3 Slice 6]
- Custom ticket fields (drop-down, checkbox, text, number...), archive and restore with stable option keys; arrange the
  form; drag also works with Move up / Move down buttons (ADM-03, ADM-04, A11Y-06). [§3 Slice 6]
- Bulk update up to 100 tickets ("Select 50 more matching") (TKT-06). Mark as duplicate (TKT-07), now a merge (§1e). [§3
  Slice 6]

## Release 6: chat

- Automatic routing is for chat only. The rest is in `chat.md`. [§1e]

## Release 7: rules, business hours, SLAs

- **Release 7**: follow-up tickets for replies to Closed tickets (a new ticket linked to the closed one). Tags set by
  rules. **Satisfaction surveys** sent by a rule after Solved, with chat's 3 faces; the customer can change their rating
  until the ticket closes. **SLAs**: first reply, next reply and resolution only; each policy uses business hours or
  calendar hours for all its targets. [§1e]
- **Routing by tag**: rules use tags as conditions ("tag is", "tag isn't") and actions ("add tag", "remove tag"), and
  can set the group. Example: "if tag is `billing`, set group to Finance"; the ticket then shows in Finance's
  "Unassigned in my group" view and a Finance agent takes it. Nobody is assigned automatically (automatic routing of
  tickets stays out, §1e). Rules can also test the customer's organisation. [§1f]
- **Keyword rules**: a rule can add a tag when the subject or message contains given words. [§1f]
- **Release 7**: the wording of automatic emails becomes editable. [§1g]
- Access mode: Open, Restricted (allow-listed only) or Closed (known customers only); applies to email, web form and
  portal sign-up, never to live chat, and the admin screen says so (TEN-05). Until Release 7 it is Open only, except
  that from 3c a business can keep portal sign-up to people who are already its customers (`portal.md`, "The Customer
  portal settings"; owner, 1 Jan 2027, #168). [§3 Slice 4]
- Triggers on create/update with ordering, cascade cap 10 passes per update (RUL-03). Time-based automations every 5
  minutes, fire-once (RUL-04). Preview which tickets a rule matches before saving (RUL-05). Every rule change recorded
  with before/after (RUL-07). Clone a rule or view, second clone named "(copy 2)" (ADM-06). [§3 Slice 9]
- Starter pack (TEN-03): triggers notifying requester (receipt, public reply, solve), assignee (assignment, reopen),
  group (group assignment); automations Close 96h after solved (editable, not deletable), Pending reminder after 48
  business hours, Auto-solve 72h after reminder, Pre-breach escalation 2h, Unassigned 2h alert; each workspace gets its
  own copy; agents cannot change them. [§3 Slice 9]
- Business hours default Mon to Fri 09:00 to 17:30 in the workspace timezone, plus holidays (ADM-05). [§3 Slice 9]
- One SLA policy: first reply / next reply / resolution: Urgent 1h/2h/8h, High 4h/4h/24h, Normal 8h/8h/48h, Low
  24h/24h/120h; resolution pauses in Pending and On-hold; "at risk" under 25% left; full clock audit trail (SLA-01 to
  SLA-03). [§3 Slice 9]

## Release 9 and 9b: AI

- §1's "never answers customers on its own" and the V1 list's "customer-facing AI agent first" are reconciled: there
  will be a customer-facing AI agent, in its own release after Release 9's AI assist, reusing its gateway. [§1f]
- It answers only from published help-centre articles, on the chat widget first, and a person is always one tap away.
  [§1f]
- The pitch line becomes "AI that drafts for your agents, and answers customers only from your help centre, handing over
  to a person whenever asked". [§1f]
- Onboarding's "Tell us about your business" step (from the owner's "Zendesk - First steps" notes) arrives with this
  release, not Release 2. [§1f]
- Channels, procedures, limits and the rest go to its own grilling, which may still move it (for example behind Release
  10's privacy work). Questions waiting on it: `ai-agents.md` §6, `chat.md` q47, `knowledge.md` q35, `admin-center.md`
  q40. [§1f]
- One gateway redacts personal data, logs calls (kept 30 days), 20 s timeout, monthly cap 2,000,000 tokens per workspace
  (admins can only lower), kill switch (AI-01). [§3 Slice 10]
- Reply draft grounded in the last 20 public messages and top 5 KB articles (AI-02); summary of tickets with 4+ messages
  in at most 5 bullets (AI-03); suggested intent/sentiment/priority within 10 s, 10 seeded intents (AI-04); 50-ticket
  evaluation set with planted prompt-injection tickets (AI-05); agents see where AI helped (AI-06). Success target: 60%
  of drafts sent with light or no edits (PRD §1). [§3 Slice 10]

## Release 10: privacy, audit, retention

- **Release 10**: redaction, with erasure. [§1e]
- **Release 10, audit log**: the owner and admins see it, filter by date, person and action, and download it as CSV.
  Kept 400 days. It records changes, not views. [§1g]
- **Release 10, download everything**: the owner only; from then on it is offered before Delete workspace. [§1g]
- **Release 10, erasing a customer**: their tickets must be solved first. The request shows its due date, one month from
  the request; the owner and admins are reminded 14, 7 and 1 days before. On the due date ChatNow solves any ticket
  still open and erases the customer. The emptied tickets stay for reports as "Erased user". [§1g]
- No separate deletion settings for inactive customers or attachments: ticket retention covers attachments. [§1g]
- Export everything about a person (JSON, ready in 5 min, link 24 h) (PRV-01). Erase a person: name, email, messages,
  attachments, AI logs redacted everywhere; tickets stay for reports as "Erased user" and must be solved first, within a
  month (§1g); also deletes never-accepted invitations (PRV-02, D17, J5). [§3 Slice 11]
- Ticket retention off or 6 to 120 months (PRV-03). Conversation retention 1 to 120 months, default 12, cannot be off;
  never-linked anonymous conversations deleted after 90 days fixed (PRV-06, C8c). [§3 Slice 11]
- Audit log append-only, kept 400 days; IP kept 30 days then removed/hashed; if the audit write fails the action rolls
  back (PRV-04, PRD §20). [§3 Slice 11]

## Release 11: reports, webhooks, Slack

- **Release 11**: external IDs on tickets and customers, with webhooks. [§1e]
- **Release 11**: webhooks get a "Send test" button and a 30-day delivery log; no custom headers. [§1g]
- Dashboard of volumes, first reply, resolution, SLA attainment, backlog, chat figures; ticket and chat figures never
  summed together (RPT-01, PRD §19, C7a, C7b). CSV export of a view, link 24 h (RPT-02). [§3 Slice 12]
- Webhooks in the Standard Webhooks format, retries 1m/5m/30m/2h/6h/24h, auto-disable after 50 failures, 410 Gone
  disables at once, secret rotation with 24 h overlap; conversation events: started, ended, turned into ticket, rated;
  no message text (INT-01, C11). [§3 Slice 12]
- Slack alerts for urgent/breached tickets (INT-03, cut order 3). [§3 Slice 12]
- Getting-started checklist (goal: sign-up to working helpdesk in under 15 minutes) (TEN-06). Demo data generator,
  removable, `is_demo` flag (TEN-04). [§3 Slice 12]

## Go-live

- **Billing**: plans and payment, the owner only. No trial and no free plan: a business pays from day one (the owner may
  revisit this). Prices and any storage or usage limits are decided here, with the legal pages. [§1g]
- **Deleting workspaces**: those made before go-live are test data and are deleted, each owner emailed 30 days before.
  After go-live, one that never pays is deleted 30 days after sign-up, warned by email 7 days before. [§1g]
- **Operator dashboard** on `chatnow.help`: number of workspaces, and for each its owner's name and email, its numbers
  of agents and customers, tickets raised and solved per month, emails sent, received and bounced per month
  ([`../email.md`](../email.md)) and the size of its files ([`../files.md`](../files.md)) [#249], and features in use (such as AI assist; voice only if it is ever built). Counts
  only, never customers' names or messages. Only the operator's own login, with two-factor. [§1g]
- **Operator access to a workspace**: only when its owner grants it, for a limited time, with everything recorded. [§1g]
- A **virus scanner** for attachments, beside the allowed file types and 5-minute private links. [§1g]
- **Files against Amazon**: compare what each workspace's records say with what Amazon stores, and report any leftovers.
  Nothing is deleted by it. [#249]

## After go-live

- Google, Microsoft and company single sign-on, for agents and admins only. The public API. A record of who viewed which
  ticket or customer, as a paid extra. [§1g]
- Out: IP address allow-lists; agent aliases; a choice of 12 or 24-hour clock. [§1g]

## Open questions

- How the operator console reads across workspace databases. Mailbox-verification vendor (D67, D68). Whether customers
  see an "AI-assisted" label; seeded AI intents generic or tailored. Which extra report metrics join the dashboard
  (RPT-01). Prices (Go-live). [§8]
