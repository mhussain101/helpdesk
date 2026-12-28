# What ChatNow is, and rules for every screen

Current rules only. The tag in square brackets is the section of the old baseline a rule came from; where it came
from and what it replaced: `docs/requirements/archive/`.

## The product

- A multi-tenant help desk with live chat for small and medium businesses with 2 to 25 support agents (ecommerce, SaaS,
  agencies), UK and EU customers first (GDPR from day one). Each business gets its own workspace at its own subdomain of
  `chatnow.help`, and its agents work every email, web form request and chat from one shared inbox. The pitch: Zendesk's
  admin model with its sharp edges removed, live chat in every plan, a versioned multilingual knowledge base, and AI
  that drafts for your agents, and answers customers only from your help centre, handing over to a person whenever
  asked. [§1]
- The product is **ChatNow** and its domain is `chatnow.help`, for good. [§1k]
- **Selling starts at version 1**, once every feature is in, webhooks included (they let a business build ChatNow into
  its own product without its users signing in to ChatNow). Releases 0 to 3 are no longer "the first version you could
  sell". Public words such as the sign-up panel describe the product as it will be at version 1. [§1c]
- "Version 1" means the Go-live release, after Release 11. What older text calls "V1" comes after go-live. [§1g]
- **Name**: ChatNow in the logo (the working name of §1a). [§1c]
- **Landing page** (`/`): ChatNow logo, title "ChatNow", the same sentence and buttons, in the new look. [§1c]

## Who is who

| Persona | Role in product | What they need |
| --- | --- | --- |
| Priya | **Owner** of a workspace (founder / head of ops, 12-person ecommerce brand) | Set up in an afternoon; trust data is safe; see whether support improves. Only role that can change retention, transfer ownership, delete the workspace, and the rest of §1g's list. |
| Marco | **Admin** (support lead, 8 agents) | Build predictable rules, test them before saving; manage agents, groups, fields; privacy requests. |
| Aisha | **Agent** (40 to 80 tickets a day, email and chat at once) | One queue, fast replies, customer context, no collisions with colleagues, chats that never drop. |
| Tom | **End user / customer** of the business | Quick answer (ideally self-service), no repeating himself, chat that survives reloads, one place to see his requests. |
| Developer at the business | Integrator | One script tag for the widget, signed visitor identity, signed webhooks. |
| Mohsin | **Platform operator** | A list of workspaces and their user counts (D80). In the Go-live release (§1g); until then support tasks run from written runbooks (D68, D86). |
- **Agent**: manages tickets. **Admin**: an agent who also has Settings (agents, groups, fields, rules, shared views and
  macros). **Owner**: one per workspace, an admin who alone changes the workspace's name, time zone and subdomain, sets
  how long data is kept, handles billing, adds or removes admins, transfers ownership, deletes the workspace, downloads
  all its data and grants the operator access. Admins see the owner's settings read-only, except the workspace's time
  zone and Delete workspace (§1f), which they don't see. [§1g]
- Roles are bundles of capabilities. Agent ticket scope is one of: all tickets, my groups' tickets, tickets assigned to
  me (IAM-06, Release 4). Admins cannot change retention or delete the workspace. [§2]
- Until Release 4 the owner is a workspace's only staff member. The assignee field still exists ("Unassigned" plus the
  workspace's staff members) and is sortable. Only the owner can delete tickets; the admin rights of TKT-09 come with
  roles in Release 4. [§1d]

## Forms and errors

- Form errors: no error-summary box. The field gets a 2 px red outline with an icon and a plain-words message beneath
  it; errors appear on submit and clear when fixed; focus goes to the first bad field; nothing typed is lost (D61, D62
  R1 to R10). [§3 Slice 1]

## Quality rules

- **Workspace separation**: a database per workspace (ADR-0002, `workspaces.md`). A record from another workspace is not
  found. The same email in two workspaces is two people. [§4]
- **Security basics.** Passwords argon2id; TOTP and webhook secrets encrypted (AES-256-GCM or XChaCha20); tokens stored
  hashed; strict CSP, HSTS; CSRF tokens; `Cache-Control: no-store` on signed-in answers; rate limits per IP, user and
  workspace on sign-up, sign-in, widget, forms and API; uploads checked by file signature; SSRF protection on webhooks
  (NFR SEC-01 to SEC-08, D11). OWASP ASVS 5 Level 2 is the checklist, with the D73 password exception. [§4]
- **Privacy / GDPR.** Data minimisation (IP hashed outside security logs), no third-party trackers, cookie-free widget,
  EU hosting before real data, sub-processor list and DPA before go-live (NFR PRIV-01 to PRIV-04, PRV-05). [§4]
- **Accessibility.** WCAG 2.2 AA everywhere incl. widget; full keyboard; new chat messages announced politely;
  drag-and-drop always has button alternatives; axe checks with zero serious issues (NFR A11Y-01 to A11Y-06). [§4]
- **Performance.** API reads p95 under 200 ms; chat under 500 ms p95; agent app LCP under 2.5 s; widget under 60 KB;
  help centre LCP under 1.5 s (NFR PERF-01 to PERF-08). [§4]
- **i18n.** UI English only at launch, every string externalised; KB content multilingual; customer's preferred language
  drives article language, AI draft language and a rule condition (discovery, WEB-04). [§4]
- **Reliability.** Workers idempotent with retries; zero-downtime migrations; 99.9% after cloud move; nightly encrypted
  backups with one restore drill (NFR OPS, SEC-09). [§4]
- **Browsers.** Last 2 versions of Chrome, Edge, Firefox, Safari; widget also iOS Safari 16+ (OPS-05). [§4]

## Not decided yet

- **Not decided yet**: colours for Closed, whether every string must still be externalised (§4, i18n). New and On-hold
  colours, the app's layout and the dark mode switch's place were settled on 21 Dec (§1d, `docs/DESIGN.md`). [§1c]
- Error-message details: screen-reader count, wording of three sign-up sentences, scope of "undo where we can" (D62).
  [§8]
