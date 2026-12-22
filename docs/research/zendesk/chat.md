# Zendesk Messaging and live chat: feature baseline for ChatNow

Date: 2026-12-21

Sources: Zendesk's public help centre (support.zendesk.com) and developer documentation (developer.zendesk.com,
including the Sunshine Conversations API reference, whose page loads its OpenAPI file from Zendesk's own
`docs.smooch.io` host) only. No trial, no third-party sites. Every row cites its page; the links are collected at
the end of this file. Everything is written in our own words; API field names are listed as facts. Pages read only
through a search engine's extract are marked † in the Sources list. One help-centre page ("When do chats time out")
answered 404 to a direct fetch and was read through its search extract; no page needed the signed-in browser.

**Summary.** Zendesk sells two chat products. **Zendesk Chat** (legacy "live chat") is session-based: a visitor
chats, the session ends after idle timeouts, and the business works it from a Chat dashboard with a live visitor
list, chat triggers, departments, shortcuts and chat ratings. **Zendesk Messaging** replaced it: the same Web Widget
(plus iOS, Android and Unity SDKs and social channels such as WhatsApp) carries a **persistent conversation** that
the customer can leave and come back to, built on the Sunshine Conversations platform. Zendesk Chat is removed on
31 January 2028 for accounts that can migrate. In Messaging, every conversation that reaches a person becomes a
normal **ticket** (channel "messaging") in the Agent Workspace, so tickets' triggers, views, macros, SLAs and CSAT
apply; the conversation itself lives in Sunshine Conversations (conversation, participant, message objects) and a
**switchboard** decides whether a bot or the Agent Workspace is in control. Agents receive work through
**omnichannel routing** (unified status Online / Away / Transfer only / Offline, per-channel capacity, highest
spare capacity or round robin, 30-second reassignment). Admins configure the widget (colours, launcher, greeting,
customer-details questions, business hours, wait-time banner, authentication, domain allowlist) in Admin Center >
Channels > Messaging. ChatNow's live chat is Release 6 (baseline Slice 7, rules CHT-01 to CHT-13 and C1 to C27),
which already departs from Zendesk on the biggest point: a chat is a **conversation separate from a ticket**, turned
into a ticket only by hand (C1a, CHT-11). Of the 286 features inventoried below, 70 are placed by the roadmap or
baseline (59 Release 6, 5 Release 11, 4 Release 10, 1 Release 4, 1 Release 9), 155 are Owner to decide (grouped
into the 53 questions in section 6) and 61 are Not planned. Nothing is Built.

ChatNow column key: **Built** (done in Release 1/1b), **Release N** (where the roadmap or baseline puts it:
Release 6 live chat, Release 4 a team, Release 9 AI assist, Release 10 privacy, Release 11 reports and webhooks),
**Not planned** (enterprise-only, sized for large accounts, or outside a 2 to 25 agent product), **Owner to decide**
(nothing in `docs/ROADMAP.md` or `docs/requirements/baseline.md` settles it). "Differs" notes cite the baseline
rule. Ticket-side features (views, macros, triggers, SLAs, CSAT on tickets) are in [support.md](support.md); the
help centre and article suggestions are in [knowledge.md](knowledge.md).

---

## 2. Feature inventory

