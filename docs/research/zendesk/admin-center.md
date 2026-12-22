# Zendesk Admin Center: feature baseline for ChatNow

Date: 2026-12-21

Sources: Zendesk's public help centre (support.zendesk.com) and developer API reference (developer.zendesk.com)
only. No trial account, no third-party sites. Every row cites its page; the links are collected at the end of this
file. Everything is written in our own words; API field names are listed as facts. Pages read only through a search
engine's extract of them are marked † in the Sources list. Two help-centre articles ("Managing security settings in
Admin Center" and "About Support settings in Admin Center") answer "not authorised" even when signed in, so they were
skipped; the pages they summarise were read one by one instead.

**Summary.** Admin Center is Zendesk's one account-wide settings area, reached from the product switcher at
`/admin/home`. Its left navigation has seven sections: **Account** (billing, usage, security, deletion schedules,
brands, appearance and localisation, audit and access logs, sandboxes, data export), **People** (team members, roles,
groups, skills, user and organisation fields, end-user settings, tags, bulk imports, deleted users), **Channels**
(messaging, email, voice, web widget, CSAT), **AI**, **Workspaces** (agent interface, views, macros, layouts,
contextual workspaces, notifications), **Objects and rules** (ticket fields and settings, custom objects,
omnichannel routing, triggers, automations, SLAs, schedules) and **Apps and integrations** (apps, integrations, APIs,
OAuth clients, webhooks, targets). The account owner is a single super-admin who alone handles the subscription,
renaming the subdomain, cancelling and transferring ownership. Security is layered: a password policy per audience,
mandatory two-step verification for staff on new devices, optional 2FA, SAML/JWT/OIDC and social sign-in, session
timeouts (with a 12-hour cap enforced on staff since 2026), IP allow-lists and time-limited vendor access. Much is
plan-gated: the audit log and custom roles need Enterprise; access logs, bring-your-own-key encryption, data masking
and more deletion schedules are a paid add-on; data residency is a Professional-plus add-on with five regions. For
ChatNow, Release 1/1b already built the sign-up, password, lockout, idle sign-out and sign-in audit pieces; Release 4
brings the team (roles, 2FA, groups), Release 10 privacy, audit and retention, Release 11 webhooks and Slack, and
billing, plans and seats are not in the MVP at all (baseline §1). Of the 253 features inventoried below, 9 are
Built, 63 are placed in a release (18 Release 3, 13 each Release 4 and 10, 8 Release 11, 6 Release 6, 2 each
Releases 2 and 9, 1 Release 8), 51 are Not planned and 130 are Owner to decide (grouped into the 40 questions in
section 6).

ChatNow column key: **Built** (done in Release 1/1b), **Release N** (where the roadmap or baseline puts it),
**Not planned** (enterprise-only, sized for large accounts, or already ruled out by the baseline), **Owner to
decide** (nothing in `docs/ROADMAP.md` or `docs/requirements/baseline.md` settles it). "Differs" notes cite the
baseline rule. Areas already researched in [support.md](support.md) (fields, forms, views, macros, triggers,
automations, SLAs, users, organisations, groups) and [knowledge.md](knowledge.md) (help centre) are only pointed to
here; messaging lives in [chat.md](chat.md), voice in [voice.md](voice.md) and AI in [ai-agents.md](ai-agents.md).

---

## 2. Feature inventory

### 2.0 Admin Center pages covered in other files

Not counted in the totals above; listed so the navigation map is complete.

| Admin Center page | Covered in | ChatNow (from that file) |
| --- | --- | --- |
| Objects and rules > Tickets > Fields, Forms, Ticket statuses, Tags | [support.md](support.md) §2.1, §2.4, §3.4 to §3.6 | Release 5 (ADM-03); fixed six statuses (§1e) |
| Workspaces > Views, Macros | [support.md](support.md) §2.6, §2.7 | Release 5 (RUL-01, RUL-02) |
| Objects and rules > Triggers, Automations | [support.md](support.md) §2.8 | Release 7 (RUL-03, RUL-04) |
| Objects and rules > SLAs, Schedules (business hours, holidays) | [support.md](support.md) §2.9, §3.10 | Release 7 (SLA-01 to 03, ADM-05); one schedule |
| People > Team > Groups | [support.md](support.md) §2.10, §3.14 | Release 4 (ADM-01) |
| People > Configuration > User fields, Organization fields | [support.md](support.md) §2.10, §3.11, §3.13 | Release 5 (custom fields for customers, §1d); organisations Release 5 (§1e) |
| People > Team > Skills; Objects and rules > Skills | [support.md](support.md) §2.13 | Not planned |
| Channels > Customer satisfaction | [support.md](support.md) §2.12 | Release 7 (§1e) |
| Knowledge admin, help centre settings | [knowledge.md](knowledge.md) | Release 8 |
| Channels > Messaging, Web Widget, Mobile SDK | [chat.md](chat.md) | Release 6 |
| Channels > Voice | [voice.md](voice.md) | Owner to decide (voice is not on the roadmap) |
| AI (AI agents, copilots, triage) | [ai-agents.md](ai-agents.md) | Release 9 for agent assist; rest in that file |

### 2.1 Navigation and home

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| One admin area for every product | Account-wide and cross-product settings live in one place, separate from the agent interface, at `/admin/home`. | Owner to decide (the baseline names admin screens but not where they live) | [hc/using-ac] |
| Seven-section left navigation | Account, People, Channels, AI, Workspaces, Objects and rules, Apps and integrations; each opens a second-level list of pages that can be hidden. | Owner to decide | [hc/using-ac], [hc/ac-settings] |
| Role-aware Admin Center | Owner, admins and agents see only what their role allows; agents get a reduced Home. | Release 4 (roles, IAM-07) | [hc/using-ac] |
| Home: account facts | Subdomain at the top; pod, data centre and account status (with a status-page link) at the bottom. | Owner to decide | [hc/using-ac], [hc/dcl] |
| Home: usage summaries | Data storage, API usage and automated-resolution usage, with alerts near or over limits. | Owner to decide (no plans or limits in the MVP, §1) | [hc/using-ac] |
| Home: Zendesk updates feed | Tabs for announcements, monthly what's new, developer updates, release notes, service notices. | Owner to decide | [hc/using-ac] |
| Home: feature usage | Active and unused macros, triggers and automations; runs in the last 24 hours; unused in 30 days. | Owner to decide | [hc/using-ac] |
| Settings search | Search box at the top; results as you type open the matching page. | Owner to decide | [hc/using-ac] |
| Setup guides and help | Help icon opens setup guides, videos and articles; replaced by an AI assistant where licensed. | Owner to decide | [hc/using-ac] |
| Launchpad | Setup steps and features to try, from the sidebar. | Release 11 (getting-started checklist, TEN-06) | [hc/using-ac], [hc/ac-settings] |
| Features page | Lists the features available on the account. | Not planned (no plans in the MVP, §1) | [hc/ac-settings] |
| Early access programmes | Sign up for and switch beta features on or off. | Not planned | [hc/ac-settings] |
| Forms and agreements | Legal and financial documents for the account. | Owner to decide (DPA and sub-processor list before go-live, PRIV-01 to 04) | [hc/ac-settings] |
| Security documents | Download Zendesk's security documents. | Owner to decide | [hc/ac-settings] |

