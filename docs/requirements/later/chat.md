# Live chat (Release 6)

Current rules only. The tag in square brackets is the section of the old baseline a rule came from; where it came
from and what it replaced: `docs/requirements/archive/`.

## Conversations

- **No conversation statuses** (C10a as finally decided on 10 Dec, which the baseline had quoted in its paused
  four-status form): an open chat shows **Waiting** (violet, wait time, its queue once groups route chat) or the name of
  the agent who has it. Ended chats leave the open list and are found with an **Ended** filter; "Ended", never "Closed".
  No On hold: a chat that must wait on someone becomes a ticket set to On-hold. Any agent can open a colleague's chat
  read-only and add an internal note. [§1h]
- One chat, several tickets: each gets the **whole transcript** as its internal note. [§1h]
- The customer sees only the current chat in the widget (C8b), one conversation at a time per browser. A returning
  customer starts a new one (C5b). [§1h]
- **Ending**: an **"End chat"** in the widget's menu ("End this chat?"; the agent sees "Ended by customer"; the rating
  is offered). Silence end: no reminders; the admin picks 3 to 15 whole minutes, default 5; the widget says "This chat
  ended because we didn't hear from you. Write again to start a new one." [§1h]
- Nobody writes in an ended chat. To carry on, the agent turns it into a ticket and answers there. An email reply to a
  transcript becomes a new ticket linked to the conversation (C5c). [§1h]
- **When a chat ends** (C5a and CHT-03 reconciled): a page unloading (a page change or a closed tab look the same) does
  not end the chat. It ends as "visitor left" when no page of the site has reconnected within the visitor's reconnect
  grace (10 minutes, CHT-10). Visitor silence (default 5 minutes) still ends it first if that comes sooner. Ending by
  the agent is unchanged. [§1f]
- **What the widget stores** (PRV-05 reworded): nothing until the visitor sends their first message; then one chat token
  for 24 hours, which is strictly necessary for the chat the visitor started, so no consent banner. PRV-05 now reads
  "nothing stored before a visitor starts a chat; no consent banner needed". C2c's "earlier chats from the same browser"
  reaches only chats within those 24 hours. [§1f]

## Messages