### 2.1 Customer widget: install, look and launcher

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Code snippet | Admin copies a snippet from the widget's Installation tab and pastes it before `</body>` on each page; can email it to a developer. | Release 6 (one script tag, CHT-01) | [hc/install] |
| Help centre auto-embed | A tick box adds the widget to the Zendesk help centre automatically. | Owner to decide (help centre is Release 8) | [hc/install], [hc/widget-settings] |
| Several widgets per account | Each widget is a "channel" with its own name, tied to a brand. | Owner to decide | [hc/widget-settings], [hc/proactive-create] |
| Widget name | Channel name shown in the channels list, pre-filled from the brand. | Owner to decide | [hc/widget-settings] |
| Frame position and offset | Bottom left or bottom right, with an offset from the edges (default 16 px). | Owner to decide | [hc/appearance], [api/widget-core] |
| Corner radius | Slider from straight (0 px) to curved (20 px). | Owner to decide | [hc/appearance] |
| Primary colour | Colours the launcher and the header. | Release 6 (brand colour on launcher, header, visitor's messages, main button; text black or white by contrast, CHT-01, C16, C21) | [hc/appearance] |
| Message colour | Colours the customer's own message bubbles. | Release 6 (same brand colour, C16) | [hc/appearance] |
| Action colour | Colours buttons and customer actions. | Release 6 (same brand colour, C16) | [hc/appearance] |
| Logo | Optional JPG/PNG at the top of the frame, with alt text settable by API. | Owner to decide | [hc/appearance], [api/widget-core] |
| Title and description | Text at the top of the frame and a short line under it. | Owner to decide | [hc/appearance] |
| Font | Not changeable in the messaging widget. | Release 6 (system font, C15) | [hc/appearance]† |
| Launcher position | Bottom right or bottom left, separate from the frame. | Owner to decide | [hc/appearance] |
| Launcher shape | Square (with corner slider), circle, or custom. | Owner to decide | [hc/appearance] |
| Custom launcher | Hides Zendesk's launcher; the business opens and closes the widget from its own button using the JS API and the unread-messages event. | Owner to decide | [hc/appearance], [api/widget-core] |
| Launcher text | Optional label beside the launcher; option to show it on mobile too. | Owner to decide | [hc/appearance] |
| Embedded mode | Widget renders inside a page element (full or split: conversation list and message log in separate containers) instead of floating. | Owner to decide | [hc/install], [api/widget-core] |
| Customisation API | Page script can override theme colours, scale (50 to 200%), a "minimalistic" preset, avatars, bubble width, header visibility, position, privacy notice position. | Owner to decide | [api/widget-core] |
| Show / hide / open / close | JS commands to show, hide, open and close the widget. | Owner to decide | [api/widget-core] |
| z-index | JS setting for the widget's stacking order (default 999999). | Owner to decide | [api/widget-core] |
| "Powered by Zendesk" logo | Shown in the widget; can be removed on Enterprise only. | Owner to decide (see knowledge.md q29) | [hc/appearance], [hc/legal-notice] |
| Customer sound notifications | Sound for replies when the conversation is not in view; the customer can mute it. | Owner to decide | [hc/appearance] |
| Widget size and speed | Not documented by Zendesk. | Release 6 (under 60 KB gzipped, launcher within 1 s, CHT-01) | (baseline) |
| Simulate / preview | Test the widget from the channel's page before going live. | Owner to decide | [hc/migration-impact] |

### 2.2 Customer widget: starting a conversation

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Type straight away | Opening the widget shows a greeting and a composer; no form unless one is set. | Release 6 (pre-chat form off by default, C2a, CHT-02) | [hc/responses] |
| First message (greeting) | Admin-written text shown when the widget opens. | Owner to decide | [hc/responses] |
| Customer details step | Before handing to an agent, ask for name, email, a custom text field or a custom drop-down ticket field; the composer locks until answered. | Release 6 (name/email, admin picks; differs: Zendesk makes every asked field required, CHT-02) | [hc/responses] |
| Custom questions at start | Custom text and drop-down ticket fields (editable by end users) in the start-up questions; nested drop-downs not supported. | Owner to decide (custom fields arrive in Release 5) | [hc/responses] |
| Skip details when signed in | Authenticated customers are not asked for name or email. | Owner to decide (needs IAM-08) | [hc/responses] |
| Follow-up message | Text shown after the customer gives their details, before an agent joins. | Owner to decide | [hc/responses] |
| Different responses in and out of hours | With a schedule, separate first message, details and follow-up for outside business hours (not on Team). | Owner to decide (business hours are Release 7, ADM-05) | [hc/responses] |
| Pre-conversation page | Optional page before the conversation with title, subtitle, icon, suggested prompts, composer hidden. | Owner to decide | [api/widget-core] |
| Bot greets first | An AI agent (or legacy bot) can replace the default response and answer before handing to an agent. | Owner to decide (AI never answers customers on its own, §1) | [hc/responses], [hc/aw-messaging] |
| Start a conversation from code | JS can open a new conversation with a first message, attachment, name and metadata, or send a message programmatically. | Owner to decide | [api/widget-core] |
| Conversation fields from code | Page sets values of end-user-editable custom ticket fields when the conversation starts. | Owner to decide | [api/widget-core] |
| Conversation tags from code | Page sets tags added when the ticket is created. | Owner to decide (tags arrive in Release 5) | [api/widget-core] |
| Conversation metadata from code | Page sets key/value pairs (string, number, boolean; 4 KB flat) on the next conversation or message. | Owner to decide | [api/widget-core], [api/sunco] |
| Before-send / before-display hooks | Page can add metadata to outgoing messages, rename authors or hide messages in the UI. | Not planned | [api/widget-core] |
| Default "thanks, please wait" message | Standard messaging trigger (inactive by default) acknowledges the request after 5 s. | Owner to decide (no conversation triggers, C6b) | [hc/std-msg-triggers] |

### 2.3 Customer widget: in the conversation

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Real-time messages | Messages appear live on both sides. | Release 6 (under 500 ms p95, persisted before broadcast, ordered, never lost or duplicated, CHT-05, CHT-10) | [dev/capabilities] |
| Typing indicator | Shown both ways on web, iOS and Android (receive only on Unity); webhooks report end-user typing only. | Owner to decide | [dev/capabilities], [api/sunco] |
| Read receipts | Read state sent and received; agents see Sent, Read or Not delivered on their messages. | Owner to decide | [dev/capabilities], [hc/composer] |
| Emoji | Customers and agents can send emoji. | Owner to decide | [dev/capabilities], [hc/composer] |
| Customer attachments | Customers can upload files if the admin allows (on by default); 50 MB per file; one file per message from the JS API. | Owner to decide (tickets: 20 MB, 10 per comment, TKT-04) | [hc/appearance], [hc/aw-messaging], [api/widget-core] |
| Allowed file types | A fixed list of common document, image, audio, video and archive types (zip allowed); the ticket "allowed types" setting does not apply. | Owner to decide (tickets: signature-checked list, TKT-04) | [hc/aw-messaging] |
| Images inline | Image messages show inline with optional text and buttons. | Owner to decide | [dev/structured] |
| Links made clickable | Full URLs become links (bare phone numbers don't on web). | Owner to decide (ticket messages make web addresses links, §1d) | [dev/capabilities], [hc/aw-limits] |
| Rich text in messages | Bot and API messages can carry limited HTML or Markdown (4,096 characters after conversion). | Owner to decide (ticket messages are plain text until Release 3, §1d) | [dev/structured] |
| Message length | Text messages up to 4,096 characters. | Owner to decide (ticket messages 1 to 20,000, §1d) | [api/sunco] |
| Quick-reply buttons | Up to 10 one-tap replies (text truncated over 20 characters); can't mix with other buttons. | Not planned (bot feature) | [api/sunco], [dev/structured] |
| Link and webview buttons | Buttons that open a URL or a webview panel (compact, tall, full). | Not planned (bot feature) | [api/sunco], [dev/structured] |
| Postback buttons | Buttons that send a hidden payload to the bot (not on web). | Not planned | [dev/capabilities], [api/sunco] |
| Carousels | Up to 10 cards, each with title, description, image and 1 to 3 buttons. | Not planned (bot feature) | [api/sunco], [dev/structured] |
| Lists | Vertical item list; shown as a carousel in the widget. | Not planned | [api/sunco] |
| Forms in the conversation | A single-use form of up to 20 fields (text, email, number, select up to 200 options). | Owner to decide (could serve the offline form or mid-chat email request) | [api/sunco], [dev/structured] |
| Location messages | Share coordinates and an address (not shown in the widget). | Not planned | [api/sunco], [dev/capabilities] |
| Rich content seen by agents | Agents see carousels and lists as plain-text fallbacks. | Not planned | [hc/aw-messaging] |
| Agent avatar and name | Each business message shows the author's name and avatar. | Owner to decide | [dev/capabilities], [api/sunco] |
| AI disclaimer on AI messages | Messages with the AI subtype carry a disclaimer. | Owner to decide (see §8 q12 "AI-assisted" label) | [api/sunco], [api/widget-core] |
| Article suggestions in the widget | The widget can suggest help-centre articles. | Owner to decide (KB is Release 8) | [dev/capabilities] |
| Call from the widget | Option to let customers call an agent. | Not planned | [hc/widget-settings] |

### 2.4 Customer widget: identity, persistence, several conversations

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Persistent conversation | Conversation stays in the widget after the session ends; the customer can return and continue asynchronously. | Owner to decide (differs: returning visitor starts a new conversation, C5b) | [hc/why-migrate], [dev/capabilities] |
| Survives page changes | Conversation continues across pages of the site. | Release 6 (resume after page change, visitor token 24 h, CHT-03) | [hc/why-migrate] |
| Remember or forget history | Unauthenticated visitors either see the full past conversation on return (until storage is cleared) or start fresh each time. | Owner to decide (C5b says a new conversation; whether old ones are shown is open) | [hc/widget-settings] |
| Authenticated visitors (JWT) | The business's backend signs a JWT (external ID, optional name and email); the widget logs the user in. | Release 6 (differs: HMAC-SHA256 signed identity, expires within 10 min, IAM-08) | [hc/auth], [dev/web-auth]† |
| History across devices | An authenticated user sees the same conversations on every device and channel; anonymous and authenticated records merge on login. | Owner to decide | [hc/auth] |
| Verified badge | Agents see a green tick on authenticated users and on their messages; unverified emails are flagged. | Owner to decide | [hc/auth] |
| Email from a visitor linked only if verified | By default an email typed by an anonymous visitor is not attached as an identity. | Release 6 (match is suggested to the agent who confirms, never auto-linked, C2b) | [hc/auth] |
| Log out | JS call resets the widget to its pre-login state; reset also clears local state. | Owner to decide | [dev/web-auth]†, [api/widget-core] |
| Signing keys | Up to 10 per account, made by admins. | Owner to decide | [hc/auth] |
| Help-centre sign-in reused | Inside the Zendesk help centre, the signed-in user is used automatically. | Owner to decide (Release 8) | [hc/install], [dev/web-auth]† |
| Animal names for unnamed users | Platform setting can name anonymous users after animals. | Release 6 (differs: "Visitor" + short number, C2b) | [api/sunco] |
| Several conversations per customer | Customers can hold several separate conversations; a list shows each with title, avatar, preview, time, unread badge and "Ended" label. | Owner to decide | [hc/multi-convo], [hc/widget-settings] |
| "New conversation" button | At the bottom of the list; can be removed. Turning multi-conversations on is irreversible at platform level. | Owner to decide | [hc/multi-convo], [api/sunco] |
| Launcher opens most recent | With active conversations the launcher opens the latest; with only ended ones, the list. | Owner to decide | [hc/multi-convo] |
| Customer ends the conversation | End-user "end conversation" option (header or overflow menu); confirmation message, optional CSAT, optional new-conversation button. | Owner to decide (C5a lists "ended by visitor" via the tab closing) | [hc/end-session], [api/widget-core] |
| Unread count | Widget exposes unread messages for a custom launcher. | Owner to decide | [hc/appearance], [api/sunco] |

### 2.5 Proactive messages

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Proactive messages | Widget opens a conversation with a visitor when conditions are met. | Owner to decide | [hc/proactive-create] |
| Conditions | Page URL, page title, new or returning visitor, device language, page-supplied metadata; AND/OR, nested. | Owner to decide | [hc/proactive-ref] |
| Events | On page load, or after a set time on the page. | Owner to decide | [hc/proactive-ref] |
| Timing | Any time, only in business hours, or only outside them. | Owner to decide | [hc/proactive-create] |
| Frequency | Once per customer, once per visit, or every time. | Owner to decide | [hc/proactive-create] |
| Response | Hand to an agent (with optional name/email ask) or to an AI agent. | Owner to decide | [hc/proactive-create] |
| Name placeholders | First or full name in the greeting when known. | Owner to decide | [hc/proactive-create] |
| Tags on resulting tickets | Optional tags. | Owner to decide | [hc/proactive-create] |
| Pause / resume, limit 140 | Live or paused; up to 140 per account; never sent during an active conversation. | Owner to decide | [hc/proactive-create]† |

### 2.6 Business hours, offline and waiting

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Business hours on the widget | A Support schedule decides in- and out-of-hours responses; controls whether tickets are created and what the "unavailable" message says. | Owner to decide (business hours Release 7, ADM-05) | [hc/responses], [hc/op-hours-migration] |
| No offline form in messaging | Messaging has no separate offline form; the conversation stays open and is answered later. Chat's pre-chat and offline forms migrate into the default response. | Release 6 (differs: offline form creates a ticket, channel `chat_offline`, email required, CHT-08) | [hc/widget-migration], [hc/op-hours-migration] |
| "We're offline" auto-message | Standard trigger (inactive by default) replies when all agents are offline. | Owner to decide | [hc/std-msg-triggers] |
| Ask for email when away | Standard trigger (inactive by default) asks for an email when the account is Away; a trigger action can request email. | Owner to decide | [hc/std-msg-triggers], [hc/msg-triggers] |
| Estimated wait banner | Customer sees an estimated wait after the ticket enters a group or queue; refreshed every minute. | Owner to decide | [hc/wait-time]†, [hc/widget-settings] |
| Queue position | Customer sees their place in the queue; can move back when higher-priority work arrives. | Owner to decide | [hc/wait-time]†, [hc/widget-settings] |
| Wait-time placeholders | Triggers can quote min/max wait for groups with recent routed tickets. | Owner to decide | [hc/msg-triggers] |
| Offline message sent by email reply | The ticket's replies reach the customer by email if their address is known. | Release 6 (offline form ticket is a normal ticket, CHT-08; email in Release 3) | [hc/composer] |

### 2.7 Language, privacy notice, cookies, accessibility, domains

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Widget languages | 44 main languages for the messaging widget and SDKs (fewer on Unity). | Owner to decide | [hc/languages] |
| Language detection | Browser language, only if enabled in the account; variants fall back to the main language. | Owner to decide | [hc/languages]† |
| Set locale from code | JS override of the detected language. | Owner to decide | [api/widget-core] |
| Platform text localised | Platform setting to translate system-authored messages. | Owner to decide | [api/sunco] |
| Live translation | Automatic translation of conversations (AI agent responses support it; default response doesn't). | Owner to decide (AI; Release 9 or later) | [hc/responses] |
| Privacy notice | A recording notice at the top of the widget, with an optional link to the business's own notice; position top or bottom by API. | Owner to decide | [hc/legal-notice], [hc/widget-settings], [api/widget-core] |
| Consent before transfer | Bot can ask for consent and not hand over if refused. | Not planned | [hc/legal-notice] |
| Cookie categories | Widget stores essential, functional and analytics cookies by default; JS can drop to functional-only or none (none hides the widget and clears storage). | Release 6 (differs: cookie-free widget, no banner needed, PRV-05) | [api/widget-core], [hc/cookie-policy]† |
| Hide widget until consent | Pages can keep the widget hidden until the visitor accepts a cookie banner. | Not planned (no cookies, PRV-05) | [hc/legal-notice] |
| Pages viewed analytics | Analytics cookies power "pages viewed" and proactive-message analytics. | Owner to decide | [api/widget-core] |
| Accessibility | Zendesk recommends the messaging widget for accessibility; conformance reports target WCAG 2.1/2.2 AA with some criteria partial. | Release 6 (WCAG 2.2 AA incl. widget; new messages announced politely, NFR A11Y) | [zd/a11y]†, [zd/a11y-eaa]† |
| Keyboard and focus fixes | Changelog lists launcher `aria-expanded`, focus in carousels, labelled header and input. | Release 6 (full keyboard, A11Y) | [dev/widget-changelog]† |
| Domain allowlist | Widget shows only on listed domains (wildcards for subdomains); doesn't stop copying the snippet. | Owner to decide | [hc/allowlist]†, [hc/widget-settings] |
| Origin allowlist (platform) | API-level list of origins allowed to start the web messenger. | Owner to decide | [api/sunco] |
| Classic: restrict by country | Legacy widget could be hidden by country or domain. | Not planned | [hc/chat-restrict]† |

### 2.8 Mobile SDKs (inventory only)

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| iOS SDK | Native messaging in iOS apps (push, files, carousels, forms, typing, receipts, JWT). | Not planned | [dev/capabilities] |
| Android SDK | Same for Android; postback buttons; 1 button on text messages. | Not planned | [dev/capabilities] |
| Unity SDK | Games; no files, receive-only typing and receipts. | Not planned | [dev/capabilities] |
| Push notifications | On iOS and Android SDKs. | Not planned | [dev/capabilities] |
| Proactive messages for SDKs | Same proactive messages for mobile channels. | Not planned | [hc/proactive-sdk]† |
| Widget on mobile browsers | The Web Widget itself on phones. | Release 6 (iOS Safari 16+, OPS-05) | [hc/appearance] |

### 2.9 Agent side: status, routing and capacity

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Unified agent status | One status menu for email, calls and messaging. | Release 6 (Online / Away / Offline, WS-05) | [hc/statuses] |
| Online | Receives email, calls and messaging. | Release 6 (C4, WS-05) | [hc/statuses] |
| Away | Receives email only, no messaging. | Release 6 (Away gets no chat offers, C4) | [hc/statuses], [hc/ocr] |
| Transfer only | Receives only work transferred to them. | Owner to decide | [hc/statuses] |
| Offline | Receives nothing. | Release 6 (WS-05) | [hc/statuses] |
| Custom statuses | Up to 5 (Professional) or 100 (Enterprise), each built on a standard one. | Not planned | [hc/statuses], [hc/ocr] |
| Hide Away / Transfer only | Admins can hide those two; Online and Offline always show. | Not planned | [hc/statuses]† |
| Idle timeout to Away/Offline | Optional rule moves idle agents to a chosen status. | Owner to decide | [hc/statuses] |
| Missed offers to Away/Offline | Optional rule after a number of consecutive missed messages or calls. | Owner to decide | [hc/statuses] |
| Disconnection sets Offline | Closing the workspace or losing the network sets the disconnection status. | Owner to decide (reconnect grace 2 min for agents, CHT-10) | [hc/statuses] |
| Omnichannel routing | Pushes messaging conversations to an eligible agent: right group, Online, spare capacity, skills. | Release 6 (automatic routing for chat only, §1e) | [hc/ocr] |
| Highest spare capacity | Pick the agent with most spare capacity (number or percentage). | Release 6 ("least busy", C4) | [hc/ocr] |
| Tie-break: longest without work | Ties go to the agent longest without a ticket from that channel. | Release 6 ("then longest idle", C4) | [hc/ocr] |
| Round robin | Alternative method: longest without work, still needing capacity. | Owner to decide | [hc/ocr] |
| Queue order | Oldest first (Team); SLA-based (Growth+); priority then age (Professional+). | Owner to decide | [hc/ocr] |
| Offer and Accept | Agent sees an Accept button; messaging offers repeat until someone accepts. | Release 6 (30 s offers, C4) | [hc/ocr], [hc/aw-messaging] |
| Reassign after 30 s | Not accepted within the threshold (default 30 s, configurable on Enterprise) goes to another agent. | Release 6 (30 s, C4) | [hc/ocr] |
| Auto-accept | Admin setting: conversations open straight in a tab, no Accept button. | Owner to decide | [hc/auto-accept] |
| Hybrid accept | Accept button returns once an agent is over their limit. | Not planned | [hc/auto-accept] |
| Capacity rules | Maximum concurrent work per channel, per agent or rule. | Release 6 (1 to 10 per agent, default 3, CHT-04) | [hc/ocr] |
| Inactive conversations and capacity | Choose whether inactive messaging tickets count toward capacity. | Owner to decide | [hc/ocr], [hc/capacity-release] |
| Assign self above capacity | Agents can take more than their limit by assigning themselves. | Owner to decide | [hc/ocr] |
| Groups for routing | Conversations route within groups (Chat departments became groups). | Owner to decide (groups arrive Release 4, ADM-01) | [hc/migration-impact], [hc/ocr] |
| Custom queues | Queues with conditions, primary and fallback groups (Professional+). | Not planned | [hc/ocr] |
| Skills-based routing | Agents need all of a ticket's skills; overflow after a timeout (Professional+). | Not planned | [hc/ocr] |
| Reopened ticket reassignment | Reopened work goes to another agent if the assignee is away (Professional+). | Not planned (chat; tickets aren't routed, §1e) | [hc/ocr] |
| Volume guideline | Up to 4,000 concurrent and 200,000 daily conversations, 6,000 concurrent visitors, about 1,300 online agents per account. | Not planned (far above our scale) | [hc/aw-limits] |

### 2.10 Agent side: working a conversation

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Conversation is a ticket | A messaging conversation that reaches an agent is a ticket "via messaging", with the conversation as its comments. | Release 6 (differs: a conversation is a separate object; agents make tickets by hand, C1a, CHT-11) | [hc/aw-messaging], [dev/switchboard] |
| See bot conversation before handoff | Agent sees what the bot and customer said before escalation. | Owner to decide (AI, see q on bots) | [hc/aw-messaging], [dev/switchboard] |
| Ticket tabs | Active conversations open as tabs alongside tickets. | Release 6 (ticket tabs, §1e; tab placement at 1,280 px open, §8 q7) | [hc/aw-messaging], [hc/auto-accept] |
| Notifications list | List of active conversations needing attention. | Owner to decide | [hc/aw-messaging], [hc/notifications]† |
| One list with tickets | Views show messaging tickets with all others. | Release 6 (one inbox, filter All / Chats / Tickets, WS-09, C3a) | [hc/oversee] |
| Composer channel switch | Reply on messaging, switch to email (if known), internal note, or call; can't switch to a social channel mid-thread. | Owner to decide (email follow-up) | [hc/composer] |
| Internal notes in a conversation | Private note on the ticket during the chat. | Release 6 (public reply vs internal note, WS-03; notes never in transcripts, CHT-13) | [hc/composer] |
| Agent attachments | Paperclip or drag and drop, 50 MB per file; private attachments not available in messaging. | Owner to decide | [hc/aw-messaging] |
| Macros in messaging | Macros insert replies and set fields. | Release 6 (insert only public text, CHT-09; macros Release 5) | [hc/aw-messaging], [hc/composer] |
| Chat shortcuts carried over | Shortcuts work in messaging but not those with options or dynamic content; Zendesk says shortcuts should become macros. | Not planned (macros cover it, CHT-09) | [hc/aw-messaging], [hc/migration-impact] |
| Typing and delivery states | Agent sees customer typing, and Sent / Read / Not delivered. | Owner to decide | [hc/aw-messaging], [hc/composer] |
| Transfer to agent | Change the assignee; the new agent is notified. | Owner to decide | [hc/transfers]† |
| Transfer to group | Change the group; the group is not notified but the ticket shows in Unassigned. | Owner to decide (groups Release 4) | [hc/transfers]† |
| Bulk transfer | Not advised: chats stay in the old queue. | Not planned | [hc/aw-limits] |
| Several agents in one chat | Multi-user chat listed as supported in messaging; inviting agents into a live chat isn't in the workspace. | Owner to decide | [hc/why-migrate], [hc/aw-limits] |
| Agent starts a chat with a visitor | Not supported in the workspace for live chat. | Not planned | [hc/aw-limits] |
| Status at any time | Agent sets the ticket status from the status menu. | Owner to decide (conversation statuses open, §8 q5) | [hc/composer] |
| Collision detection | Agents see who else is viewing or replying. | Release 4 (WS-04, moved from chat, §1e) | (baseline) |
| WhatsApp 24-hour window | Social channels block replies after 24 or 48 h without a customer message; web messaging has no timeout. | Not planned (no social channels yet) | [hc/composer] |

### 2.11 Ending conversations, inactivity and follow-up

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Agent ends the session | From the composer; customer can't reply in that thread and their next message starts a new conversation and ticket. | Release 6 (end by agent; ended-by-agent chats don't resume, CHT-03, C5a) | [hc/end-session] |
| Ending doesn't change the ticket | Ticket status is not changed; a trigger on "session ended reason" can. | Release 6 (differs: conversation and ticket are separate, C1a) | [hc/end-session] |
| Customer not told when agent ends | No automatic notice; Zendesk suggests a macro. | Owner to decide | [hc/end-session] |
| Session-ended reason | Trigger condition and report attribute recording why a session ended. | Owner to decide | [hc/end-session], [hc/msg-metrics] |
| End by trigger | Ticket triggers can end the session or move routing to email. | Not planned (no conversation triggers, C6b) | [hc/end-session] |
| Agents can be stopped from ending | Admin setting under Advanced > Ending sessions. | Owner to decide | [hc/end-session-allow]† |
| Inactivity period | After 3 to 15 min (default 10) without a customer reply, the conversation is inactive and leaves the agent's capacity. | Release 6 (differs: auto-end after visitor silence, default 5 min, admin-configurable, C5a) | [hc/capacity-release] |
| Status on inactivity | Set Pending, On-hold, Solved or a custom status. | Not planned (conversations separate from tickets, C1a) | [hc/capacity-release] |
| Inactivity reminders | Up to 3 reminders (defaults 5 min, then 5 min, then 1 min), then optionally end the session. | Owner to decide | [hc/capacity-release], [hc/reminders]† |
| Pause reminders field | Agents tick a ticket field to stop reminders on one ticket. | Owner to decide | [hc/capacity-release] |
| Agent alert for waiting visitor | (Zendesk has no agent-side equivalent; the wait banner is customer-side.) | Release 6 (alert after 2 minutes waiting, C5a, CHT-07) | (baseline) |
| Visitor leaves the page | Messaging keeps "user presence": agents see if the customer is still on the site. | Release 6 ("visitor left" when the tab closes, C5a) | [hc/oversee] |
| Closing the ticket returns control to the bot | Next customer message is greeted again by the bot or default response. | Not planned (C1a) | [hc/aw-messaging], [dev/switchboard] |
| Transfer to email | System activity "ticket:transfer:email" marks a move to email; ended sessions can route as email tickets. | Owner to decide | [api/sunco], [hc/end-session] |
| Legacy: chat timeouts | Visitor idle (no input 10 min) ends after 20 min; agent-ended chats disconnect after 5 min; mobile SDK chats end after 1 hour idle; not configurable. | Not planned (legacy) | [hc/chat-timeouts]† |

### 2.12 Customer context (visitor information)

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Device information | Device type and model, OS and version, browser and version on chat and messaging tickets; read-only, refreshable. | Owner to decide | [hc/device-info] |
| Location and IP | City/country and IP; both hidden by default, admin can show them. | Owner to decide (IP hashed outside security logs, PRIV-01) | [hc/device-info] |
| Pages viewed | Last 20 pages or articles the customer viewed; in messaging the path persists across sessions. | Owner to decide | [hc/context]† |
| Bot-collected details | Answers a bot collected show in customer context and ticket fields. | Owner to decide | [hc/aw-messaging] |
| Customer's past conversations | History in customer context and the customer's profile. | Release 6 (customer page lists tickets and chats, WS-08) | [hc/migration-impact] |
| Hide device section | Admin can hide the whole device section. | Owner to decide | [hc/device-info] |
| Conversion goals | Messaging goals track whether a customer reaches a page; Chat had conversion attribution. | Not planned | [hc/oversee], [api/chats] |

### 2.13 Notifications and supervision

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Sound on new conversation | Sound when a conversation is assigned or offered; agent can change the sound. | Owner to decide (§8 q7: sound twice at 0 and 15 s?) | [hc/notifications]†, [hc/auto-accept] |
| Browser notifications | Desktop alerts when the conversation isn't in view. | Release 6 (notifications for assignment, mentions, new chats within 2 s, WS-06) | [hc/notifications]† |
| Mute notifications | Alerts still go to the list, without sound or pop-up. | Owner to decide | [hc/notifications]† |
| Supervisor view of live conversations | No built-in view in messaging; admins build a view (channel messaging, not solved). | Owner to decide | [hc/oversee] |
| Live dashboard | Real-time metrics (active, in queue) in Explore (Enterprise). | Owner to decide (reports Release 11) | [hc/oversee], [hc/why-migrate] |
| Whisper / join / take over | Not documented for messaging. | Not planned | [hc/oversee] |

### 2.14 Messaging triggers (rules on conversations)

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Messaging triggers | Rules that fire on conversation events: requested, message sent, queued, assigned, became inactive. | Not planned (triggers apply to tickets only, C6b) | [hc/msg-triggers] |
| Conditions | Hour, day, previous conversations, name, email, page URL, country, IP, browser, OS, account/group status, sender, message text, tags, queue size. | Not planned (C6b) | [hc/msg-triggers] |
| Actions | Send message, wait, request email, set triggered, add/remove tags, suspend user. | Not planned (C6b) | [hc/msg-triggers] |
| Standard triggers | First reply, request contact details, all agents offline (all inactive by default). | Owner to decide (as fixed settings rather than rules?) | [hc/std-msg-triggers] |
| SLAs on messaging tickets | Messaging tickets can have SLA targets. | Not planned (SLAs on tickets only, C6a) | [hc/migration-impact] |

### 2.15 Legacy Zendesk Chat features (does Messaging replace them?)

| Feature | What it does | Messaging replacement | ChatNow | Source |
| --- | --- | --- | --- | --- |
| Visitor list | Live list of site visitors: incoming, served, idle; grouped by page, agent, department, browser. | None; deactivated once messaging is on. | Not planned (tracks visitors who never chatted; conflicts with no-tracker rule, PRIV-01) | [hc/visitor-list]†, [hc/oversee] |
| Real-time monitor | Queue size, wait times, chats served, satisfaction on one screen. | Explore live dashboards. | Owner to decide | [hc/chat-monitor]†, [hc/migration-impact] |
| Chat triggers | Rules on widget load, chat request, message sent; conditions on visit, page, location, status; actions message, tag, department, note, ban. | Messaging triggers, ticket triggers or proactive messages. | Not planned (C6b) | [hc/chat-triggers], [hc/migration-impact] |
| Banned visitors | Ban a visitor and optionally their IP; up to 5,000 IPs (oldest drops off). | Suspended users; banned IP list for messaging. | Owner to decide | [hc/chat-ban]†, [hc/migration-impact] |
| Chat rating | Thumbs up/down at any time plus comment; prompted when the chat ends; last rating counts. | CSAT survey after Solved. | Release 6 (differs: three faces, comment up to 500, CHT-12) | [hc/chat-rating]† |
| Transcript by email | Visitor asks for a transcript in the widget; agent can export one; sent at chat end. | Transcript download in the widget; public transcript on the ticket. | Release 6 (opt-in emailed copy, off by default, CHT-13) | [hc/chat-transcripts] |
| Email piping | Every transcript sent to a fixed address. | Messaging transcripts setting. | Not planned | [hc/chat-transcripts], [hc/migration-impact] |
| Departments | Groups of chat agents; visitor picks one in the pre-chat form. | Groups. | Owner to decide (groups Release 4) | [hc/departments]†, [hc/migration-impact] |
| Chat tags | Tags on chats (by trigger or agent). | Automatic ticket tagging. | Owner to decide (tags carry over to tickets, C1b; tags Release 5) | [api/chats], [hc/migration-impact] |
| Shortcuts | Up to 15,000; personal, global, department; "/" shows up to 10 matches; placeholders; answer options. | Macros. | Not planned (macros, CHT-09) | [hc/shortcuts]†, [hc/migration-impact] |
| Pre-chat form | Greeting, name/email, phone, department, message; each can be required; no custom fields. | Default messaging response. | Release 6 (name/email only, CHT-02) | [hc/prechat-classic]† |
| Offline form | Visitor leaves a message when nobody is online; doesn't create a ticket by itself. | Default response and triggers. | Release 6 (differs: creates a ticket, CHT-08) | [hc/prechat-classic]†, [api/chats] |
| Operating hours | Hours when chat shows online. | Business hours schedules. | Owner to decide (Release 7 business hours) | [hc/op-hours-migration] |
| Chat limits | Account-wide or per-agent cap on assigned or broadcast chats. | Capacity rules. | Release 6 (CHT-04) | [hc/chat-routing]† |
| Broadcast vs assigned routing | Chat notified many agents at once or assigned one. | Omnichannel routing. | Release 6 (offers to one agent, C4) | [hc/chat-routing]†, [hc/migration-impact] |
| Chat analytics | Volumes, satisfaction, timings, acceptance, sign-in times, conversions. | Explore Messaging dashboard. | Release 11 (RPT-01) | [hc/oversee] |
| Goals / conversions | Goal URLs credited to the chatting agent. | Messaging goals (not migrated as "Goals"). | Not planned | [hc/migration-impact], [api/chats] |
| Widget security | Domain and country restrictions on the chat widget. | Domain allowlist. | Owner to decide | [hc/chat-restrict]†, [hc/migration-impact] |
| Visitor authentication | JWT sign-in for chat visitors. | End-user authentication for messaging. | Release 6 (IAM-08) | [hc/migration-impact] |
| Chat API and Conversations API | REST for chats, bans, departments; real-time API. | Chat API in maintenance mode; Sunshine Conversations API. | Owner to decide (public API keys are on the V1 list, §1) | [hc/why-migrate], [api/chats] |
| Agent-ended chat | Agents couldn't end a session in Chat. | Agents can end sessions. | Release 6 (C5a) | [hc/why-migrate] |
| Chat removal | Chat is removed on 31 January 2028 for accounts able to migrate. | Messaging. | Not planned | [hc/chat-removal]† |

### 2.16 Conversation data, transcripts, retention, deletion

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Conversation object | Platform record holding participants, metadata, switchboard state and messages. | Release 6 (conversation separate from ticket, C1a) | [api/sunco] |
| Message history injected into ticket | Recent history is copied into the ticket on escalation; `first_message_id` sets the start. | Release 6 (differs: transcript copied as one read-only internal note when an agent makes a ticket, C1b) | [dev/switchboard] |
| Bot-collected values set ticket fields | Escalation metadata (`dataCapture.ticketField.*`, `dataCapture.systemField.*`) fills fields, tags, group, requester. | Not planned (no bots) | [dev/switchboard] |
| One conversation, several tickets | After a ticket closes, the next escalation creates a new ticket in the same conversation thread. | Release 6 (agent can make several tickets from one conversation, C1b; whole transcript or part open, §8 q6) | [dev/switchboard], [hc/end-session] |
| Transcript on the ticket | Agents add the transcript as a public reply (emailed to requester and CCs) or internal note. | Release 6 (internal note, C1b) | [hc/transcripts] |
| Customer downloads transcript | Download from the widget (and Android); excludes email replies, ticket comments and internal notes. | Owner to decide | [hc/transcripts], [hc/transcript-download]† |
| Message size limits | 30,000 messages per conversation (423 Locked beyond); JSON body 100 KB; uploads 50 MB. | Owner to decide | [api/sunco] |
| Deleted message placeholder | A message can be flagged as a placeholder for a deleted one. | Owner to decide (ticket messages can't be deleted, §1d) | [api/sunco] |
| Conversation retention (platform) | Seconds of inactivity after which messages are deleted. | Release 10 (1 to 120 months, default 12, can't be off, PRV-06) | [api/sunco] |
| Bot-only deletion schedules | Delete never-escalated bot conversations after "last active" N days; up to 10 schedules, one active, can't be undone. | Release 10 (differs: never-linked anonymous conversations deleted after 90 days, fixed, C8c) | [hc/deletion-bot] |
| Delete one conversation | Admin deletes a messaging session ("Delete session"); Chat soft-deletes then permanently deletes from History. | Owner to decide | [hc/chat-privacy] |
| Delete a person | End-user deletion is a soft delete, permanent after 30 days; names in transcripts are not scrubbed. | Release 10 (erasure redacts everywhere, PRV-02) | [hc/delete-users]†, [hc/chat-privacy] |
| Export a person's data | Export from Chat and Support separately. | Release 10 (one JSON export, PRV-01) | [hc/chat-privacy] |
| Data after cancellation | Messaging conversations deleted 120 days after cancellation. | Owner to decide | [hc/deletion-policy]† |

### 2.17 Channels connected through messaging (inventory only)

| Channel | Notes | ChatNow | Source |
| --- | --- | --- | --- |
| WhatsApp | Suite only; 24-hour reply window; templates outside it. | Owner to decide (V1 list in §1 mentions WhatsApp) | [hc/social], [hc/composer], [api/sunco] |
| Facebook Messenger | Suite only. | Owner to decide | [hc/social] |
| Instagram Direct | Suite only. | Owner to decide | [hc/social] |
| X (Twitter) DM | Suite only. | Not planned | [hc/social] |
| LINE | Suite only. | Not planned | [hc/social] |
| WeChat | Suite only. | Not planned | [hc/social] |
| Apple Messages for Business | Suite only. | Not planned | [hc/social] |
| SMS (Twilio, MessageBird) | Platform integrations. | Owner to decide | [api/sunco] |
| Telegram, Viber, KakaoTalk, Google RCS, Slack Connect, Microsoft Teams | Platform client types. | Not planned | [api/sunco] |
| Email (Mailgun) channel | Platform email channel. | Not planned (own email, Release 3) | [api/sunco] |
| Public Facebook and X posts | Public social channels (Support and Suite). | Not planned | [hc/social] |
| Channel switching from the widget | Customer can continue a web conversation on WhatsApp, Messenger or Instagram. | Not planned | [hc/widget-settings] |
| TikTok and others | No built-in integration; marketplace apps. | Not planned | [hc/social] |

### 2.18 Bots and AI agents (inventory only)

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| AI agents | Generative AI answers customers in messaging and email; billed per automated resolution. | Owner to decide (§1: AI never answers customers; §1 V1 list: customer-facing AI agent) | [hc/ai-agents]† |
| AI agents Essential / Advanced | Advanced features now in all plans; Essential support ends 31 August 2026. | Not planned | [hc/ai-access]† |
| Bot builder / Flow Builder (legacy) | Scripted answers with steps (buttons, carousels, ask for details, transfer). | Owner to decide | [hc/bot-builder]† |
| Dialogue builder | Branching scripted flows for AI agents. | Owner to decide | [hc/dialogue-builder]† |
| Switchboard | Hands control between bot and Agent Workspace (pass, offer, release). | Not planned | [dev/switchboard] |
| AI agent tickets | Tickets for AI-only conversations, solved when the bot releases control. | Not planned | [dev/switchboard], [hc/deletion-bot] |
| Citations on bot answers | References (up to 20) to source articles under a bot message. | Not planned | [api/sunco], [api/widget-core] |
| Agent-side AI (drafts, summaries) | (Not in scope here.) | Release 9 (AI-02, AI-03) | (baseline) |

### 2.19 Security, spam and privacy

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Suspend a messaging user | Admins (or permitted agents) suspend from the messaging channel only or from all; session ends, no new conversations, customer not told; new requests go to suspended tickets. | Owner to decide (suspension arrives Release 3, §1e) | [hc/suspend] |
| Ban IP addresses | Banned IPs can't converse on web and mobile messaging; up to 5,000; admins and billing admins. | Owner to decide | [hc/ip-ban]† |
| Ban from the device panel | "Ban IP" button needs IP shown in the context panel. | Owner to decide | [hc/device-info] |
| Suspend by trigger | Trigger action "suspend user". | Not planned (C6b) | [hc/msg-triggers] |
| Rate limits | API answers 429 above undisclosed limits. | Release 6 (5 new chats or offline messages per IP per minute, CHT-08; widget limits per IP, user and workspace, SEC) | [api/sunco] |
| Credit card masking | Platform and account setting masks card numbers in messages. | Owner to decide | [api/sunco], [hc/migration-impact] |
| End-user authentication | JWT with external ID; 100 active tickets max per authenticated user. | Release 6 (IAM-08) | [hc/auth] |
| Webhook signing | Each Sunshine webhook has a shared secret. | Release 11 (Standard Webhooks, INT-01) | [api/sunco] |
| Private attachments | Not available in messaging (media URLs public unless private attachments enabled at platform). | Owner to decide (tickets: signed links valid 5 min, TKT-04) | [hc/aw-messaging], [api/sunco] |
| Recording notice | See 2.7 privacy notice. | Owner to decide | [hc/legal-notice] |
| Widget before verification | (Zendesk has no equivalent.) | Release 6 (an unverified workspace's widget answers "not found", D16) | (baseline) |

### 2.20 Reporting on messaging

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Messaging dashboard | Overview, efficiency, assignee activity, unsolved, first reply tabs; data since 20 Sep 2022. | Release 11 (chat figures, never summed with tickets, RPT-01, C7a, C7b) | [hc/msg-dashboard] |
| First reply time | Creation to first agent reply (calendar and business hours). | Owner to decide (RPT-01 names first reply but not which chat figures, §8 q14) | [hc/msg-metrics] |
| Requester wait time | Customer message to agent response (median and average). | Owner to decide (which chat metrics, §8 q14) | [hc/msg-metrics] |
| Agent wait time | Agent message to customer response. | Owner to decide | [hc/msg-metrics] |
| Assignment to first reply / first assignment / first offer | Time from creation or assignment to offer, assignment and reply. | Owner to decide | [hc/msg-metrics] |
| Offers and acceptances | Count of offers, offers before first acceptance, acceptances, queue entries. | Owner to decide | [hc/msg-metrics] |
| Handle time | Agent time spent interacting. | Owner to decide | [hc/msg-metrics] |
| Resolution times | First and full resolution. | Owner to decide | [hc/msg-metrics] |
| Session ended counts and reasons | Tickets whose session ended, and why. | Owner to decide | [hc/msg-metrics] |
| Created outside business hours | Attribute for out-of-hours conversations. | Owner to decide | [hc/msg-metrics] |
| CSAT on messaging | Good / bad counts and % satisfaction. | Release 11 (score = % Great minus % Not good, CHT-12) | [hc/msg-metrics] |
| Missed chats | No "missed" metric in messaging; Chat API flagged `missed` on chats. | Owner to decide | [hc/msg-metrics], [api/chats] |
| Real-time reporting | Live dashboards for messaging (not in legacy Chat). | Owner to decide | [hc/why-migrate], [hc/oversee] |

### 2.21 CSAT for messaging

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Survey in the conversation | Shown in the widget right after the ticket is Solved (email surveys wait a day). | Release 6 (differs: rating when the chat ends, on by default, CHT-12) | [hc/csat], [hc/csat-legacy]† |
| Legacy scale | Good / Bad, comment after choosing; reason drop-down on Bad. | Release 6 (differs: three faces Great / Okay / Not good, C10b) | [hc/csat-legacy]† |
| Custom scales | 1-2, 1-3 or 1-5; numeric, emoji or custom text; editable headline (Growth+). | Release 6 (three faces fixed, C10b) | [hc/csat] |
| Follow-up on negative rating | Open question and reasons drop-down only after a bad rating. | Owner to decide | [hc/csat] |
| Survey after customer ends | Optional survey when the customer ends the session; agent-ended needs a trigger (Growth+). | Owner to decide | [hc/end-session] |
| Moves to email | If the conversation moved to email, the survey goes by email. | Owner to decide | [hc/csat-legacy]† |

### 2.22 Developer platform (inventory only)

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Conversations REST API | Users, conversations, participants, messages, attachments, webhooks, switchboards, integrations. | Owner to decide (public API keys are on the V1 list, §1) | [api/sunco] |
| Webhook events | conversation create/message/read/typing/postback/remove, delivery events, switchboard events, user merge/update/remove, client events. | Release 11 (differs: events started/ended/turned into ticket/rated, no message text, INT-01, C11) | [api/sunco] |
| Widget events API | Events like sources opened/closed and unread messages for the page. | Owner to decide | [api/widget-core] |
| Fetch conversations from page | Page script lists up to 10 conversations per page. | Not planned | [api/widget-core] |
| Group conversations (sdkGroup) | Several end users in one conversation. | Not planned | [api/sunco] |

---

## 3. Objects and fields

### 3.1 Web Widget channel settings (Admin Center > Channels > Messaging and social > Messaging > widget)

| Field | Type | Values / limits | Notes (screen) | Source |
| --- | --- | --- | --- | --- |
| Channel name | text | pre-filled from brand | Basics tab | [hc/widget-settings] |
| Allow customers to switch channels | on/off | WhatsApp, Messenger, Instagram | Basics | [hc/widget-settings] |
| Allow customers to call | on/off | | Basics | [hc/widget-settings] |
| Allow multi-conversations | on/off | | Basics | [hc/widget-settings] |
| Privacy notice | on/off + optional URL | base text fixed by Zendesk | Basics; top of widget | [hc/legal-notice] |
| Frame position | choice | bottom left / bottom right | Style > Frame | [hc/appearance] |
| Frame offset | px | default 16 | Style > Frame | [hc/appearance] |
| Border radius | slider | 0 to 20 px | Style > Frame | [hc/appearance] |
| Primary colour | hex | | launcher, header | [hc/appearance] |
| Message colour | hex | | customer bubbles | [hc/appearance] |
| Action colour | hex | | buttons, actions | [hc/appearance] |
| Logo | image | JPG or PNG; no size stated | top of frame | [hc/appearance] |
| Title | text | no limit stated | top of frame | [hc/appearance] |
| Description | text | optional | under title | [hc/appearance] |
| Allow customers to upload attachments | on/off | default on | Style > Frame | [hc/appearance] |
| Show Zendesk logo | on/off | Enterprise only | Style > Frame | [hc/appearance] |
| Sound notifications | on/off | web only; customer can mute | Style > Frame | [hc/appearance] |
| Launcher position | choice | bottom right / bottom left | Style > Launcher | [hc/appearance] |
| Launcher shape | choice | square (corner slider), circle, custom | Style > Launcher | [hc/appearance] |
| Launcher text | text | optional; "show on mobile" tick | Style > Launcher | [hc/appearance] |
| Business hours | schedule | none = same response always; not on Team | Responses | [hc/responses] |
| First message / Customer details / Follow-up message | per set | during hours (always), outside hours (with schedule) | Responses; see 3.15 | [hc/responses] |
| AI agent | link | replaces default responses | Responses | [hc/widget-settings] |
| Show estimated wait | on/off | | Wait time | [hc/widget-settings], [hc/wait-time]† |
| Show queue position | on/off | | Wait time | [hc/widget-settings], [hc/wait-time]† |
| History for unauthenticated users | choice | Remember history / Forget history | Authentication | [hc/widget-settings] |
| Code snippet | read-only | paste before `</body>` | Installation | [hc/install] |
| Embed in help centre | on/off | only once help centre is live | Installation | [hc/install] |
| Help centre authentication | on/off | | Installation | [hc/widget-settings] |
| Domain allowlist | list + on/off | wildcard `*.example.com` | Installation | [hc/allowlist]† |
| Revert to classic | action | | Installation | [hc/widget-settings] |

Account-wide messaging settings (Manage settings > Advanced) hold capacity release (3.18), ending sessions, transcript
downloads and conversation control [hc/capacity-release], [hc/end-session], [hc/transcripts], [hc/proactive-create].

### 3.2 Web Widget JavaScript API (set by the business's page)

| Command | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `messenger` show / hide / open / close | command | | hide works before load | [api/widget-core] |
| `locale` | string | supported locale code | overrides browser language | [api/widget-core] |
| `zIndex` | number | default 999999 | all widget iframes | [api/widget-core] |
| `cookies` | enum | `all` (default), `functional`, `none` | `none` hides widget, clears storage | [api/widget-core] |
| `conversationFields` | array of {id, value} | string, number or boolean; end-user-editable custom fields only | applied at start or next message; cleared on reset | [api/widget-core] |
| `conversationTags` | string array | | added at ticket creation | [api/widget-core] |
| `conversationMetadata` | key/value | string, number, boolean | next conversation or message | [api/widget-core] |
| `userMetadata` / `updateUser` | key/value | update debounced 500 ms | first creation / partial update | [api/widget-core] |
| `behavior` | object | suppress autofocus; logo alt text; pre-conversation page (title, subtitle, icon, prompts, hide composer) | | [api/widget-core] |
| `customization.theme` | CSS colours | any subset | | [api/widget-core] |
| `customization.common` | object | hideHeader; contentScale 50 to 200 (100); stylingPreset default/minimalistic | | [api/widget-core] |
| `customization.conversationList` | object | hide new-conversation button, header, timestamps, preview; avatar size 16 to 64 (32), square/circle | | [api/widget-core] |
| `customization.messageLog` | object | avatar position side/top/top-side; bubble max width 10 to 100%; citation style; end-conversation option position auto/headerRight/overflowMenu; privacy notice top/bottom; AI disclaimer author/footer | | [api/widget-core] |
| `customization.position` | object | side left/right (right); horizontal and vertical offset web/mobile (16 px) | floating mode only | [api/widget-core] |
| `beforeMessageSent` / `beforeMessageDisplay` | callback | change metadata / author display name, or hide | | [api/widget-core] |
| `resetWidget` | command | clears user, conversations, tags, fields | | [api/widget-core] |
| `newConversation` (ui or programmatic) | command | displayName, iconUrl, metadata, first text message, 1 attachment up to 50 MB | | [api/widget-core] |
| `sendMessage` | command | text, metadata, one file, conversationId | errors: invalid message, not found, send failed | [api/widget-core] |
| `fetchConversations` | command | 10 per page, `hasMore` | | [api/widget-core] |
| `config` | read | canUserCreateMoreConversations, multiConvoEnabled, launcherShape square/circle/none | | [api/widget-core] |
| `navigation` | command | ConversationList, MostRecentActiveConversation, Conversation | multi-conversation only | [api/widget-core] |
| `render` | command | mode floating/embedded; target elements | `autorender: false` first | [api/widget-core] |
| loginUser / logoutUser | command | JWT via callback | separate authentication API | [dev/web-auth]† |

### 3.3 Web messenger integration (platform level)

These are the Sunshine Conversations `web` integration fields; Admin Center exposes only some of them.

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `brandColor` | hex | 3 or 6 chars; default `65758e` | header, launcher | [api/sunco] |
| `conversationColor` | hex | default `0099ff` | customer messages, quick replies | [api/sunco] |
| `actionColor` | hex | default `0099ff` | buttons in messages | [api/sunco] |
| `displayStyle` | enum | `button` (default), `tab` | | [api/sunco] |
| `buttonIconUrl` | URL | at least 200 x 200 px; JPG/PNG/GIF | | [api/sunco] |
| `buttonWidth` / `buttonHeight` | string | default `58` | | [api/sunco] |
| `fixedIntroPane` | boolean | default false | pin intro at top | [api/sunco] |
| `businessName` / `businessIconUrl` | string / URL | icon at least 200 x 200 | | [api/sunco] |
| `backgroundImageUrl` | URL | tiled | | [api/sunco] |
| `integrationOrder` | array | integration IDs | channels offered | [api/sunco] |
| `originWhitelist` | array | RFC 6454 origins; unset = all | | [api/sunco] |
| `prechatCapture` | object | enabled (false), avatarUrl, enableEmailLinking, fields | custom form fields as in 3.7 | [api/sunco] |
| `canUserSeeConversationList` | boolean | multi-conversation apps | | [api/sunco] |
| `canUserCreateMoreConversations` | boolean | | | [api/sunco] |
| `attachmentsEnabled` | boolean | read-only; default true; set in Admin Center | | [api/sunco] |

### 3.4 App settings (account-wide messaging platform)

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `conversationRetentionSeconds` | integer | 0 or more | messages deleted after this much inactivity | [api/sunco] |
| `maskCreditCardNumbers` | boolean | | | [api/sunco] |
| `useAnimalNames` | boolean | | names unnamed users | [api/sunco] |
| `echoPostback` | boolean | | adds a message on postback | [api/sunco] |
| `ignoreAutoConversationStart` | boolean | | non-message events don't start a conversation | [api/sunco] |
| `multiConvoEnabled` | boolean | irreversible | | [api/sunco] |
| `appLocalizationEnabled` | boolean | | translates platform messages | [api/sunco] |
| `endSessionEnabled` | boolean | needs multi-conversations | customer "end session" button | [api/sunco] |
| `disableConversationReopen` | boolean | needs multi-conversations | | [api/sunco] |
| app `displayName` | string | 1 to 100 | | [api/sunco] |
| `metadata` (everywhere) | flat object | strings, numbers, booleans; 4 KB | | [api/sunco] |

### 3.5 Conversation

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `id` | string | | | [api/sunco] |
| `type` | enum | `personal`, `sdkGroup` | | [api/sunco] |
| `brandId` | string | omitted if none | | [api/sunco] |
| `isDefault` | boolean | true for the user's first personal conversation | | [api/sunco] |
| `displayName` | string | 1 to 100 | title in the conversation list | [api/sunco], [hc/multi-convo] |
| `description` | string | 1 to 100 | | [api/sunco] |
| `iconUrl` | URL | up to 2,048; JPG/PNG/GIF | | [api/sunco] |
| `metadata` | object | 4 KB | | [api/sunco] |
| `subroutine` | object | type (e.g. `verifyEmail`), status active | read-only | [api/sunco] |
| `activeSwitchboardIntegration` | object | id, name (128, alphanumeric `-` `_`), integrationId, integrationType | who is in control (bot or Agent Workspace) | [api/sunco], [dev/switchboard] |
| `pendingSwitchboardIntegration` | object | same | | [api/sunco] |
| `businessLastRead` | datetime | | read marker for the business | [api/sunco] |
| `lastUpdatedAt` / `createdAt` | datetime | | | [api/sunco] |
| (limit) | | 30,000 messages; then 423 Locked | | [api/sunco] |

No status field: in Zendesk the state (waiting, assigned, ended) lives on the linked ticket and the messaging
session [hc/oversee], [hc/end-session].

### 3.6 Message

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `id` | string | | | [api/sunco] |
| `received` | datetime | | when the platform got it | [api/sunco] |
| `author.type` | enum | `user` (end user), `business` | required | [api/sunco] |
| `author.subtypes` | array | exactly one of `AI`, `activity`, `agent`, `bot` | AI adds a disclaimer | [api/sunco] |
| `author.userId` / `userExternalId` | string | user authors only | | [api/sunco] |
| `author.displayName` / `avatarUrl` | string / URL | JPG/PNG/GIF | shown in widget | [api/sunco] |
| `content` | object | see 3.7 | required | [api/sunco] |
| `activity` | object | `ticket:closed`, `ticket:transfer:email`, `conversation:endedByUser` | system activity rendered in the thread | [api/sunco] |
| `source.type` | string | `api`, `sdk`, `messenger`, … | channel it came from | [api/sunco] |
| `source.integrationId`, `originalMessageId`, `originalMessageTimestamp` | string | | | [api/sunco] |
| `source.client` / `source.device` | object | webhooks only | | [api/sunco] |
| `quotedMessage` | object | `message` or `externalMessageId` | WhatsApp and web form responses | [api/sunco] |
| `metadata` | object | 4 KB | | [api/sunco] |
| `deleted` | boolean | | placeholder for a deleted message | [api/sunco] |
| `references` | array | 1 to 20; uri up to 2,048, title 128, description 256 | citations under bot answers | [api/sunco] |

### 3.7 Message content types

| Type | Fields | Limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `text` | `text`, `htmlText`, `markdownText`, `actions`, `payload`, `blockChatInput` | text and html up to 4,096 | one of html or markdown | [api/sunco], [dev/structured] |
| `image` | `mediaUrl` (req), `mediaType` (128), `mediaSize`, `altText` (128), `text`, `actions` | | | [api/sunco] |
| `file` | `mediaUrl` (req), `mediaSize`, `mediaType`, `altText` (128), `text` | 50 MB upload | | [api/sunco], [hc/aw-messaging] |
| `carousel` | `items` (1 to 10), `displaySettings.imageAspectRatio` horizontal/square, fallback `text` | | send-only on SDKs | [api/sunco], [dev/capabilities] |
| item (carousel, list) | `title` (1 to 128, req), `description` (128), `mediaUrl` (2,048), `mediaType`, `altText`, `size` compact/large, `actions` (1 to 3, req), `metadata` | | | [api/sunco] |
| `list` | `items` (1 to 10), `actions` (1 to 10) | | shown as carousel on web | [api/sunco] |
| `form` | `fields` (1 to 20), `submitted`, `text` | single use | | [api/sunco], [dev/structured] |
| form field | `type` email/select/text, `name` (1 to 128, unique), `label` (1 to 128), `placeholder` (128), `minSize` 1 to 256 (1), `maxSize` 1 to 256 (128), `options` up to 200 (label, name 1 to 128), `format` integer/decimal | required fields must be filled | | [api/sunco] |
| `formResponse` | `fields` (1 to 20), `textFallback`, `quotedMessageId` | text answer 1 to 256; email 1 to 128 | sent by user | [api/sunco] |
| `location` | `coordinates.lat`, `.long` (req), `location.address`, `.name` | | not rendered on web | [api/sunco], [dev/capabilities] |
| `template` | `template` | | WhatsApp templates | [api/sunco] |
| all | `blockChatInput` | boolean | disables composer while latest | [api/sunco] |

### 3.8 Actions (buttons on messages)

| Type | Fields | Limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `link` | `text`, `uri` (req), `default`, `metadata` | | opens URL | [api/sunco] |
| `webview` | `text`, `uri`, `fallback` (req), `size` compact/tall/full, `openOnReceive` | https on https pages | | [api/sunco], [dev/structured] |
| `reply` | `text`, `payload` (req), `iconUrl` | text over 20 chars truncated; can't mix types | quick reply | [api/sunco], [dev/structured] |
| `postback` | `text`, `payload` (req) | | not on web | [api/sunco], [dev/capabilities] |
| `buy` | `text`, `amount` (cents), `currency` | | | [api/sunco] |
| `locationRequest` | `text` | | | [api/sunco] |
| (per message) | | up to 10 actions; web 10 per text or image message | channels may truncate | [dev/structured], [dev/capabilities] |

### 3.9 Activity (typing and read)

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `type` | enum | `conversation:read`, `typing:start`, `typing:stop` | end users may send only `conversation:read` via API | [api/sunco] |
| `author` | object | as 3.6 | required | [api/sunco] |

### 3.10 Participant

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `id` | string | | | [api/sunco] |
| `userId` / `userExternalId` | string | | | [api/sunco] |
| `unreadCount` | integer | | | [api/sunco] |
| `lastRead` | datetime | | read receipt | [api/sunco] |
| `clientAssociations` | array of {type, clientId} | most recent first | first is the delivery client | [api/sunco] |

### 3.11 Messaging user

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `id` | string | | | [api/sunco] |
| `externalId` | string | JWT `external_id` up to 255; unique per account; never change | | [api/sunco], [hc/auth] |
| `zendeskId` | string | | links to the Support user | [api/sunco] |
| `authenticated` | boolean | read-only | JWT or help centre | [api/sunco] |
| `brandId` | string | | | [api/sunco] |
| `signedUpAt` | datetime | | | [api/sunco] |
| `toBeRetained` | boolean | | survives bot-only deletion | [api/sunco] |
| `profile.givenName` / `surname` | string | 1 to 128 | | [api/sunco] |
| `profile.email` | email | 1 to 128 | | [api/sunco] |
| `profile.avatarUrl` | URL | up to 2,048 | | [api/sunco] |
| `profile.locale` | BCP 47 | up to 64 | | [api/sunco] |
| `metadata` | object | 4 KB | | [api/sunco] |
| `identities` | array of {type, value (128), verification} | read-only | e.g. email | [api/sunco] |

### 3.12 Client and device

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| client `type` | enum | apple, gbm, googlercs, instagram, kakao, line, mailgun, messagebird, messenger, slackconnect, sdk, teams, telegram, twilio, twitter, viber, wechat, whatsapp | | [api/sunco] |
| client `status` | enum | active, blocked, inactive, pending | | [api/sunco] |
| client `externalId`, `displayName`, `avatarUrl`, `lastSeen`, `linkedAt`, `info`, `raw` | various | | channel identity (e.g. phone number) | [api/sunco] |
| device `type` | enum | android, ios, web | | [api/sunco] |
| device `guid`, `status` (active/inactive), `lastSeen`, `pushNotificationToken`, `appVersion`, `info` | various | | | [api/sunco] |

### 3.13 End-user JWT

| Claim | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `external_id` | string | required, up to 255 | primary identifier | [hc/auth] |
| `scope` | string | required, `user` | | [hc/auth] |
| `name` | string | optional | shown to agents | [hc/auth] |
| `email` | string | required for email identities | used only if no match on external ID | [hc/auth], [dev/web-auth]† |
| `email_verified` | boolean | `true` for a verified identity | | [hc/auth] |
| `exp` | number | past expiry is rejected | | [dev/web-auth]† |
| (algorithm) | | HS256 only | | [dev/web-auth]† |
| (keys) | | up to 10 per account | | [hc/auth] |
| (limit) | | 100 active tickets per authenticated user | | [hc/auth] |

### 3.14 Switchboard and switchboard integration

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| switchboard `enabled` | boolean | | | [api/sunco] |
| `defaultSwitchboardIntegrationId` | string | | who answers new conversations | [api/sunco] |
| integration `name` | string | up to 128 | e.g. `zd:answerBot`, `zd:agentWorkspace` | [api/sunco], [dev/switchboard] |
| `integrationId` / `integrationType` | string | | | [api/sunco] |
| `deliverStandbyEvents` | boolean | | | [api/sunco] |
| `nextSwitchboardIntegrationId` | string | | escalation target | [api/sunco] |
| `messageHistoryCount` | integer | 1 to 10 | history context | [api/sunco] |
| escalation metadata | keys | `dataCapture.ticketField.<id>`, `dataCapture.systemField.<name>` (priority, group_id, assignee_id, tags, brand_id, requester.name, requester.email), `first_message_id`, `origin_source_type` | first escalation only | [dev/switchboard] |

### 3.15 Messaging response (conversation-start questions)

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| Business hours | schedule | optional; not on Team | | [hc/responses] |
| First message | text | per set (in hours / out of hours) | shown on open | [hc/responses] |
| Customer details | list | Name, Email address, custom text field, custom drop-down field | always required; composer locked; nested drop-downs and blank values not offered; skipped for authenticated users | [hc/responses] |
| Follow-up message | text | per set | after details | [hc/responses] |

### 3.16 Agent status

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| Status | enum | Online, Away, Transfer only, Offline (+ custom) | one menu in Agent Workspace | [hc/statuses] |
| Channels per status | rule | Online: all; Away: email; Transfer only: transfers; Offline: none | | [hc/statuses] |
| Custom statuses | list | 5 (Professional), 100 (Enterprise) | built on a standard status | [hc/statuses] |
| Idle timeout status | setting | optional | | [hc/statuses] |
| Missed-communication status | setting | after N consecutive misses | | [hc/statuses] |
| Disconnection status | setting | on close or network loss | | [hc/statuses] |

### 3.17 Routing configuration and capacity rule

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| Assignment method | enum | highest spare capacity, round robin | | [hc/ocr] |
| Spare capacity measure | enum | number, percentage | | [hc/ocr] |
| Prioritisation | enum | oldest; soonest SLA breach (Growth+); priority then oldest (Professional+) | | [hc/ocr] |
| Reassignment | on/off + seconds | default 30 s; custom on Enterprise | | [hc/ocr] |
| Count inactive conversations | on/off | | | [hc/ocr], [hc/capacity-release] |
| Capacity rule | per channel | max email, messaging, calls | assigned to agents | [hc/ocr] |
| Custom queue | conditions + groups | primary, fallback; Professional+ | | [hc/ocr] |
| Skills / skills timeout | list / time | Professional+ | | [hc/ocr] |

### 3.18 Capacity release (inactivity)

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| Auto-release capacity | on/off | on by default for accounts after 19 May 2025 | Advanced settings | [hc/capacity-release] |
| Inactivity period | minutes | 3 to 15; default 10 (unassigned always 10) | from agent's last message | [hc/capacity-release] |
| Status when inactive | enum | Pending, On-hold, Solved, custom (not New or Open) | | [hc/capacity-release] |
| Reminders | enum | none; end session; 1 to 3 reminders | Solved allows only none or 1 | [hc/capacity-release] |
| Default reminder timing | | 5 min (Pending), +5 min, +1 min (Solved) | | [hc/capacity-release] |
| Pause messaging reminders | ticket checkbox | | per ticket | [hc/capacity-release] |

### 3.19 Proactive message

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| Name | text | | | [hc/proactive-create] |
| Brand / Channel | choice | one Web Widget | | [hc/proactive-create] |
| Initial message | rich text | emoji, links, name placeholders, dynamic content | | [hc/proactive-create] |
| Response type | enum | Agent (follow-up, optional name/email), AI agent | | [hc/proactive-create] |
| Conditions | builder | Page URL, Page title (contains / doesn't / is / is not, case-insensitive), Visit history (new / returning), Language, Metadata (boolean, number, string) | AND/OR, nesting needs 3+ | [hc/proactive-ref], [hc/proactive-create] |
| Event | enum + time | page load; time on page (min, sec) | | [hc/proactive-ref] |
| Tags | list | optional | | [hc/proactive-create] |
| Timing | enum | any, in business hours, outside | | [hc/proactive-create] |
| Frequency | enum | once per customer, once per visit, every time | | [hc/proactive-create] |
| Status | enum | Live, Paused | 140 per account | [hc/proactive-create] |

### 3.20 Messaging trigger

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| Run event | enum | conversation requested; message sent; added to queue; assigned from queue; session inactive (customer offline) | one per trigger | [hc/msg-triggers] |
| Match | enum | all or any (not both) | | [hc/msg-triggers] |
| Conditions | list | hour 0-23, day 0-6, previous conversations (max 32,000), name, triggered, email, page URL, country, IP, browser, OS, platform, account/group status (Online/Away/Invisible), inactive reason, brand, in active conversation, requesting, served, group, sender, sender type, message, initial routing, tags, queue size | regex allowed | [hc/msg-triggers] |
| Actions | list | send message, wait, request email, set triggered, add/remove tags, suspend user (last) | | [hc/msg-triggers] |
| Placeholders | list | e.g. `@customer_name`, `@queue_size`, `@wait_time_min`, `@wait_time_max` | | [hc/msg-triggers] |

### 3.21 Legacy chat trigger

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| Run event | enum | widget loaded; chat requested; message sent | | [hc/chat-triggers] |
| Conditions | list | time, location (IP, city, region, country), visits and chats, page URL/title/count, previous page, name, email, referrer, search terms, tag, department, browser, platform, statuses, chatting/requesting/served, sender, message, queue size; "still on site/page" up to 3,600 s | not ordered; use waits | [hc/chat-triggers] |
| Actions | list | send message, set triggered, wait, add/remove tag, set name, set department, replace/append note, block visitor, request email | | [hc/chat-triggers] |

### 3.22 Satisfaction

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| Rating (legacy CSAT) | enum | Good, Bad (Offered, Unoffered in reports) | comment after rating; reason on Bad | [hc/csat-legacy]†, [hc/msg-metrics] |
| Scale (custom CSAT) | enum | 1-2, 1-3, 1-5; numeric, emoji, custom text | Growth+ | [hc/csat] |
| Headline | text | editable | | [hc/csat] |
| Negative follow-ups | open question; drop-down reasons | add, remove, reorder | negative only | [hc/csat] |
| Chat rating (legacy Chat) | enum | `good`, `bad` + `comment` | last rating counts | [api/chats], [hc/chat-rating]† |

### 3.23 Legacy Chat (and offline message)

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `type` | enum | `chat`, `offline_msg` | offline message has `message`, visitor, department, session | [api/chats] |
| `started_by` | enum | `visitor`, `agent`, `trigger` | | [api/chats] |
| `missed` | boolean | | | [api/chats] |
| `rating` / `comment` | enum / string | good, bad | writable | [api/chats] |
| `tags` | array | | writable | [api/chats] |
| `department_id` / `department_name` | int / string | | | [api/chats] |
| `agent_ids` / `agent_names` | arrays | | several agents possible | [api/chats] |
| `duration`, `response_time` {first, avg, max}, `count` {visitor, agent, total} | numbers | | | [api/chats] |
| `visitor` | object | id, name, email, phone, notes | | [api/chats] |
| `session` | object | start/end, IP, city, region, country, platform, browser, user agent | | [api/chats] |
| `webpath` | array | from, to, title, timestamp | pages during chat | [api/chats] |
| `history` | array | events such as member join, message, conversion, member leave | | [api/chats] |
| `conversions` | array | last 20 | goals | [api/chats] |
| `triggered`, `triggered_response`, `unread`, `zendesk_ticket_id` | various | | | [api/chats] |

### 3.24 Deletion schedule (bot-only conversations)

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| Name | text | required | | [hc/deletion-bot] |
| Description | text | optional | | [hc/deletion-bot] |
| Last active | number + unit | e.g. 30 days | only condition | [hc/deletion-bot] |
| Active | on/off | 10 schedules, 1 active; starts inactive | deletion can't be undone | [hc/deletion-bot] |

### 3.25 Context panel device information

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| Location | text | city, country; hidden by default | | [hc/device-info] |
| IP address | text | hidden by default; needed for Ban IP | may not be origin IP | [hc/device-info] |
| Device type and model, OS and version, browser and version | text | read-only; reload on messaging | | [hc/device-info] |
| Pages viewed | list | last 20 | | [hc/context]† |

---

## 4. Screens

### 4.1 Customer widget

| State | What is on it | What the customer can do | Source |
| --- | --- | --- | --- |
| Closed | Launcher (square, circle or custom) bottom right or left, optional text label, unread badge. | Open the widget. | [hc/appearance], [api/widget-core] |
| Open, new | Header (primary colour, logo, title, description), optional privacy notice, greeting (first message) or pre-conversation page with prompts, composer, attachment button, end-conversation option. | Type at once, attach a file, pick a prompt. | [hc/appearance], [hc/responses], [api/widget-core] |
| Customer details | Questions for name, email, custom fields as a form in the thread; composer locked until done. | Answer and submit. | [hc/responses] |
| Waiting | Follow-up message; optional banner with estimated wait and queue position, updated each minute; optional "thanks, please wait" auto-message. | Keep typing; messages queue for the agent. | [hc/responses], [hc/wait-time]†, [hc/std-msg-triggers] |
| Chatting | Bubbles (customer in message colour), agent name and avatar, typing dots, read state, images, files, link previews; bot answers with buttons or carousels. | Send text, emoji, files; tap buttons. | [dev/capabilities], [api/sunco] |
| Outside hours / offline | Out-of-hours first message and details; optional "we're offline" or "leave your email" auto-message; conversation stays open for a later reply. | Leave a message and email. | [hc/responses], [hc/std-msg-triggers] |
| Inactive | Up to three reminders, then optionally the session ends. | Reply to keep it going. | [hc/capacity-release] |
| Ended | System line that the conversation ended; "New conversation" button; composer closed for that thread. | Start a new conversation; download transcript. | [hc/end-session], [hc/transcripts] |
| Rating | CSAT question in the thread after Solved (or end): rating, then optional comment or reasons. | Rate and comment. | [hc/csat], [hc/csat-legacy]† |
| Conversation list | Multi-conversations: rows with title, avatar, preview (bold if unread), time, badge, "Ended" label; "New conversation" at the bottom. | Reopen any conversation or start one. | [hc/multi-convo] |

### 4.2 Agent and admin screens

| Screen | What is on it | What the user can do | Source |
| --- | --- | --- | --- |
| Status menu (Agent Workspace header) | Online, Away, Transfer only, Offline (+ custom). | Set status. | [hc/statuses] |
| Incoming conversation | Accept button top right (unless auto-accept); sound; notification. | Accept; with auto-accept a tab opens. | [hc/aw-messaging], [hc/auto-accept] |
| Messaging ticket | Ticket properties, conversation "via messaging" with bot history, delivery states, composer with channel switcher (messaging, email, note, call), macros, attachments, end-session control. | Reply, note, switch to email, apply macro, end session, set status, reassign. | [hc/aw-messaging], [hc/composer], [hc/end-session] |
| Context panel | Customer profile with verified tick, device information, pages viewed, past interactions, bot-collected details. | Read; reload device info; ban IP. | [hc/device-info], [hc/context]†, [hc/auth] |
| Notifications list and tabs | Active conversations needing attention. | Jump to a conversation. | [hc/aw-messaging], [hc/notifications]† |
| Supervisor view | A custom view: channel messaging, status below Solved. | Watch the queue. | [hc/oversee] |
| Admin: Messaging channels list and widget page | Tabs Basics, Style, Responses, Wait time, Authentication, Installation. | Configure the widget (3.1). | [hc/widget-settings] |
| Admin: Messaging settings > Advanced | Capacity release, reminders, ending sessions, transcript downloads, conversation control. | Configure inactivity and ending. | [hc/capacity-release], [hc/end-session], [hc/transcripts] |
| Admin: Proactive messages | List with status Live/Paused; editor (3.19). | Create, pause, resume. | [hc/proactive-create] |
| Admin: Messaging triggers | Rule list and editor (3.20). | Create and order rules. | [hc/msg-triggers] |
| Admin: Omnichannel routing | Routing configuration, capacity rules, agent statuses, queues. | Configure routing. | [hc/ocr], [hc/statuses] |
| Admin: Context panel settings | Show device info, hide IP, hide location. | Configure. | [hc/device-info] |
| Admin: Banned IP addresses / Suspended users | Lists. | Ban, unsuspend. | [hc/ip-ban]†, [hc/suspend] |
| Admin: Deletion schedules | List and editor. | Create and activate. | [hc/deletion-bot] |
| Explore: Messaging dashboard | Overview, Efficiency, Assignee activity, Unsolved, First reply time tabs. | Filter; clone to edit. | [hc/msg-dashboard] |

---

## 5. Differences from our current baseline (Slice 7 and related rules)

1. **Conversation and ticket.** Zendesk turns every messaging conversation that reaches an agent into a ticket
   automatically; the ticket carries status, triggers, SLAs and CSAT. ChatNow keeps a separate conversation, turned
   into one or more tickets by hand, with the transcript as one internal note (C1a, C1b, CHT-11).
2. **Rules on chats.** Zendesk has messaging triggers and SLAs on messaging tickets; ChatNow applies SLAs and
   triggers to tickets only (C6a, C6b).
3. **Persistence.** Zendesk keeps one persistent, asynchronous thread the customer can return to (or forgets it, by
   setting); ChatNow resumes within a 24-hour visitor token (CHT-03) and a returning visitor starts a new
   conversation (C5b).
4. **Ending.** Zendesk: inactivity 3 to 15 min (default 10), up to three reminders, a ticket status change, then
   optionally the session ends. ChatNow: automatic end after visitor silence, default 5 min, configurable; a tab
   close ends it as "visitor left" (C5a).
5. **Waiting.** Zendesk shows the customer a wait estimate and queue position; ChatNow alerts the agent when a
   visitor message has waited 2 minutes (C5a, CHT-07).
6. **Statuses.** Zendesk has Online / Away / Transfer only / Offline plus custom; ChatNow Online / Away / Offline
   (WS-05). In both, Away gets no chat offers (C4).
7. **Routing.** Zendesk: highest spare capacity (or round robin), ties to longest without work; offers repeat
   until accepted, reassigned after 30 s. ChatNow: least busy then longest idle, 30 s offers (C4). Close match.
8. **Capacity.** Zendesk sets per-channel capacity in rules without a documented range; ChatNow 1 to 10 per agent,
   default 3 (CHT-04).
9. **Start-up questions.** Zendesk makes every asked field required and adds custom text and drop-down fields;
   ChatNow asks name and/or email, each required or not as the admin chooses (C2a, CHT-02).
10. **Offline.** Zendesk messaging has no offline form (the thread stays open; triggers can send an offline
    message or ask for email); ChatNow's offline form creates a ticket with channel `chat_offline`, email required
    (CHT-08).
11. **Ratings.** Zendesk messaging CSAT runs after the ticket is Solved, Good/Bad or a 2/3/5-point scale, with
    reasons on negative ratings; ChatNow rates at chat end with three faces and an optional 500-character comment,
    on by default, score = % Great minus % Not good (C10b, CHT-12).
12. **Transcripts.** Zendesk lets the customer download a transcript and can email it as a public reply on the
    ticket; ChatNow emails a copy only if the admin allows and the visitor ticks the box, 3 per address per day,
    never with notes (C8a, CHT-13).
13. **Identity.** Zendesk JWT (HS256, external ID, email, `email_verified`); ChatNow HMAC-SHA256 signed identity
    expiring within 10 minutes (IAM-08).
14. **Linking emails.** Zendesk attaches only verified emails by default and merges records on login; ChatNow
    suggests a matching customer to the agent, never auto-links (C2b, C2c).
15. **Unnamed visitors.** Zendesk can use animal names; ChatNow shows "Visitor" + short number (C2b).
16. **Cookies.** Zendesk stores essential, functional and analytics cookies by default; ChatNow's widget is
    cookie-free and needs no banner (PRV-05).
17. **Retention.** Zendesk: platform inactivity retention in seconds and bot-only deletion schedules (recommended
    30 days); ChatNow: conversation retention 1 to 120 months, default 12, can't be off; never-linked anonymous
    conversations deleted after 90 days (PRV-06, C8c).
18. **Webhooks.** Zendesk webhooks carry message content; ChatNow's conversation events carry no message text
    (INT-01, C11).
19. **Reports.** Zendesk's messaging metrics are ticket metrics; ChatNow keeps chat figures apart from tickets and
    never sums them (C7a, C7b).
20. **Macros.** Zendesk macros set fields and reply in messaging; ChatNow macros in chat insert public text only
    (CHT-09).
21. **Widget weight.** Zendesk documents no size or speed; ChatNow under 60 KB gzipped, launcher within 1 s (CHT-01).
22. **Access mode.** Zendesk suspends users and bans IPs per messaging channel; ChatNow's access mode never applies
    to live chat (TEN-05) and suspension arrives with Release 3 for email.
23. **Limits not yet set in the baseline** where Zendesk has one: chat attachment size (Zendesk 50 MB; tickets 20 MB,
    TKT-04) and message length (Zendesk 4,096; tickets 20,000, §1d).

---

## 6. Open questions for the owner

Numbered for the Release 6 grilling. The first three are the baseline's own §8 items.

1. Conversation statuses: C10a's Waiting / Active / On hold / Closed, or WS-09's "Waiting" or the agent's name, with no On hold (§8 q5)?
   **Owner (22 Dec 2026): WS-09 stands, as decided on 10 Dec ("10a (decided)" in the old decisions log; the baseline had quoted the paused version). No formal statuses and no On hold: an open chat shows Waiting (violet, with its wait time, and its queue once groups route chat) or the name of the agent who has it. Ended chats leave the open list and are found with an Ended filter ("Ended", never "Closed", which is a ticket status). Any agent can open a colleague's chat read-only and add an internal note. A chat that must wait on someone becomes a ticket set to On-hold.**
2. When one chat makes several tickets, does each get the whole transcript or a selected part (§8 q6)?
   **Owner (22 Dec 2026): the whole transcript, every time.**
3. New-chat alert: sound twice at 0 and 15 s? Where do open chat tabs sit at 1,280 px (§8 q7)?
   **Owner (22 Dec 2026): a sound when an offer arrives and again at 15 s if it isn't accepted, plus a browser notification when the ChatNow tab isn't in front; an "Alert sound" on/off switch per person in "Your details", on by default. Open chats sit in a strip of tabs across the top of the open-item pane, chats and tickets mixed, each with the customer's name and an unread pill; the exact look is for the Release 6 design session.**
4. When is the widget "offline": no agent Online, outside business hours (Release 7), or either? Before Release 7, is it agent status only?
   **Owner (22 Dec 2026): before Release 7, offline when no agent is Online (Away and Transfer only don't count). From Release 7, also outside business hours: offline when either is true.**
5. Offline form: what does it ask (name, email, message, anything else) and what does the visitor see after sending?
   **Owner (22 Dec 2026): name (optional, at most 100 characters), email (required), message (required, at most 4,000 characters), then up to 3 of the Release 5 custom fields (text or drop-down) that the admin picks. Each field gets a "Customers can see and fill this in" switch; a field required on the form is required on the ticket; a drop-down choice sets the field and its tag (§1f), so Release 7 rules can route by tag. After sending, the customer sees "Check your email to send your message": like the web form (§1g) the message waits in the suspended queue until the email is confirmed, and is deleted after 7 days if it never is; a signed-in customer or one with a signed identity (q22) skips this. It then becomes a ticket with channel `chat_offline`. (Research, 22 Dec: Zendesk's contact form and Messaging "Ask for details", Help Scout Beacon and Salesforce all reuse the ticket's own custom fields; Zendesk's legacy Chat offline form could not add fields.)**
6. When the visitor comes back, do they see their earlier conversations (read-only history), or a blank widget (C5b says a new conversation)?
   **Owner (22 Dec 2026): only the current chat, never earlier ones (10 Dec decision 8b). History for customers whose identity is proven (q22) is a later story.**
7. Several conversations at once per visitor, with a conversation list: in or out?
   **Owner (22 Dec 2026): out: one conversation at a time per browser.**
8. Can the visitor end the chat with a button, as well as by closing the tab?
   **Partly answered (21 Dec 2026, baseline §1f): closing the tab no longer ends the chat at once: it ends as "visitor left" when no page reconnects within 10 minutes.**
   **Owner (22 Dec 2026): yes: "End chat" in the widget's menu, which asks "End this chat?". The agent sees "Ended by customer" and the rating is offered.**
9. Reminders before auto-ending (Zendesk: up to 3)? And the range for the auto-end time (Zendesk 3 to 15 min)?
   **Owner (22 Dec 2026): no reminders. The admin picks 3 to 15 whole minutes, default 5. The widget then says "This chat ended because we didn't hear from you. Write again to start a new one."**
10. Can the agent keep answering by email after the visitor has left (only if the visitor gave an email)? Does that require making a ticket first?
   **Owner (22 Dec 2026): not from the chat: once a chat has ended nobody can write in it. To carry on, the agent turns it into a ticket (which needs the customer's email, q53) and answers there; its public replies are emailed. A customer's email reply to a transcript email becomes a new ticket linked to the conversation (10 Dec decision 5c).**
11. Greeting and follow-up text: editable by the admin? Different text outside hours once business hours exist?
   **Owner (22 Dec 2026): from Release 6 the admin edits two texts, each at most 300 characters: the greeting (default "Hi! How can we help?") and the offline line above the offline form (default "We're away right now. Leave a message and we'll reply by email."). Outside business hours (Release 7) shows the offline line too. Every other automatic line has fixed wording (q38).**
12. Start-up questions beyond name and email (custom text or drop-down fields from Release 5): in, and when?
   **Owner (22 Dec 2026): yes, in Release 6: up to 3 customer-visible custom fields (text or drop-down) on the pre-chat form, picked separately from the offline form's (q5). Answers are saved on the conversation and copied to any ticket it becomes. On a drop-down shown on the pre-chat form, each choice can name a group for chat routing (rules never run on chats, C6b); a chat with no choice, or a choice with no group, goes to the chat group (q31).**
13. Show the visitor an estimated wait or queue position?
   **Owner (22 Dec 2026): no. The widget says "An agent will be with you shortly"; the agent-side alert at 2 minutes covers the business's side.**
14. Typing indicators both ways, and read receipts (Sent / Read) both ways?
   **Owner (22 Dec 2026): typing indicators both ways ("Aisha is typing…", "Customer is typing…"); no read receipts either way.**
15. Emoji picker in the widget and in the agent composer?
   **Owner (22 Dec 2026): no picker in either; emoji typed from the keyboard work and display normally.**
16. Attachments in chat: both directions? Same rules as tickets (types, 20 MB, 10 per message), or different?
   **Owner (22 Dec 2026): both directions, with the ticket rules: the allowed file types, 50 MB a file and 10 per message. 50 MB applies to every attachment (chat, web form, portal, ticket replies), amending TKT-04's 20 MB; large files in agents' emailed replies go as private links (§1g). A file is shared with any ticket the chat becomes, not copied (C1b). The virus scanner comes at Go-live for both.**
17. Message length cap for chat messages (Zendesk 4,096; tickets 20,000)?
   **Owner (22 Dec 2026): 4,000 characters both directions ("Keep it under 4,000 characters"). The transcript note copied into a ticket is not capped by it.**
18. Plain text only in chat, or bold, lists and links?
   **Owner (22 Dec 2026): plain text, as tickets in Release 2: line breaks kept, web addresses made into links.**
19. Widget look: which settings beyond brand colour (logo, title, description, corner radius, launcher position, shape, text)?
   **Owner (22 Dec 2026): brand colour; a title, defaulting to the workspace name, at most 40 characters; an optional square logo in the header; the launcher bottom right (default) or bottom left. Nothing else.**
20. Custom launcher and embedded mode (widget inside a page element): in?
   **Owner (22 Dec 2026): embedded mode is out. A custom launcher works through the JavaScript API's `open` command, with a setting to hide the default launcher.**
21. Widget JavaScript API: which commands (open, close, show, hide, set language, identify visitor, set fields or tags, unread count)? And a public REST API for conversations (public API keys are on the §1 V1 list)?
   **Owner (22 Dec 2026): the widget API has `open`, `close`, `show`, `hide`, `identify(token)` (q22), `prefill({ name, email })` and `setGroup(name)` (q31), and one event, `onUnreadChange(count)`. A conversations REST API like Zendesk's comes after go-live with the public API and API keys (§1g): customers, conversations, participants, messages (list, send as an agent or as the business, delete one), attachments and webhook management, with the widget's limits; no switchboards or channel integrations. Webhooks carrying message text (message, typing, read) come with it, which the admin turns on per webhook. This replaces 10 Dec decision 1d (read-only) and keeps C11's "message text only as an opt-in with API keys". Release 11 keeps the three conversation webhooks (started, ended, turned into a ticket) without message text.**
22. Signed identity: which claims (external ID, email, name, email verified)? Does an identified visitor see history across devices and get linked to the customer automatically?
   **Owner (22 Dec 2026): claims `external_id` (required), `email` and `name` (optional), HMAC-SHA256, expiring within 10 minutes (IAM-08). A signed email links the chat automatically to the customer with that email, or makes one: the one exception to "suggest, never auto-link" (C2b). History across devices stays the later story of q6.**
23. Domain allowlist for the widget: in, and is the default "any site"?
   **Owner (22 Dec 2026): in, optional, empty by default (any site). When the admin lists domains, the widget loads only on them and their subdomains.**
24. Widget languages at launch: English only, or which list? Follow the browser, with an override?
   **Owner (22 Dec 2026): English only in Release 6, with every widget string in one file so translations can follow without code changes.**
25. Privacy line in the widget ("this chat is recorded", link to the business's notice): in, and on by default?
   **Owner (22 Dec 2026): always shown: "This chat is recorded." The admin can add a link to their own privacy notice, shown as "Privacy notice". It can't be switched off.**
26. Remove "Powered by ChatNow" from the widget: allowed, and on which plan?
   **Owner (22 Dec 2026): shown in the widget's footer, linking to `chatnow.help`. The Pro plan can remove it (Go-live release).**
27. Proactive messages (greet visitors by page, time on page, new or returning): in, and in which release?
   **Owner (22 Dec 2026): out of Release 6; revisit after go-live if customers ask ("returning" needs tracking, PRV-05).**
28. Statuses: add "Transfer only"? Automatic Away or Offline after idle time or missed offers?
   **Owner (22 Dec 2026): keep Transfer only: no new chats from routing, only offers for chats transferred to them by name or to a group they're in ("Transfer only: you only get chats passed to you"). Anyone can choose it (agent, admin or owner); it suits team leads who take chats colleagues can't handle. A transfer to a group goes to its Online and Transfer-only members; a new chat to Online members only. Two automatic changes: an agent who misses 2 offers in a row is set to Away ("You missed 2 chats, so we set you to Away"); one whose ChatNow tabs have all been closed for longer than the 2-minute agent reconnect grace becomes Offline. No Away after idle time.**
29. Offers: must the agent press Accept within 30 s, or do chats open automatically? Can an agent decline? After the 30 s, next agent or back to queue, and how many rounds?
   **Owner (22 Dec 2026): the agent presses Accept within 30 s, or Pass. A pass or a timeout offers it to the next eligible agent (least busy, then longest idle); nobody gets the same chat again until every other eligible agent has had it; this repeats until someone accepts or the chat ends. Meanwhile it stays Waiting and the 2-minute alert still applies.**
30. May an agent take a chat themselves above their capacity?
   **Owner (22 Dec 2026): yes: Take chat on a waiting chat in the list, even at capacity. Routing itself never goes over capacity.**
31. Do chats route to a group (picked by the visitor or by the page) once groups exist in Release 4?
   **Owner (22 Dec 2026): yes, from Release 6: an admin picks which group answers chat (default all agents); the page can send a chat to another group with `setGroup` (q21); a pre-chat drop-down choice can name a group (q12).**
32. Transfers: to another agent, to a group, with a note? Is the receiving side alerted?
   **Owner (22 Dec 2026): to an agent or a group, with an optional internal note. The receiver gets an ordinary offer (Accept or Pass) showing the note; the customer sees "You're being connected to another agent". If nobody accepts, the chat goes back to Waiting in that group.**
33. Several agents in one chat (invite a colleague): in?
   **Owner (22 Dec 2026): out. Any agent can open a colleague's chat read-only and add an internal note (q1).**
34. Supervisor tools: live list of all chats for admins; join or whisper: in or out?
   **Owner (22 Dec 2026): no separate supervisor screen and no join or whisper: the inbox's Chats filter is the live list, and an internal note does what a whisper would.**
35. Visitor details for the agent: current page, pages viewed (how many), browser, OS, device, location from IP? Shown by default?
   **Owner (22 Dec 2026): shown by default in the customer panel: the current page (title and link) and the pages viewed during this chat (nothing is recorded before the first message, PRV-05), browser, operating system, device type and country from the IP address. The IP address itself isn't shown, and nothing finer than the country.**
36. A "visitors on the site now" list (Zendesk's legacy visitor list): out, given no trackers?
   **Owner (22 Dec 2026): out (needs tracking before a chat starts, PRV-05).**
37. Canned replies in chat: macros only (CHT-09), or also "/" search in the composer?
   **Owner (22 Dec 2026): macros only (CHT-09), plus typing "/" in the chat reply box to search macros by name and insert their public text.**
38. Automatic messages ("thanks, please wait", "we're offline"): fixed settings, given there are no conversation triggers (C6b)?
   **Owner (22 Dec 2026): fixed wording, except the greeting and the offline line (q11). No conversation triggers (C6b).**
39. Suspension and blocking for chat: does a suspended customer (Release 3) also lose chat? An IP block list for the widget?
   **Owner (22 Dec 2026): offline-form messages from a suspended customer's email go to the suspended queue; a live chat linked to one shows the agent a "Suspended customer" label. Agents get a Block button on a chat: it ends the chat and stops that IP address using the widget for 30 days; admins see the list in Settings and can lift a block.**
40. Spam protection on the widget beyond 5 per IP per minute: a bot check before the first message?
   **Owner (22 Dec 2026): the web form's invisible bot check (Release 3) on the offline form only, never before a live chat's first message; plus a cap of 100 new chats a minute per workspace.**
41. Mask card numbers typed into chats?
   **Owner (22 Dec 2026): yes, always on, both directions: anything that looks like a card number is replaced by its last 4 digits before it is stored ("•••• •••• •••• 4242"). Ticket messages get the same in Release 10.**
42. Rating: may the visitor change their rating afterwards? Asked only at the end, or also on request by the agent?
   **Owner (22 Dec 2026): the customer can change their rating while the ended chat is still in their widget (the 24-hour token). The agent can't ask for a rating mid-chat.**
43. Transcript download in the widget, as well as the emailed copy (CHT-13)?
   **Owner (22 Dec 2026): out; the emailed copy (CHT-13) covers it.**
44. Delete a single conversation (admin) before Release 10: allowed?
   **Owner (22 Dec 2026): yes, an admin can permanently delete a single conversation (10 Dec decision 8d), in Release 10 with erasure and the audit log; not before.**
45. Chat report metrics for Release 11: first reply, requester wait, missed chats, handle time, offers and acceptances, chats per agent (§8 q14)?
   **Owner (22 Dec 2026): 10 Dec decision 7a's core set in Release 11: conversations, missed, wait before an agent joins, first reply time, duration, per agent, ended by silence, turned into tickets (count and %). Kept apart from ticket figures, never summed (7b).**
46. WhatsApp and other social channels (§1 V1 list): which release, if any?
   **Owner (22 Dec 2026): in no release yet; revisit after go-live if paying customers ask.**
47. Customer-facing bot or AI agent: §1 says AI never answers customers, but the V1 list names a customer-facing AI agent first. Which stands?
   **Owner (21 Dec 2026, baseline §1f): an AI agent for customers in Release 9b (help-centre articles only, chat first, a person always one tap away); details at its grilling.**
48. Help centre: embed the widget there automatically (Release 8)?
   **Owner (22 Dec 2026): yes, in Release 8: a help centre setting "Show chat on your help centre", on by default.**
49. Widget preview for admins before installing: in?
   **Owner (22 Dec 2026): yes: a live preview beside the widget settings that changes as the admin edits; it can't start a real chat.**
50. Visitor-side sound and unread badge on the launcher: in?
   **Owner (22 Dec 2026): an unread count on the launcher while the widget is closed, and a soft sound for a new agent message only when the widget is closed or the page is in the background. Neither can be turned off.**
51. Several widgets per workspace (one per website, each with its own name and look), or one widget per workspace?
   **Owner (22 Dec 2026): one widget per workspace; the same script can go on several sites (q23). Several brands stay out (§1e).**
52. Agent name and photo on each message in the widget, or the business's name only?
   **Owner (22 Dec 2026): the agent's first name on their messages (§1g), with an initial in a circle; photos when profile photos exist.**
53. Small forms inside the chat (the agent or the offline flow asks for an email or order number): in?
   **Owner (22 Dec 2026): one built-in "Ask for email" form only: the agent sends it and the customer types their email into the chat, so the chat can become a ticket (q10). No other forms.**

---

## Sources

[api/widget-core]: https://developer.zendesk.com/api-reference/widget-messaging/web/core/
[api/sunco]: https://developer.zendesk.com/api-reference/conversations/ (OpenAPI file it loads: https://docs.smooch.io/sunco-openapi/openapi.yaml, v17.16.0)
[api/chats]: https://developer.zendesk.com/api-reference/live-chat/chat-api/chats/
[dev/capabilities]: https://developer.zendesk.com/documentation/zendesk-web-widget-sdks/capabilities/
[dev/structured]: https://developer.zendesk.com/documentation/conversations/messaging-platform/programmable-conversations/structured-messages/
[dev/switchboard]: https://developer.zendesk.com/documentation/conversations/messaging-platform/programmable-conversations/switchboard/
[dev/web-auth]: https://developer.zendesk.com/documentation/zendesk-web-widget-sdks/sdks/web/enabling_auth_visitors/ †
[dev/widget-changelog]: https://developer.zendesk.com/documentation/zendesk-web-widget-sdks/sdks/web/changelog/ †
[hc/appearance]: https://support.zendesk.com/hc/en-us/articles/4500747797914-Configuring-the-name-and-appearance-of-the-Web-Widget
[hc/widget-settings]: https://support.zendesk.com/hc/en-us/articles/7178617945498-Viewing-and-configuring-Web-Widget-settings
[hc/install]: https://support.zendesk.com/hc/en-us/articles/4500748175258-Installing-the-Web-Widget-for-messaging
[hc/allowlist]: https://support.zendesk.com/hc/en-us/articles/10212540848538-Using-an-allowlist-to-manage-where-the-Web-Widget-appears †
[hc/responses]: https://support.zendesk.com/hc/en-us/articles/4500737327258-Configuring-messaging-responses-for-web-and-mobile-channels
[hc/std-msg-triggers]: https://support.zendesk.com/hc/en-us/articles/8567613882522-About-the-standard-messaging-triggers
[hc/msg-triggers]: https://support.zendesk.com/hc/en-us/articles/8015292388378-Messaging-triggers-conditions-and-actions-reference
[hc/op-hours-migration]: https://support.zendesk.com/hc/en-us/articles/11033533612954
[hc/proactive-create]: https://support.zendesk.com/hc/en-us/articles/5511266103834-Creating-proactive-messages-for-the-Web-Widget
[hc/proactive-ref]: https://support.zendesk.com/hc/en-us/articles/5511218058650-Proactive-messaging-conditions-and-events-reference
[hc/proactive-sdk]: https://support.zendesk.com/hc/en-us/articles/5511216991898-Creating-proactive-messages-for-mobile-SDK-channels †
[hc/wait-time]: https://support.zendesk.com/hc/en-us/articles/8945071149210-Displaying-wait-time-estimates-in-messaging-conversations †
[hc/auth]: https://support.zendesk.com/hc/en-us/articles/4411666638746-Understanding-and-setting-up-end-user-authentication-for-messaging
[hc/multi-convo]: https://support.zendesk.com/hc/en-us/articles/8195486407706-Understanding-multi-conversations-for-messaging
[hc/legal-notice]: https://support.zendesk.com/hc/en-us/articles/5018479936922-Notifying-end-users-of-legal-terms-in-Zendesk-s-web-based-widgets
[hc/cookie-policy]: https://support.zendesk.com/hc/en-us/articles/4408824378650-Zendesk-In-Product-Cookie-Policy †
[hc/languages]: https://support.zendesk.com/hc/en-us/articles/4408821324826-Zendesk-language-support-by-product
[zd/a11y]: https://www.zendesk.com/company/agreements-and-terms/accessibility/ †
[zd/a11y-eaa]: https://www.zendesk.com/th/company/agreements-and-terms/accessibility/eaa/zendesk-web-widget/ †
[hc/why-migrate]: https://support.zendesk.com/hc/en-us/articles/1260801900289
[hc/migration-impact]: https://support.zendesk.com/hc/en-us/articles/4408834919834-How-migrating-to-messaging-impacts-Chat-settings-and-capabilities
[hc/widget-migration]: https://support.zendesk.com/hc/en-us/articles/9435865466906-Migrating-your-live-chat-widget-to-the-messaging-Web-Widget
[hc/chat-removal]: https://support.zendesk.com/hc/en-us/articles/10837219795226-About-the-removal-of-Zendesk-Chat-and-migration-to-messaging †
[hc/aw-messaging]: https://support.zendesk.com/hc/en-us/articles/4408821905434-Agent-Workspace-for-messaging
[hc/composer]: https://support.zendesk.com/hc/en-us/articles/4408843683226-Receiving-and-sending-messages-in-the-Zendesk-Agent-Workspace
[hc/aw-limits]: https://support.zendesk.com/hc/en-us/articles/4408821805338-Limitations-in-the-Zendesk-Agent-Workspace
[hc/auto-accept]: https://support.zendesk.com/hc/en-us/articles/6442469463194-Automatically-accepting-live-chat-and-messaging-conversations-in-the-Agent-Workspace
[hc/notifications]: https://support.zendesk.com/hc/en-us/articles/4408821476378-Changing-your-live-chat-and-messaging-sounds-and-notification-settings †
[hc/transfers]: https://support.zendesk.com/hc/en-us/articles/4408824439194-Serving-chats-in-the-Zendesk-Agent-Workspace †
[hc/ocr]: https://support.zendesk.com/hc/en-us/articles/4409149119514-About-omnichannel-routing
[hc/statuses]: https://support.zendesk.com/hc/en-us/articles/5133523363226-About-unified-agent-statuses
[hc/capacity-release]: https://support.zendesk.com/hc/en-us/articles/7043034053658-Automatically-releasing-agent-capacity-for-inactive-messaging-conversations
[hc/reminders]: https://support.zendesk.com/hc/en-us/articles/9496171412378-Sending-conversation-inactivity-reminders-to-end-users †
[hc/end-session]: https://support.zendesk.com/hc/en-us/articles/8009788438042-About-ending-messaging-sessions
[hc/end-session-allow]: https://support.zendesk.com/hc/en-us/articles/8372292195354-Allowing-agents-to-end-messaging-sessions †
[hc/device-info]: https://support.zendesk.com/hc/en-us/articles/7041910642074-Configuring-end-user-device-information-in-the-context-panel-live-chat-and-messaging
[hc/context]: https://support.zendesk.com/hc/en-us/articles/4408829170458-Viewing-customer-context-for-user-history-and-device-information †
[hc/oversee]: https://support.zendesk.com/hc/en-us/articles/5177892184858-How-can-I-oversee-conversations-in-messaging-and-live-chats
[hc/transcripts]: https://support.zendesk.com/hc/en-us/articles/4408818625690-Managing-messaging-transcript-visibility
[hc/transcript-download]: https://support.zendesk.com/hc/en-us/articles/10254656887322-Announcing-transcript-downloads-for-messaging †
[hc/chat-transcripts]: https://support.zendesk.com/hc/en-us/articles/4408833687450-How-can-I-send-chat-transcripts-manually-or-automatically
[hc/deletion-bot]: https://support.zendesk.com/hc/en-us/articles/8499219792154-Creating-deletion-schedules-for-bot-only-conversations
[hc/chat-privacy]: https://support.zendesk.com/hc/en-us/articles/4409148563098-Complying-with-Privacy-and-Data-Protection-Law-in-Zendesk-Chat
[hc/delete-users]: https://support.zendesk.com/hc/en-us/articles/4408821737498-Deleting-end-users †
[hc/deletion-policy]: https://support.zendesk.com/hc/en-us/articles/4408883628954-Zendesk-Service-Data-Deletion-Policy †
[hc/suspend]: https://support.zendesk.com/hc/en-us/articles/8009733465370
[hc/ip-ban]: https://support.zendesk.com/hc/en-us/articles/9418700382618-About-banning-IP-addresses-from-messaging-channels †
[hc/social]: https://support.zendesk.com/hc/en-us/articles/4408831648794-Getting-started-with-social-messaging
[hc/ai-agents]: https://support.zendesk.com/hc/en-us/articles/6970583409690-About-AI-agents †
[hc/ai-access]: https://support.zendesk.com/hc/en-us/articles/10487730059034-Announcing-expanded-access-to-AI-agent-capabilities-for-all-Zendesk-customers †
[hc/bot-builder]: https://support.zendesk.com/hc/en-us/articles/4408838909210-About-bot-builder-Legacy †
[hc/dialogue-builder]: https://support.zendesk.com/hc/en-us/articles/8357749494810-Creating-dialogues-to-define-scripted-conversation-flows-for-AI-agents †
[hc/csat]: https://support.zendesk.com/hc/en-us/articles/7689997846554-Sending-a-CSAT-survey-to-your-customers
[hc/csat-legacy]: https://support.zendesk.com/hc/en-us/articles/4408886173338-About-the-CSAT-Customer-Satisfaction-user-experience-for-email-and-messaging †
[hc/msg-dashboard]: https://support.zendesk.com/hc/en-us/articles/4724611131418-Overview-of-the-Zendesk-Messaging-dashboard
[hc/msg-metrics]: https://support.zendesk.com/hc/en-us/articles/4724624097818
[hc/chat-triggers]: https://support.zendesk.com/hc/en-us/articles/4408842880282-Zendesk-live-chat-triggers-conditions-and-actions-reference
[hc/chat-timeouts]: https://support.zendesk.com/hc/en-us/articles/4408836091034-When-do-chats-time-out †
[hc/chat-rating]: https://support.zendesk.com/hc/en-us/articles/4408883190682-Measuring-visitor-satisfaction-with-chat-rating †
[hc/chat-ban]: https://support.zendesk.com/hc/en-us/articles/4408824467098-Banning-visitors-from-accessing-Chat †
[hc/chat-restrict]: https://support.zendesk.com/hc/en-us/articles/4408887520282-Restricting-the-Chat-widget-by-country-or-domain †
[hc/chat-routing]: https://support.zendesk.com/hc/en-us/articles/4408836490138-Setting-up-notification-routing-for-live-chat †
[hc/chat-monitor]: https://support.zendesk.com/hc/en-us/articles/4408888768410-Monitoring-real-time-chat-metrics †
[hc/visitor-list]: https://support.zendesk.com/hc/en-us/articles/4408821265178-Browsing-your-site-s-visitors-for-live-chat †
[hc/shortcuts]: https://support.zendesk.com/hc/en-us/articles/4408832184346-Inserting-common-phrases-with-shortcuts †
[hc/departments]: https://support.zendesk.com/hc/en-us/articles/4408882959642-Setting-up-shortcuts-and-departments-to-optimize-agent-efficiency †
[hc/prechat-classic]: https://support.zendesk.com/hc/en-us/articles/4408882974234-Enabling-the-pre-chat-form-on-the-Chat-widget †

† Read only through a search engine's extract of the page, not a full fetch; worth a second look before a
decision rests on it.
