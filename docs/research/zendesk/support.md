# Zendesk Support: feature baseline for ChatNow

Date: 2026-12-21

Sources: Zendesk's public help centre (support.zendesk.com) and developer API reference
(developer.zendesk.com) only. No login, no trial, no third-party sites. Every row cites its page; the links are
collected at the end of this file. Everything is written in our own words; API field names are listed as facts.

**Summary.** Zendesk Support is built from a small set of objects: a **ticket** (with a fixed set of system
fields, custom fields and an append-only list of comments and audit events), **users** (end users, agents,
admins) with several **identities**, **organisations** and **groups**, and **business rules** (views, macros,
triggers, automations, SLA policies) that all share one condition and action vocabulary. Agents work in the
Agent Workspace: a tabbed app where a ticket page has properties on the left, the conversation in the middle
and a context panel on the right. Much of Zendesk's depth is plan-gated (forms, conditional fields, SLAs,
multiple schedules, custom roles, side conversations) or exists for very large accounts (archiving, job
queues, 7,000 triggers). For ChatNow, the Release 2 spec (baseline §1d) covers the ticket core and nothing here is Built yet; most of the rest lands in
Releases 3 to 7 per the roadmap. Of the 179 features inventoried, 72 have no rule in the roadmap or baseline yet
("Owner to decide", the questions in section 6) and 13 are marked Not planned.

ChatNow column key: **Built** (done in Release 1/1b), **Release N** (where the roadmap or baseline puts it),
**Not planned** (enterprise-only or outside a 2 to 25 agent product), **Owner to decide** (nothing in
`docs/ROADMAP.md` or `docs/requirements/baseline.md` settles it). "Differs" notes cite the baseline rule.

---

## 2. Feature inventory