- Plain text (line breaks kept, links made clickable), **4,000 characters** both ways ("Keep it under 4,000
  characters"); the transcript note in a ticket isn't capped by it. [§1h]
- Typing indicators both ways; no read receipts; no emoji picker (keyboard emoji work). [§1h]
- **Attachments** both ways, with the ticket rules. **50 MB a file** for every attachment (chat, web form, portal,
  ticket replies); still 10 per message. Shared with tickets, not copied (C1b). [§1h]
- **Card numbers** are masked to their last 4 digits before they are stored, always, both ways ("•••• •••• •••• 4242").
  [§1h]
- Macros insert public text only (CHT-09); typing "/" in the chat reply box searches them by name. [§1h]
- One built-in **"Ask for email"** form the agent can send into a chat. No other in-chat forms. [§1h]

## Offline form and pre-chat questions

- The widget is **offline** when no agent is Online (Away and Transfer only don't count); from Release 7, also outside
  business hours. [§1h]
- **Offline form**: name (optional, at most 100 characters), email (required), message (required, 4,000), then **up to 3
  custom fields** (Release 5; text or drop-down) the admin picks. Each custom field gets a "Customers can see and fill
  this in" switch; required on the form means required on the ticket; a drop-down choice sets the field and its tag
  (§1f), so Release 7 rules route by tag. Like the web form (§1g): "Check your email to send your message", held
  (`../web-form-and-held.md`) until confirmed, deleted after 7 days; signed-in or signed-identity customers skip it. It
  becomes a ticket with channel `chat_offline`. (Research, 22 Dec: Zendesk, Help Scout and Salesforce reuse the ticket's
  own custom fields on such forms.) [§1h]
- **Pre-chat form** (C2a): name and/or email as now, plus up to 3 customer-visible custom fields, picked separately.
  Answers are saved on the conversation and copied to its tickets. A pre-chat drop-down choice can name a **group** for
  chat routing. [§1h]
- Editable texts, at most 300 characters each: the **greeting** ("Hi! How can we help?") and the **offline line**
  ("We're away right now. Leave a message and we'll reply by email."). Every other automatic line has fixed wording.
  [§1h]
- No estimated wait or queue position: "An agent will be with you shortly". [§1h]

## Widget

- Look: brand colour; a **title** (default the workspace name, at most 40 characters); an optional square **logo**; the
  launcher bottom right (default) or bottom left. A setting hides the default launcher. No embedded mode. A live
  **preview** beside the settings. [§1h]
- **Domain allowlist**: optional, empty means any site; listed domains include their subdomains. [§1h]
- English only in Release 6, every widget string in one file. [§1h]
- Always shows "This chat is recorded.", with "Privacy notice" linking to the business's notice if the admin adds one.
  [§1h]
- "Powered by ChatNow" in the footer, linking to `chatnow.help`; the **Pro plan** can remove it (Go-live). [§1h]
- An unread count on the closed launcher; a soft sound for an agent message only when the widget is closed or the page
  is in the background. Neither can be turned off. [§1h]
- One widget per workspace (the same script on several sites). Agents' messages show their first name and an initial;
  photos when profile photos exist. [§1h]
- **JavaScript API**: `open`, `close`, `show`, `hide`, `identify(token)`, `prefill({ name, email })`, `setGroup(name)`,
  and the event `onUnreadChange(count)`. [§1h]
- **Signed identity** (IAM-08): `external_id` (required), `email`, `name`. A signed email links the chat to that
  customer automatically, or makes one: the one exception to C2b's "never auto-link". [§1h]

## Agents: status, offers, routing

- Statuses **Online / Transfer only / Away / Offline**. **Transfer only** gets no new chats from routing, only chats
  transferred to them by name or to their group; anyone can choose it (meant for team leads). Missing 2 offers in a row
  sets Away ("You missed 2 chats, so we set you to Away"); all ChatNow tabs closed beyond the 2-minute grace sets
  Offline. No idle Away. [§1h]
- **Offers**: Accept within 30 s, or Pass; then the next eligible agent (least busy, then longest idle); nobody gets it
  again until every other eligible agent has had it; repeated until accepted or ended. [§1h]
- **Take chat** on a waiting chat works above capacity; routing never goes over it. [§1h]
- **New-chat alert**: a sound at the offer and again at 15 s if not accepted; a browser notification when the tab isn't
  in front; "Alert sound" on/off in "Your details", on by default. [§1h]
- Open chats are **tabs across the top of the open-item pane** at 1,280 px, mixed with ticket tabs, each with the
  customer's name and an unread pill. [§1h]
- **Groups**: the admin picks the group that answers chat (default all agents); `setGroup` or a pre-chat choice can pick
  another. **Transfers** to an agent or a group with an optional note; the receiver gets an offer; the customer sees
  "You're being connected to another agent"; unaccepted, it goes back to Waiting in that group. A group transfer goes to
  its Online and Transfer-only members. [§1h]
- No inviting a colleague into a chat, no join or whisper, no supervisor screen: the Chats filter is the live list.
  [§1h]
- Customer panel: current page and pages viewed **during this chat**, browser, operating system, device type and country
  from the IP (the IP isn't shown). No "on the site now" list, no proactive messages. [§1h]

## Abuse

- Suspended customers (Release 3): offline messages from their email are held; a linked chat shows "Suspended customer".
  A **Block** button ends a chat and blocks that IP from the widget for 30 days; admins see and lift blocks in Settings.
  [§1h]
- The invisible bot check on the offline form only, and at most 100 new chats a minute per workspace. [§1h]

## Rating

- **Rating**: changeable while the ended chat is still in the widget (24-hour token); agents can't ask for it mid-chat.
  [§1h]

## Later

- **Release 7**: "offline" also outside business hours, with the offline line. [§1h]
- **Release 8**: "Show chat on your help centre", on by default. [§1h]
- **Release 10**: an admin can permanently delete a single conversation (C8d); card numbers masked in ticket messages.
  [§1h]
- **Release 11**: chat reports with C7a's core set, apart from ticket figures (C7b); the three conversation webhooks
  without message text. [§1h]
- **Go-live**: the Pro plan removes "Powered by ChatNow". [§1h]
- **After go-live**: a **conversations API** like Zendesk's, with the public API: customers, conversations,
  participants, messages (list, send, delete one), attachments, webhook management; no switchboards or channel
  integrations. Webhooks with message text (message, typing, read) come with it, opt-in per webhook. This replaces C1d's
  read-only API and keeps C11's opt-in. [§1h]

## From the first plan, where the above doesn't differ

- Widget: one script tag; launcher visible within 1 s; under 60 KB gzipped; no cookie banner needed (nothing stored
  before a visitor starts a chat, §1f); brand colour on launcher, header, visitor's own messages and main button; text
  on it white or black, whichever contrasts more (CHT-01, PRV-05, C16, C21). Widget uses the system font; the app uses
  Inter, self-hosted, with Space Grotesk for page titles (C15). [§3 Slice 7]
- A chat is a **conversation**, a separate object from a ticket; agents turn it into a ticket by hand only (C1a,
  CHT-11). One conversation can make several tickets; each gets the transcript as one read-only internal note; files are
  shared, not copied; tags and converting agent carry over (C1b, C1c). [§3 Slice 7]
- Pre-chat form off by default; admin picks name/email and whether required (C2a, CHT-02). Unnamed visitor shows as
  "Visitor" + short number. A typed email matching an existing customer is suggested to the agent, who confirms; never
  auto-linked; earlier chats from the same browser linked one by one (C2b, C2c), only within the 24-hour chat token
  (§1f). [§3 Slice 7]
- Routing: least busy, then longest idle; 30 s offers; capacity 1 to 10 per agent, default 3; Online / Away / Offline /
  Transfer only; Away gets no offers (C4, CHT-04, WS-05). Offline: the form creates a ticket (channel `chat_offline`),
  email required; 5 new chats or offline messages per IP per minute (CHT-08). [§3 Slice 7]
- Real time: agent-to-visitor under 500 ms p95; messages persisted before broadcast; ordered by sequence number; never
  lost or duplicated; reconnect grace 2 min agents, 10 min visitors (CHT-05, CHT-10). [§3 Slice 7]
- Resume after page change: chat token 24 h, stored only from the visitor's first message (CHT-03). Ended-by-agent chats
  do not resume on reload. [§3 Slice 7]
- An agent is alerted when a visitor message has waited 2 minutes (C5a, CHT-07). [§3 Slice 7]
- Shared inbox shows chats and tickets in one list, filter All / Chats / Tickets; a chat row shows "Waiting" with queue
  and wait time, or the agent who has it; unread count is a **pill** (WS-09, C3a, D90). [§3 Slice 7]
- Rating at end: three faces Great / Okay / Not good, optional comment up to 500 chars, on by default, score = % Great
  minus % Not good (C10b, CHT-12). Emailed transcript: admin setting, off by default, visitor ticks "Email me a copy"; 3
  per address per 24 h; never includes internal notes (C8a, CHT-13). [§3 Slice 7]
- SLAs and triggers apply to tickets only, not conversations (C6a, C6b). Macros in chat insert only public text
  (CHT-09). Signed visitor identity from the business's site: HMAC-SHA256, expires within 10 min (IAM-08). [§3 Slice 7]
- Notifications for assignment, mentions, new chats and SLA breaches within 2 s (WS-06). [§3 Slice 7]

## Not built, revisit only if customers ask

- Embedded widget; transcript download in the widget; several widgets per workspace; a "customers on the site now" list;
  proactive messages; WhatsApp and other social channels (after go-live at the earliest); estimated waits; read
  receipts; an emoji picker; inviting a colleague into a chat; join or whisper. [§1h]