### 2.2 Account: appearance, brands, subdomain, localisation

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Agent interface colours | Header, page background, tab background and text colours (hex), plus header logo and favicon. | Owner to decide (one look from DESIGN.md, §1c) | [api/account-settings] |
| Account subdomain | `name.zendesk.com` chosen at sign-up; shown in Appearance > Branding. | Built (workspace address, TEN-01, #7) | [hc/rename-subdomain] |
| Rename the subdomain | Owner only; 3 to 63 letters, numbers and dashes; immediate; old address stops working with no redirect; everyone signs in again. | Owner to decide (baseline has no rename) | [hc/rename-subdomain], [hc/owner-perms] |
| Multibrand | Several customer-facing brands, each with name, subdomain, logo, signature and help centre: 5 brands on Growth/Professional, 300 on Enterprise. | Not planned (§1e) | [hc/brands-setup], [api/brands] |
| Default brand | Brand given to tickets from unbranded channels; can't be deleted until another replaces it. | Not planned (§1e) | [hc/brand-settings], [api/brands] |
| Agent brand | Brand agents land on at sign-in; owner only. | Not planned (§1e) | [hc/brand-settings] |
| Brand membership | Enterprise: agents see only tickets of brands they belong to; default for new members. | Not planned (§1e) | [hc/brand-settings], [hc/brands-setup] |
| Require a brand on tickets | Tickets can't be saved without a brand. | Not planned (§1e) | [hc/brand-settings], [api/account-settings] |
| Per-brand signature | Text appended to agents' signatures when they reply for that brand. | Not planned (§1e) | [hc/brands-setup] |
| Host mapping (custom domain) | Map a subdomain you own (CNAME only, never an apex domain or A record) to the help centre; agents keep the Zendesk address. | Owner to decide (knowledge.md question 28) | [hc/host-mapping] |
| Zendesk-provisioned TLS | Free Let's Encrypt certificate covering up to 100 mapped domains, renewed automatically; not on trials. | Owner to decide (with custom domains) | [hc/host-mapping] |
| Upload your own certificate | Generate a CSR or upload a PEM; SNI only; not renewed for you. | Not planned | [hc/host-mapping] |
| HSTS switch | Turn on HSTS for one year from the SSL tab. | Owner to decide (§4 requires HSTS on our own domain; no switch is described) | [hc/host-mapping] |
| Default language | Sets the agent interface and help centre language; English by default. | Not planned at launch (§4 i18n: UI English only) | [hc/localisation] |
| Enabled languages | List of locales the account offers (`locale_ids`). | Release 8 for KB content (KB-04); UI English only (§4) | [api/account-settings], [api/locales] |
| Account time zone | One time zone for the account; staff and customers default to it. | Built (timezone at sign-up, D74, #8); changing it later: Owner to decide | [hc/localisation], [api/account-settings] |
| Personal time zone | Staff and end users may set their own (Professional and Enterprise). | Owner to decide | [hc/localisation] |
| 12 or 24-hour clock | One account-wide choice. | Owner to decide | [hc/localisation], [api/account-settings] |
| Locale date and number formats | Not supported by Zendesk. | Owner to decide | [hc/localisation] |

### 2.3 Account: owner, cancellation, sandboxes

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| One account owner | A super-admin with every admin right plus billing and account changes; exactly one per account. | Built (the sign-up creates the owner) | [hc/owner-perms], [hc/change-owner] |
| Owner-only rights | Plan, products, seats, invoices, payment, subdomain rename, export domains, cancel, transfer ownership, edit the owner's profile, agent brand. | Release 4 (owner/admin/agent, §2: only the owner changes retention, transfers ownership, deletes the workspace) | [hc/owner-perms] |
| Transfer ownership | Current owner only, to a billing admin with a verified email, from Billing > Contacts; Zendesk staff can't do it. | Owner to decide (Slice 5 requires transfer before demoting the owner; §8 q9 says runbook until V1) | [hc/change-owner] |
| Owner left the company | Recover via the old mailbox, or a Zendesk security review. | Owner to decide (runbooks, D68, D86) | [hc/change-owner] |
| Cancel the account | Owner only; effective at the end of the billing cycle; 30 days' notice in the contract; reactivation possible within 90 days if back-billed. | Owner to decide (§2 owner only; §8 q9 runbook) | [hc/cancel], [hc/deletion-policy] |
| Data deleted after cancellation | Permanent deletion starts 90 days after cancellation; ticketing data gone within 40 more days, backups within 130. | Owner to decide | [hc/deletion-policy] |
| Unconverted trial deleted | Deletion starts 9 months after the trial ends. | Owner to decide (unfinished sign-ups go after 7 days, D65; verified but idle workspaces: no rule) | [hc/deletion-policy], [hc/cancel-trial] |
| Pause instead of cancel | Suggested as an alternative to cancelling. | Not planned (no billing, §1) | [hc/cancel] |
| Remove one product | Cancel a product, not the account, at cycle end. | Not planned (one product) | [hc/cancel] |
| Sandboxes | Test copies of the account (one or two on Enterprise; add-on from Growth/Professional); premium ones copy data. | Not planned | [hc/sandboxes] |

### 2.4 Billing, subscription and usage

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Subscription page | Products, plan, full agent seats, cost per item with discounts, billing cycle. | Owner to decide (no billing in the MVP, §1; pricing before the first customer) | [hc/subscription] |
| Change subscription | Owner and billing admins add seats, buy products, extend; other admins can only request. | Owner to decide | [hc/subscription] |
| Agent seats | Each active team member uses a seat; adding one fails when none remain. | Owner to decide (no seat limits in the MVP, §1) | [hc/roles-access], [hc/add-agents] |
| Payment method | Current method and business details; self-service edit on some accounts only. | Owner to decide | [hc/payments] |
| Invoices | View and download, set invoice address and recipients (recipients don't need a seat). | Owner to decide | [hc/invoices] |
| Billing admins | Owner grants billing rights; billing admins can change the subscription but not pay or cancel. | Owner to decide | [hc/billing-admins], [hc/subscription] |
| Billing contacts page | Lists the owner and billing admins; where ownership is transferred. | Owner to decide | [hc/billing-admins], [hc/change-owner] |
| Add-ons | Bought from the subscription page (for example More Storage, Data Center Location, ADPP, High Volume API). | Not planned | [hc/storage], [hc/adpp], [api/rate-limits] |
| Storage limits | Base 10 GB data and 10 GB files plus a per-agent allowance by plan; warning at 80 %, error over 100 %. | Owner to decide | [hc/storage] |
| Storage dashboard | Usage > Storage charts, refreshed daily. | Owner to decide | [hc/storage], [hc/ac-settings] |
| API usage dashboard | Usage > API and API analytics: traffic against rate limits. | Owner to decide (no public API until V1, §1) | [hc/ac-settings] |
| Usage notifications | Choose who is told about usage thresholds. | Owner to decide | [hc/ac-settings] |
| 14-day trial | Full trial, extendable once by 14 days; buy a plan to continue. | Owner to decide (§1e: no trial wording until go-live) | [hc/trial-expire], [hc/cancel-trial] |
| Plan-upgrade trials | 30-day trial of a higher plan or feature; reverts if not bought. | Not planned | [hc/try-upgrade] |
| Plan tiers | Team, Growth, Professional, Enterprise, Enterprise Plus gate most settings below. | Owner to decide (pricing open, §8 q15) | [hc/using-ac] |

### 2.5 Security: staff and customer sign-in

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Staff password policy "Recommended" | 12 to 72 characters, upper and lower case, a number and a symbol, no "Zendesk" or email-like text, breached-password check, no expiry. | Built (differs: 10+ characters, no character rules, breach check, §1a) | [hc/password] |
| Custom staff password policy | Admin sets history, lockout count and expiry. | Not planned (one fixed rule, §1a) | [hc/password] |
| Legacy Low/Medium/High levels | Removed for staff in August 2026; still offered for end users. | Not planned | [hc/password] |
| End-user password policy | Separate level for customers (Recommended or legacy levels). | Owner to decide (portal accounts, Release 3) | [hc/password] |
| Raising the level expires passwords | All passwords expire within 5 days; staff are emailed 3 days before and on the day. | Not planned | [hc/password] |
| Lockout | 5 failed attempts lock the sign-in for 10 minutes. | Built (differs: 15 minutes, email at each lock, §1a) | [hc/password] |
| Two-step verification (2SV) | Staff using email and password get a one-time code by email on any new device (10 minutes, single use); can't be turned off. | Owner to decide (nothing before Release 4's 2FA) | [hc/2sv] |
| Require 2FA for staff | One switch; staff enrol at next sign-in and enter a code every sign-in. | Release 4 (differs: always mandatory, IAM-02, D75) | [hc/2fa] |
| 2FA methods for staff | Authenticator app, email or SMS (no SMS on trials). | Release 4 (differs: TOTP only, D75) | [hc/2fa] |
| Require 2FA for end users | App, email or both; optionally only to the primary email. | Owner to decide | [hc/2fa] |
| Recovery codes | Shown once at set-up; an admin or the owner can generate a new one for a locked-out member. | Release 4 (differs: 10 codes; admin resets the factor after re-entering their password, D10) | [hc/2fa], [hc/2sv] |
| 2FA status report | CSV emailed to the admin listing which staff use 2FA. | Not planned (moot while 2FA is mandatory, IAM-02) | [hc/2fa] |
| 2FA skipped for SSO | Only applies to Zendesk password sign-in; the identity provider handles its own. | Owner to decide (with SSO) | [hc/2fa] |
| SAML SSO | Configuration with SSO URL, SHA-256 certificate fingerprint, optional logout URL and IP ranges. | Owner to decide (agent SSO is on the V1 list, §1) | [hc/saml], [hc/sign-in-ways] |
| JWT SSO | Remote login URL plus shared secret; claims `iat`, `jti`, `email`, `name`; 3 minutes of clock skew. | Owner to decide | [hc/jwt] |
| OIDC SSO | Third SSO type alongside SAML and JWT. | Owner to decide | [hc/sign-in-ways] |
| Google and Microsoft sign-in for staff | Business-account sign-in options. | Owner to decide (Google/Apple sign-in on the V1 list, §1) | [hc/sign-in-ways] |
| Social sign-in for customers | Google, Microsoft, Facebook. | Owner to decide | [hc/sign-in-ways], [hc/eu-access] |
| Separate methods per audience | Staff and customers each get their own sign-in methods and policy. | Owner to decide | [hc/sign-in-ways] |
| "Let them choose" or "Redirect to SSO" | Show every active method, or send everyone straight to the primary SSO. | Owner to decide | [hc/sign-in-ways] |
| SSO bypass | One-time sign-in link when the identity provider is down; owner chooses owner-only or all admins. | Owner to decide (with SSO) | [hc/sso-down] |
| Admins set passwords | Off by default; only the owner can turn it on; Zendesk advises against it. | Owner to decide | [hc/reset-passwords] |
| Admin sends a reset link | Admin triggers a password reset email for a user. | Owner to decide | [hc/reset-passwords] |
| Devices and apps list | Each person sees devices and third-party apps that used their account; remove or revoke. | Owner to decide | [hc/devices] |
| New-device sign-in email | Personal setting: email on each sign-in from an unrecognised device. | Owner to decide | [hc/devices] |

### 2.6 Security: sessions, network and vendor access

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Staff inactivity timeout | Default 60 minutes; choices now capped at 8 hours. | Built (differs: 12 hours idle, D65, §1a) | [hc/session], [hc/12h] |
| Staff maximum session | Hard cap from sign-in regardless of activity; 12 hours enforced on every account during 2026. | Owner to decide (no absolute cap in the baseline) | [hc/session], [hc/12h] |
| Customer inactivity timeout | Default 8 hours, set separately. | Release 3 (differs: 30 days, D65) | [hc/session] |
| Session length is an admin setting | Admins choose the timeouts from drop-downs. | Owner to decide (fixed in the baseline; §8 q13 asks to revisit) | [hc/session] |
| Expiry warnings | Banner 5 minutes and 1 minute before the maximum session ends. | Owner to decide | [hc/session], [hc/12h] |
| Sign-out on suspicious activity | Session ended and the user returned to where they were after signing in. | Owner to decide | [hc/session] |
| Sessions API | Admins list everyone's sessions and end one or all for a user; others see their own. | Release 4 for "see and end my sessions" (IAM-04); admins ending others': Owner to decide | [api/sessions] |
| IP restrictions | Allow-list of IPs (wildcards or CIDR, no /0) for staff UI, API and mobile apps; customers may bypass. | Not planned | [hc/ip] |
| Account assumption (vendor access) | Owner/admin lets Zendesk staff act as an agent for 1 day, 1 week, 1 month, 1 year or indefinitely; always on during trials. | Owner to decide (support by runbook, D68, D86) | [hc/assume-account] |
| Vendor emergency access | Zendesk may assume an agent without notice in emergencies or suspected abuse. | Owner to decide (to state in terms and DPA) | [hc/assume-account] |
| Security contact email | Address Zendesk contacts about security issues. | Owner to decide | [hc/ac-settings] |
| Device metadata settings | Record device details, optionally hiding IP and location. | Owner to decide (§1b shows IP and browser; §4 IP hashed outside security logs) | [api/account-settings] |

### 2.7 Security: customer access, spam and API credentials

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Access mode | Open (anyone), Closed (only users you add) or Restricted (approved domains). | Release 3 (TEN-05, close match) | [hc/eu-access], [hc/eu-settings] |
| Ask users to register | Requests from unregistered people are suspended until they verify their email. | Owner to decide | [hc/eu-access], [hc/eu-settings] |
| Allowlist and blocklist | Domains and addresses; `suspend:` sends to suspended tickets, `reject:` drops; `*` blocks all new users; allowlist wins except over suspension. | Release 3 (EML-05) | [hc/eu-settings], [hc/allowlist] |
| Allowlist only on email | The web form, API and widget ignore the allowlist but honour the blocklist. | Owner to decide (TEN-05 applies access mode to email, web form and portal sign-up) | [hc/allowlist] |
| Always-on CAPTCHA | Risk-based challenge for anonymous requests; can't be switched off. | Release 3 (WEB-01 bot check) | [hc/captcha] |
| Verify anonymous requests | Anonymous web-form and API requests stay suspended until the email is verified (default on since 2026). | Owner to decide | [hc/anon-verify] |
| Require authentication for request and upload APIs | Blocks anonymous ticket creation through those endpoints. | Owner to decide | [hc/eu-settings] |
| Registration message and welcome email | Custom sign-up text, welcome and verification emails; optional welcome email for users staff create. | Owner to decide (portal, Release 3) | [hc/eu-settings] |
| Customers edit profile / change password | Two switches, on by default. | Owner to decide | [hc/eu-settings] |
| Phone number validation | E.164, up to 15 digits. | Owner to decide (differs: staff phone is 7 to 20 characters of digits and `+ ( ) -`, §1e) | [hc/eu-settings] |
| API token access switch | Off by default; turning it off stops every token. | Owner to decide (public API keys on the V1 list, §1) | [hc/api-access] |
| API tokens | Up to 256 per account, shown on creation; being retired: unused ones auto-disabled from July 2026, no new ones from October 2026, all dead on 30 April 2027. | Not planned (Zendesk itself is retiring them) | [api/security-auth], [api/oauth-migration] |
| OAuth clients | Public or confidential clients with redirect URIs, scopes and optional forced token expiry; secret shown once. | Owner to decide (with a public API) | [api/oauth-clients] |
| End-user password access to the API | Off by default; customers are anonymous to the API. | Owner to decide | [hc/api-access] |
| API terms acceptance | First use requires accepting the developer agreement. | Owner to decide | [hc/api-access], [api/account-settings] |
| API rate limits by plan | 200 requests a minute on Team, 400 Professional, 700 Enterprise, 2,500 with an add-on; 429 with `Retry-After`. | Owner to decide (§4: rate limits per IP, user and workspace on the API) | [api/rate-limits] |
| Bring your own key (BYOK) | Encrypt service data with the customer's AWS, Azure, Google or Thales key (ADPP add-on). | Not planned | [hc/adpp] |
| Data masking | Hide customer names, emails and phones from some custom roles (ADPP). | Not planned | [hc/adpp], [api/custom-roles] |

### 2.8 Audit and access logs

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Audit log | Changes by staff to account settings, existing users, apps and widget, business rules, ticket settings, organisations, custom objects (Enterprise). | Release 10 (PRV-04; workspace-wide view, §1b) | [hc/audit-log], [api/audit-logs] |
| Sign-ins in the audit log | "Signed in" is one of the activity types. | Built (sign-in audit rows and "Your recent sign-ins", #43) | [hc/audit-log], [api/audit-logs] |
| What is not logged | End-user activity and the creation of new users. | Owner to decide | [hc/audit-log] |
| Audit columns | Time, actor, IP address, item, activity type (created, updated, deleted, exported, signed in), activity text. | Release 10 (differs: IP kept 30 days then removed or hashed, PRV-04) | [hc/audit-log] |
| Audit filters | Date range, actor, activity type, item type and name; sort by time. | Owner to decide | [hc/audit-log], [api/audit-logs] |
| Audit CSV export | "Email CSV" sends a filtered CSV to the admin's email; API export once a minute. | Owner to decide | [hc/audit-log], [api/audit-logs] |
| Audit retention | Kept indefinitely. | Release 10 (differs: 400 days, PRV-04) | [hc/audit-log], [api/audit-logs] |
| Time zones in the log | Account time zone on screen, UTC in CSV and API. | Built (sign-ins shown in the workspace time zone, §1b) | [hc/audit-log] |
| Audit log permission | Admins and custom roles with "view audit logs". | Owner to decide (admins, or owner only?) | [hc/audit-log], [api/custom-roles] |
| Access log | Who viewed which tickets, profiles and searches over the last 90 days (ADPP add-on). | Not planned | [hc/access-log], [hc/adpp] |

### 2.9 People: team members and roles

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Team members page | List of staff with role and product access per row; save changes inline. | Release 4 | [hc/roles-access], [hc/add-agents] |
| Create a team member | Name, email, Support role, brands; welcome email with a sign-in link only if ticked. | Release 4 (differs: 7-day single-use invite, password and 2FA at acceptance, IAM-07, D15) | [hc/add-agents] |
| Bulk add staff | CSV import or API. | Owner to decide | [hc/add-agents] |
| Agent invitations by agents | Setting lets agents invite others (`agent_invitation_enabled`). | Owner to decide | [api/account-settings] |
| Admin and Agent roles | The two standard Support staff roles. | Release 4 (owner, admin, agent, IAM-07) | [hc/roles], [hc/roles-access] |
| Light agent | Read and internal notes only. | Not planned (§1e) | [hc/roles] |
| Contributor | Limited role for users of other products. | Not planned | [hc/roles], [api/custom-roles] |
| Billing admin | Staff member who handles billing. | Owner to decide (no billing, §1) | [hc/billing-admins] |
| Viewer roles | Analytics viewer, Knowledge viewer. | Owner to decide (KB rights, knowledge.md question 4) | [hc/roles-access] |
| Custom roles | Up to 197 per account, Enterprise; about 70 permissions in 15 groups (see §3.4). | Not planned (support.md) | [hc/custom-roles], [api/custom-roles] |
| System custom roles | Ready-made Advisor (configures, doesn't solve), Staff (solves in own groups), Team lead (all tickets, people). | Not planned | [hc/custom-roles] |
| Agent ticket access scope | All, groups, groups plus public groups, organisation, assigned only. | Release 4 (IAM-06: all / my groups / assigned) | [api/custom-roles], [hc/agent-access] |
| Agents delete tickets and redact (below Enterprise) | One switch in the agent interface settings; also lets agents view deleted tickets. | Release 4 (TKT-09 admin rights with roles, §1d) | [hc/agent-delete] |
| Suspend a team member | Blocks sign-in, keeps role and seat; reversible; not the owner. | Release 4 (deactivate, IAM-07; ends sessions) | [hc/downgrade] |
| Downgrade to end user | Frees the seat; personal views and macros deleted; open tickets go to the group. | Not planned (staff and customers kept apart, §1e) | [hc/downgrade] |
| Tickets of a removed agent | Unclosed tickets go back to the group; closed keep the agent; solved follow a reassignment setting. | Release 4 (differs: keep the assignee, flagged "Assignee deactivated", IAM-07) | [hc/downgrade], [hc/deleted-user-tickets] |
| Solved-ticket reassignment strategy | Removing admin, longest-active member, group, random member or a named agent. | Owner to decide | [hc/deleted-user-tickets], [api/account-settings] |
| Delete a team member | Removes the person; tickets reassigned to their group. | Owner to decide | [hc/deleted-user-tickets] |
| Self-service profile permissions | Roles can stop staff editing their own name, alias, signature, photo, contacts. | Not planned (custom roles) | [api/custom-roles] |
| Agent aliases | A display name agents use with customers. | Owner to decide | [api/custom-roles], [hc/downgrade] |

### 2.10 People: customers, tags, bulk actions

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| End-user settings page | People > Configuration > End users: access, registration, lists, emails, profile switches, phone validation, tags. | Owner to decide (scattered across Releases 3 and 5) | [hc/eu-settings] |
| Manage end-user settings permission | Custom-role permission for the page. | Not planned (custom roles) | [api/custom-roles] |
| Tags on users and organisations | Switch on, then tag via profile, import, API or SSO; copied to their new tickets. | Release 5: tags on customers and organisations, copied to new tickets, no setting (baseline §1f) | [hc/user-tags], [hc/eu-settings] |
| Tags page for users and organisations | Lists user/org tags with counts; remove in bulk. | Owner to decide | [hc/tags-page] |
| Import users / organisations | Bulk CSV import. | Owner to decide | [hc/ac-settings] |
| Bulk delete end users | Delete many customers at once. | Owner to decide (customer deletion arrives in Release 10, §1d) | [hc/ac-settings] |
| Deleted users page | Permanently delete soft-deleted users before the automatic 30 days. | Release 10 (PRV-02) | [hc/forget-user], [hc/auto-purge] |
| User events and profiles | Track customer events and external profiles. | Not planned | [hc/ac-settings] |
| Gravatars | Show Gravatar pictures for users. | Owner to decide | [api/account-settings] |

### 2.11 Channels as admin settings

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Built-in support address | `support@name.zendesk.com` per brand; needs no verification. | Release 3 (differs: `x123@inbound.<domain>`, EML-01) | [hc/brands-setup], [api/support-addresses] |
| External support addresses | Up to 3,000; email can't be changed once added; name shown to customers. | Release 3 (one forwarded mailbox per workspace); several: Owner to decide | [api/support-addresses] |
| Forwarding verification | Test email; status unknown, waiting, verified or failed. | Release 3 (EML-01) | [api/support-addresses], [hc/forwarding] |
| SPF check | Verifies `include:mail.zendesk.com` on the sender domain. | Release 3 (SPF/DKIM shown in setup, §4) | [api/support-addresses], [hc/forwarding] |
| DKIM via CNAMEs | Two CNAMEs to Zendesk's keys (rotated quarterly), then switch on "custom domain for DKIM". | Release 3 (send from the business's verified domain) | [hc/dkim], [api/account-settings] |
| DMARC guidance | Start at `p=none`, tighten once SPF and DKIM pass. | Release 3 | [hc/dkim] |
| Domain verification TXT | Per-address TXT record and status. | Release 3 | [api/support-addresses] |
| Gmail connector | Pull Gmail into tickets instead of forwarding (low volume). | Owner to decide | [hc/forwarding] |
| Authenticated SMTP connector | Send through the customer's own mail server. | Owner to decide | [hc/dkim] |
| Default support address | One address marked default. | Release 3 | [api/support-addresses] |
| Email templates | HTML and plain-text wrappers with `{{content}}`; HTML editing may need Zendesk to enable it. | Owner to decide | [hc/email-templates], [api/account-settings] |
| Reply delimiter | Optional "type your reply above this line" (20 to 65 characters). | Owner to decide (EML-02 strips quoted text) | [hc/delimiter], [api/account-settings] |
| Personalised replies | Sender name shows the agent instead of the company. | Owner to decide | [hc/email-templates], [api/account-settings] |
| Account-wide agent signature | One signature added to agents' public replies. | Release 3 (company and personal signature, WS-07) | [hc/agent-interface] |
| Accept wildcard emails | Mail to any address at the support subdomain becomes a ticket. | Owner to decide | [api/account-settings] |
| Rich content in email | Keep HTML from incoming email. | Release 3 (rich text with email, §1d) | [api/account-settings] |
| Agent forwarding creates a proper ticket | Forwarded mail gets the original sender as requester. | Owner to decide | [hc/agent-interface] |
| Social messaging channels | Facebook, X, WhatsApp, text. | Owner to decide (WhatsApp on the V1 list, §1) | [hc/ac-settings] |

### 2.12 Workspaces: agent interface and routing

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Agent Workspace switch | Turn the newer agent interface on or off for everyone. | Not planned (one interface) | [hc/agent-interface] |
| Agent Home | Newer home page for agents; off returns the old dashboard. | Not planned (no home dashboard, C3b) | [hc/agent-interface] |
| Organisations page switch | Hide the Organizations list from all staff. | Owner to decide | [hc/agent-interface], [api/account-settings] |
| Agent as requester | Enterprise: hide internal notes from agents on tickets they requested. | Not planned | [hc/agent-interface] |
| Contextual workspaces | Enterprise: by condition, choose the form, macros, apps, layout and knowledge an agent sees (500 workspaces, 10 conditions each). | Not planned | [hc/contextual] |
| Layouts | Layout builder for the ticket page; one on Professional, many on Enterprise. | Not planned (§1e keeps the agreed layout) | [hc/contextual], [hc/ac-settings] |
| Context panel settings | Choose what the right-hand panel shows. | Not planned (§1e) | [hc/ac-settings] |
| Keyboard shortcuts on/off | Admin page for shortcuts. | Owner to decide (A11Y requires full keyboard use) | [hc/ac-settings] |
| Ticket notifications page | Workspaces > Notifications for reply alerts. | Release 6 (WS-06) | [hc/ac-settings] |
| Routing on/off | Omnichannel routing for email, messaging, voice. | Release 6 for chat only (§1e) | [hc/routing-config] |
| Assignment method | Highest spare capacity (number or percentage) or round robin. | Release 6 (differs: least busy, then longest idle, C4) | [hc/routing-config] |
| Capacity rules | Per-channel caps, alternative rules per set of agents. | Release 6 (differs: one cap 1 to 10, default 3, C4) | [hc/routing-config], [api/account-settings] |
| Agent statuses | Standard unified statuses; custom ones on Professional+. | Release 6 (Online / Away / Offline, C4); custom: Owner to decide | [hc/routing-config] |
| Idle timeout to a status | Move inactive agents to another status. | Owner to decide | [hc/routing-config], [hc/ac-settings] |
| Offer timing and auto-accept | Wait for acceptance with 30 s reassignment, or auto-accept. | Release 6 (30 s offers, C4) | [hc/routing-config] |
| Focus mode | One real-time channel at a time per agent. | Owner to decide | [hc/routing-config], [hc/agent-interface] |
| Reassign on status change | Move up to 50 open tickets when an agent goes away; reassign reopened ones. | Not planned (ticket routing is out, §1e) | [hc/routing-config] |
| Custom queues | Named queues with their own matching rules. | Owner to decide | [hc/routing-config], [hc/ac-settings] |
| Ticket sorting in queues | By eligibility time, priority, or nearest SLA breach. | Owner to decide | [hc/routing-config] |
| Count inactive conversations toward capacity | Whether quiet messaging conversations use capacity. | Owner to decide (chat.md) | [hc/routing-config] |

### 2.13 Objects and rules (beyond support.md)

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Ticket settings page | Comments public by default, first comment private, newest first, Markdown, emoji, tagging, CCs, private attachments. | Owner to decide (each switch; several are fixed in §1d) | [api/account-settings], [hc/custom-roles] |
| Custom objects | Admin-defined record types with fields and lookups: 3 to 50 objects by plan, 100 fields each. | Not planned | [hc/custom-objects] |
| Chat triggers | Rules for live chat. | Not planned (triggers are for tickets only, C6b) | [hc/ac-settings] |
| Rule analysis | Shows where fields, groups and tags are used in rules. | Owner to decide | [hc/ac-settings] |
| Data importer (beta) | Import data from another tool. | Owner to decide | [hc/ac-settings] |
| Multiple schedules | Several business-hour schedules on Enterprise. | Not planned (one schedule, support.md) | [api/schedules] |

### 2.14 Apps and integrations

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Marketplace apps | Install third-party apps into the agent interface. | Not planned | [hc/apps], [hc/apps-permission] |
| Private apps | Upload your own app as a ZIP up to 2 MB (Growth+/Professional+). | Not planned | [hc/apps] |
| App restrictions | Limit an app to roles or groups. | Not planned | [hc/apps] |
| Integrations page | Connect Slack, Jira, Salesforce and others; integration log. | Owner to decide (Slack Release 11; others not in the baseline) | [hc/ac-settings], [hc/slack] |
| Slack notifications by trigger | Ticket triggers post events to chosen Slack channels. | Release 11 (INT-03 alerts for urgent and breached tickets) | [hc/slack-triggers] |
| Create tickets from Slack | Shortcut, message action, app or mention; tag `created_from_slack`. | Owner to decide | [hc/slack] |
| Webhooks | Name, endpoint, method, format, status, auth, custom headers, subscriptions; used by triggers and automations. | Release 11 (INT-01) | [api/webhooks], [hc/webhooks] |
| Webhook authentication | None, basic, bearer token, API key header, OAuth connection; HTTPS advised. | Owner to decide | [api/webhooks], [api/webhook-security] |
| Webhook signing | HMAC-SHA256 of timestamp plus body, base64, in `X-Zendesk-Webhook-Signature`; secret can be reset. | Release 11 (differs: Standard Webhooks format, 24 h overlap on rotation, INT-01) | [api/webhook-verify], [api/webhooks] |
| Webhook retries | 12 s timeout; timeouts retried up to 5 times, 409 up to 3, 429/503 only with short `Retry-After`. | Release 11 (differs: retries at 1m/5m/30m/2h/6h/24h, INT-01) | [api/webhook-monitoring] |
| Webhook circuit breaker | Pauses 5 s when 70 % of requests or 1,000 fail in 5 minutes (from 100 requests); never disables the webhook. | Release 11 (differs: disable after 50 failures, 410 Gone at once, INT-01) | [api/webhook-monitoring] |
| Webhook activity log | Every invocation with status, kept 7 days. | Owner to decide | [api/webhook-monitoring], [api/webhooks] |
| Webhook event subscriptions | Account events (users, organisations and more) besides trigger-fired ticket events. | Release 11 for conversation events (C11); others: Owner to decide | [api/webhooks] |
| Webhook custom headers | Extra non-secret headers. | Owner to decide | [api/webhooks] |
| Webhook limit on trials | 10 webhooks on trial accounts. | Owner to decide | [api/webhooks] |
| Targets (legacy) | URL and branded targets stopped in October 2024; email targets remain. | Not planned | [api/targets], [hc/targets-deprecation] |
| Connections and actions | Stored credentials and custom actions for flows. | Not planned | [hc/ac-settings], [api/custom-roles] |
| Public REST API | Every object above is scriptable. | Owner to decide (public API on the V1 list, §1) | [api/security-auth] |

### 2.15 AI section

Only the admin entry points; detail in [ai-agents.md](ai-agents.md).

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| AI agents | Bots answering customers on messaging, email and web form. | Owner to decide (C9 says AI never answers customers; §1 lists a customer-facing AI agent first for V1) | [hc/ac-settings] |
| Agent copilot | Auto assist, suggestions, writing tools for agents. | Release 9 (AI-02, AI-03) | [hc/ac-settings] |
| Intelligent triage | Intent, entity, sentiment and language detection. | Release 9 (AI-04) | [hc/ac-settings] |
| AI translation glossary | Terms for AI translation. | Owner to decide | [hc/ac-settings] |
| Admin copilot | Recommendations for the admin's set-up. | Not planned | [hc/ac-settings] |

### 2.16 Data and privacy

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Deletion schedules page | Account > Security > Deletion schedules for tickets, end users, attachments, bot-only conversations, custom object records. | Release 10 (PRV-03, PRV-06) | [hc/deletion-schedules], [api/deletion-schedules] |
| Ticket deletion schedule | Deletes archived tickets (closed over 120 days) by conditions; a "last updated" condition is required; runs within 72 hours. | Release 10 (differs: off or 6 to 120 months, PRV-03) | [hc/ticket-deletion-schedules] |
| End-user deletion schedule | Deletes customers inactive for a set time, optionally by organisation or tags; soft delete, permanent after 30 days; preview count. | Owner to decide | [hc/eu-deletion-schedules] |
| Attachment deletion schedule | Removes attachments from archived tickets and keeps the tickets. | Owner to decide | [hc/attachment-deletion-schedules] |
| Conversation deletion schedule | Deletes bot-only conversations. | Release 10 (differs: conversations 1 to 120 months, anonymous ones 90 days, PRV-06) | [api/deletion-schedules] |
| Schedule limits | One active schedule per type (10 with ADPP); schedules start inactive and need a confirmed activation. | Owner to decide | [hc/deletion-schedules] |
| Retention permission | Admins plus roles with "deletion schedules". | Release 10 (differs: only the owner changes retention, §2) | [hc/deletion-schedules], [api/custom-roles] |
| Account export | Full JSON (tickets, users, organisations), CSV (tickets only, no comments), XML (to 500 MB); link emailed, valid 3+ days. | Owner to decide (ADR-0002 makes a whole-workspace export one step) | [hc/export] |
| Export off by default | The owner asks Zendesk support to enable exports; not on Team plans. | Owner to decide | [hc/export] |
| Forget a user (GDPR) | Search, redact or delete their tickets, then soft delete and permanently delete the user. | Release 10 (PRV-02) | [hc/forget-user] |
| Permanent user deletion | Name replaced by "Permanently Deleted User"; CSAT comments scrubbed, ratings kept; ticket metadata kept. | Release 10 (differs: "Erased user", AI logs redacted, PRV-02) | [hc/forget-user] |
| Can't delete an active requester | A customer with any unclosed ticket can't be deleted. | Owner to decide | [hc/forget-user] |
| Automatic purge of deleted users | Soft-deleted users permanently removed after 30 days. | Release 10 | [hc/auto-purge], [hc/forget-user] |
| Person data export | No built-in "export this person" screen; done through the API. | Release 10 (PRV-01: JSON in 5 minutes, link 24 h) | [hc/forget-user] |
| Data Center Location | Host the account in the US, EEA, UK, Japan or Australia; free on Suite Professional+, activated on request, existing data migrated. | Release 2 (EU or UK at sign-up, ADR-0002); Release 12 more regions | [hc/dcl] |
| Region shown to admins | Data centre shown at the bottom of Admin Center Home. | Owner to decide | [hc/dcl] |
| Moving regions | Zendesk migrates with a verification copy, then deletes the old copy. | Release 2 (operator runbook, ADR-0002) | [hc/dcl], [hc/deletion-policy] |
| End users can attach files | Switch on customer uploads; inline images only for signed-in customers. | Release 3 (TKT-04) | [hc/attachments] |
| Agents attach files in emails | Send attachments, as links by default, inline or appended. | Release 3 (TKT-04) | [hc/attachments] |
| Attachment size limits | 50 MB per inbound file (larger dropped, ticket kept); 7 MB per outbound file and 10 MB in total, else links. | Release 3 (differs: email over 25 MB is suspended "Too large", EML-04) | [hc/attachments] |
| Allowed file types | All, recommended list (default since August 2025) or custom; checked by content, not extension; customers get no error. | Release 3 (§4: uploads checked by file signature); which list: Owner to decide | [hc/attachment-security] |
| Secure downloads | Staff and customers must sign in to open attachments; needs the help centre. | Owner to decide | [hc/attachment-security] |
| Private end-user attachments | Sign-in needed to view customers' uploads. | Owner to decide | [hc/attachments] |
| Attachment expiry | Agent-uploaded public links need sign-in after N hours (default 24). | Owner to decide | [hc/attachment-security] |
| One-time code for email attachments | Six-digit code by email before opening an attachment link; default on for new accounts. | Owner to decide | [hc/attachment-security] |
| Malware scanning | Outbound email attachments scanned; "malicious attachments" permission. | Owner to decide (scanner choice, §8 q12) | [hc/attachments], [api/custom-roles] |
| Redaction | Remove text or attachments from comments; permanent; up to 75 attachments at once. | Release 10 (§1e) | [hc/redaction] |
| Redaction suggestions and automatic redaction | Detected personal data highlighted, or removed by triggers (ADPP). | Not planned | [hc/adpp] |

### 2.17 Notifications, templates and admin reports

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Welcome and verification email templates | Customisable, with dynamic content. | Owner to decide | [hc/eu-settings] |
| Password expiry emails | 3 days before and on the day. | Not planned (no expiry) | [hc/password] |
| Lockout and new-device emails | Device email is a personal setting. | Built for lockout (email at each lock, §1a); device email: Owner to decide | [hc/devices], [hc/password] |
| Usage warnings | In-product at 80 % and 100 % of storage. | Owner to decide | [hc/storage] |
| Reports export page | Account > Tools > Reports, Export tab (see data export). | Owner to decide | [hc/export] |
| Analytics (Explore) | Dashboards and reports; admin-set access per role. | Release 11 (RPT-01) | [api/custom-roles] |
| Feature-usage report | Unused macros, triggers and automations on Home. | Owner to decide | [hc/using-ac] |
| 2FA status report | Emailed CSV. | Not planned (2FA mandatory) | [hc/2fa] |

---

## 3. Objects and settings

Types are as documented (string, integer, boolean, array, object). "RO" = read-only. "Nav" names the Admin Center
page.

### 3.1 Account settings (selected groups)

The Account Settings API holds about 30 groups; those relevant to ChatNow are listed. Brand, routing and voice
groups are covered in their own tables or files.

| Field | Type | Values / limits | Notes (incl. nav) | Source |
| --- | --- | --- | --- | --- |
| `branding.header_color`, `page_background_color`, `tab_background_color`, `text_color` | string | hex | Account > Appearance > Branding | [api/account-settings] |
| `branding.header_logo_url`, `favicon_url` | string RO | | | [api/account-settings] |
| `localization.time_zone` | string | Zendesk time zone name | Account > Appearance > Localization | [api/account-settings], [hc/localisation] |
| `localization.iana_time_zone` | string RO | IANA name | | [api/account-settings] |
| `localization.default_locale_identifier` | string | locale code | | [api/account-settings] |
| `localization.locale_ids` | array | enabled locales | | [api/account-settings], [api/locales] |
| `localization.uses_12_hour_clock` | boolean | | | [api/account-settings] |
| `limits.attachment_size` | number RO | bytes | | [api/account-settings] |
| `tickets.comments_public_by_default` | boolean | | Objects and rules > Tickets > Settings | [api/account-settings] |
| `tickets.is_first_comment_private_enabled` | boolean | | | [api/account-settings] |
| `tickets.list_newest_comments_first` | boolean | | | [api/account-settings] |
| `tickets.private_attachments`, `email_attachments` | boolean | | Downloads and attachments | [api/account-settings], [hc/attachments] |
| `tickets.agent_ticket_deletion` | boolean | | Agents can delete tickets (below Enterprise) | [api/account-settings], [hc/agent-delete] |
| `tickets.agent_invitation_enabled` | boolean | | Agents may invite | [api/account-settings] |
| `tickets.tagging`, `markdown_ticket_comments`, `emoji_autocompletion` | boolean | | | [api/account-settings] |
| `tickets.default_solved_ticket_reassignment_strategy` | string | | When an agent is removed | [api/account-settings], [hc/deleted-user-tickets] |
| `tickets.agent_collision` | boolean RO | | | [api/account-settings] |
| `user.tagging` | boolean | | People > Configuration > End users | [api/account-settings], [hc/user-tags] |
| `user.agent_created_welcome_emails` | boolean | | Welcome email for staff-created users | [api/account-settings], [hc/eu-settings] |
| `user.end_user_phone_number_validation` | boolean | E.164 | | [api/account-settings], [hc/eu-settings] |
| `user.have_gravatars_enabled` | boolean | | | [api/account-settings] |
| `email.custom_dkim_domain` | boolean | | Channels > Talk and email > Email | [api/account-settings], [hc/dkim] |
| `email.html_mail_template`, `text_mail_template` | string | | Email templates | [api/account-settings], [hc/email-templates] |
| `email.mail_delimiter`, `no_mail_delimiter` | string, boolean | delimiter 20 to 65 characters | | [api/account-settings], [hc/delimiter] |
| `email.personalized_replies` | boolean | | Agent name as sender | [api/account-settings] |
| `email.accept_wildcard_emails` | boolean | | | [api/account-settings] |
| `email.rich_content_in_emails` | boolean | | | [api/account-settings] |
| `email.email_sender_authentication`, `_profile` | boolean, string | profile default `default`; can't be turned off once on | Deprecated | [api/account-settings] |
| `api.accepted_api_agreement` | boolean | | Apps and integrations > APIs > API configuration | [api/account-settings], [hc/api-access] |
| `api.api_token_access` | boolean | default off | | [api/account-settings], [hc/api-access] |
| `api.api_password_access_end_users` | boolean | default off | | [api/account-settings], [hc/api-access] |
| `device_metadata.enabled`, `hide_ip`, `hide_location` | boolean | | | [api/account-settings] |
| `organizations.domain_mapping_blocklist.blocklist` | string | byte limit; empty clears | Domains never mapped to organisations | [api/account-settings] |
| `agents.agent_workspace` | boolean | | Workspaces > Agent interface | [api/account-settings] |
| `metrics.account_size` | string RO | size band from billable agents | | [api/account-settings] |
| `billing.backend` | string RO | `internal`, `zuora` | | [api/account-settings] |
| `active_features.sandbox`, `light_agents`, `is_abusive` | boolean RO | `is_abusive`: exceeded trial limits | | [api/account-settings] |

### 3.2 Brand

| Field | Type | Values / limits | Notes (incl. nav) | Source |
| --- | --- | --- | --- | --- |
| `name` | string, required | unique across brands | Account > Brand management > Brands | [api/brands], [hc/brands-setup] |
| `subdomain` | string, required | A to Z, 0 to 9, dashes | Gives `subdomain.zendesk.com/hc` and `support@subdomain.zendesk.com` | [api/brands], [hc/brands-setup] |
| `host_mapping` | string | a subdomain you own, by CNAME | Admins only see it | [api/brands], [hc/host-mapping] |
| `brand_url` | string | | | [api/brands] |
| `logo` | object | PNG, JPG, GIF up to 2 MB, square best | Set after creation; admins only | [api/brands], [hc/brands-setup] |
| `signature_template` | string | | Appended to agent signatures | [api/brands], [hc/brands-setup] |
| `active` | boolean | | | [api/brands] |
| `default` | boolean | one per account | Changed through account settings | [api/brands], [hc/brand-settings] |
| `has_help_center` | boolean | | | [api/brands] |
| `help_center_state` | string RO | enabled, disabled, restricted | | [api/brands] |
| `ticket_form_ids` | array RO | | | [api/brands] |
| `is_deleted` | boolean | | | [api/brands] |
| `id`, `url`, `created_at`, `updated_at` | RO | | | [api/brands] |
| Account `brands.require_brand_on_new_tickets`, `end_user_across_brand_requests` | boolean | | Manage settings | [api/account-settings], [hc/brand-settings] |

### 3.3 Password, sign-in and session policy

| Field | Type | Values / limits | Notes (incl. nav) | Source |
| --- | --- | --- | --- | --- |
| Staff password level | choice | Recommended, Custom | Account > Security > Team member authentication | [hc/password] |
| End-user password level | choice | Recommended, Low, Medium, High | Account > Security > End user authentication | [hc/password] |
| Recommended rules | fixed | 12 to 72 characters; upper, lower, digit, symbol; no "Zendesk", not email-like; breach check; no expiry; 5 failures lock 10 minutes | | [hc/password] |
| Custom: previous passwords to reject | number | not documented | Staff only | [hc/password] |
| Custom: failed attempts before lockout | number | not documented | | [hc/password] |
| Custom: expiry | days or Never | | | [hc/password] |
| Sign-in methods (staff) | multi | Zendesk password; SSO configurations (SAML, JWT, OIDC); Google; Microsoft | Same page, "External authentication" | [hc/sign-in-ways] |
| Sign-in methods (end users) | multi | Zendesk password; SSO; Google, Microsoft, Facebook | | [hc/sign-in-ways] |
| SSO behaviour | choice | Let them choose; Redirect to SSO | | [hc/sign-in-ways] |
| SAML config | fields | SAML SSO URL, SHA-256 certificate fingerprint, remote logout URL (optional), IP ranges (optional) | Account > Security > Single sign-on | [hc/saml] |
| JWT config | fields | remote login URL (gets `brand_id`), shared secret; claims `iat`, `jti`, `email`, `name`; 3 minutes skew | | [hc/jwt] |
| Require 2FA for team members / for end users | boolean each | end users: app, email or both; "primary email only" | Account > Security > Advanced > Authentication | [hc/2fa] |
| Staff session inactivity | choice | default 60 minutes; at most 8 hours for new choices | Same tab | [hc/session], [hc/12h] |
| End-user session inactivity | choice | default 8 hours | | [hc/session] |
| Maximum session duration | choice | 12 hours enforced on all accounts (2026) | Staff only; warnings at 5 and 1 minutes | [hc/session], [hc/12h] |
| Admins set passwords | boolean | default off; owner only | Advanced > Passwords | [hc/reset-passwords] |
| IP restrictions | boolean + text | space-separated IPs, `*` wildcards, CIDR (no /0); "allow customers to bypass" | Advanced > IP Restrictions | [hc/ip] |
| Account assumption | choice | off; 1 day, 1 week, 1 month, 1 year, indefinitely | Advanced > Account assumption; hidden on trials | [hc/assume-account] |
| 2SV passcode | fixed | emailed, 10 minutes, single use; device remembered by cookie | Not configurable | [hc/2sv] |

### 3.4 Custom role and its permissions

Enterprise only (Support Enterprise; Suite Enterprise and Enterprise Plus). Admin Center > People > Team > Roles.

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `name` | string, required | unique, not close to "Admin" | Up to 197 roles | [api/custom-roles], [hc/custom-roles] |
| `description` | string | | | [api/custom-roles] |
| `role_type` | integer RO | 0 custom agent, 1 light agent, 2 chat agent, 3 contributor, 4 admin, 5 billing admin | | [api/custom-roles] |
| `team_member_count` | integer RO | | | [api/custom-roles] |
| `configuration.ticket_access` | string | all, assigned-only, within-groups, within-groups-and-public-groups, within-organization | Tickets | [api/custom-roles] |
| `configuration.groups_ticket_access`, `brands_ticket_access` | string | all / within / selected | | [api/custom-roles] |
| `configuration.ticket_comment_access` | string | public, none | none = private notes only | [api/custom-roles] |
| `ticket_editing`, `ticket_deletion`, `view_deleted_tickets`, `ticket_merge`, `ticket_tag_editing`, `ticket_redaction` | boolean | | Tickets | [api/custom-roles] |
| `manage_suspended_tickets`, `manage_malicious_attachments` | boolean | | | [api/custom-roles] |
| `manage_ticket_fields`, `manage_ticket_forms`, `manage_ticket_settings` | boolean | | | [api/custom-roles] |
| `assign_tickets_to_any_group`, `assign_tickets_to_any_brand` | boolean | | | [api/custom-roles] |
| `end_user_profile_access` | string | readonly, edit-within-org, edit, full | People | [api/custom-roles] |
| `end_user_list_access` | string | full, none | | [api/custom-roles] |
| `manage_team_members` | string | none, readonly, all-with-self-restriction | | [api/custom-roles] |
| `manage_roles` | string | none, all-except-self | | [api/custom-roles] |
| `manage_groups`, `manage_group_memberships`, `manage_organizations`, `manage_organization_fields`, `manage_user_fields`, `manage_end_user_settings` | boolean | | | [api/custom-roles] |
| `update_user_own_name`, `update_user_own_alias`, `update_user_own_signature`, `manage_user_own_photo`, `manage_user_own_contacts` | boolean | | Own profile | [api/custom-roles] |
| `view_access` | string | playonly, readonly, manage-personal, manage-group, full | Agent workflow | [api/custom-roles] |
| `macro_access` | string | readonly, manage-personal, manage-group, full | | [api/custom-roles] |
| `user_view_access` | string | none, readonly, manage-personal, manage-group, full | Customer lists | [api/custom-roles] |
| `export_views`, `view_filter_tickets`, `view_reduced_count` | boolean | | | [api/custom-roles] |
| `manage_dynamic_content`, `manage_contextual_workspaces`, `side_conversation_create`, `manage_approval_requests` | boolean | | | [api/custom-roles] |
| `manage_triggers`, `manage_automations`, `manage_slas`, `manage_business_rules` | boolean | | Business rules | [api/custom-roles] |
| `manage_skills` | boolean | | Routing | [api/custom-roles] |
| `capacity_rules_access` | string | none, view-and-assign, all | | [api/custom-roles] |
| `assign_agent_statuses` | boolean | | | [api/custom-roles] |
| `manage_brands` | string | none, member, all | plus `delete_brands` | [api/custom-roles], [api/brands] |
| `manage_api_credentials`, `manage_extensions_and_channels`, `manage_support_apps`, `manage_facebook`, `twitter_search_access` | boolean | | Channels | [api/custom-roles], [hc/apps-permission] |
| `manage_deletion_schedules` | string | none, readonly, all | Security and privacy | [api/custom-roles] |
| `view_audit_logs`, `view_access_logs` | boolean | access logs need ADPP | | [api/custom-roles] |
| `mask_end_user_name`, `mask_end_user_email`, `mask_end_user_phone` | boolean | ADPP | | [api/custom-roles] |
| `report_access`, `explore_access`, `explore_reports` | string, object | none, readonly, edit, full; data scope by group/brand | Analytics | [api/custom-roles] |
| `voice_access`, `voice_dashboard_access` | boolean | | See voice.md | [api/custom-roles] |
| `forum_access`, `forum_access_restricted_content`, `moderate_forums` (RO) | string, boolean | readonly, edit-topics, full | Help centre community | [api/custom-roles] |
| `custom_objects` | object | per object: read, create, update, delete (read required) | | [api/custom-roles] |
| `actions_access`, `manage_action_flows`, `change_management_access`, `it_asset_management_access` and siblings | string, boolean | | Enterprise service tools | [api/custom-roles] |
| `ai_agents.role`, `use_conversational_assistance` | object, boolean | none, user, editor, full | AI | [api/custom-roles] |

### 3.5 Audit log entry

| Field | Type | Values / limits | Notes (incl. nav) | Source |
| --- | --- | --- | --- | --- |
| `id` | integer RO | | Account > Logs > Audit log | [api/audit-logs] |
| `action` | string RO | create, destroy, exported, login, update | Shown as Created, Deleted, Exported, Signed in, Updated | [api/audit-logs], [hc/audit-log] |
| `action_label` | string RO | localised | | [api/audit-logs] |
| `actor_id`, `actor_name` | integer, string RO | user or system | | [api/audit-logs] |
| `change_description` | string RO | | "Activity" column | [api/audit-logs] |
| `source_type` | string RO | e.g. apitoken, rule (views, macros, triggers, automations), ticket, user, app | "Item" | [api/audit-logs] |
| `source_id`, `source_label` | integer, string RO | | | [api/audit-logs] |
| `ip_address` | string RO | | | [api/audit-logs] |
| `created_at` | string RO | UTC in API and CSV | Account time zone on screen | [api/audit-logs], [hc/audit-log] |
| Filters | | `action`, `actor_id`, `ip_address`, `source_type` (+ `source_id`), `created_at` range, `ids[]` | 100 per page | [api/audit-logs] |
| Export | | `POST /audit_logs/export`, once a minute, 202 then emailed | Admins with audit access | [api/audit-logs] |

### 3.6 Session

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `id` | integer | | | [api/sessions] |
| `user_id` | integer | | | [api/sessions] |
| `authenticated_at` | string | | When signed in | [api/sessions] |
| `last_seen_at` | string | approximate, not every request | | [api/sessions] |
| `url` | string | | | [api/sessions] |
| Endpoints | | list (admins see all), per user, current, renew, delete one, delete all for a user, log out | End sessions = sign out | [api/sessions] |

### 3.7 Deletion schedule

| Field | Type | Values / limits | Notes (incl. nav) | Source |
| --- | --- | --- | --- | --- |
| `object` | string | `zen:ticket`, `zen:user`, `zen:attachment`, `zen:bot_only_conversation`, `zen:custom_object:KEY`; fixed after creation | Account > Security > Deletion schedules | [api/deletion-schedules], [hc/deletion-schedules] |
| `title`, `description` | string | | | [api/deletion-schedules] |
| `active` | boolean | starts inactive; activation asks for confirmation | One active per type (10 with ADPP) | [api/deletion-schedules], [hc/deletion-schedules] |
| `default` | boolean RO | | | [api/deletion-schedules] |
| `conditions` | object | `all` / `any`; e.g. `duration_since_last_update` greater than `P1Y` | Updating replaces every condition | [api/deletion-schedules] |
| Ticket conditions | | last updated (required), created, brand, group, type, form, organisation, tags, custom fields, requester, attachments | Only archived tickets (closed 120+ days) | [hc/ticket-deletion-schedules] |
| End-user conditions | | last active (required), organisation, tags; one extra condition without ADPP | Up to 24,000 users a day; soft then permanent after 30 days | [hc/eu-deletion-schedules] |
| Timing | | starts within 72 hours of matching, then continuous | | [hc/eu-deletion-schedules], [hc/ticket-deletion-schedules] |
| `id`, `url`, `created_at`, `updated_at` | RO | | Admins only (API) | [api/deletion-schedules] |

### 3.8 Support address

| Field | Type | Values / limits | Notes (incl. nav) | Source |
| --- | --- | --- | --- | --- |
| `email` | string, required | can't change after creation | Channels > Talk and email > Email | [api/support-addresses] |
| `name` | string | | Display name | [api/support-addresses] |
| `brand_id` | integer | | | [api/support-addresses] |
| `default` | boolean | | | [api/support-addresses] |
| `forwarding_status` | string RO | unknown, waiting, verified, failed | | [api/support-addresses] |
| `spf_status` | string RO | unknown, verified, failed | | [api/support-addresses] |
| `domain_verification_code`, `domain_verification_status` | string RO | TXT value; unknown, verified, failed | | [api/support-addresses] |
| `dns_results` | string RO | verified, failed | CNAME check | [api/support-addresses] |
| `cname_status` | string RO | deprecated | | [api/support-addresses] |
| Verify | | `type`: forwarding (default), spf, dns; result read back afterwards | | [api/support-addresses] |
| Limit | | 3,000 addresses per account | | [api/support-addresses] |

### 3.9 Webhook

| Field | Type | Values / limits | Notes (incl. nav) | Source |
| --- | --- | --- | --- | --- |
| `id` | string RO | | Apps and integrations > Webhooks | [api/webhooks] |
| `name` | string, required | | | [api/webhooks] |
| `description` | string | | | [api/webhooks] |
| `endpoint` | string, required | URL | | [api/webhooks] |
| `http_method` | string, required | GET, POST, PUT, PATCH, DELETE (POST for event subscriptions) | | [api/webhooks] |
| `request_format` | string, required | json, xml, form_encoded (json for events) | | [api/webhooks] |
| `status` | string, required | active, inactive | | [api/webhooks] |
| `subscriptions` | array | event types, or `conditional_ticket_events` for triggers and automations | | [api/webhooks] |
| `authentication` | object | `type` basic_auth, bearer_token, api_key; `data`; `add_position` header | Or none | [api/webhooks], [api/webhook-security] |
| `custom_headers` | object | non-credential headers | | [api/webhooks] |
| `signing_secret` | object | `algorithm` SHA256, `secret`; reset by endpoint | Not settable by admins | [api/webhooks] |
| `external_source` | object | e.g. Marketplace | | [api/webhooks] |
| `created_by`, `updated_by`, `created_at`, `updated_at` | RO | `-1` = system | | [api/webhooks] |
| Request headers | | `X-Zendesk-Webhook-Signature`, `-Signature-Timestamp`, `-Id`, `-Invocation-Id`, `X-Zendesk-Account-Id` | | [api/webhooks], [api/webhook-verify] |
| Invocation statuses | | unknown, accepted, success, failed, timeout, circuit broken, throttled, terminated, client error, server error | Kept 7 days | [api/webhooks], [api/webhook-monitoring] |

### 3.10 API token and OAuth client

| Field | Type | Values / limits | Notes (incl. nav) | Source |
| --- | --- | --- | --- | --- |
| API token | secret | up to 256 per account (2,048 for accounts already over); used as `email/token` with Basic auth; can act as anyone, admins included | Apps and integrations > APIs > API tokens; being retired by 30 April 2027 | [api/security-auth], [api/oauth-migration] |
| OAuth `name`, `identifier` | string, required | identifier unique | APIs > OAuth clients | [api/oauth-clients] |
| OAuth `kind` | string | public, confidential | | [api/oauth-clients] |
| OAuth `redirect_uri` | array | | | [api/oauth-clients] |
| OAuth `scope` / `scopes` | string / array | maximum scopes; empty = unrestricted | | [api/oauth-clients] |
| OAuth `secret` | string RO | full value only at creation or regeneration | | [api/oauth-clients] |
| OAuth `enforce_token_expiration` | boolean | may not be reversible | | [api/oauth-clients] |
| OAuth `company`, `description`, `logo_url` | string | shown on the consent screen | | [api/oauth-clients] |
| OAuth `user_id` | integer, required | creating admin | | [api/oauth-clients] |
| OAuth `global` | boolean RO | | | [api/oauth-clients] |
| Access token | string | up to 184 characters, one account, Bearer | | [api/security-auth] |

### 3.11 Attachment settings

All under Objects and rules > Tickets > Settings > Downloads and attachments; admins or roles with "manage ticket
settings".

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| Allow end users to attach files | boolean | | | [hc/attachments] |
| Allow agents to attach files in emails | boolean | links by default; inline or appended | Optional "only when placeholders allow it" | [hc/attachments] |
| Private end-user attachments | boolean | | Sign-in to view customer uploads | [hc/attachments] |
| Allow secure downloads | boolean | needs the help centre | Blocks inline images for signed-out users and pasting images | [hc/attachment-security] |
| Attachment expiration | boolean + hours | default 24 | Hidden when secure downloads is on | [hc/attachment-security] |
| Allowed file types | choice | all; recommended (default since 13 Aug 2025); custom comma list | Content-checked; new tickets only | [hc/attachment-security] |
| One-time passcode for email attachments | boolean + hours | six-digit code | Default on for accounts after 29 Oct 2026 | [hc/attachment-security] |
| Size limits | fixed | 50 MB per inbound file; 7 MB per outbound file, 10 MB total; 500 linked files | | [hc/attachments] |

### 3.12 End-user settings

People > Configuration > End users; admins or roles with "manage end-user settings".

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| Anybody can submit tickets | choice | open, closed, restricted | | [hc/eu-settings], [hc/eu-access] |
| Require authentication for requests and uploads APIs | boolean | default off | | [hc/eu-settings] |
| Ask users to register | boolean | needs the help centre | Unverified requests suspended | [hc/eu-settings] |
| Allowlist / blocklist | text | domains and addresses; `suspend:`, `reject:`, `*` | | [hc/eu-settings], [hc/allowlist] |
| User registration message | text | plain text, dynamic content | | [hc/eu-settings] |
| Welcome email, verification email | text | dynamic content | | [hc/eu-settings] |
| Welcome email for staff-created users | boolean | | | [hc/eu-settings] |
| Users can view and edit their profile | boolean | default on | | [hc/eu-settings] |
| Users can change their password | boolean | default on | | [hc/eu-settings] |
| Phone number validation | boolean | E.164, 15 digits | | [hc/eu-settings] |
| Tags on users and organisations | boolean | | | [hc/eu-settings], [hc/user-tags] |

### 3.13 Omnichannel routing configuration

Objects and rules > Omnichannel routing > Routing configuration.

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `routing.enabled` | boolean | | | [api/account-settings] |
| `routing.autorouting_tag` | string | default `auto-routing` | Email | [api/account-settings], [hc/routing-config] |
| `routing.max_email_capacity`, `max_messaging_capacity` | number | | Default capacity rule | [api/account-settings] |
| Assignment method | choice | highest spare capacity (number, default), highest percentage, round robin | | [hc/routing-config] |
| Ticket sorting | choice | eligibility time (default) with priority; nearest SLA breach | | [hc/routing-config] |
| `routing.reassignment_messaging_enabled`, `_timeout` | boolean, number | 30 s default; custom on Enterprise | Excludes auto-accept | [api/account-settings], [hc/routing-config] |
| Auto-accept messaging | choice | wait (default), auto-accept | | [hc/routing-config] |
| Focus mode | boolean | | Email excluded | [hc/routing-config] |
| Skills timeout | duration | email 1 h, messaging 30 s, calls 30 s | Calendar time | [hc/routing-config] |
| Auto-reassign open tickets | boolean | up to 50, 1-minute delay | | [hc/routing-config] |

### 3.14 Account data export

Account > Tools > Reports, Export tab (the Admin Center index calls it Tools > Data export).

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| Full JSON | file | tickets, users or organisations, newline-delimited; 31-day chunks over 1 M tickets | Not in sandboxes | [hc/export] |
| CSV | file | tickets only; no comments, descriptions, deleted tickets, multi-line or date fields | | [hc/export] |
| Full XML / User XML | file | up to 500 MB (about 200,000 tickets) | | [hc/export] |
| Delivery | email | zip link, valid at least 3 days; skips items changed in the last 6 minutes | | [hc/export] |
| Enabling | | owner asks Zendesk; Growth+ / Professional+ | | [hc/export] |

---

## 4. Screens: Admin Center navigation map

| Section | Page | What the admin can do | Source |
| --- | --- | --- | --- |
| Home | Home | See subdomain, pod, data centre, status, storage/API usage, updates feed, feature usage. | [hc/using-ac] |
| Launchpad | Launchpad | Follow set-up steps, try upgrades. | [hc/ac-settings] |
| Account | Features | See available features. | [hc/ac-settings] |
| Account | Billing: Subscription, Payment, Invoices, Contacts, More products | Change plan and seats, pay, download invoices, grant billing admin, transfer ownership, cancel. | [hc/ac-settings], [hc/subscription], [hc/cancel] |
| Account | Usage: Storage, API, Manage notifications | Watch usage, set alerts, buy storage. | [hc/ac-settings], [hc/storage] |
| Account | Security: Team member authentication, End user authentication | Password level, sign-in methods, SSO behaviour. | [hc/password], [hc/sign-in-ways] |
| Account | Security: Single sign-on | Create SAML, JWT, OIDC configurations. | [hc/saml], [hc/jwt] |
| Account | Security: Deletion schedules | Create, preview, activate, deactivate, clone, delete schedules. | [hc/deletion-schedules] |
| Account | Security: Advanced (Authentication, IP restrictions, Passwords, Account assumption) | 2FA requirements and report, session timeouts, IP list, admin-set passwords, vendor access. | [hc/2fa], [hc/session], [hc/ip], [hc/reset-passwords], [hc/assume-account] |
| Account | Security: More settings (SSL, security contact), Security documents | Certificates, HSTS, contact address, download documents. | [hc/host-mapping], [hc/ac-settings] |
| Account | Brand management: Brands | Create, edit, default, membership, delete brands. | [hc/brands-setup], [hc/brand-settings] |
| Account | Appearance: Branding, Localization | Colours, logo, subdomain rename, host mapping; language, time zone, clock. | [hc/rename-subdomain], [hc/localisation] |
| Account | Logs: Audit log, Access log | Filter and email CSV; access log with ADPP. | [hc/audit-log], [hc/access-log] |
| Account | Sandbox, Tools (Data export), Forms and agreements, Early access | Test environments, exports, legal documents, betas. | [hc/ac-settings], [hc/export] |
| People | Team: Team members, Roles, Groups, Skills | Add, suspend, set role and access; custom roles; groups; skills. | [hc/roles-access], [hc/custom-roles], [hc/downgrade] |
| People | Configuration: User fields, Organization fields, Events, Profiles, End users, Tags | Fields, customer data, end-user access and emails, user/org tags. | [hc/ac-settings], [hc/eu-settings], [hc/tags-page] |
| People | Bulk actions; Deleted users | Import users and organisations, bulk delete customers; permanently delete. | [hc/ac-settings], [hc/forget-user] |
| Channels | Messaging and social; Talk and email; Classic; Customer satisfaction | Messaging (chat.md), voice (voice.md), email addresses, DKIM and templates, widget, CSAT. | [hc/ac-settings], [hc/dkim] |
| AI | AI agents, Admin copilot, Agent copilot, Intelligent triage, AI translations | Bots, agent AI tools, classification, glossary. | [hc/ac-settings] |
| Workspaces | Agent tools: Agent Workspace, Views, Macros, Shortcuts, Layouts, Agent interface, Dynamic Context, Cards, Contextual workspaces, Context panel, Side conversations | Interface switches, views and macros (support.md), layouts. | [hc/ac-settings], [hc/agent-interface] |
| Workspaces | Notifications | Reply notifications. | [hc/ac-settings] |
| Objects and rules | Tickets: Forms, Fields, Ticket statuses, Tags, Settings | Ticket model (support.md); comment, attachment, deletion settings. | [hc/ac-settings], [hc/attachment-security] |
| Objects and rules | Custom objects; Omnichannel routing (configuration, queues, capacity rules, agent statuses, idle timeout) | Objects; routing behaviour. | [hc/ac-settings], [hc/routing-config] |
| Objects and rules | Business rules: Triggers, Chat triggers, Automations, Skills, Routing, Chat routing, SLAs, Schedules, Rule analysis; Tools: Data importer | Rules (support.md), schedules, analysis, import. | [hc/ac-settings] |
| Apps and integrations | Apps; Integrations (incl. logs); APIs (configuration, tokens, OAuth clients, analytics); Connections; Actions; Webhooks; Targets | Install apps, connect Slack and others, credentials, webhooks with activity, legacy targets. | [hc/ac-settings], [hc/api-access], [api/webhooks] |

---

## 5. Differences from our current baseline

Listed neutrally; each is a fact about Zendesk next to what the baseline said when this was written. The owner's
answers (section 6, baseline §1g) have since changed several rows.

| Area | Zendesk | ChatNow baseline |
| --- | --- | --- |
| Staff password | 12 to 72 characters with four character classes, breach check, no expiry; admins can pick a custom policy. | 10+ characters, no character rules, breach check (§1a); one fixed rule. |
| Lockout | 5 failures, 10 minutes. | 5 failures, 15 minutes, email at each lock; per-IP 20 per 15 minutes (§1a). |
| Staff sessions | 60-minute idle default, at most 8 hours; 12-hour hard cap from sign-in. | 12 hours idle, no hard cap (D65, §1a). |
| Customer sessions | 8 hours idle by default. | 30 days idle (D65). |
| Who sets session lengths | Admin setting. | Fixed by the product (D65; §8 q13 to revisit). |
| New-device check | Emailed code on every new device for password sign-in, always on. | None before Release 4; then TOTP always. |
| 2FA | Optional switch per audience; app, email or SMS; admin generates a recovery code. | Mandatory for owner, admins and agents; TOTP only; 10 recovery codes; admin resets the factor after re-entering their password (IAM-02, D75, D10). |
| Adding staff | Account created at once; welcome email optional. | 7-day single-use invitation; password and 2FA at acceptance (IAM-07, D15). |
| Removed agent's tickets | Unclosed tickets return to the group; solved follow a reassignment rule. | Tickets keep the assignee, flagged "Assignee deactivated" (IAM-07). |
| Suspension vs deactivation | Suspend keeps role and seat; downgrade to end user frees the seat. | Deactivate ends sessions; no downgrade to customer (§1e keeps staff and customers apart). |
| Roles | Admin, agent, light agent, contributor, billing admin, viewer roles; 197 custom roles on Enterprise. | Owner, admin, agent (IAM-07). |
| Owner | Owner transfers ownership in Billing > Contacts; renames subdomain; cancels. | Only the owner changes retention, transfers ownership, deletes the workspace (§2); transfer and deletion by runbook until V1 (§8 q9). |
| Subdomain | Renamable by the owner (3 to 63 characters), old address dies at once. | Workspace address up to 30 characters, reserved names; no rename rule (§1a, TEN-01). |
| Audit log | Enterprise only; changes by staff; kept indefinitely; filters and CSV. | Planned for every workspace in Release 10; 400 days; IP removed after 30 days; failed audit write rolls back the action (PRV-04). |
| Retention | Opt-in schedules; tickets only after 120 days archived; at most one active schedule per type. | Ticket retention off or 6 to 120 months; conversations 1 to 120 months, default 12, can't be off; anonymous conversations 90 days (PRV-03, PRV-06). |
| Erasure wording | "Permanently Deleted User"; ratings kept, comments scrubbed. | "Erased user"; AI logs redacted; never-accepted invitations deleted (PRV-02). |
| Person export | Through the API; no dedicated screen. | JSON ready in 5 minutes, link 24 h (PRV-01). |
| Data residency | Paid or Professional-plus add-on; US, EEA, UK, Japan, Australia; Zendesk may move unpinned accounts without notice. | EU or UK chosen at sign-up for everyone, fixed on screen; operator runbook to move; more regions in Release 12 (ADR-0002). Logins and audit rows stay in Frankfurt. |
| Email attachment limit | 50 MB per inbound file; too-large files dropped, ticket kept. | Over 25 MB the email is suspended "Too large" (Slice 4). |
| Webhooks | Retries only for timeouts, 409, short-`Retry-After` 429/503; circuit breaker; never auto-disabled; Zendesk's own signature header. | Standard Webhooks format; retries at 1m/5m/30m/2h/6h/24h; disabled after 50 failures, at once on 410; 24 h overlap on secret rotation (INT-01). |
| Access mode | Open / closed / restricted; allowlist applies to email only. | Open / Restricted / Closed across email, web form and portal sign-up, never chat (TEN-05). |
| Multibrand | Up to 300 brands. | Out (§1e). |
| Billing | Plans, seats, add-ons, trials, invoices in Admin Center. | No billing, plans or seat limits in the MVP (§1); no trial wording before go-live (§1e). |
| Default home | Agent Home / dashboard. | Agents land in the shared inbox; no home dashboard (C3b). |

---

## 6. Open questions for the owner

1. Settings home: one admin area separate from the inbox (Zendesk Admin Center), or settings pages inside the app's navigation? Who sees it: owner and admins only?
   **Owner (21 Dec 2026): settings pages inside the app, on their own full page at `<subdomain>.chatnow.help/settings` with their own menu, opened from a Settings icon and left with "Back to inbox". Owner and admins only; agents don't see the icon. From Release 3.**
2. Admin home page: show anything (workspace address, data region, usage, unused rules), or open straight on the settings list?
   **Owner (21 Dec 2026): no home page. Settings opens on its first page, "Workspace": name, subdomain, data region (read-only) and, for the owner only, time zone.**
3. Settings search across admin pages: in?
   **Owner (21 Dec 2026): no, until the menu is too long to scan.**
4. Workspace address rename: allowed, by the owner only, and does the old address redirect for a while (Zendesk: no redirect)?
   **Owner (21 Dec 2026): yes, the owner only, from Release 3. The old subdomain redirects everyone (customers, agents and admins) for 90 days and stays reserved for that time.**
5. Workspace time zone after sign-up: can the owner or admins change it? Personal time zones for staff and customers? A 12/24-hour clock choice?
   **Owner (21 Dec 2026): only the owner sees and changes the workspace's time zone, which is for business hours, SLAs and rules (Release 7). Agents, admins and customers see times in their own time zone: their browser's, until they choose one in their profile (22 Dec). 24-hour clock for everyone, no choice.**
6. Transfer of ownership: a screen in Release 4 (Slice 5 needs it before the owner can be demoted), or a runbook until V1 (§8 q9)? To any admin, or must the new owner have 2FA?
   **Owner (21 Dec 2026, baseline §1f): a screen in Release 4, owner only, to an active admin (who has two-factor); password and code re-entered; old owner becomes an admin.**
7. Deleting a workspace: a self-serve button for the owner, and with what grace period before data is gone (Zendesk: 90 days, then 40 more)?
   **Owner (21 Dec 2026, baseline §1f): a Delete workspace button in workspace settings (Release 4), owner only; 30 days to restore, then the database is dropped.**
8. Verified workspaces nobody uses: delete after a period (Zendesk deletes unconverted trials after 9 months)?
   **Owner (21 Dec 2026): after go-live, a workspace that never pays is deleted 30 days after sign-up, with a warning email 7 days before. Workspaces made before go-live are test data: deleted at go-live, each owner emailed 30 days before.**
9. Billing, plans and seats: confirm none until the first real customer, and that the admin area has no billing pages before then?
   **Owner (21 Dec 2026): no billing pages before a new Go-live release, after Release 11, which brings plans and payment. Billing is the owner's only.**
10. Trials: will there be a time-limited trial at go-live, and what happens at expiry?
   **Owner (21 Dec 2026): no trial. A business pays from day one. The owner may revisit this before go-live.**
11. Storage or usage limits per workspace: any, and shown where?
   **Owner (21 Dec 2026): none for now; decided with prices in the Go-live release.**
12. Two-step email code on new devices before Release 4's 2FA (Zendesk: always on): in, or wait for TOTP?
   **Owner (21 Dec 2026): wait for Release 4's two-factor.**
13. Staff sessions: keep 12 hours idle, or add Zendesk-style hard cap (12 hours from sign-in) and a shorter idle default? Expiry warning banner?
   **Owner (21 Dec 2026): keep 12 hours idle, with no hard cap and no warning banner.**
14. Customer sessions: keep 30 days idle (Zendesk default 8 hours)?
   **Owner (21 Dec 2026): yes, keep 30 days idle.**
15. Session lengths: fixed by us, or an admin setting?
   **Owner (21 Dec 2026): fixed by us.**
16. Admins ending another staff member's sessions (beyond deactivation): in, with Release 4?
   **Owner (21 Dec 2026): yes, Release 4: admins can sign out agents, the owner anyone.**
17. A devices list with "remove", and a new-device sign-in email for staff: in?
   **Owner (21 Dec 2026): both, for agents, admins and owners, in Release 4.**
18. Admin-triggered password reset email for a staff member: in? Admins setting passwords directly: never?
   **Owner (21 Dec 2026): both. An admin can send an agent a reset email, or set a password that the agent must change at their next sign-in. When one is set, the agent is emailed and signed out everywhere, and it is recorded. Release 4.**
19. Customer (portal) password rule: same as staff (§1a), or different? Customer 2FA: optional, offered, or none?
   **Owner (21 Dec 2026): the same password rule as agents; no two-factor for customers.**
20. SSO (SAML, OIDC), Google and Microsoft sign-in: confirm V1 only, and staff only or customers too?
   **Owner (21 Dec 2026): after go-live, for agents and admins only.**
21. IP allow-lists for staff: confirm out?
   **Owner (21 Dec 2026): out.**
22. Support access to a workspace: should the owner grant time-limited access (1 day to indefinite) before our operator can look inside, and is every such access audited?
   **Owner (21 Dec 2026): yes: only when the owner grants it, for a limited time (such as 1 day or 1 week), with everything recorded. Go-live release.**
23. Audit log: who may view it (owner only, or admins)? Which filters (date, person, action, item)? CSV export? Include customer-side events?
   **Owner (21 Dec 2026): the owner and admins; filters by date, person and action; CSV download. It records changes made by agents, admins and the owner. Release 10.**
24. Audit retention: keep 400 days (PRV-04), or indefinitely like Zendesk?
   **Owner (21 Dec 2026): keep 400 days.**
25. An access log (who opened which ticket or customer) on top of the change log: in, and when?
   **Owner (21 Dec 2026): not by default. After go-live, as a paid extra.**
26. Removing a staff member for good (delete, not deactivate): in, and what happens to their tickets?
   **Owner (21 Dec 2026): no, deactivate only. Deleting a person's data belongs to Release 10.**
27. Solved tickets of a deactivated agent: keep the assignee (IAM-07), or reassign by a rule?
   **Owner (21 Dec 2026): solved tickets keep the agent's name. Unfinished tickets become unassigned in the same group (replaces IAM-07's "Assignee deactivated" flag).**
28. Agents inviting agents: allowed, or admins only?
   **Owner (21 Dec 2026): no. Admins invite agents; only the owner adds or removes admins.**
29. Agent aliases (a different name shown to customers): in?
   **Owner (21 Dec 2026): no. Customers see the agent's first name only.**
30. Bulk CSV import of customers and organisations: which release?
   **Owner (21 Dec 2026): Release 5, with organisations and tags.**
31. Customer tags (on the customer record, not inherited by tickets): in?
   **Owner (21 Dec 2026): already settled in baseline §1f: tags on customers and organisations are copied to their new tickets (Release 5).**
32. Email set-up extras: several support addresses per workspace, Gmail connector, wildcard addresses, agent name as sender, editable email templates, a reply-above-this-line delimiter: which, and when?
   **Owner (21 Dec 2026): several addresses can forward in, but all replies come from one address (Release 3). The sender is "Acme Support", with the agent's first name in the footer. Wording of automatic emails is fixed in Release 3 and editable in Release 7. No Gmail connector.**
33. Anonymous web-form requests: require email verification before a ticket is active (Zendesk default since 2026)?
   **Owner (21 Dec 2026): yes, the email must be confirmed first. The page says "Check your email to send your request"; until then admins can see the request in the suspended queue and let it through. Deleted after 7 days. Signed-in customers skip it.**
34. Public API and OAuth clients: confirm V1; no API tokens at all, since Zendesk is retiring them?
   **Owner (21 Dec 2026): after go-live. How developers sign in to it is decided then.**
35. Webhook extras: auth header options, custom headers, an activity log (how many days), a "send test" button?
   **Owner (21 Dec 2026): a "Send test" button and a 30-day delivery log; no custom headers or other sign-in options. Release 11.**
36. Account export of a whole workspace (JSON/CSV) by the owner: in, and in which release?
   **Owner (21 Dec 2026): yes, the owner only, in Release 10; from then it is offered before deleting a workspace.**
37. Customer deletion schedules (inactive customers deleted after N months) and attachment-only deletion schedules: with Release 10?
   **Owner (21 Dec 2026): no separate schedules; ticket retention covers attachments.**
38. Can a customer with open tickets be erased (Zendesk: no)?
   **Owner (22 Dec 2026): no. Their tickets must be solved first, within the request's one-month deadline. The owner and admins are reminded 14, 7 and 1 days before; on the due date ChatNow solves any still open and erases the customer. The emptied tickets stay for reports as "Erased user".**
39. Attachment safety: allowed-types list (Zendesk's recommended list), signed-in-only downloads, expiring links or one-time codes for email links, and the malware scanner (§8 q12)?
   **Owner (21 Dec 2026): allowed file types only, private links that expire after 5 minutes, and a virus scanner in the Go-live release.**
40. Customer-facing AI agent: §1 lists it first for V1, but C9 says AI never answers customers on its own. Which holds?
   **Owner (21 Dec 2026, baseline §1f): a customer-facing AI agent comes in its own release, 9b, after Release 9: help-centre articles only, chat first, a person always one tap away.**

All 40 are answered. The decisions are written into `docs/requirements/baseline.md` §1f (q6, q7, q31, q40) and §1g (the rest).

---

## Sources

[api/account-settings]: https://developer.zendesk.com/api-reference/ticketing/account-configuration/account_settings/
[api/brands]: https://developer.zendesk.com/api-reference/ticketing/account-configuration/brands/
[api/custom-roles]: https://developer.zendesk.com/api-reference/ticketing/account-configuration/custom_roles/
[api/audit-logs]: https://developer.zendesk.com/api-reference/ticketing/account-configuration/audit_logs/
[api/sessions]: https://developer.zendesk.com/api-reference/ticketing/account-configuration/sessions/
[api/support-addresses]: https://developer.zendesk.com/api-reference/ticketing/account-configuration/support_addresses/
[api/locales]: https://developer.zendesk.com/api-reference/ticketing/account-configuration/locales/
[api/schedules]: https://developer.zendesk.com/api-reference/ticketing/ticket-management/schedules/
[api/deletion-schedules]: https://developer.zendesk.com/api-reference/ticketing/business-rules/deletion_schedules/
[api/webhooks]: https://developer.zendesk.com/api-reference/webhooks/webhooks-api/webhooks/
[api/webhook-security]: https://developer.zendesk.com/documentation/webhooks/webhook-security-and-authentication/
[api/webhook-verify]: https://developer.zendesk.com/documentation/webhooks/verifying/
[api/webhook-monitoring]: https://developer.zendesk.com/documentation/webhooks/creating-and-monitoring-webhooks/
[api/targets]: https://developer.zendesk.com/api-reference/ticketing/targets/targets/
[api/oauth-clients]: https://developer.zendesk.com/api-reference/ticketing/oauth/oauth_clients/
[api/security-auth]: https://developer.zendesk.com/api-reference/introduction/security-and-auth/
[api/oauth-migration]: https://developer.zendesk.com/documentation/authentication/oauth-migration/
[api/rate-limits]: https://developer.zendesk.com/api-reference/introduction/rate-limits/
[hc/using-ac]: https://support.zendesk.com/hc/en-us/articles/4581766374554-Using-Zendesk-Admin-Center
[hc/ac-settings]: https://support.zendesk.com/hc/en-us/articles/4408832379546-Admin-Center-settings
[hc/password]: https://support.zendesk.com/hc/en-us/articles/4408822149018-Setting-the-password-security-level
[hc/session]: https://support.zendesk.com/hc/en-us/articles/4408832533274-Setting-session-timeout-for-users
[hc/12h]: https://support.zendesk.com/hc/en-us/articles/10660008447386-Announcing-an-enforced-12-hour-session-limit-for-team-members
[hc/sign-in-ways]: https://support.zendesk.com/hc/en-us/articles/5380943678106-Giving-users-different-ways-to-sign-into-Zendesk
[hc/2fa]: https://support.zendesk.com/hc/en-us/articles/4408826974874-Managing-two-factor-authentication
[hc/2sv]: https://support.zendesk.com/hc/en-us/articles/8197975442330-About-two-step-verification-2SV
[hc/saml]: https://support.zendesk.com/hc/en-us/articles/4408887505690-Enabling-SAML-single-sign-on †
[hc/jwt]: https://support.zendesk.com/hc/en-us/articles/4408845838874-Enabling-JWT-single-sign-on †
[hc/sso-down]: https://support.zendesk.com/hc/en-us/articles/4408882128666-Accessing-your-Zendesk-account-when-your-SSO-service-is-down †
[hc/reset-passwords]: https://support.zendesk.com/hc/en-us/articles/4408831970202-Resetting-user-passwords †
[hc/devices]: https://support.zendesk.com/hc/en-us/articles/4408834578074-Checking-devices-and-applications-that-accessed-your-account
[hc/ip]: https://support.zendesk.com/hc/en-us/articles/4408894156186-Restricting-access-to-Zendesk-using-IP-restrictions
[hc/assume-account]: https://support.zendesk.com/hc/en-us/articles/4408824477082-Granting-Zendesk-temporary-access-to-assume-your-account
[hc/eu-access]: https://support.zendesk.com/hc/en-us/articles/4408887573274-Understanding-options-for-end-user-access-and-sign-in
[hc/eu-settings]: https://support.zendesk.com/hc/en-us/articles/4408883052442-Managing-end-user-settings
[hc/allowlist]: https://support.zendesk.com/hc/en-us/articles/4408886840986-Setting-your-allowlist-and-blocklist-to-control-email-support-requests †
[hc/captcha]: https://support.zendesk.com/hc/en-us/articles/4408839088794-About-CAPTCHA-and-CAPTCHA-FAQs †
[hc/anon-verify]: https://support.zendesk.com/hc/en-us/articles/10360295453082-Announcing-verification-for-anonymous-help-center-requests †
[hc/api-access]: https://support.zendesk.com/hc/en-us/articles/8662004958746-Turning-on-and-off-API-access
[hc/audit-log]: https://support.zendesk.com/hc/en-us/articles/4408828001434-Viewing-the-audit-log-for-changes-to-your-account
[hc/access-log]: https://support.zendesk.com/hc/en-us/articles/6066010357530-Using-the-access-log-to-monitor-agent-activity-ADPP-add-on †
[hc/adpp]: https://support.zendesk.com/hc/en-us/articles/6561144266906-About-the-Advanced-Data-Privacy-and-Protection-ADPP-add-on
[hc/deletion-schedules]: https://support.zendesk.com/hc/en-us/articles/8301879320474-Managing-deletion-schedules
[hc/ticket-deletion-schedules]: https://support.zendesk.com/hc/en-us/articles/6388012977306-Creating-ticket-deletion-schedules †
[hc/eu-deletion-schedules]: https://support.zendesk.com/hc/en-us/articles/6062884435866-Creating-end-user-deletion-schedules
[hc/attachment-deletion-schedules]: https://support.zendesk.com/hc/en-us/articles/9783945525658-Creating-attachment-deletion-schedules †
[hc/deletion-policy]: https://support.zendesk.com/hc/en-us/articles/4408883628954-Zendesk-Service-Data-Deletion-Policy
[hc/export]: https://support.zendesk.com/hc/en-us/articles/4408886165402-Exporting-ticket-user-or-organization-data-from-your-account
[hc/dcl]: https://support.zendesk.com/hc/en-us/articles/4408838409754-About-the-Data-Center-Location-add-on
[hc/forget-user]: https://support.zendesk.com/hc/en-us/articles/4408845703194-Forgetting-a-user-in-Zendesk
[hc/auto-purge]: https://support.zendesk.com/hc/en-us/articles/5007485121562-Announcing-Automatic-permanent-removal-of-soft-deleted-users †
[hc/redaction]: https://support.zendesk.com/hc/en-us/articles/4408846470170-Redacting-ticket-content †
[hc/attachment-security]: https://support.zendesk.com/hc/en-us/articles/11348969859994-Configuring-attachment-security
[hc/attachments]: https://support.zendesk.com/hc/en-us/articles/4408832757146-Allowing-attachments-in-tickets
[hc/owner-perms]: https://support.zendesk.com/hc/en-us/articles/4408846746778-Understanding-account-owner-permissions
[hc/change-owner]: https://support.zendesk.com/hc/en-us/articles/4408822084634-Finding-and-changing-the-account-owner †
[hc/rename-subdomain]: https://support.zendesk.com/hc/en-us/articles/4408845973914-Renaming-your-subdomain †
[hc/brand-settings]: https://support.zendesk.com/hc/en-us/articles/4408826557082-Editing-brand-settings
[hc/brands-setup]: https://support.zendesk.com/hc/en-us/articles/4408829476378-Setting-up-multiple-brands
[hc/host-mapping]: https://support.zendesk.com/hc/en-us/articles/4408838571930-Host-mapping-Changing-the-URL-of-your-help-center
[hc/localisation]: https://support.zendesk.com/hc/en-us/articles/4408887059866-Configuring-Zendesk-Support-for-your-locale-and-language
[hc/cancel]: https://support.zendesk.com/hc/en-us/articles/4408834902810-Canceling-products-and-accounts
[hc/cancel-trial]: https://support.zendesk.com/hc/en-us/articles/4408886614426-How-can-I-cancel-my-Support-trial †
[hc/trial-expire]: https://support.zendesk.com/hc/en-us/articles/4408824963354-What-do-I-do-when-my-Zendesk-trial-expires †
[hc/try-upgrade]: https://support.zendesk.com/hc/en-us/articles/4726042295194-Trying-out-a-plan-upgrade †
[hc/subscription]: https://support.zendesk.com/hc/en-us/articles/4408834640666
[hc/payments]: https://support.zendesk.com/hc/en-us/articles/4408821572506-Managing-payments †
[hc/invoices]: https://support.zendesk.com/hc/en-us/articles/4408821492378-Managing-invoices †
[hc/billing-admins]: https://support.zendesk.com/hc/en-us/articles/4408838125082-Allowing-admins-to-manage-subscriptions †
[hc/storage]: https://support.zendesk.com/hc/en-us/articles/4408835043994-Managing-data-storage-in-your-Zendesk-account
[hc/sandboxes]: https://support.zendesk.com/hc/en-us/articles/6150628316058-About-Zendesk-sandbox-environments †
[hc/roles-access]: https://support.zendesk.com/hc/en-us/articles/4408824375450-Setting-roles-and-access-in-Zendesk-Admin-Center
[hc/roles]: https://support.zendesk.com/hc/en-us/articles/4408883763866-Understanding-standard-user-roles-for-Zendesk-Support †
[hc/add-agents]: https://support.zendesk.com/hc/en-us/articles/4408886939930-Adding-agents-and-admins-and-setting-ticket-access †
[hc/agent-access]: https://support.zendesk.com/hc/en-us/articles/4408886939930-Adding-agents-and-admins-and-setting-ticket-access †
[hc/custom-roles]: https://support.zendesk.com/hc/en-us/articles/4408882153882
[hc/downgrade]: https://support.zendesk.com/hc/en-us/articles/4408888690842-Downgrading-and-removing-an-agent
[hc/deleted-user-tickets]: https://support.zendesk.com/hc/en-us/articles/4408827493530-What-happens-to-the-tickets-of-a-deleted-user †
[hc/agent-delete]: https://support.zendesk.com/hc/en-us/articles/4408832689818-Allowing-agents-to-delete-tickets †
[hc/user-tags]: https://support.zendesk.com/hc/en-us/articles/4408881573658-Adding-tags-to-users-and-organizations †
[hc/tags-page]: https://support.zendesk.com/hc/en-us/articles/4408826165274-About-the-Tags-page-for-users-and-organizations †
[hc/forwarding]: https://support.zendesk.com/hc/en-us/articles/4408886828698-Forwarding-incoming-email-from-your-existing-email-address-to-Zendesk-Support †
[hc/dkim]: https://support.zendesk.com/hc/en-us/articles/4408822303386-Digitally-signing-your-email-with-DKIM †
[hc/email-templates]: https://support.zendesk.com/hc/en-us/articles/203663236-Customizing-templates-for-your-email-notifications †
[hc/delimiter]: https://support.zendesk.com/hc/en-us/articles/4408821456922-Adding-and-removing-the-delimiter-from-email-notifications †
[hc/agent-interface]: https://support.zendesk.com/hc/en-us/articles/6272487169434-Managing-agent-interface-settings-for-Support
[hc/contextual]: https://support.zendesk.com/hc/en-us/articles/4408833498906-Setting-up-contextual-workspaces †
[hc/routing-config]: https://support.zendesk.com/hc/en-us/articles/4828787357210-Managing-your-omnichannel-routing-configuration
[hc/custom-objects]: https://support.zendesk.com/hc/en-us/articles/5914453843994-Understanding-custom-objects †
[hc/apps]: https://support.zendesk.com/hc/en-us/articles/4409155972378-Managing-your-installed-apps †
[hc/apps-permission]: https://support.zendesk.com/hc/en-us/articles/11015688695194-Announcing-a-new-custom-role-permission-to-manage-Zendesk-Support-apps †
[hc/slack]: https://support.zendesk.com/hc/en-us/articles/4408843621530-Using-the-Slack-for-Zendesk-Support-integration †
[hc/slack-triggers]: https://support.zendesk.com/hc/en-us/articles/4963959597594-Creating-and-managing-ticket-triggers-for-Slack †
[hc/webhooks]: https://support.zendesk.com/hc/en-us/articles/4408839108378-Creating-webhooks-to-interact-with-third-party-systems †
[hc/targets-deprecation]: https://support.zendesk.com/hc/en-us/articles/4408826284698-Announcing-the-deprecation-of-HTTP-targets-and-conversion-to-webhooks †

Not readable even when signed in (403 "not authorised"): "Managing security settings in Admin Center"
(article 4408846853274) and "About Support settings in Admin Center" (article 4408824462106).