### 2.1 Tickets: core properties

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Create ticket on behalf of a customer | Agent opens a new ticket, picks or creates the requester, submits as New. If requester is left blank the agent becomes the requester. | Release 2 (differs: customer email is required, §1d) | [hc/new-ticket], [hc/fields] |
| Subject | Required in the agent UI, up to 150 characters; optional via API/email (first comment text used). | Release 2 (differs: 1 to 250 characters, §1d) | [hc/fields], [api/tickets] |
| Description / first comment | The first comment, public or internal; for email it is the email body. | Release 2 (first message is the customer's, "Added by (staff)", §1d) | [hc/fields] |
| Standard statuses | New, Open, Pending, On-hold (optional), Solved, Closed. | Release 2 (Closed not reached until Release 7, §1d) | [hc/lifecycle] |
| New can't be re-entered | Once a ticket leaves New it can never return to New. | Owner to decide (§1d's status menu allows "anything but Closed") | [hc/lifecycle] |
| Pending reopens on reply | A requester comment on a Pending ticket sets it back to Open automatically. | Owner to decide (needs inbound email, Release 3) | [hc/lifecycle] |
| On-hold is optional | Admin must switch On-hold on; requesters see it as Open. | Release 2 (always on, §1d; portal shows "Open", WEB-05) | [hc/lifecycle] |
| Solved reopens on requester reply | Reply to a Solved ticket reopens it and reassigns it to the solver. | Owner to decide (agent reply to Solved is decided, §1d; requester reply needs Release 3) | [hc/lifecycle] |
| Closed only by the system | Agents can't choose Closed; an automation closes Solved tickets (default 4 days, editable up to 28, can't be deleted). | Release 7 (starter "Close 96h after solved", TEN-03) | [hc/lifecycle], [hc/std-automations] |
| Closed tickets are read-only | Closed tickets can't be edited (admins may edit tags, subject, priority if a setting is on); rules don't run on them. | Release 7 | [hc/closed-edit], [hc/triggers-about] |
| Custom ticket statuses | Admin-defined statuses grouped under the New/Open/Pending/On-hold/Solved categories; 300 per account, 100 per category, labels up to 48 chars. Not allowed in New or Closed categories. | Owner to decide | [api/statuses], [hc/statuses-custom] |
| Priority | Low, Normal, High, Urgent; optional (can be blank); SLA targets need it. | Release 2 (differs: default Normal, always set, §1d) | [hc/fields], [hc/sla-define] |
| Type | Question, Incident, Problem, Task; once set can't go back to blank. | Release 5 (§1d: type with custom fields) | [hc/fields] |
| Task due date | Task-type tickets get a due date (`due_at`); views and automations can use "hours until due". | Owner to decide | [api/tickets], [api/conditions] |
| Requester | The person the ticket is for; required. | Release 2 | [hc/fields] |
| Submitter | Who created it; becomes the first comment's author. | Release 2 ("Added by (staff name)", §1d) | [api/tickets] |
| Assignee | One agent (plus group). | Release 2 (owner only until Release 4, §1d) | [hc/fields] |
| Group | Team the ticket belongs to. | Release 4 (§1d) | [hc/fields] |
| Organisation on ticket | Requester's organisation; must be one the requester belongs to. | Release 7 (organisations are in baseline Slice 9, ADM-02) | [api/tickets] |
| Email CCs | Copy end users or agents on notifications; up to 48 email CCs per ticket. | Release 3 (TKT-05) | [hc/ccs] |
| Followers | Agents who get updates without being visible to the customer; no limit. | Owner to decide | [hc/ccs] |
| Tags | Free-form labels set by agents, rules, or copied from user/organisation tags on create. Can be switched off. | Manual Release 5; copied from customer and organisation tags Release 5; by rules Release 7 (baseline §1e, §1f) | [hc/tags], [hc/tag-inherit] |
| Automatic tagging | Optional: adds up to 3 existing tags found in the description of end-user tickets. | Owner to decide | [hc/tag-settings] |
| Channel / via | Read-only record of how the ticket was created (`via.channel`: `web_form`, `mail`, `web_service`, `chat`, `closed_ticket`, `merge`, ...). | Release 3 (channels arrive with email/web form; `chat_offline` named in CHT-08) | [api/via] |
| Brand | Ticket belongs to one brand (multibrand). | Owner to decide (EML-03: one sending domain per workspace) | [api/tickets] |
| Ticket form | Chooses which fields show; Suite Growth / Support Enterprise and up. | Release 5 (ADM-03: admins pick which forms show each field) | [api/forms] |
| External ID | Free string to link the ticket to another system. | Owner to decide (fits Release 11 webhooks/API) | [api/tickets] |
| Satisfaction rating on ticket | Read-only rating state (`offered`, `unoffered`, `good`, `bad`) with comment. | Owner to decide (old plan: V1) | [api/tickets], [api/csat] |
| Collision-safe updates | `safe_update` + `updated_stamp` refuses an update if someone changed the ticket meanwhile. | Owner to decide (fits WS-04, Release 6) | [api/tickets] |
| Ticket number | Integer `id` per account. Docs consulted say nothing about gaps or a chosen start. | Release 2 (gapless from #1, §1d) | [api/tickets] |

### 2.2 Comments and the conversation

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Public reply vs internal note | Choose before typing; internal notes are agent-only and shaded yellow. | Release 2 (WS-03) | [hc/comments] |
| Default comment privacy | Public by default; admin can change it; internal-only tickets default to a note. | Owner to decide | [hc/default-privacy] |
| Rich text composer | Toolbar (headings, bold, italic, lists, quote, code, link, rule, text colour), Markdown shortcuts, inline images. | Release 3 (§1d: plain text in Release 2) | [hc/comments] |
| Comment size | Up to 65,535 characters including HTML; Agent Workspace refuses longer. | Release 2 (differs: 1 to 20,000, §1d) | [hc/comment-limit] |
| Comments per ticket | Hard cap of 5,000 comments (public + private). | Owner to decide | [hc/comment-limit] |
| Comments can't be deleted | Once added, a comment stays; only redaction removes content. | Release 2 (same: no edit or delete, §1d) | [hc/comments] |
| Make public comment private | One-way: public can become private, never back. | Owner to decide | [hc/make-private] |
| Redact comment text / attachment | Permanently removes marked text or a file, also from stored email. | Owner to decide (erasure is Release 10, PRV-02) | [api/comments] |
| Attachments | Upload then attach by token; inbound file limit 50 MB; outbound email sends files over 7 MB (or 10 MB total) as links; limits can't be raised. | Release 3 (differs: 20 MB, 10 per comment, TKT-04) | [api/comments], [hc/attach-limit] |
| @mentions in internal notes | Mentioning an agent notifies them and shows on their Agent Home. | Release 6 (WS-06 notifications for mentions) | [hc/agent-home], [hc/notifications] |
| Channel switcher | Reply over email, chat, messaging, phone from the same ticket. | Release 6 | [hc/aw] |
| Agent signature | Per-agent signature (`signature`), placeholders available. | Release 3 (WS-07) | [api/users], [hc/placeholders] |
| Ticket events log | Toggle the conversation to an events list: every field change (old value struck through), notifications sent, which rule fired. | Release 2 (differs: inline in the timeline, TKT-02, §1d) | [hc/events] |
| Audit events API | Every update is an audit holding events: Create, Change, Comment, Notification, Cc, MacroReference, SatisfactionRating, CommentRedaction, etc. | Release 2 (history rows, TKT-02) | [api/audits], [api/audit-events] |
| Print ticket | Print one ticket, optionally with internal notes. | Owner to decide | [hc/print] |

### 2.3 Ticket lifecycle actions

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Merge tickets | Close a source ticket into a target; each gets a merge comment (public or note); source gets tag `closed_by_merge`; permanent; source must be below Solved. | Owner to decide (old plan: V1; TKT-07 "mark as duplicate" is Release 5) | [hc/merge], [api/tickets] |
| Bulk merge | Merge several selected tickets into one from a view. | Owner to decide | [hc/bulk] |
| Merge suggestions | Context panel suggests same-requester tickets from the two weeks around the ticket (Professional+). | Not planned (AI/plan feature; revisit with Release 9) | [hc/merge-suggest] |
| Follow-up ticket | A reply to a Closed ticket makes a new linked ticket; agents can also create one from a closed ticket. Copies most data. | Owner to decide (needs Closed, Release 7, and email, Release 3) | [hc/followup], [hc/lifecycle] |
| Problem and incident linking | Incidents link to one Problem; solving the problem solves the linked incidents. | Owner to decide (type is Release 5) | [hc/problem] |
| Side conversations | Separate email / Slack / Teams / child-ticket threads attached to a ticket; email reaches up to 100 recipients; add-on or Suite Professional+. | Owner to decide | [hc/side-conv], [hc/side-conv-create], [api/side-conv] |
| Child tickets | Side conversation that creates a separate ticket for another group; replies sync, fields don't. | Owner to decide | [hc/child] |
| Soft delete | Ticket goes to "Deleted tickets" for 30 days, undo toast, restore; agents need permission. | Release 2 (same 30 days, TKT-09; owner only until Release 4) | [hc/delete], [hc/deleted-view] |
| Permanent delete | Manual "delete permanently" or automatic after 30 days; content scrubbed, ID kept; minimal record kept 90 days. | Release 2 (daily job after 30 days, §1d) | [hc/delete], [hc/deleted-view] |
| Mark as spam | Deletes the ticket and suspends the requester (end users only, not on Closed tickets); bulk up to 100. | Owner to decide | [hc/spam], [hc/bulk] |
| Suspended tickets queue | Inbound messages held for review with a cause; recover or delete; unreviewed ones deleted after 14 days. | Release 3 (EML-04) | [api/suspended], [hc/suspend-user] |
| Suspension causes | 24 named causes (spam, auto-reply, out of office, loop, from support address, failed DMARC, too large, blocklist, allowlist, unverified user...). | Release 3 (EML-04, EML-05, TEN-05) | [hc/causes] |
| Archiving | Closed tickets are archived about 120 days after closing; dropped from views and rules, still searchable. | Owner to decide | [hc/archiving] |
| Deletion schedules | Admin schedules that delete archived tickets for retention. | Release 10 (PRV-03 retention) | [hc/archiving] |

### 2.4 Ticket fields and forms

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Custom ticket fields | Types: text, multi-line, checkbox, date, integer, decimal, regex, credit card (last 4), drop-down, multi-select, lookup, multi-lookup. | Release 5 (ADM-03) | [api/fields], [hc/field-types] |
| Field limits | 400 fields per form/account; drop-down and multi-select up to 2,000 options of 255 chars; text 65,536 chars; regex pattern 255 chars. | Release 5 (limits Owner to decide) | [api/fields], [hc/field-types] |
| Nested / categorised options | Drop-down options can be grouped into categories. | Owner to decide | [hc/field-types] |
| Option tags | Each drop-down option and checkbox writes a tag used by rules. | Owner to decide (depends on tags) | [hc/field-types] |
| Default option | A drop-down can preselect an option on agent-created tickets. | Owner to decide | [hc/field-types] |
| Required to solve | Field must be filled before Solved. | Owner to decide | [api/fields] |
| End-user visibility | Separate portal title, visible / editable / required in portal. | Release 5 (§1d: later the web form and portal) | [api/fields] |
| Agent-only description | Help text shown only to agents. | Owner to decide | [api/fields] |
| Deactivate / archive field | `active` false hides it; standard fields can partly be deactivated (Priority off stops SLAs). | Release 5 (ADM-03 archive and restore) | [api/fields], [hc/fields] |
| Ticket forms | Named field sets, default form, per-brand, end-user visible; 300 per account. | Release 5 (ADM-03) | [api/forms] |
| Conditional fields | Show child fields when a parent field has a value; separate agent and end-user conditions; can be required always or on chosen statuses. | Owner to decide | [api/forms], [hc/conditional], [hc/conditional-req] |
| Statuses per form | Limit which custom statuses a form offers (Growth / Enterprise). | Not planned (depends on custom statuses + forms) | [hc/statuses-custom] |
| User fields | Custom fields on people: checkbox, date, decimal, drop-down, integer, lookup, multi-select, regex, text, multi-line; agent-only. | Release 5 (§1d: custom fields cover customers) | [api/user-fields] |
| Organisation fields | Same types as user fields. | Release 7 (with organisations) | [api/org-fields] |

### 2.5 Agent Workspace

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Three-column ticket page | Properties left, conversation centre, context panel right. | Owner to decide (Release 2 design session) | [hc/context-panel] |
| Custom layouts | Drag-and-drop layout builder (Professional: 1 layout; Enterprise: several by context). | Not planned | [hc/layouts] |
| Ticket tabs | Each open ticket, user, org or search is a tab with channel icon and status dot; overflow menu; "close all" warns on unsaved changes. | Owner to decide | [hc/tabs] |
| "+ Add" menu | New ticket, user, organisation or search from the top bar. | Release 2 ("New ticket" button in header, §1d) | [hc/legacy-ui], [hc/new-ticket] |
| Recently viewed | Five most recent tickets listed under Add; also offered as merge targets. | Owner to decide | [hc/legacy-ui], [hc/merge] |
| Submit as [status] | One button submits the update and keeps or changes status; next action: close tab / next ticket / stay. | Release 2 (differs: public reply defaults to Pending, §1d) | [hc/updating], [hc/views-access] |
| Customer context panel | Requester card (contact, org, time zone, language, editable notes), interaction history, pages viewed (20), device info. | Owner to decide (customer page is Release 2, WS-08) | [hc/context] |
| Interaction history | Requester's recent tickets/events, previewable, filterable; excludes archived. | Release 2 (customer page lists their tickets, §1d) | [hc/context] |
| Knowledge panel | Search, link and quote help-centre articles from the ticket. | Release 8 (KB-08) | [hc/aw] |
| Apply macro menu + "/" | Macro menu in the composer toolbar; typing "/" opens it; preview with Shift+Enter; 5 most-used shown. | Release 5 (RUL-02 preview) | [hc/macros-use] |
| Play mode | Press Play on a view to get the next ticket nobody else is viewing; skip; wraps at the end. | Owner to decide | [hc/play] |
| Guided mode | Role setting that hides the list and forces Play (Enterprise). | Not planned | [hc/guided] |
| Agent Home | Personal page: assigned tickets, CC'd/following, last 30 days; 100 per list. | Not planned (differs: agents land in the shared inbox, C3b) | [hc/agent-home] |
| Notifications list | Alerts for assignments, end-user replies, @mentions, reopened chats; per-person settings. | Release 6 (WS-06) | [hc/notifications] |
| Agent collision | Warns when another agent has the same ticket open. | Release 6 (WS-04, baseline Slice 7) | [hc/glossary] |
| Keyboard shortcuts | Per-person on/off; list only shown in-product; macro shortcut "/". | Owner to decide (A11Y "full keyboard" applies anyway) | [hc/shortcuts], [hc/macro-shortcut] |
| Hover preview | Hovering a ticket in a view previews it (incl. SLA if column shown). | Owner to decide | [hc/views-access], [hc/sla-view] |

### 2.6 Views

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Views | Saved ticket lists defined by all/any conditions, columns, group-by and order-by. | Release 5 (RUL-01) | [hc/views-create], [api/views] |
| Standard views | Your unsolved, Unassigned, All unsolved, Recently updated, Unsolved in your groups, New in your groups, Pending, Recently solved; plus Suspended and Deleted (not editable). | Release 5 (differs: starter views My open, Unassigned in my group, SLA at risk, Stalled 24h, TEN-03) | [hc/views-std] |
| Personal vs shared | Agents make personal views; admins make shared views for everyone or chosen groups. | Release 5 (RUL-01) | [hc/views-create] |
| Columns | Up to 15 in the admin UI (API says 10); multi-select not allowed. | Owner to decide (count) | [hc/views-create], [api/views] |
| Group by / order by | One field each, asc/desc; created date is the second sort. | Owner to decide | [hc/views-create] |
| Views shown in list | First 100 shared and 10 personal; rest via "Manage views"; folders up to 3 levels. | Owner to decide | [hc/views-access], [hc/views-create] |
| In-view sort and filter | Click headers to sort; Filter panel on visible columns; filters persist until sign-out. | Release 2 (inbox sort + status filter, WS-01) | [hc/views-filter] |
| Preview while building | Preview matching tickets before saving. | Release 5 (RUL-05 previews rules; for views Owner to decide) | [hc/views-create] |
| Clone view | Copy and edit. | Release 5 (ADM-06) | [hc/views-create] |
| Export view to CSV | Emailed link; once per 10 minutes; unfiltered views only. | Release 11 (RPT-02) | [hc/views-export] |
| SLA column | Badge with time to breach; green >15 min, amber <15, red breached. | Release 7 | [hc/sla-view], [hc/views-sla-column] |
| Counts | View counts; cached above 100,000. | Owner to decide | [api/views] |

### 2.7 Macros

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Macros | One click sets fields and adds a comment; edited before submit. | Release 5 (RUL-02) | [hc/macros-create], [api/macros] |
| Personal vs shared | Agents make personal macros; admins make shared ones (all agents or groups); 5,000 shared per account. | Release 5 (Owner to decide who may share) | [hc/macros-create] |
| Macro actions | Status (not New/Closed), type, priority, group, assignee, set/add/remove tags, custom fields, custom status, form, follower, brand, subject, comment (text or HTML), public/private. | Release 5 | [api/actions] |
| Macro attachments | Up to 5 files per macro. | Owner to decide (attachments are Release 3) | [api/macros] |
| Create macro from ticket | Build a macro from the ticket's current state. | Owner to decide | [hc/macros-create] |
| Most-used / usage | Most-used list; usage counts 1h/24h/7d/30d (Professional+). | Owner to decide | [api/macros], [hc/macros-use] |
| Macro categories | Group macros by `::` in titles / categories. | Owner to decide | [api/macros] |
| Bulk apply | Apply a macro to selected tickets (no attachments, no CC actions). | Release 5 (TKT-06) | [hc/bulk] |
| Placeholders | `{{ticket.id}}`, `{{ticket.requester.first_name}}`, etc., case-sensitive, with Liquid. | Release 5 (RUL-06: missing value renders blank) | [hc/placeholders], [hc/placeholders-using] |

### 2.8 Business rules: triggers and automations

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Ticket triggers | Run on every create/update in list order; a trigger fires at most once per update; any change restarts the cycle without already-fired triggers. | Release 7 (RUL-03, differs: cascade cap 10 passes) | [hc/triggers-about] |
| Trigger categories | Group triggers; categories also set firing order. | Owner to decide | [hc/triggers-create], [api/triggers] |
| Trigger limits | 7,000 active triggers; each rule under 65 KB. | Owner to decide | [hc/triggers-create] |
| Standard triggers | 10 shipped: notify requester/CCs (received, proactive, comment), assignee (comment, assignment, reopen), group assignment, all agents of new request, auto-assign first email responder, set blank priority to Normal. | Release 7 (TEN-03 starter pack is a smaller set) | [hc/std-triggers] |
| Trigger-only conditions | Created vs updated, comment public/private, subject/comment contains word, current channel, requester role, reopens/replies counts, in business hours, field "changed to/from". | Release 7 | [api/conditions] |
| Trigger/automation actions | Notify user/group, webhook, target, CC, satisfaction "offered", language, requester fields, skills. | Release 7 (webhooks Release 11) | [api/actions] |
| Validate / test | API validates a rule without saving; no documented dry run in UI. | Release 7 (differs: RUL-05 preview matching tickets) | [api/triggers] |
| Rule revisions | Revision history of each trigger, Enterprise only. | Release 7 (differs: RUL-07 history for every rule) | [api/triggers] |
| Automations | Time-based rules run once an hour; need a time condition plus a once-only condition or a nullifying action; 500 active; 1,000 tickets per automation per hour. | Release 7 (differs: every 5 minutes, fire-once, RUL-04) | [hc/automations], [api/automations] |
| Automation exclusions | Skip Closed tickets and tickets with over 100 automation audits; skip accounts idle 14 days. | Owner to decide | [hc/automations] |
| Standard automations | Close 4 days after solved (mandatory, max 28 days); pending reminder 24 h and 5 days (inactive); CSAT request 24 h after solved. | Release 7 (TEN-03: close 96 h, pending reminder 48 business h, auto-solve 72 h, pre-breach, unassigned 2 h) | [hc/std-automations], [hc/csat] |
| Hours-since conditions | Hours since created/opened/pending/solved/closed/assigned/updated/requester or assignee updated/due; business-hours variants; "all" only. | Release 7 | [api/conditions] |
| Placeholders / Liquid in notifications | Same placeholder set as macros, rendered in emails. | Release 3/7 (requester notifications TEN-03) | [hc/placeholders] |
| Object triggers | Triggers on custom objects; all evaluated then all act. | Not planned | [hc/triggers-about] |

### 2.9 SLAs, business hours, holidays

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| SLA policies | Ordered policies with filter conditions and targets per priority; Professional+. | Release 7 (differs: one policy, Slice 9) | [hc/sla-define], [api/sla] |
| First reply time | Creation to first agent public reply; not measured if agent creates with a public comment. | Release 7 (SLA-01) | [hc/sla-define] |
| Next reply time | Oldest unanswered customer comment to next agent public reply. | Release 7 (SLA-01) | [hc/sla-define] |
| Periodic update | Between agent public comments, restarts each time. | Owner to decide | [hc/sla-define] |
| Pausable update | Like periodic but paused in Pending. | Owner to decide | [hc/sla-define] |
| Requester wait time | New + Open + On-hold; paused in Pending. | Owner to decide | [hc/sla-define] |
| Agent work time | New + Open only; paused in Pending and On-hold. | Release 7 (baseline "resolution" pauses in Pending and On-hold, SLA-02) | [hc/sla-define] |
| Total resolution time | Creation to Solved, no pause; Solved time not counted. | Owner to decide | [hc/sla-define], [hc/sla-trouble] |
| Business vs calendar hours per target | Each target counts in business or calendar hours; minimum target 15 s. | Owner to decide | [hc/sla-define] |
| Group SLA (ownership time) / OLA | Targets for how long a group owns a ticket. | Not planned | [hc/sla-define], [hc/sla-view] |
| SLA badge | Ticket page shows next target and time left; hover lists all; views SLA column colours. | Release 7 (differs: "at risk" under 25% left, SLA-03) | [hc/sla-view] |
| Business hours schedule | Name, time zone, weekly intervals (minutes from Sunday 00:00, not crossing midnight). | Release 7 (ADM-05: Mon to Fri 09:00 to 17:30 default) | [api/schedules], [hc/schedules] |
| Multiple schedules | One schedule below Enterprise; several on Enterprise, applied by triggers. | Not planned (baseline has one) | [hc/schedules] |
| Holidays | Whole-day exceptions, up to two years ahead; no reduced hours. | Release 7 (ADM-05) | [hc/schedules] |

### 2.10 People: users, identities, organisations, groups, roles

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| End-user profile | Role, access, email + contacts, tags, organisation, language, time zone, details, notes, custom fields; tabs for tickets (first 1,000), help centre, related, security. | Release 2 (name, email, phone, tickets, §1d) | [hc/user-profile] |
| Multiple identities | Emails, phone numbers, social and other identity types; one primary; make primary only if verified. | Owner to decide | [api/identities], [hc/identities] |
| Identity verification | Verified / unverified per identity; agent can "verify now" or resend. | Release 3 (portal accounts) | [api/identities], [hc/identities] |
| Shared email addresses | Optional: one address used by several users (100 per address). | Not planned (differs: email unique per workspace, §1d) | [api/identities] |
| Merge users | Merge a duplicate end user into another: requested tickets, emails and phones move; tags, notes, fields lost; 10,000-ticket cap; can't undo. | Owner to decide ("Merging comes later", §1d) | [hc/merge-user], [api/users] |
| Suspend end user | Can't sign in; new requests go to Suspended; not notified. | Owner to decide | [hc/suspend-user] |
| Delete end user | Blocked while they are requester on an unclosed ticket; soft delete then permanent after 30 days; not restorable. | Release 10 (§1d: no customer deletion until Release 10) | [hc/delete-user], [api/users] |
| Permanently delete (GDPR) | Removes personal data; shows as "Permanently Deleted User". | Release 10 (PRV-02 erase) | [api/users] |
| Assume end user | Admin views the help centre as the user; actions recorded as that user. | Owner to decide | [hc/assume] |
| End-user ticket access | Own tickets only, or all their organisation's tickets. | Release 7 (with organisations; Owner to decide) | [hc/user-profile], [api/orgs] |
| Organisations | Unique name, domains, details, notes, tags, default group, sharing settings, custom fields. | Release 7 (ADM-02) | [api/orgs] |
| Domain mapping | New or verified users with a mapped email domain join the org automatically. | Release 7 (differs: free-mail domains can't be mapped, ADM-02) | [hc/orgs-create] |
| Multiple organisations per user | Up to 300 (Professional+); first added is default. | Owner to decide | [hc/multi-org] |
| Merge organisations | Admin-only, irreversible; users, tickets, domains move. | Owner to decide | [api/orgs] |
| Organisations page | List and detail with ticket and user counts. | Release 7 | [hc/orgs-page] |
| Groups | Name, description, default group; agents must be in at least one group. | Release 4 (ADM-01; starter groups Support, Escalations) | [api/groups], [hc/groups-create] |
| Private groups | Tickets visible only to members (Enterprise). | Not planned | [hc/private-groups] |
| Agent roles | Admin, Agent, Light agent, Contributor; custom roles on Enterprise. | Release 4 (owner, admin, agent, IAM-07) | [hc/roles] |
| Agent ticket access | All / agent's groups / agent's organisation / assigned only. | Release 4 (IAM-06: all / my groups / assigned) | [hc/agent-access] |
| Comment permission | Agent may write notes and replies, or notes only. | Owner to decide | [hc/agent-access] |
| Light agents | Can view, add internal notes, be CC'd (setting); can't be assigned. | Owner to decide | [hc/light-agents], [hc/roles] |
| Custom roles | Fine-grained permission sets (Enterprise). | Not planned | [hc/roles] |

### 2.11 Search

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Unified search | One query across tickets, users, organisations, groups. | Release 2 (tickets + customers, TKT-08; orgs later, §1d) | [api/search] |
| Property keywords | `status<solved`, `assignee:none`, `tags:x`, `created>4hours`, `custom_field_{id}:`, `-` to exclude, quotes, prefix `*`. | Owner to decide | [hc/search-ref] |
| Result limits | 1,000 results per query (100 per page); export endpoint for more; queries up to 64 words; only first 500 comments searched. | Owner to decide | [api/search], [hc/search-ref] |
| Search sort | Relevance by default; by created, updated, priority, status, type. | Owner to decide | [api/search] |
| Indexing delay | New records may take minutes to appear. | Release 2 (Postgres search, no delay expected) | [api/search] |

### 2.12 Customer satisfaction (CSAT)

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| CSAT survey on tickets | Email survey a day after Solved (automation); in messaging right away; Professional+. | Owner to decide (old plan: V1; chat rating is Release 6, CHT-12) | [hc/csat] |
| Scales | 1-2, 1-3 or 1-5; numbers, emoji or custom text. | Owner to decide (chat uses 3 faces, C10b) | [hc/csat] |
| Follow-up for bad ratings | Optional comment question and reason drop-down. | Owner to decide | [hc/csat] |
| Change rating | Customers can change their rating later via the survey link. | Owner to decide | [hc/csat-change] |
| Rating record | Score, comment, reason, assignee and group at rating time. | Owner to decide | [api/csat] |

### 2.13 Other core Support features

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Bulk update | Select in a view or search (persists across pages), edit fields, comment, macro, "Take it", delete, merge, spam; 100 at once; Closed excluded. | Release 5 (TKT-06: up to 100) | [hc/bulk] |
| Ticket sharing | Share tickets with another Zendesk account under an agreement. | Not planned | [hc/sharing] |
| Omnichannel routing | Auto-assign by status and spare capacity; round robin option. | Release 6 for chat (C4); Owner to decide for tickets | [hc/routing] |
| Skills-based routing | Required/optional skills set by triggers (Professional+). | Not planned | [hc/skills] |
| Multibrand | Several brands, each with addresses and help centre. | Owner to decide | [api/tickets] |
| Ticket metrics | Per-ticket reply time, resolution times, reopens, replies, wait times, on-hold time. | Release 11 (RPT-01) | [api/metrics] |
| Account audit log | Admin log of account changes (Enterprise). | Release 10 (PRV-04, every plan) | [hc/events] |
| API rate limits / job queue | Per-endpoint limits, 100-item bulk jobs. | Owner to decide (public API is V1) | [api/tickets] |

---

## 3. Objects and fields

Types are as documented (string, integer, boolean, object, array). "RO" = read-only. "Screen" names where an
agent sees or sets it.

### 3.1 Ticket

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| `id` | integer RO | assigned on create | Ticket number shown everywhere | [api/tickets] |
| `subject` / `raw_subject` | string | UI: required, 150 chars | Ticket header | [api/tickets], [hc/fields] |
| `description` | string RO after create | first comment | Conversation, first entry | [api/tickets] |
| `comment` | object | required on create | Composer | [api/tickets] |
| `status` | string | new, open, pending, hold, solved, closed | Submit button menu | [api/tickets] |
| `custom_status_id` | integer | custom status | Submit button menu | [api/tickets] |
| `priority` | string | urgent, high, normal, low (or blank) | Properties panel | [api/tickets] |
| `type` | string | problem, incident, question, task | Properties panel | [api/tickets] |
| `problem_id` | integer | problem a ticket links to | Properties (incident only) | [api/tickets] |
| `has_incidents` | boolean RO | | Problem ticket | [api/tickets] |
| `due_at` | string (ISO 8601) | task tickets | Properties (task only) | [api/tickets] |
| `requester_id` / `requester` | integer / object | required; email, id or user object | Properties, top | [api/tickets] |
| `submitter_id` | integer | defaults to the creator | Events | [api/tickets] |
| `assignee_id` / `assignee_email` | integer / string | one agent | Properties | [api/tickets] |
| `group_id` | integer | | Properties (Assignee picker shows group/agent) | [api/tickets] |
| `organization_id` | integer | one of requester's orgs | Properties | [api/tickets] |
| `collaborator_ids` | array | legacy CCs | Properties | [api/tickets] |
| `email_cc_ids` / `email_ccs` | array | up to 48 email CCs | Composer CC line | [api/tickets], [hc/ccs] |
| `follower_ids` / `followers` | array | agents only, no limit | Properties | [api/tickets], [hc/ccs] |
| `tags` | array | set replaces; add/remove via rules | Properties | [api/tickets] |
| `custom_fields` | array of {id, value} | per field type | Properties | [api/tickets] |
| `ticket_form_id` | integer | Enterprise in API note | Properties, top | [api/tickets] |
| `brand_id` | integer | | Properties | [api/tickets] |
| `via` | object RO | `channel`, `source.from`, `source.to`, `source.rel` | Channel icon | [api/tickets], [api/via] |
| `recipient` | string RO | original support address | Events | [api/tickets] |
| `external_id` | string | free | API only | [api/tickets] |
| `satisfaction_rating` | object RO | offered, unoffered, good, bad + comment | Properties/events | [api/tickets] |
| `followup_ids` | array RO | follow-ups of a closed ticket | Closed ticket | [api/tickets] |
| `via_followup_source_id` | integer write-only | closed ticket to follow up | Create follow-up | [api/tickets] |
| `sharing_agreement_ids` | array | | Properties (Share) | [api/tickets] |
| `is_public` | boolean RO | true if any public comment | | [api/tickets] |
| `allow_attachments` | boolean RO | default true | Composer | [api/tickets] |
| `macro_ids` | array write-only | macros recorded in audit | Events | [api/tickets] |
| `safe_update` / `updated_stamp` | boolean / string | refuse stale updates | | [api/tickets] |
| `created_at`, `updated_at`, `generated_timestamp` | string / integer RO | | Lists | [api/tickets] |
| `support_type` | string | agent, ai_agent | | [api/tickets] |

### 3.2 Comment

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `id` | integer RO | | | [api/comments] |
| `type` | string RO | Comment, VoiceComment | | [api/comments] |
| `public` | boolean | false = internal note | Composer toggle | [api/comments] |
| `body` | string (input) | HTML stripped; Markdown only from agents | | [api/comments] |
| `html_body` | string | rich text, recommended | | [api/comments] |
| `plain_body` | string RO | | | [api/comments] |
| `author_id` | integer | defaults to caller | Conversation | [api/comments] |
| `attachments` | array RO | inbound 50 MB per file | Conversation | [api/comments], [hc/attach-limit] |
| `uploads` | array | upload tokens | Composer | [api/comments] |
| `via` | object | channel of the comment | | [api/comments] |
| `metadata` | object RO | client, IP, location, flags | | [api/comments] |
| `audit_id`, `created_at` | RO | | | [api/comments] |
| Limits | | 65,535 chars (64 KB); 5,000 per ticket | | [hc/comment-limit] |

### 3.3 Audit and audit event

| Field | Type | Values | Notes | Source |
| --- | --- | --- | --- | --- |
| `id`, `ticket_id`, `author_id`, `created_at` | RO | | One audit per update | [api/audits] |
| `via` | object | web, rule, ... | Shows who/what made the change | [api/audits] |
| `metadata` | object RO | custom + system | | [api/audits] |
| `events[]` | array | Create, Change (`field_name`, `value`, `previous_value`), Comment, CommentPrivacyChange, CommentRedactionEvent, AttachmentRedactionEvent, Notification, NotificationWithCcs, Cc, FollowersChange, EmailCcChange, MacroReference, SatisfactionRating, TicketSharingEvent, SuspendedTicketRecovery, Error, External, ChatStartedEvent, ChatEndedEvent, OfferedToEvent, RoutingChannelEvent, CollabThreadCreated, SLA target Change | Events view | [api/audit-events] |

### 3.4 Ticket field

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `type` | string, set on create | text, textarea, checkbox, date, integer, decimal, regexp, partialcreditcard, multiselect, tagger, lookup, multi_lookup; system: subject, description, status, tickettype, priority, group, assignee, custom_status | | [api/fields] |
| `title`, `raw_title` | string, required | | Agent label | [api/fields] |
| `title_in_portal`, `raw_title_in_portal` | string | | End-user label | [api/fields] |
| `description`, `agent_description` | string | | Help text | [api/fields] |
| `active` | boolean | | Deactivate | [api/fields] |
| `required` | boolean | required to solve | | [api/fields] |
| `visible_in_portal`, `editable_in_portal`, `required_in_portal` | boolean | | Web form | [api/fields] |
| `custom_field_options[]` | array | `name`, `value` (tag), `default`, `position`; 2,000 per field | Drop-down | [api/fields] |
| `tag` | string | checkbox only | | [api/fields] |
| `regexp_for_validation` | string | 255 chars | | [api/fields], [hc/field-types] |
| `relationship_target_type` | string | zen:user, zen:organization, zen:ticket, zen:custom_object:{key} | Lookup | [api/fields] |
| `position`, `key`, `removable`, `agent_can_edit` | | key RO; `removable` false for system fields | | [api/fields] |
| Limits | | 400 fields per account/form; 2 multi-lookup per account | | [api/fields] |

### 3.5 Ticket form

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `name` (required), `display_name` | string | | Admin / end-user names | [api/forms] |
| `ticket_field_ids` | array | display order | | [api/forms] |
| `default`, `active`, `position` | boolean / integer | one default | | [api/forms] |
| `end_user_visible` | boolean | | Web form picker | [api/forms] |
| `in_all_brands`, `restricted_brand_ids` | boolean / array | | | [api/forms] |
| `agent_conditions`, `end_user_conditions` | array | `parent_field_id`, `value`, `child_fields[{id, is_required, required_on_statuses{type, statuses}}]` | Conditional fields | [api/forms] |
| `form_type` | string RO | standard, service_catalog | | [api/forms] |
| Limits | | 300 forms per account; Suite Growth / Support Enterprise | | [api/forms] |

### 3.6 Custom ticket status

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `status_category` | string, required on create | new, open, pending, hold, solved | Can't be changed | [api/statuses] |
| `agent_label` | string, required | 48 chars (truncated at 35 in UI) | Submit menu | [api/statuses], [hc/statuses-custom] |
| `end_user_label` | string | 48 chars | Portal | [api/statuses] |
| `description`, `end_user_description` | string | | | [api/statuses] |
| `active`, `default` | boolean | each category has an always-active default | | [api/statuses] |
| Limits | | 300 per account, 100 per category; none in New or Closed categories (help centre) | | [api/statuses], [hc/statuses-custom] |

### 3.7 View

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `title`, `description` | string | | Views list | [api/views] |
| `active`, `position`, `default` | | `default` RO | | [api/views] |
| `restriction` | object or null | `type` Group or User, with `id` or `ids`; null = all agents | Personal / shared | [api/views] |
| `conditions.all[]`, `conditions.any[]` | array of {field, operator, value} | all must include status, type, group, assignee or requester | | [api/views], [api/conditions] |
| `execution.columns` | array | 10 (API) / 15 (UI); assigned, assignee, due_date, group, nice_id, updated, updated_assignee, updated_requester, updated_by_type, organization, priority, created, requester, locale_id, satisfaction_score, solved, status, description, submitter, ticket_form, type, brand, custom_status_id, custom field ids | Ticket list | [api/views], [hc/views-create] |
| `execution.group_by` / `group_order` | string | asc, desc | | [api/views] |
| `execution.sort_by` / `sort_order` | string | asc, desc | | [api/views] |

### 3.8 Macro

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `title` (required), `raw_title`, `description` | string | | Apply macro menu | [api/macros] |
| `actions[]` (required) | array of {field, value} | see actions list in 2.7 | | [api/macros], [api/actions] |
| `active`, `position`, `default` | | | | [api/macros] |
| `restriction` | object or null | Group or User | Personal / shared | [api/macros] |
| Attachments | | up to 5 per macro | | [api/macros] |

### 3.9 Trigger and automation

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `title` (required), `description`, `raw_title` | string | | Admin Center list | [api/triggers], [api/automations] |
| `conditions.all[]`, `.any[]` | array | trigger vs time-based conditions (2.8) | | [api/conditions] |
| `actions[]` (required) | array | (2.8) | | [api/actions] |
| `active`, `position`, `default` | | position = run order | | [api/triggers] |
| `category_id` | string | triggers only | | [api/triggers] |
| Limits | | 7,000 active triggers; 500 active automations; 65 KB per rule | | [hc/triggers-create], [hc/automations] |

### 3.10 SLA policy and schedule

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `title` (required), `description`, `position` | | | Ordered list | [api/sla] |
| `filter.all[]`, `.any[]` | array | ticket conditions | | [api/sla] |
| `policy_metrics[]` | array | `priority`, `metric` (first_reply_time, next_reply_time, periodic_update_time, pausable_update_time, requester_wait_time, agent_work_time, total_resolution_time), `target` (min), `target_in_seconds`, `business_hours` | | [api/sla] |
| Schedule `name`, `time_zone` | string, required | | | [api/schedules] |
| Schedule `intervals[]` | array | `start_time`, `end_time` in minutes from Sunday 00:00; no crossing midnight | | [api/schedules] |
| Holiday `name`, `start_date`, `end_date` | string | whole days | | [api/schedules] |

### 3.11 User

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `name` | string, required | | Profile | [api/users] |
| `email` | string | primary; set on create; later adds a secondary | Profile | [api/users] |
| `phone` | string | E.164 | Profile | [api/users] |
| `role` | string | end-user, agent, admin | Profile | [api/users] |
| `role_type` | integer RO | 0 custom, 1 light agent, 2 chat agent, 3 contributor, 4 admin, 5 billing admin | | [api/users] |
| `ticket_restriction` | string | organization, groups, assigned, requested, null | Access | [api/users] |
| `only_private_comments` | boolean | | Notes-only agents | [api/users] |
| `organization_id` | integer | default org | Profile | [api/users] |
| `default_group_id` | integer | | Agents | [api/users] |
| `tags` | array | if user tags on | Profile | [api/users] |
| `user_fields` | object | custom fields by key | Profile | [api/users] |
| `details`, `notes` | string | agent-only | Profile, context panel | [api/users] |
| `locale` / `locale_id`, `time_zone`, `iana_time_zone` | | | Profile | [api/users] |
| `signature`, `alias` | string | agents | | [api/users] |
| `external_id` | string | case-insensitive unique | | [api/users] |
| `verified` | boolean | any identity verified | | [api/users] |
| `suspended` | boolean | | Profile menu | [api/users] |
| `active` | boolean RO | false once deleted | | [api/users] |
| `photo`, `remote_photo_url` | | | Avatar | [api/users] |
| `last_login_at`, `two_factor_auth_enabled`, `created_at`, `updated_at` | RO | | | [api/users] |
| `shared_phone_number` | boolean | | | [api/users] |

### 3.12 User identity

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `type` (required) | string | email, twitter, facebook, google, phone_number, agent_forwarding, any_channel, foreign, sdk, messaging | Contacts | [api/identities] |
| `value` | string | | | [api/identities] |
| `primary` | boolean | set on create; change with make_primary | | [api/identities] |
| `verification_method` | string | none, low, sso, embed, full (API sets only none/low) | | [api/identities] |
| `verified`, `verified_at` | | `verified` deprecated | | [api/identities] |
| `deliverable_state`, `undeliverable_count` | email only | deliverable, undeliverable, mailing_list, machine, mailer_daemon, ... | | [api/identities] |
| `ownership` | string | owned, shared (shared emails, up to 100 users) | | [api/identities] |

### 3.13 Organisation

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `name` | string, required | unique, trimmed | Org page | [api/orgs] |
| `domain_names` | array | update replaces all | Domain mapping | [api/orgs] |
| `details`, `notes` | string | | | [api/orgs] |
| `group_id` | integer | new tickets go to this group | | [api/orgs] |
| `tags` | array | copied to new tickets | | [api/orgs], [hc/tag-inherit] |
| `organization_fields` | object | custom | | [api/orgs] |
| `ticket_restriction` | string | restricted, organization | End-user access | [api/orgs] |
| `shared_tickets`, `shared_comments` | boolean | `shared_tickets` deprecated | | [api/orgs] |
| `external_id` | string | case-insensitive | | [api/orgs] |
| Memberships | | up to 300 orgs per user (Professional+) | | [hc/multi-org] |

### 3.14 Group

| Field | Type | Values | Notes | Source |
| --- | --- | --- | --- | --- |
| `name` (required), `description` | string | | | [api/groups] |
| `default` | boolean RO | one account default | | [api/groups] |
| `is_public` | boolean | private can't become public | Enterprise | [api/groups] |
| `deleted`, `created_at`, `updated_at` | RO | | | [api/groups] |

### 3.15 Satisfaction rating

| Field | Type | Values | Notes | Source |
| --- | --- | --- | --- | --- |
| `score` (required) | string | offered, unoffered, good, bad (create: good/bad) | | [api/csat] |
| `comment` | string | | | [api/csat] |
| `reason`, `reason_id`, `reason_code` | | bad ratings only | | [api/csat] |
| `assignee_id`, `group_id`, `requester_id`, `ticket_id` | integer RO | at time of rating | | [api/csat] |
| Rules | | only the verified requester rates; only Solved (or Solved then reopened) tickets | | [api/csat] |

### 3.16 Suspended ticket

| Field | Type | Values | Notes | Source |
| --- | --- | --- | --- | --- |
| `author`, `recipient`, `subject`, `content`, `content_html` | RO | | Suspended view | [api/suspended] |
| `cause`, `cause_id` | RO | 24 causes ([hc/causes]) | | [api/suspended] |
| `ticket_id`, `message_id`, `brand_id`, `via`, `attachments`, `error_messages` | RO | | | [api/suspended] |
| Retention | | deleted after 14 days unreviewed | | [api/suspended] |

### 3.17 Side conversation

| Field | Type | Values | Notes | Source |
| --- | --- | --- | --- | --- |
| `subject` | string | | | [api/side-conv] |
| `state` | string | open, closed | | [api/side-conv] |
| `participants` | array RO | email user/address, Slack channel, Teams channel, support group/agent (child ticket) | | [api/side-conv] |
| `preview_text`, `message_added_at`, `ticket_id`, `external_ids` | | | Context panel | [api/side-conv] |

### 3.18 Ticket metric

| Field | Type | Notes | Source |
| --- | --- | --- | --- |
| `reply_time_in_minutes`, `first_resolution_time_in_minutes`, `full_resolution_time_in_minutes`, `agent_wait_time_in_minutes`, `requester_wait_time_in_minutes`, `on_hold_time_in_minutes` | object {business, calendar} | Reporting | [api/metrics] |
| `reopens`, `replies`, `assignee_stations`, `group_stations` | integer | | [api/metrics] |
| `assigned_at`, `initially_assigned_at`, `solved_at`, `status_updated_at`, `requester_updated_at`, `assignee_updated_at`, `latest_comment_added_at` | string | | [api/metrics] |

---

## 4. Screens (Agent Workspace)

| Screen | What is on it | What the agent can do | Source |
| --- | --- | --- | --- |
| Top bar | Ticket/user/org/search tabs with channel icon, status dot (new message, active, away, unsaved), overflow menu; "+ Add"; search; status menu; notifications; profile (Help > Keyboard shortcuts). | Switch, reorder, close tabs ("close all" warns on unsaved); create ticket/user/org; set availability. | [hc/tabs], [hc/legacy-ui], [hc/aw], [hc/shortcuts] |
| Views list (left) | Shared and personal views (100 / 10 shown) with counts, folders, Suspended and Deleted at the bottom. | Open, reorder personal views, manage views. | [hc/views-access] |
| View / ticket list | Columns per view, group headings, SLA badge, status icon; sort headers, Filter panel, Play, select boxes, bulk toolbar. | Sort, filter, hover-preview, Play, select (across pages) and bulk edit/merge/delete/spam, export CSV. | [hc/views-filter], [hc/bulk], [hc/views-export] |
| Ticket page: header | Subject, requester, ticket ID, SLA badge, events/conversation toggle, Ticket options menu (merge, print, mark as spam, delete, create follow-up on closed). | Merge, print, delete, spam; toggle the events log. | [hc/merge], [hc/print], [hc/spam], [hc/events], [hc/sla-view] |
| Ticket page: properties panel (left) | Form, requester, CCs/followers, assignee (group/agent), status shown on submit, type, priority, tags, linked problem, due date, custom and conditional fields. | Edit any property; "take it". | [hc/fields], [hc/conditional] |
| Ticket page: conversation (centre) | Comments oldest to newest, public vs yellow internal notes, attachments, merge/system comments. | Read; turn a public comment private. | [hc/comments], [hc/aw], [hc/make-private] |
| Composer | Public reply / internal note switch, channel switcher, CC line, rich-text toolbar, attachments, Apply macro menu, "/" for macros. | Write, attach, apply and preview macros. | [hc/comments], [hc/macros-use] |
| Submit bar | "Submit as [status]" with status menu; after-submit choice: close tab, next ticket in view, stay. | Update with or without a status change. | [hc/updating], [hc/views-access] |
| Context panel (right) | Requester card (contact, org, time zone, language, notes), interaction history, pages viewed, device; plus knowledge, side conversations, related tickets, apps. | Edit notes, open profile, preview past tickets, search/link articles, start side conversations. | [hc/context], [hc/context-panel] |
| New ticket | Same layout; requester search with "+ Add user"; Submit as New. | Create a ticket for someone. | [hc/new-ticket] |
| User profile | Left: role, access, email + contacts, tags, org, language, time zone, details, notes, custom fields. Tabs: Tickets (requested / CC'd, first 1,000), Help Center, Related, Security. Menu: merge, suspend, delete, assume. "+ New ticket". | Edit fields, add identities, verify, merge, suspend, delete, assume, create ticket. | [hc/user-profile], [hc/identities] |
| Organisation page | Name, domains, details, notes, tags, group, fields; ticket and user counts; ticket list. | Edit, sort/filter tickets. | [hc/orgs-page], [api/orgs] |
| Search results | Results by type; advanced filters; bulk actions on ticket results. | Search, filter, bulk edit. | [hc/search-ref], [hc/bulk] |
| Deleted tickets view | Deleted tickets within 30 days. | Restore, delete permanently. | [hc/deleted-view] |
| Suspended tickets view | Held messages with cause. | Recover, delete. | [hc/suspend-user], [api/suspended] |
| Agent Home | Your work (assigned), shared work (CC'd, following), completed (30 days); 100 per list; filters by channel/status. | Pick next work. | [hc/agent-home] |
| Admin Center screens | Views, macros, triggers, automations, SLA policies, schedules, ticket fields, forms, statuses, team members, groups, roles, CSAT. | Admin configuration. | [hc/views-create], [hc/triggers-create], [hc/sla-define], [hc/schedules] |

---

## 5. Differences from our current spec (Release 2, baseline §1d)

Listed neutrally; each is a fact about Zendesk next to what §1d already says.

| Area | Zendesk | ChatNow §1d |
| --- | --- | --- |
| Ticket numbers | One integer `id` per account; the docs consulted say nothing about gaps or choosing a start. | Gapless per workspace from #1, never reused, no chosen start. |
| Subject length | Required in the UI, up to 150 characters; optional by API/email. | 1 to 250 characters. |
| Message length | Up to 65,535 characters (including HTML); 5,000 comments per ticket. | 1 to 20,000 characters; no per-ticket cap stated. |
| Message format | Rich text and Markdown from the start. | Plain text with links until Release 3. |
| Requester | Agent becomes requester if left blank. | Customer email required; new email makes a customer. |
| Customer name | `name` is mandatory. | Optional, falls back to email. |
| Customer identities | Many emails/phones per user, one primary; shared emails optional. | One email (unique per workspace, case-insensitive) and an optional phone. |
| Returning to New | Never possible once a ticket leaves New. | Status menu allows any status but Closed. |
| On-hold | Optional, switched on by an admin. | Always available. |
| Default status on reply | Submit keeps the current status unless changed. | Public reply defaults to Pending; notes leave status alone. |
| Priority | Optional; can be blank (a 2025 standard trigger sets blank to Normal). | Always set, default Normal. |
| Type and group | Standard fields from day one. | Type in Release 5, group in Release 4. |
| History | Separate events view toggled from the conversation. | Inline lines in the timeline between messages. |
| Editing messages | Can't delete; can make public private (one way); redaction. | Can't edit or delete. |
| Deletion rights | Admins, and agents given permission. | Owner only in Release 2; admin rights with roles in Release 4. |
| Deleted tickets | 30-day view, undo toast, manual "delete permanently", minimal record 90 days after. | 30-day list with "Deleted for good in N days", then gone with messages and history. |
| Closed | Automatic 4 days after Solved by default, max 28; then read-only; follow-ups. | Not reached in Release 2; closing comes with rules (Release 7). |
| Inbox | No single inbox: agents work views (8 standard views). | One inbox of tickets not Solved/Closed/deleted, updated first, 50 per page, status filter. |
| Search | Keyword syntax, 1,000-result cap, first 500 comments searched, minutes of index delay. | One box: number, subject, all message text incl. notes, customer name/email; Postgres search. |
| Customer deletion | Allowed once their tickets are closed; permanent after 30 days. | Not until Release 10. |
| Merge customers | Supported (end users only). | "Merging comes later." |

---

## 6. Open questions for the owner

1. Ticket statuses: offer admin-defined custom statuses (Zendesk-style categories), or keep the fixed six?
   **Owner (21 Dec 2026): keep the fixed six.**
2. Can a ticket go back to New once it has left it (Zendesk: never)?
   **Owner (21 Dec 2026): no.** (Changes §1d, which allows any status but Closed.)
3. Should a customer reply to a Pending or Solved ticket reopen it automatically (and reassign to the solver)?
   **Owner (21 Dec 2026): yes, it reopens automatically, as Open, keeping its assignee** (unassigned stays unassigned). From Release 3.
4. Merge tickets: in which release, and does TKT-07 "mark as duplicate" mean merge?
   **Owner (21 Dec 2026): yes, TKT-07 "mark as duplicate" is a Zendesk-style merge, in Release 5.**
5. Follow-up tickets for replies to Closed tickets: adopt, and in which release?
   **Owner (21 Dec 2026): yes, Release 7**, when tickets first reach Closed.
6. Ticket tags (manual, on rules, inherited from customers): in, and in which release?
   **Owner (21 Dec 2026): manual tags in Release 5, set by rules in Release 7, none inherited from customers.**
   **Amended (21 Dec 2026, baseline §1f): tags on customers and organisations are copied to their new tickets (Release 5); rules route by tag in Release 7.**
7. CSAT surveys on tickets: which release, which scale (chat uses 3 faces), and may customers change a rating?
   **Owner (21 Dec 2026): Release 7, sent by a rule after Solved, 3 faces, changeable until the ticket closes.**
8. Problem/incident linking and task due dates when type arrives in Release 5: in or out?
   **Owner (21 Dec 2026): out.**
9. Side conversations or child tickets: in or out?
   **Owner (21 Dec 2026): out.**
10. Followers (internal watchers) as well as CCs: in, and when?
   **Owner (21 Dec 2026): followers in Release 4; CCs with email in Release 3.**
11. Customer identities: allow several emails/phones per customer, and merging customers in which release?
   **Owner (21 Dec 2026): Release 5, with merging tickets; merging customers is how a customer gets a second email.**
12. Collision detection (WS-04) is listed with chat (Release 6); bring it forward to Release 4, when a second agent arrives?
   **Owner (21 Dec 2026): yes, Release 4.**
13. Ticket page layout: adopt the three-column (properties / conversation / customer context) layout and ticket tabs for the Release 2 design session?
   **Owner (21 Dec 2026): no; keep the layout agreed on 21 Dec. Ticket tabs in Release 6.**
14. Play mode (next ticket in a view) and "after submit: next ticket / stay / close": in?
   **Owner (21 Dec 2026): "after update: stay / next in view" in Release 5; no play mode.**
15. Advanced search keywords (`status:`, `assignee:none`, dates) or keep a single box?
   **Owner (21 Dec 2026): keep the single box; views filter.**
16. Make a public reply private after sending (Zendesk allows one way): allowed?
   **Owner (21 Dec 2026): no.**
17. Comment redaction before Release 10 erasure: needed?
   **Owner (21 Dec 2026): no; redaction comes in Release 10.**
18. A per-ticket message cap (Zendesk 5,000)?
   **Owner (21 Dec 2026): no; email loops are handled by the suspended queue (Release 3).**
19. SLA metrics: which of Zendesk's seven beyond first reply / next reply / resolution (periodic update, requester wait, agent work, total resolution)?
   **Owner (21 Dec 2026): none; first reply, next reply and resolution only.**
20. Business or calendar hours per SLA target, or one rule for all?
   **Owner (21 Dec 2026): one choice per SLA policy, for all its targets.**
21. View limits: columns per view (Zendesk 10 to 15), views shown (100 shared / 10 personal), group-by?
   **Owner (21 Dec 2026): up to 10 columns, no group-by at first.**
22. Who can create shared macros and views: admins only, or a permission for agents?
   **Owner (21 Dec 2026): admins make shared ones, agents personal ones.**
23. Required-to-solve and conditional fields with Release 5 custom fields: in?
   **Owner (21 Dec 2026): required-to-solve yes; conditional fields later.**
24. Light agents / notes-only agents: in, and do they take a seat?
   **Owner (21 Dec 2026): out.**
25. Mark as spam plus suspend the requester (and an end-user suspend action): in, with Release 3?
   **Owner (21 Dec 2026): yes, Release 3; an admin can lift the suspension.**
26. Assume a customer (see the portal as them): in?
   **Owner (21 Dec 2026): out.**
27. Multibrand (several brands per workspace): out, given one domain per workspace (EML-03)?
   **Owner (21 Dec 2026): out.**
28. Archiving old Closed tickets out of lists: needed at our scale?
   **Owner (21 Dec 2026): no.**
29. Multiple organisations per customer (Zendesk up to 300), and organisation merge?
   **Owner (21 Dec 2026): neither. Organisations arrive in Release 5: one per customer at most, joined by email domain.**
30. Print a ticket: in?
   **Owner (21 Dec 2026): out.**
31. External ID on tickets and customers for integrators: with webhooks in Release 11?
   **Owner (21 Dec 2026): yes, Release 11.**
32. Automatic ticket routing (round robin / capacity) for tickets, or chat only?
   **Owner (21 Dec 2026): chat only (Release 6).**

All answers, and the onboarding steps after email verification, are written into `docs/requirements/baseline.md` §1e.

---

## Sources

[api/tickets]: https://developer.zendesk.com/api-reference/ticketing/tickets/tickets/
[api/comments]: https://developer.zendesk.com/api-reference/ticketing/tickets/ticket_comments/
[api/audits]: https://developer.zendesk.com/api-reference/ticketing/tickets/ticket_audits/
[api/audit-events]: https://developer.zendesk.com/documentation/ticketing/reference-guides/ticket-audit-events-reference/
[api/fields]: https://developer.zendesk.com/api-reference/ticketing/tickets/ticket_fields/
[api/forms]: https://developer.zendesk.com/api-reference/ticketing/tickets/ticket_forms/
[api/statuses]: https://developer.zendesk.com/api-reference/ticketing/tickets/custom_ticket_statuses/
[api/views]: https://developer.zendesk.com/api-reference/ticketing/business-rules/views/
[api/macros]: https://developer.zendesk.com/api-reference/ticketing/business-rules/macros/
[api/triggers]: https://developer.zendesk.com/api-reference/ticketing/business-rules/triggers/
[api/automations]: https://developer.zendesk.com/api-reference/ticketing/business-rules/automations/
[api/conditions]: https://developer.zendesk.com/documentation/ticketing/reference-guides/conditions-reference/
[api/actions]: https://developer.zendesk.com/documentation/ticketing/reference-guides/actions-reference/
[api/sla]: https://developer.zendesk.com/api-reference/ticketing/business-rules/sla_policies/
[api/schedules]: https://developer.zendesk.com/api-reference/ticketing/ticket-management/schedules/
[api/users]: https://developer.zendesk.com/api-reference/ticketing/users/users/
[api/identities]: https://developer.zendesk.com/api-reference/ticketing/users/user_identities/
[api/user-fields]: https://developer.zendesk.com/api-reference/ticketing/users/user_fields/
[api/orgs]: https://developer.zendesk.com/api-reference/ticketing/organizations/organizations/
[api/org-fields]: https://developer.zendesk.com/api-reference/ticketing/organizations/organization_fields/
[api/groups]: https://developer.zendesk.com/api-reference/ticketing/groups/groups/
[api/csat]: https://developer.zendesk.com/api-reference/ticketing/ticket-management/satisfaction_ratings/
[api/search]: https://developer.zendesk.com/api-reference/ticketing/ticket-management/search/
[api/suspended]: https://developer.zendesk.com/api-reference/ticketing/tickets/suspended_tickets/
[api/side-conv]: https://developer.zendesk.com/api-reference/ticketing/side_conversation/side_conversation/
[api/metrics]: https://developer.zendesk.com/api-reference/ticketing/tickets/ticket_metrics/
[api/via]: https://developer.zendesk.com/documentation/ticketing/reference-guides/via-types/
[hc/lifecycle]: https://support.zendesk.com/hc/en-us/articles/8263915942938-About-the-ticket-lifecycle-and-ticket-statuses
[hc/fields]: https://support.zendesk.com/hc/en-us/articles/4408886739098-About-ticket-fields
[hc/field-types]: https://support.zendesk.com/hc/en-us/articles/4408838961562-About-custom-fields-and-custom-field-types
[hc/conditional]: https://support.zendesk.com/hc/en-us/articles/4408834799770-Creating-conditional-ticket-fields
[hc/conditional-req]: https://support.zendesk.com/hc/en-us/articles/4408846008218-Making-conditional-ticket-fields-required
[hc/aw]: https://support.zendesk.com/hc/en-us/articles/4408821259930-About-the-Zendesk-Agent-Workspace
[hc/context]: https://support.zendesk.com/hc/en-us/articles/4408829170458-Viewing-customer-context-in-a-ticket
[hc/context-panel]: https://support.zendesk.com/hc/en-us/articles/4408836526362-Using-the-context-panel
[hc/layouts]: https://support.zendesk.com/hc/en-us/articles/5447690090138-About-custom-layouts-with-layout-builder
[hc/updating]: https://support.zendesk.com/hc/en-us/articles/4408832151834-Updating-and-solving-tickets
[hc/comments]: https://support.zendesk.com/hc/en-us/articles/4408828489370-Adding-comments-to-tickets
[hc/default-privacy]: https://support.zendesk.com/hc/en-us/articles/4408822560410-Changing-the-default-privacy-of-ticket-comments
[hc/make-private]: https://support.zendesk.com/hc/en-us/articles/4408835109018
[hc/comment-limit]: https://support.zendesk.com/hc/en-us/articles/4408820879258-Is-there-a-character-limit-on-ticket-comments
[hc/attach-limit]: https://support.zendesk.com/hc/en-us/articles/4408882848538-Can-I-change-the-attachment-size-limit-in-ticket-comments
[hc/events]: https://support.zendesk.com/hc/en-us/articles/4408829602970-Viewing-all-events-for-ticket-updates
[hc/print]: https://support.zendesk.com/hc/en-us/articles/4408836523930-Printing-tickets
[hc/merge]: https://support.zendesk.com/hc/en-us/articles/4408882445594-Merging-tickets
[hc/merge-suggest]: https://support.zendesk.com/hc/en-us/articles/8044075423514-Turning-on-merging-suggestions-for-tickets
[hc/bulk]: https://support.zendesk.com/hc/en-us/articles/4408886890906-Managing-tickets-in-bulk
[hc/followup]: https://support.zendesk.com/hc/en-us/articles/4408883882522-Creating-a-follow-up-for-a-closed-ticket
[hc/closed-edit]: https://support.zendesk.com/hc/en-us/articles/11010428823962-Can-I-edit-closed-tickets
[hc/problem]: https://support.zendesk.com/hc/en-us/articles/4408835103898-Working-with-problem-and-incident-tickets
[hc/side-conv]: https://support.zendesk.com/hc/en-us/articles/4408844206746-About-side-conversations
[hc/side-conv-create]: https://support.zendesk.com/hc/en-us/articles/4604286879642-Creating-side-conversations
[hc/child]: https://support.zendesk.com/hc/en-us/articles/4408836521498
[hc/delete]: https://support.zendesk.com/hc/en-us/articles/4408883872538-Deleting-tickets
[hc/deleted-view]: https://support.zendesk.com/hc/en-us/articles/4408835089050-Viewing-and-recovering-deleted-tickets
[hc/spam]: https://support.zendesk.com/hc/en-us/articles/4408842999066-Marking-a-ticket-as-spam-and-suspending-the-requester
[hc/causes]: https://support.zendesk.com/hc/en-us/articles/4408828416282-Causes-for-ticket-suspension
[hc/archiving]: https://support.zendesk.com/hc/en-us/articles/4408887617050-About-ticket-archiving
[hc/statuses-custom]: https://support.zendesk.com/hc/en-us/articles/4412575861018-Creating-custom-ticket-statuses
[hc/tabs]: https://support.zendesk.com/hc/en-us/articles/4408844108826-Using-ticket-tabs-to-manage-conversations
[hc/legacy-ui]: https://support.zendesk.com/hc/en-us/articles/4408883355546-Overview-of-the-legacy-Support-interface-standard-agent-interface
[hc/new-ticket]: https://support.zendesk.com/hc/en-us/articles/4408882462618-Creating-a-ticket-on-behalf-of-the-requester
[hc/shortcuts]: https://support.zendesk.com/hc/en-us/articles/4408832849946-Viewing-and-deactivating-keyboard-shortcuts
[hc/macro-shortcut]: https://support.zendesk.com/hc/en-us/articles/4984951994778-Activating-and-deactivating-macros-keyboard-shortcuts
[hc/glossary]: https://support.zendesk.com/hc/en-us/articles/4408883411354-Zendesk-glossary
[hc/play]: https://support.zendesk.com/hc/en-us/articles/9186492658714-Using-Play-mode-to-quickly-work-through-tickets
[hc/guided]: https://support.zendesk.com/hc/en-us/articles/4408825479066-Setting-up-Guided-mode
[hc/agent-home]: https://support.zendesk.com/hc/en-us/articles/5064623131418-Using-Agent-Home-to-manage-your-work-efficiently
[hc/notifications]: https://support.zendesk.com/hc/en-us/articles/11050070226714-Managing-ticket-notification-settings-in-Admin-Center
[hc/views-create]: https://support.zendesk.com/hc/en-us/articles/4408888828570-Creating-views-to-build-customized-lists-of-tickets
[hc/views-access]: https://support.zendesk.com/hc/en-us/articles/4408829483930-Accessing-your-views-of-tickets
[hc/views-std]: https://support.zendesk.com/hc/en-us/articles/4408829483930-Accessing-your-views-of-tickets
[hc/views-filter]: https://support.zendesk.com/hc/en-us/articles/5430058226330-Sorting-and-filtering-tickets-in-a-view-to-refine-results
[hc/views-export]: https://support.zendesk.com/hc/en-us/articles/5521220496154-Exporting-a-view-of-tickets-to-a-CSV-file
[hc/views-sla-column]: https://support.zendesk.com/hc/en-us/articles/4408885799834-How-can-I-add-the-SLA-breach-countdown-in-my-views
[hc/macros-create]: https://support.zendesk.com/hc/en-us/articles/4408844187034-Creating-macros-for-repetitive-ticket-responses-and-actions
[hc/macros-use]: https://support.zendesk.com/hc/en-us/articles/4408887656602-Using-macros-to-update-tickets
[hc/placeholders]: https://support.zendesk.com/hc/en-us/articles/4408886858138-Placeholder-reference-for-business-rules
[hc/placeholders-using]: https://support.zendesk.com/hc/en-us/articles/4408887218330-Using-placeholders
[hc/triggers-about]: https://support.zendesk.com/hc/en-us/articles/4408822236058-About-Zendesk-triggers-and-how-they-work
[hc/triggers-create]: https://support.zendesk.com/hc/en-us/articles/4408886797466-Creating-ticket-triggers-for-automatic-ticket-updates-and-notifications
[hc/std-triggers]: https://support.zendesk.com/hc/en-us/articles/4408828984346-About-the-Support-default-triggers
[hc/automations]: https://support.zendesk.com/hc/en-us/articles/4408832701850-About-automations-and-how-they-work
[hc/std-automations]: https://support.zendesk.com/hc/en-us/articles/4408835051546-About-the-standard-Support-automations
[hc/sla-define]: https://support.zendesk.com/hc/en-us/articles/4408829459866-Defining-SLA-policies
[hc/sla-view]: https://support.zendesk.com/hc/en-us/articles/4408832852122-Viewing-and-understanding-SLA-targets
[hc/sla-trouble]: https://support.zendesk.com/hc/en-us/articles/11006936409882-Troubleshooting-common-SLA-issues
[hc/schedules]: https://support.zendesk.com/hc/en-us/articles/4408842938522-Setting-your-schedule-with-business-hours-and-holidays
[hc/user-profile]: https://support.zendesk.com/hc/en-us/articles/4408822762650-Viewing-an-end-user-s-profile-in-Zendesk-Support
[hc/identities]: https://support.zendesk.com/hc/en-us/articles/4408822763546-Managing-end-users
[hc/merge-user]: https://support.zendesk.com/hc/en-us/articles/4408887695898-Merging-a-user-s-duplicate-account
[hc/suspend-user]: https://support.zendesk.com/hc/en-us/articles/4408889293978-Suspending-and-unsuspending-end-users
[hc/delete-user]: https://support.zendesk.com/hc/en-us/articles/4408821737498-Deleting-end-users
[hc/assume]: https://support.zendesk.com/hc/en-us/articles/4408894200474-Assuming-end-users
[hc/orgs-create]: https://support.zendesk.com/hc/en-us/articles/4408882246298-Creating-organizations
[hc/multi-org]: https://support.zendesk.com/hc/en-us/articles/4408838309530-Managing-users-in-multiple-organizations
[hc/orgs-page]: https://support.zendesk.com/hc/en-us/articles/4408821417114-Accessing-and-using-the-Organizations-page
[hc/groups-create]: https://support.zendesk.com/hc/en-us/articles/4408894175130-Creating-groups
[hc/private-groups]: https://support.zendesk.com/hc/en-us/articles/4767122732058-About-private-ticket-groups
[hc/agent-access]: https://support.zendesk.com/hc/en-us/articles/4408886939930-Adding-agents-and-admins-and-setting-ticket-access
[hc/roles]: https://support.zendesk.com/hc/en-us/articles/4408883763866-Understanding-standard-user-roles-for-Zendesk-Support
[hc/light-agents]: https://support.zendesk.com/hc/en-us/articles/4408846501402-Understanding-and-setting-light-agent-permissions
[hc/ccs]: https://support.zendesk.com/hc/en-us/articles/4408822451482-Using-CCs-and-followers
[hc/csat]: https://support.zendesk.com/hc/en-us/articles/7689997846554-Sending-a-CSAT-survey-to-your-customers
[hc/csat-change]: https://support.zendesk.com/hc/en-us/articles/4408820933146-Can-customers-change-their-satisfaction-rating
[hc/sharing]: https://support.zendesk.com/hc/en-us/articles/4408893967514-Setting-up-ticket-sharing-with-other-Zendesk-Support-accounts
[hc/routing]: https://support.zendesk.com/hc/en-us/articles/4409149119514-About-omnichannel-routing
[hc/skills]: https://support.zendesk.com/hc/en-us/articles/5833468891674-About-using-skills-to-route-tickets
[hc/tags]: https://support.zendesk.com/hc/en-us/articles/4408888664474-About-tags
[hc/tag-settings]: https://support.zendesk.com/hc/en-us/articles/4408829424794-Activating-and-deactivating-ticket-tags
[hc/tag-inherit]: https://support.zendesk.com/hc/en-us/articles/4408883863450-Automatically-tagging-tickets-from-specific-users-and-organizations
