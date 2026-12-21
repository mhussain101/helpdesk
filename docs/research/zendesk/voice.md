# Zendesk Voice (formerly Talk): feature baseline for ChatNow

Date: 2026-12-21

Sources: Zendesk's public help centre (support.zendesk.com) and developer API reference
(developer.zendesk.com: Talk API, Talk Partner Edition API, the voice comment guide) only. No trial account, no
third-party sites. Every row cites its page; the links are collected at the end of this file. Everything is written in
our own words; API field names are listed as facts. A few pages were read only through a search engine's extract of
them; they are marked † in the Sources list. One page (the 2023 announcement of voice data locality for Europe and
Australia) returns "not authorised" even when signed in, so it is cited from its search extract only (†); the current
Regional Data Hosting Policy ([hc/data-hosting]) was read instead and covers the same point.

**Summary.** Zendesk Voice is a phone channel built into the agent workspace on top of Twilio. An admin buys or ports
**phone numbers** (local, national, mobile or toll-free; many countries need an address or an approved business
"regulatory bundle", and every UK number needs one since September 2024), or adds **digital lines** (a call button in a
web widget or mobile app, no published number), **SIP-IN lines** (bring your own carrier or an external AI agent) or
**external numbers** (outbound caller ID only). Each line carries its own routing (groups, an optional **IVR** phone tree
on Professional and up, a business-hours schedule), **greetings** (voicemail, available agents, wait, hold, IVR,
callback, recording consent), queue limits, **voicemail** (up to 2 minutes, transcribed), **overflow** to another
number, **callback from the queue** (press 2), **recording** (always, opt-in, opt-out or never; auto-delete after a set
period), wrap-up time and outbound permissions. Calls are offered to one agent at a time, longest-idle first, 30 seconds
each; omnichannel routing replaces that with queues and capacity. Agents take calls in a **call console** (browser via
WebRTC, or forwarded to their own phone), with accept/decline, mute, hold, transfer to agent, group or external number,
three-way conference, recording pause and wrap-up. Every answered call, outbound call and voicemail becomes a **ticket**
with a **voice comment** (numbers, duration, agent, location, recording player); unknown callers get a new user named
after their number. Around this sit real-time and historical reporting, listen and barge (Professional and up), SMS
(Zendesk Text, US-hosted only), AI transcripts and summaries (Copilot add-on), voice AI agents, and the Talk Partner
Edition API for third-party phone systems. Billing is per agent seat plus a monthly fee per number plus per-minute usage
(US example: $1 a month per number, $0.016 a minute inbound). Voice data can be hosted in the US, EEA or Australia, **not
the UK**. For ChatNow, voice is in neither `docs/ROADMAP.md` nor `docs/requirements/baseline.md`, so nearly every row is
"Owner to decide"; where voice would reuse a building block the roadmap already places, the row names that release. Of
the 172 features inventoried below, 126 are Owner to decide (grouped into the 33 questions in section 6), 22 are placed
by a shared building block (6 Release 6, 4 each Releases 7, 9 and 10, 1 each Releases 2, 4, 5 and 11) and 24 are Not
planned. Nothing is Built.

ChatNow column key: **Built** (done in Release 1/1b), **Release N (shared with …)** (voice would reuse a building block
the roadmap or baseline already places in that release; whether voice itself comes is still open), **Not planned**
(enterprise-only or contact-centre features outside a 2 to 25 agent product), **Owner to decide** (nothing in
`docs/ROADMAP.md` or `docs/requirements/baseline.md` settles it). Ticket-side details referred to below are in
[support.md](support.md); help-centre articles in [knowledge.md](knowledge.md).

---

## 2. Feature inventory

### 2.1 Plans, seats, roles and billing

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Voice on every Suite plan | Voice is part of Suite Team, Growth, Professional, Enterprise and Enterprise Plus; feature depth rises with plan (IVR, callback, recording consent, overflow, listen/barge on Professional and up). | Owner to decide | [hc/getting-started], [hc/plan-types] |
| Voice seat per agent | An admin ticks voice access on a team member and picks a voice role; agent and team-lead roles use a seat. | Owner to decide | [hc/roles] |
| Voice roles | Admin (settings, no calls, no seat), team lead (admin who can also take calls), agent (calls only). | Owner to decide | [hc/roles], [hc/browser-phone] |
| Admins can't take calls | A pure admin voice role can neither make nor receive calls. | Owner to decide | [hc/browser-phone] |
| Monthly number fee | Each active number has a monthly charge by country and type (US example $1); trial numbers keep charging until deleted; ported numbers still charge. | Owner to decide | [hc/pricing], [hc/getting-started] |
| Per-minute usage | Inbound, outbound (by destination), voicemail, recording, transcription and forwarding to agents' phones are billed per minute, rounded up; hold time counts. | Owner to decide | [hc/pricing], [hc/billing-faq] |
| Prepaid credit and auto-recharge | Pay as you go by card, or prepay credit (bonus credit on large prepayments, expires after a year); auto-recharge when the balance runs low. | Not planned | [hc/pricing], [hc/billing-faq], [hc/auto-recharge] |
| Usage charges page | Admin page with charges for a date range, the balance, and per-call and per-text cost history; CSV export. | Owner to decide | [hc/channel-settings], [hc/live-dashboard] |
| Legacy Talk plans | Lite, Team, Professional, Enterprise, Partner Edition as separate per-agent products (2017 to 2021). | Not planned | [hc/plan-types] |
| Trial limits | A trial gets one number, can't change or add numbers, can't port, can add digital lines. | Owner to decide | [hc/getting-started], [hc/add-lines], [hc/digital-line] |
| Network and headset guidance | 50 kbit/s per call, WebRTC browser, open TCP/UDP ports; analog or USB headsets recommended. | Owner to decide | [hc/getting-started] |

### 2.2 Numbers and lines

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Buy a number | Admin picks country and type, searches (anywhere in the number in US/Canada, from the start elsewhere, `*` wildcard), sees the monthly price, then buys. | Owner to decide | [hc/add-lines], [api/phone-numbers] |
| Number types | Local, national, mobile and toll-free, per country; toll-free is inbound only. | Owner to decide | [hc/getting-started], [hc/pricing], [hc/regulatory] |
| Vanity number search | Search by digit or letter pattern. | Owner to decide | [hc/add-lines], [api/phone-numbers] |
| Address requirement | Some countries need a business address (some within the number's area, some anywhere); stored on an Addresses tab and linked at purchase. | Owner to decide | [hc/add-lines], [api/addresses], [hc/regulatory] |
| Business verification (regulatory bundle) | Some countries need approved documents (dated within 3 months, up to 3 business days review) before a number can be bought or ported; a Business verification tab handles it. | Owner to decide | [hc/regulatory], [hc/channel-settings] |
| UK numbers | Every UK number needs an approved bundle (Ofcom, from 30 Sep 2024); not self-service, bought through Zendesk support. Local and national (+44 33) need a UK address; mobile (+44 7) and toll-free (+44 800/808) accept any address. | Owner to decide | [hc/regulatory] |
| EU numbers | Per-country rules, e.g. Ireland local needs an Eircode in the area; Germany needs a register extract and only GmbH/AG get mobiles; France splits local, national, mobile, toll-free and special types; Netherlands mobile and toll-free need nothing. | Owner to decide | [hc/regulatory] |
| Special-purpose number types | France's "polyvalent" and "technical platform" numbers, Spain's outbound-only commercial-calls numbers. | Not planned | [hc/regulatory] |
| Port a number in | Move an existing number to Zendesk/Twilio: letter of authorisation, recent bill, regulatory documents; US/Canada 1 to 4 weeks, others 6+ weeks; paid accounts only. | Owner to decide | [hc/porting], [hc/getting-started] |
| Port a number out | The new carrier requests it; Zendesk approves within 24 hours if the account is in good standing. | Owner to decide | [hc/porting] |
| Forward an existing number | Keep the old carrier and forward its calls to a Zendesk number. | Owner to decide | [hc/getting-started], [hc/porting] |
| External number (caller ID) | Verify an outside number by a call and code, then use it only as outbound caller ID (Professional and up); not with data hosted outside the US. | Owner to decide | [hc/add-lines], [hc/data-hosting] |
| Digital line | A line with no phone number, reached from a call button in a web widget or mobile app; nickname required; no monthly charge, usage only. | Owner to decide | [hc/digital-line], [hc/line-types] |
| Digital line per brand | Turning messaging on creates a digital line for each brand automatically. | Owner to decide | [hc/digital-line] |
| Call button on a website | A link or button on the business's site starts a browser call through the messaging widget, onto a digital line. | Owner to decide | [hc/voice-api-messaging] |
| "Call us" / "Request a callback" in the classic widget | The classic web widget can show a number, a callback form or both, only while agents in the group are online, optionally with average wait time (Professional and up). | Owner to decide | [hc/widget-classic] |
| Call button in a mobile app | Embedded voice in a mobile SDK, onto a digital line. | Owner to decide | [hc/getting-started], [hc/digital-line] |
| SIP-IN line (bring your own carrier) | Calls arrive over SIP from your own carrier or an external AI agent or IVR, avoiding phone-network forwarding charges; G.711 codecs; optional TLS/SRTP; IP allow list; no outbound of its own. | Not planned | [hc/sip-in], [hc/line-types], [hc/line-settings] |
| Talk Partner Edition | Use a third-party phone system inside Zendesk: screen-pop tickets and profiles, standard call records, voice comments, voicemail tickets (Marketplace apps or own build). | Owner to decide | [hc/tpe], [api/tpe-intro], [api/tpe-basics], [api/tpe-calls] |
| Voice comments without Talk | Any integration can add a voice comment (with a link to a hosted recording) to a ticket through the Tickets API; no Talk account needed. | Owner to decide | [api/voice-comments] |
| Contact Center | A separate Zendesk product built on Amazon Connect, with its own agent interface, statuses and monitoring. | Not planned | [hc/data-hosting], [hc/voice-ai], [hc/outbound-cc] |
| Line nickname | Name shown to agents on incoming calls and in reports. | Owner to decide | [hc/line-settings], [api/phone-numbers] |
| Line brand | Calls on a number carry that brand on their tickets (not on Suite Team). | Not planned | [hc/line-settings] |
| Line priority | Calls on a priority line jump the queue; with omnichannel routing their tickets get High priority instead. | Owner to decide | [hc/line-settings], [api/phone-numbers] |
| Bulk line changes | Select several lines to turn outbound on/off or set/remove priority. | Owner to decide | [hc/line-settings] |
| Delete a line | From the line's menu (not during a trial); a deleted number can be reinstated within 72 hours via support. | Owner to decide | [hc/line-settings] |
| Failover number | During a Zendesk outage, an admin manually sends all incoming calls to an outside number for up to 24 hours. | Owner to decide | [hc/line-settings], [hc/plan-types] |
| Emergency calling | Agents can dial emergency services from a number in the same country (US, Canada, UK incl. 101/111, Australia, Ireland, France, Germany, Austria); US/Canada numbers can register an emergency address. | Owner to decide | [hc/emergency], [api/phone-numbers] |
| Spam-flag remediation | Zendesk can register outbound numbers under STIR/SHAKEN to reduce "spam likely" labels. | Not planned | [hc/stir-shaken] |

### 2.3 Inbound calls: greetings, queue, voicemail, routing

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Default greetings | Built-in greetings in English and Japanese. | Owner to decide | [hc/greetings] |
| Custom greetings | Upload MP3/WAV up to 10 MB (no album art) or record in the browser; as many as needed; admins only. | Owner to decide | [hc/greetings], [api/greetings] |
| Greeting types | Voicemail, available agents (voicemail on / off versions), wait, hold, IVR, callback, callback confirmation, recording opt-in, recording opt-out. | Owner to decide | [hc/greetings], [hc/line-settings] |
| Greeting order | Available agents (or IVR) first, then consent and callback prompts, then the average-wait message, then the wait music. | Owner to decide | [hc/greeting-order] |
| Average wait time message | Tells queued callers the current average wait, played once if it is over 2 minutes; language per line (Professional and up). | Owner to decide | [hc/line-settings], [hc/greeting-order] |
| Maximum queue size | How many calls may wait before new ones go to voicemail or overflow: up to 15 on Team, 50 on Professional and up (750 / 1,500 with omnichannel routing). | Owner to decide | [hc/general-settings], [api/phone-numbers] |
| Maximum queue wait time | After 1 to 20 minutes (60 on Enterprise) the caller goes to voicemail, or hears a greeting and is cut off if voicemail is off; ignored after a transfer. | Owner to decide | [hc/general-settings] |
| Press 1 for voicemail | While queued a caller can press 1 to leave a voicemail instead of waiting. | Owner to decide | [hc/voicemail], [hc/general-settings] |
| Voicemail | On by default per line; up to 2 minutes; each voicemail makes a ticket with the recording attached; separate on/off outside business hours. | Owner to decide | [hc/voicemail], [hc/calls-tickets] |
| Voicemail transcription | Voicemail text added to the ticket (languages: see section 7, docs disagree). | Owner to decide | [hc/voicemail], [hc/getting-started], [hc/voicemail-transcription] |
| Voicemail auto-delete | Voicemail recordings deleted after a chosen period (1 day to 2 years) or never; the transcription stays. | Release 10 (shared with retention, PRV-03) | [hc/voicemail], [api/phone-numbers] |
| Voicemail off on outbound numbers | Stop people leaving messages on numbers no one watches. | Owner to decide | [hc/outbound] |
| Business-hours schedule per line | A line routes only during its schedule or always; calls already queued at closing wait out the maximum wait time. | Release 7 (shared with business hours, ADM-05; see [support.md §2.9](support.md#29-slas-business-hours-holidays)) | [hc/bh-routing] |
| Holidays | Holidays on the schedule count as closed; up to two years ahead. | Release 7 (shared with business hours and holidays, ADM-05) | [hc/schedules] |
| Several schedules | Different schedules for different lines (Enterprise). | Not planned | [hc/bh-routing] |
| Group routing | A line routes to all agents, one group, or several with a default group; voicemails go to the default group. | Release 4 (shared with groups, ADM-01) | [hc/group-routing] |
| One-at-a-time offering | A call is offered to one agent at a time, never to all at once. | Release 6 (shared with chat routing, C4) | [hc/how-routed] |
| Longest-idle first | Calls go to the online agent longest since their last answered call; an outbound call resets that clock. | Release 6 (shared with chat routing, C4) | [hc/how-routed] |
| Offer time limit | Each offer lasts 30 seconds by default (15 s to 2 min on Enterprise), then moves to the next agent; all decline or miss → voicemail. | Release 6 (shared with chat routing: 30 s offers, C4) | [hc/how-routed], [hc/line-settings] |
| Auto-accept | Calls connect on their own immediately or after 5 or 10 seconds; the agent can't decline. | Owner to decide | [hc/line-settings], [api/phone-numbers] |
| IVR phone tree | Single or multi-level menus; each key (or "Default") routes to a group, voicemail, an outside number, another menu, or text-back (Professional and up); not on digital lines. | Owner to decide | [hc/ivr], [api/ivrs] |
| IVR repeat and invalid input | The menu greeting repeats 3 times by default; no key or 4 wrong keys take the default route, or hang up if none. | Owner to decide | [hc/ivr] |
| IVR tags | With omnichannel routing a key press can add tags to the ticket (up to 100 characters). | Owner to decide | [hc/ivr], [hc/how-routed] |
| IVR to outside number | Forwarded calls are charged and not recorded or ticketed. | Owner to decide | [hc/ivr], [hc/recording-options] |
| Text-back from IVR | A key ends the call and continues by SMS. | Owner to decide | [hc/ivr], [api/stats] |
| Overflow number | When no agent or voicemail can take the call (all offline/declined, queue full or wait exceeded), forward it to another number, with separate numbers inside and outside hours; not with voicemail on (Professional and up). | Owner to decide | [hc/overflow] |
| Overflow ticket | Overflow to an outside number makes a ticket tagged `call_overflow`; billed as normal calls. | Owner to decide | [hc/overflow] |
| Forwarding caller ID | Calls forwarded by IVR or overflow show the caller's number, the line's number, or the line's number only for anonymous callers. | Owner to decide | [hc/line-settings], [api/phone-numbers] |
| Callback from the queue | A queued caller presses 2, then 1 (this number), 2 (another E.164 number) or 3 (keep waiting); keeps their place; needs at least one agent Online or Away (Professional and up). | Owner to decide | [hc/callback] |
| Callback offered to agents | Requests ring all agents for up to 60 minutes; Call or Decline; on accept a ticket with an internal note; no auto-redial. | Owner to decide | [hc/callback] |
| Callback not taken | All decline or 60 minutes pass → request cancelled and a "Callback" ticket created. | Owner to decide | [hc/callback] |
| Duplicate callbacks | Ignored without omnichannel routing; each makes a ticket with it. | Owner to decide | [hc/callback] |
| Callback by API or widget | Create a callback request from code (30 per 10 minutes) or the classic widget form. | Owner to decide | [api/callbacks], [hc/widget-classic] |
| Ticket for abandoned calls | Calls abandoned in queue, IVR or voicemail make a ticket if a callback number exists (default off; always on with omnichannel routing). | Owner to decide | [hc/line-settings], [hc/calls-tickets] |
| Agent confirmation when forwarding | An agent answering on a forwarded phone must press a key, so personal voicemail doesn't swallow the call. | Owner to decide | [hc/general-settings], [hc/browser-phone] |
| Blocked numbers | Block one E.164 number, "Anonymous", or numbers starting/ending with a pattern; immediate; not on SIP-IN (Professional and up). | Owner to decide | [hc/blocking] |
| Omnichannel routing for calls | Queues, skills and capacity across channels; the call is offered again and again until accepted or the wait runs out; default for Suite accounts since 11 Dec 2024. | Release 6 (shared with chat routing; capacity 1 to 10, C4) | [hc/how-routed], [hc/ocr], [hc/group-routing] |
| Ticket on entering the queue | With omnichannel routing a ticket exists as soon as a call is queued. | Owner to decide | [hc/calls-tickets] |
| Turn the channel off | One switch disables voice; switching it on again reactivates it. | Owner to decide | [hc/general-settings] |

### 2.4 Agent experience

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Call console | Pops up top right of the workspace on an incoming call with a ringtone; also opened from the call icon in the top bar. | Owner to decide | [hc/answering], [hc/receiving-placing] |
| Agent states | Online (offered calls), Away (not offered, calls queue), Transfers only (agent transfers only, can still call out), Offline (no calls); set by hand. | Release 6 (shared with Online / Away / Offline, C4, WS-05) | [hc/agent-state], [api/availabilities] |
| Unified agent status | With omnichannel routing one status covers all channels; admins may add custom statuses. | Release 6 (shared with chat status, WS-05) | [hc/unified-status], [hc/how-routed] |
| Admin sets an agent's state | From the dashboard, unless omnichannel routing is on. | Owner to decide | [hc/agent-state], [hc/talk-dashboard] |
| Answer in the browser | WebRTC calls in a supported browser. | Owner to decide | [hc/browser-phone], [hc/getting-started] |
| Forward to the agent's phone | Agent adds a forwarding number (with extension or key presses) in their profile and chooses "phone"; billed at local rates. | Owner to decide | [hc/browser-phone], [hc/pricing] |
| Ringtone settings | Pick the ringing device and tone/volume (can't be muted). | Owner to decide | [hc/answering] |
| Caller shown on ring | A known caller shows name and organisation. | Owner to decide | [hc/answering] |
| Accept / decline | Accept, or decline (the call goes back to the queue); an unanswered offer adds 30 seconds for the caller. | Owner to decide | [hc/answering], [hc/receiving-placing] |
| Ticket opens on accept | Accepting starts recording and creates and opens a ticket. | Owner to decide | [hc/receiving-placing], [hc/calls-tickets] |
| Caller card | "User" button shows the caller's essentials card and interaction history. | Owner to decide | [hc/receiving-placing] |
| Call bar on the ticket | Mute, hold, transfer, end, and a call timer in the ticket. | Owner to decide | [hc/receiving-placing] |
| Hold | Caller hears hold music; agent hears a beep every 15 seconds; hold time isn't recorded. | Owner to decide | [hc/hold-mute], [hc/recording-options] |
| Mute | Agent's microphone off. | Owner to decide | [hc/hold-mute] |
| Update the ticket during the call | Add comments and change fields while talking. | Owner to decide | [hc/calls-tickets] |
| Transfer to an agent | Agent talks to the colleague first (caller on hold), then transfers; ticket reassigns; a note is added. | Owner to decide | [hc/transfer] |
| Transfer to a group | Call joins that group's queue. | Owner to decide | [hc/transfer] |
| Transfer to an outside number | Dial with country code, introduce the caller, then transfer; both legs charged; needs an outbound-enabled number. | Owner to decide | [hc/transfer] |
| Three-way conference | Add a consulted agent, customer or outside number; at most three callers; leave or end for all (Professional and up). | Owner to decide | [hc/conference] |
| Wrap-up | After a call the agent stays out of routing to finish the ticket; unlimited by default, or 10 seconds to 20 minutes (Professional and up); can be off. | Owner to decide | [hc/line-settings], [hc/wrap-up] |
| Outbound from the dialer | Dial a number or search a user; choose a line; Zendesk rings the agent's phone first if they use forwarding; new ticket. | Owner to decide | [hc/outbound] |
| Click to call from a ticket | Pick "Call" in the composer's channel menu on any non-closed ticket; the call is added to that ticket; line chosen by the ticket's brand. | Owner to decide | [hc/outbound], [hc/receiving-placing] |
| Click to call from a profile | Click the phone number on a user's profile. | Release 2 (shared with the customer's optional phone, §1d) | [hc/outbound] |
| Outbound in any state | Agents can call out whether Online, Away, Offline or Transfers only. | Owner to decide | [hc/outbound] |
| Caller ID choice | Agent picks from outbound-enabled lines; default is the last used; admins limit lines to groups or leave one enabled for a standard caller ID. | Owner to decide | [hc/outbound], [hc/outbound-callerid] |
| International calling | Outbound to other countries must be switched on by Zendesk support. | Owner to decide | [hc/add-lines], [hc/text] |
| Mobile apps | States (not Transfers only) can be set in the Support iOS/Android apps. | Owner to decide | [hc/agent-state] |
| Return a callback | Callback requests appear in the console like calls: Call or Decline. | Owner to decide | [hc/callback] |
| Unknown caller | A new user named with the caller's number is created and made requester; agents then fix the requester and delete the stray user. | Owner to decide | [hc/unknown-callers], [hc/calls-tickets] |
| Digital line caller | Shows as an unknown caller unless authenticated in messaging with an earlier ticket. | Owner to decide | [hc/unknown-callers], [hc/voice-api-messaging] |
| Merge a call ticket | A call about an existing issue: finish, then merge the new ticket into the old one. | Release 5 (shared with merge tickets, TKT-07) | [hc/calls-tickets] |
| Phones move on user merge | Merging users moves phone numbers to the kept user. | Owner to decide | [hc/calls-tickets] |
| Live call transcript | A transcript panel under the call controls with speakers and timestamps; Copilot add-on. | Release 9 (shared with AI assist) | [hc/live-transcripts] |
| Real-time AI suggestions | AI suggestions while on a call. | Not planned | [hc/real-time-ai] |

### 2.5 Calls on the ticket

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| When a ticket is made | Accepted inbound call, answered outbound call, voicemail, AI agent connection, queued call (omnichannel), overflow to outside number; abandoned calls by setting. | Owner to decide | [hc/calls-tickets] |
| No ticket for calls from a ticket | Calling out from a ticket adds to it instead. | Owner to decide | [hc/calls-tickets], [hc/outbound] |
| Can't turn ticket creation off | A trigger can solve them on creation instead. | Owner to decide | [hc/calls-tickets] |
| Voice comment | Call details in the conversation: from/to numbers, time, duration, caller and agent names, location, recording player. | Owner to decide | [hc/calls-tickets], [api/voice-comments] |
| Recording-consent result | The call details show whether the caller opted in or out. | Owner to decide | [hc/recording-consent] |
| Transcript and summary on the ticket | After a recorded call, an AI transcript and summary added as an internal note or a collapsible private comment (Copilot add-on). | Release 9 (shared with AI-03 summaries) | [hc/transcription-faq] |
| Channel "phone call" | Voice tickets carry via 44 (voicemail), 45 (inbound) or 46 (outbound); triggers can condition on phone channel. | Release 7 (shared with triggers, RUL-03) | [api/tpe-basics], [hc/calls-tickets] |
| Transfer and conference notes | Notes on the ticket when a call is transferred or a third party is added. | Owner to decide | [hc/transfer], [hc/conference] |
| Public recordings | One setting lets requesters hear live-call recordings on their own tickets. | Owner to decide | [hc/general-settings], [hc/recording-faq] |
| Screen pop (partner) | A third-party phone system opens a ticket or user profile in a given agent's browser. | Owner to decide | [api/tpe-basics] |
| CSAT after a call | No rating by phone; a satisfaction survey can be sent on the call's ticket (needs an email on the profile). | Release 7 (shared with satisfaction surveys) | [hc/csat-voice] |

### 2.6 Recording and AI

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Record calls per line | Always record (in and out), caller must opt in (press 3; outbound not recorded), caller must opt out (press 3; outbound recorded), never. | Owner to decide | [hc/recording-options], [hc/recording-consent] |
| Consent greetings | Default or custom opt-in/opt-out prompts; with IVR, a custom IVR greeting must mention press 3; digital lines use a widget check box. | Owner to decide | [hc/recording-consent], [hc/greetings] |
| Voicemails always recorded | Regardless of the recording setting. | Owner to decide | [hc/recording-consent] |
| Agent pause/resume | If allowed on the line, agents pause and resume recording from the console or ticket bar; both sides hear a beep (Professional and up). | Owner to decide | [hc/recording-options], [hc/pause-recording] |
| Stop recording on outside transfer | Option to stop once the call goes to an outside number. | Owner to decide | [hc/recording-options] |
| Not recorded | Queue hold, warm-transfer consultations, IVR to outside number, paused parts, opted-out calls. | Owner to decide | [hc/recording-options] |
| Recording beep | Callers hear a beep when recording starts. | Owner to decide | [hc/recording-faq] |
| Recording storage | Recorded by Twilio, copied to Zendesk's AWS storage, encrypted at rest, mono; doesn't count against storage limits. | Owner to decide | [hc/recording-faq] |
| Recording auto-delete | Per line: never, or 1 day to 2 years; applies retroactively; can't be recovered. | Release 10 (shared with retention, PRV-03) | [hc/recording-faq], [api/phone-numbers] |
| Delete one recording | Admins only, from the ticket ("recording not available" remains) or by API (call, voicemail or both); permanent; can't be disabled. | Release 10 (shared with redaction and erasure) | [hc/recording-options], [api/recordings], [hc/privacy] |
| Download a recording | Save from the ticket or use the recording URL. | Owner to decide | [hc/recording-options] |
| Post-call transcription | Transcripts of recorded calls, language detected automatically; $0.01 a minute. | Release 9 (shared with AI assist) | [hc/transcription-faq], [hc/pricing] |
| Call summaries | AI summary in the handling agent's profile language. | Release 9 (shared with AI-03 summaries) | [hc/transcription-faq], [hc/language-support] |
| Transcript redaction | Automatic PII/PCI redaction of transcripts needs a privacy add-on; audio can't be redacted. | Owner to decide | [hc/transcription-faq] |
| Transcripts for QA | Send transcripts and summaries to Zendesk QA. | Not planned | [hc/general-settings], [hc/transcription-faq] |
| Voice QA | QA flag per number. | Not planned | [api/phone-numbers], [hc/general-settings] |
| Voice AI agent | An AI agent answers first, resolves or hands to a human with transcript and summary; consumes automated resolutions; per-minute connection fee. | Owner to decide (a customer-facing AI agent; see ai-agents.md question 1) | [hc/voice-ai], [hc/pricing], [hc/routing-howto] |
| Call quality insights | Collects latency, jitter, packet loss and silence data (default off). | Not planned | [hc/general-settings], [api/exports] |

### 2.7 Text (SMS) where Voice provides it

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Text on a voice number | Turn on Text for an SMS-capable number; inbound texts make tickets; public replies go back by SMS. | Owner to decide | [hc/text], [hc/line-settings] |
| SMS limits | 160 characters (longer split into 153-character parts); 250 simultaneous per number; no short codes or sender IDs. | Owner to decide | [hc/text] |
| Text notifications by trigger | Triggers send outbound texts (e.g. receipt or agent alert). | Owner to decide | [hc/text] |
| MMS | Inbound MMS on US local numbers only. | Not planned | [hc/text] |
| US A2P 10DLC | US businesses must register or texts are blocked. | Not planned | [hc/text] |
| International texting | Off by default; via support. | Owner to decide | [hc/text] |
| Text data US-only | SMS content and numbers can only be hosted in the US. | Owner to decide | [hc/data-hosting] |

### 2.8 Monitoring and reporting

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Talk dashboard: current queue | Live calls waiting, callbacks waiting, agents online, average and longest wait. | Owner to decide | [hc/talk-dashboard], [api/stats] |
| Talk dashboard: today's overview | Account metrics midnight to midnight in the account time zone; compare two on a graph. | Release 11 (shared with reports) | [hc/talk-dashboard], [api/stats] |
| Talk dashboard: agent activity | Per agent state, calls accepted/declined/missed, talk and wrap-up time; filter by group. | Owner to decide | [hc/talk-dashboard], [api/stats] |
| Live calls dashboard | Each live call with agent, group, direction, caller, ticket and duration (Professional and up). | Not planned | [hc/live-dashboard] |
| Listen in | Silent monitoring; one listener per call. | Not planned | [hc/live-dashboard] |
| Barge in | Join the call audibly (beep); one at a time; agent must stay on. | Not planned | [hc/live-dashboard] |
| Monitoring audit export | CSV of who monitored what, emailed. | Not planned | [hc/live-dashboard], [hc/privacy] |
| Call history export | CSV of calls for a date range from History. | Owner to decide | [hc/privacy], [hc/channel-settings] |
| Explore voice dataset | Historical reports on volume, completion, abandonment, call types, quality, transfers, IVR, recording, wait/answer/talk/hold/wrap-up times (Professional and up). | Not planned | [hc/explore-metrics] |
| Real-time Explore dashboards | Live performance by channel and incoming-ticket dashboards include voice queues and agent availability. | Not planned | [hc/live-dashboard-explore] |
| Stats API | Account overview, agents activity, agents overview, current queue; extra metrics on Professional and up. | Owner to decide | [api/stats] |
| Incremental call and leg export | Every call and each leg with timings, outcome, consent, IVR path, charges and quality. | Owner to decide | [api/exports] |
| Partner call records | Third-party systems store calls as standard call objects; Explore shows ticket data only. | Owner to decide | [api/tpe-calls], [hc/tpe] |

### 2.9 Security, compliance and privacy

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Recording law notice | Zendesk puts compliance on the customer: some places need caller and/or agent consent; turning recording on asserts you have it; agents must tell callers on outbound calls. | Owner to decide | [hc/recording-options], [hc/recording-faq], [hc/recording-consent] |
| Monitoring notice | Greetings should warn of monitoring as local rules require. | Not planned | [hc/live-dashboard] |
| PCI by manual pause | Only manual pause/resume is documented; no automatic pause; audio can't be redacted, so delete the recording. | Owner to decide | [hc/pause-recording], [hc/transcription-faq] |
| Erasure of a caller | Delete personal data from voice tickets, then the user: scrubs their number from call and text history, CSV exports, Twilio and analytics; recordings in deleted tickets hard-deleted after 7 days. | Release 10 (shared with erasure, PRV-02) | [hc/privacy] |
| Recording deletion audit | Enterprise audit log records who deleted a recording. | Not planned | [hc/privacy] |
| Voice data region | Call logs, recordings and voicemails can be hosted in US, EEA or Australia; not the UK; not moved on a region change. | Owner to decide | [hc/data-hosting], [hc/data-locality-announce] |
| AI vendors | Transcription and summaries use Deepgram and OpenAI's enterprise service, which don't train on inputs. | Owner to decide | [hc/transcription-faq] |
| Telephony provider | Twilio carries calls, stores the first copy of recordings and is scrubbed on erasure. | Owner to decide | [hc/getting-started], [hc/recording-faq], [hc/privacy] |
| SIP-IN secure media | TLS signalling and SRTP audio per SIP-IN line. | Not planned | [hc/line-settings], [hc/sip-in] |
| Emergency calling caveats | Internet calling can fail in outages; use traditional phones for emergencies where possible. | Owner to decide | [hc/emergency] |

---

## 3. Objects and fields

API names as they appear in Zendesk's reference. "RO" = read-only. Where a page shows a field only in an example, the
Notes say so.

### 3.1 Phone number (line)

Endpoint `/api/v2/channels/voice/phone_numbers` (list, search available, show, create from a search token, update,
delete; agents only; list and search not on trials) ([api/phone-numbers]). Screen: Admin Center > Channels > Talk and
email > Talk > Lines.

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| `id` | integer RO | | | [api/phone-numbers] |
| `number` | string RO | digits | | [api/phone-numbers] |
| `display_number` | string RO | formatted | Lines list | [api/phone-numbers] |
| `country_code` | string RO | ISO code | | [api/phone-numbers] |
| `location` | string RO | state or city | | [api/phone-numbers] |
| `toll_free` | boolean RO | | | [api/phone-numbers] |
| `external` | boolean RO | | true for an outbound-only caller ID | [api/phone-numbers] |
| `line_type` | string | `phone`, `digital` | `sip` appears in call exports | [api/phone-numbers], [api/exports] |
| `nickname` | string | | Shown on incoming calls; required for digital lines | [api/phone-numbers], [hc/line-settings] |
| `name` | string RO | nickname, else number | | [api/phone-numbers] |
| `token` | string | from a search result | Write on create only | [api/phone-numbers] |
| `capabilities` | object | `sms`, `mms`, `voice`, `emergency_address` booleans | | [api/phone-numbers] |
| `brand_id` | integer | | Line brand (not Suite Team) | [api/phone-numbers], [hc/line-settings] |
| `default_group_id` | integer | | Routing tab; writable on most plans | [api/phone-numbers] |
| `group_ids` | array | | Only the first is used with omnichannel routing | [api/phone-numbers] |
| `ivr_id` | integer | | Routing tab: "Enable IVR?" | [api/phone-numbers], [hc/ivr] |
| `schedule_id` | integer | | Routing tab: schedule | [api/phone-numbers], [hc/bh-routing] |
| `greeting_ids` | array | | Custom greetings | [api/phone-numbers] |
| `default_greeting_ids` | array RO | | System greetings in use | [api/phone-numbers] |
| `categorised_greetings`, `categorised_greetings_with_sub_settings` | object RO | | Greetings by category | [api/phone-numbers] |
| `recorded` | boolean | | Call recording tab | [api/phone-numbers] |
| `call_recording_consent` | string | `always`, `opt_in`, `opt_out`, `never` | Values from the call export | [api/phone-numbers], [api/exports] |
| `transcription` | boolean | | Voicemail transcription | [api/phone-numbers] |
| `outbound_enabled` | boolean | | Default on in the UI | [api/phone-numbers], [hc/line-settings] |
| `voice_enabled` | boolean | | | [api/phone-numbers] |
| `sms_enabled`, `sms_group_id` | boolean, integer | | Text on this number and its group | [api/phone-numbers] |
| `priority` | integer | | Priority line | [api/phone-numbers], [hc/line-settings] |
| `failover_number` | string | E.164, not a Zendesk number | Up to 24 hours, manual | [api/phone-numbers], [hc/line-settings] |
| `ai_agent_enabled`, `bot_id` | boolean RO, string RO | | Voice AI agent on the line | [api/phone-numbers] |
| `post_call_voice_ai_enabled` | boolean | | AI after calls | [api/phone-numbers] |
| `voice_qa_enabled` | boolean | | | [api/phone-numbers] |
| `created_at` | string RO | | | [api/phone-numbers] |

Search-available results also carry `price` (monthly cost) and `address_requirements` (`none`, `local`, `any`,
`foreign`); numbers needing an address take an `address_sid`; numbers needing a verified business can't be bought
through the API ([api/phone-numbers]).

### 3.2 Phone number settings (`include=settings`)

All writable, all optional ([api/phone-numbers]). Screen: the line's tabs (general settings, voicemail, routing,
overflow, callback, call recording) ([hc/digital-line], [hc/line-settings]).

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| `allow_outbound_calls` | boolean | | Callbacks still work when off | [api/phone-numbers], [hc/line-settings] |
| `all_groups_access_enabled` | boolean | | true ignores the list below | [api/phone-numbers] |
| `outbound_calls_group_ids` | array | | "Who can make outbound calls" | [api/phone-numbers], [hc/line-settings] |
| `auto_accept_enabled` | boolean | | Only if the account has the feature | [api/phone-numbers] |
| `auto_accept_time` | integer | 0, 5, 10 (15, 20 behind a flag) seconds | Must be below the offer time | [api/phone-numbers] |
| `call_offering_duration` | integer | 15 s to 2 min, default 30 (UI) | Enterprise only (UI) | [api/phone-numbers], [hc/line-settings] |
| `average_wait_time_message_enabled` | boolean | | Professional and up | [api/phone-numbers], [hc/line-settings] |
| `callback_from_queue` | boolean | | Callback tab | [api/phone-numbers], [hc/callback] |
| `callback_locale` | string | ISO 639-1 | Language of the number read-back after pressing 2 | [api/phone-numbers], [hc/callback] |
| `call_recording_delete_after` | string | `never`, `1.days`, `1.weeks`, `2.weeks`, `1.months`, `2.months`, `3.months`, `6.months`, `1.years`, `2.years` | Call recording tab | [api/phone-numbers] |
| `voicemail_recording_delete_after` | string | same values | Voicemail tab | [api/phone-numbers] |
| `create_ticket_for_abandoned_calls` | boolean | default off (UI) | Professional and up; n/a with omnichannel | [api/phone-numbers], [hc/line-settings] |
| `dequeue_retry_if_attempted` | boolean | | Drop the call from the queue after a retry | [api/phone-numbers] |
| `forwarding_caller_id` | string | `caller_number` (default), `talk_number`, `talk_number_for_anonymous` | IVR and overflow forwards | [api/phone-numbers] |
| `maximum_queue_size` | integer | plan caps in §2.3 | Extra calls go to voicemail | [api/phone-numbers], [hc/general-settings] |
| `maximum_queue_wait_time` | integer | minutes; 1 to 20 (60 Enterprise) | | [api/phone-numbers], [hc/general-settings] |
| `overflow_number` | object | `enabled`, `number` | Overflow tab | [api/phone-numbers], [hc/overflow] |
| `priority` | integer | | | [api/phone-numbers] |
| `voicemail` | boolean | default on (UI) | | [api/phone-numbers], [hc/voicemail] |
| `voicemail_outside_business_hours` | boolean | | | [api/phone-numbers] |
| `wrap_up_enabled` | boolean | | | [api/phone-numbers] |
| `wrap_up_time_limit` | integer | seconds; 10 s to 20 min or no limit (UI) | Professional and up | [api/phone-numbers], [hc/line-settings] |

### 3.3 Lines (all types)

`GET /api/v2/channels/voice/lines` lists phone and digital lines together; no property table, only an example
([api/lines]). A digital line in the example carries `brand_id`, `call_recording_consent`, `default_group_id`,
`greeting_ids`, `group_ids`, `id`, `line_id`, `line_type`, `nickname`, `recorded`, `transcription` and greeting
categories; a phone line adds number, country, location, capabilities, `external`, `toll_free`, `sms_group_id`. SIP-IN
lines can't be created by API ([hc/sip-in]).

### 3.4 Address

Endpoint `/api/v2/channels/voice/addresses` (CRUD, agents). Screen: Addresses tab ([api/addresses]).

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `id` | integer RO | | | [api/addresses] |
| `name` | string | required | Business name | [api/addresses] |
| `street` | string | required | No PO box where a local address is needed | [api/addresses], [hc/regulatory] |
| `city` | string | required | | [api/addresses] |
| `zip` | string | required | | [api/addresses] |
| `province` | string | required | | [api/addresses] |
| `state` | string | optional | | [api/addresses] |
| `country_code` | string | required, ISO | | [api/addresses] |
| `provider_reference` | string | | Passed as `address_sid` when buying a number | [api/addresses], [api/phone-numbers] |

### 3.5 Greeting and greeting category

Endpoints `/api/v2/channels/voice/greetings` (CRUD, upload) and `/greeting_categories` (agents) ([api/greetings]).
Screen: Greetings tab; admins only edit ([hc/greetings]).

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `id` | integer RO | | | [api/greetings] |
| `name` | string | required | | [api/greetings] |
| `category_id` | integer | required, create only | Examples show 1 voicemail, 2 available; the help centre lists 9 types (§2.3) | [api/greetings], [hc/greetings] |
| `audio_name` | string | | | [api/greetings] |
| `audio_url` | string | | | [api/greetings] |
| `upload_id` | integer | | Multipart field `greeting[upload_attributes][uploaded_data]`; MP3 or WAV, 10 MB | [api/greetings], [hc/greetings] |
| `active` | boolean RO | | true if any number uses it | [api/greetings] |
| `default` | boolean RO | | System greeting | [api/greetings] |
| `default_lang` | boolean | | | [api/greetings] |
| `has_sub_settings` | boolean | | | [api/greetings] |
| `pending` | boolean | | | [api/greetings] |
| `phone_number_ids` | array | | Numbers using it | [api/greetings] |
| `ivr_ids` | array | | IVRs using it | [api/greetings] |

### 3.6 IVR, IVR menu, IVR route

Endpoint `/api/v2/channels/voice/ivr` (CRUD, agents) ([api/ivrs]). Screen: IVR tab ([hc/ivr]).

| Object.field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| IVR `id` | integer RO | | | [api/ivrs] |
| IVR `name` | string | | | [api/ivrs] |
| IVR `menus` | array | | No documented limit on menus or levels | [api/ivrs], [hc/ivr] |
| IVR `phone_number_ids` / `phone_number_names` | array / array RO | | | [api/ivrs] |
| IVR `sip_line_ids` / `sip_line_names` | array / array RO | | | [api/ivrs] |
| Menu `id`, `name`, `default`, `greeting_id`, `routes` | example only | | Each menu needs an IVR greeting; plays 3 times by default | [api/ivrs], [hc/ivr] |
| Route `keypress` | example only | a key or "Default" | Full key set not documented | [api/ivrs], [hc/ivr] |
| Route `action` | example only | help centre: group, voicemail, number, menu, text back; call export adds `phone_number`, `textback`, `invalid` | | [api/ivrs], [hc/ivr], [api/exports] |
| Route `options` | example only | e.g. `group_ids` | Voicemail route needs a group | [api/ivrs], [hc/ivr] |
| Route `greeting`, `option_text` | example only | | Optional greeting before the action | [api/ivrs], [hc/ivr] |

### 3.7 Call

From the incremental calls export `/api/v2/channels/voice/stats/incremental/calls` ([api/exports]). Screen: the voice
comment on the ticket, History, Explore.

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `id`, `created_at`, `updated_at` | integer, date | | | [api/exports] |
| `direction` | string | `inbound`, `outbound` (partner calls also `internal`, `callback`) | | [api/exports], [api/tpe-calls] |
| `phone_number_id`, `phone_number` | integer, string | E.164, digital nickname or SIP address | | [api/exports] |
| `line_type` | string | `phone`, `digital`, `sip` | | [api/exports] |
| `call_channel` | string | `phone`, `mobile-sdk`, `web-widget`, `messaging-widget`, `messaging-mobile-sdk`, `sip` | | [api/exports] |
| `agent_id` | integer | | First agent who answered | [api/exports] |
| `customer_id` | integer | | Example only | [api/exports] |
| `ticket_id` | integer | | | [api/exports] |
| `call_group_id`, `default_group` | integer, boolean | | Last group; answered by default group | [api/exports] |
| `completion_status` | string | `completed`, `abandoned_in_queue`, `abandoned_in_ivr`, `abandoned_in_voicemail`, `abandoned_on_hold`, `pending_voicemail`, `failed` | | [api/exports] |
| `duration`, `talk_time`, `hold_time`, `wait_time`, `time_to_answer`, `wrap_up_time`, `consultation_time` | integer | seconds | | [api/exports] |
| `minutes_billed`, `call_charge` | integer, string | charge as six-decimal string | | [api/exports] |
| `voicemail`, `customer_requested_voicemail` | boolean | | | [api/exports] |
| `callback`, `callback_source` | boolean, string | `queue`, `web_widget`, null | | [api/exports] |
| `outside_business_hours` | boolean | | | [api/exports] |
| `exceeded_queue_time` | boolean | | Sample says `exceeded_queue_wait_time` | [api/exports] |
| `overflowed`, `overflowed_to` | boolean, string | | | [api/exports] |
| `ivr_action`, `ivr_hops`, `ivr_time_spent`, `ivr_routed_to`, `ivr_destination_group_name` | mixed | action: `menu`, `voicemail`, `group`, `phone_number`, `textback`, `invalid` | Null if IVR off | [api/exports] |
| `call_recording_consent` | string | `always`, `opt_in`, `opt_out`, `never` | | [api/exports] |
| `call_recording_consent_action`, `call_recording_consent_keypress` | string | `caller_opted_in`, `caller_opted_out`; `3` | | [api/exports] |
| `recording_time`, `not_recording_time`, `recording_control_interactions` | integer | | Pauses/resumes counted | [api/exports] |
| `quality_issues` | array | `none`, `silence`, `high_jitter`, `high_packet_loss`, `high_pdd`, `high_latency`, `pstn_short_duration`, `information_not_available`, info `hd_audio`, `downsampled` | | [api/exports] |
| `post_call_transcription_created`, `post_call_summary_created` | boolean | | Plus example-only `real_time_transcription`, `transcription_language` | [api/exports] |
| `ai_agent`, `ai_agent_time_spent` | string, integer | | Only with voice AI agents | [api/exports] |

The partner call object adds `dnis`, `from_line`/`to_line` (+ nicknames), `end_user_id`, `end_user_location`,
`phone_name` (CNAM), `queue_name`, `queue_time`, `recording_url`, `transcript`, `call_disposition`, `callback_number`,
`external_id`, `organization_id`, `brand_id`, `call_started_at` (required), `call_ended_at`, and more completion values
(`missed`, `declined`, `dropped`, `dropped_by_caller`, `dropped_by_agent`) ([api/tpe-calls]).

### 3.8 Call leg

From `/api/v2/channels/voice/stats/incremental/legs`: one row per participant or system action ([api/exports]).

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `id`, `call_id`, `created_at`, `updated_at` | integer, date | | | [api/exports] |
| `type` | string | `customer`, `agent`, `external`, `supervisor`, `ai_agent` | | [api/exports] |
| `agent_id`, `user_id` | integer | | `user_id` is 0 on agent legs | [api/exports] |
| `available_via` | string | `browser`, `phone` | | [api/exports] |
| `completion_status` | string | `agent_declined`, `agent_missed`, `agent_unreachable`, `agent_transfer_declined`, `customer_hang_up`, `completed` | | [api/exports] |
| `duration`, `talk_time`, `hold_time`, `wrap_up_time` | integer | seconds | | [api/exports] |
| `transferred_from`, `transferred_to` | integer | agent IDs | | [api/exports] |
| `consultation_from`, `consultation_to`, `consultation_time` | integer | | | [api/exports] |
| `conference_from`, `conference_to`, `conference_time` | integer | | | [api/exports] |
| `forwarded_to` | string | | Agent's forwarding number | [api/exports] |
| `minutes_billed`, `call_charge` | integer, string | | | [api/exports] |
| `quality_issues` | array | as on call | | [api/exports] |
| `ai_agent_id`, `ai_agent_name` | string | | Conditional | [api/exports] |

### 3.9 Voice comment (on a ticket)

Added with `voice_comment` on ticket create/update, or by `POST /api/v2/channels/voice/tickets` (partner) ([api/voice-comments],
[api/tpe-basics]). Comment `type` is `VoiceComment` ([support.md §3.2](support.md#32-comment)). Screen: ticket
conversation with play/stop controls.

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `from` | string | required | Caller's number | [api/voice-comments] |
| `to` | string | required | Dialled number | [api/voice-comments] |
| `recording_url` | string | required; MP3 or WAV | Zendesk stores the link, not the file (for API-added comments) | [api/voice-comments] |
| `recording_type` | string | `call`, `voicemail`, `ai` | Partner endpoint; on comments since 10 Jan 2020 | [api/tpe-basics], [api/recordings] |
| `started_at` | date | required, ISO 8601 | | [api/voice-comments] |
| `call_duration` | integer | required, seconds | | [api/voice-comments] |
| `answered_by_id` | integer | optional (guide) / required (partner reference) | Absent on voicemails | [api/voice-comments], [api/tpe-basics], [api/audit-events] |
| `transcription_text` | string | optional | | [api/voice-comments] |
| `location` | string | optional | | [api/voice-comments] |
| ticket `via_id` | integer | 44 voicemail, 45 inbound, 46 outbound | Partner endpoint | [api/tpe-basics] |
| `display_to_agent` | integer | agent ID | Screen-pops the new ticket | [api/tpe-basics] |

### 3.10 Recording

No standalone object: recordings hang off a call and show in the voice comment ([api/recordings]).

| Field / action | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `call_id` | number | required | From the voice comment | [api/recordings] |
| `recording_type` | string | `call`, `voicemail` | A call can have one of each | [api/recordings] |
| Delete all for a call | `DELETE /calls/{call_id}/recordings` | admins only | 204 | [api/recordings] |
| Delete by type | `DELETE /calls/{call_id}/recordings/{type}` | admins only | | [api/recordings] |
| Retention | per line setting | never, 1 day to 2 years | §3.2 | [api/phone-numbers], [hc/recording-faq] |

### 3.11 Agent availability

`/api/v2/channels/voice/availabilities/{agent_id}` (show, update; agents) ([api/availabilities]). Screen: call console
state menu; Talk dashboard agent list.

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `agent_state` | string | `online`, `offline`, `away`, `transfers_only` | Not writable with omnichannel routing | [api/availabilities] |
| `call_status` | string | `on_call`, `wrap_up`, null | Shown in the format example only | [api/availabilities] |
| `via` | string | `client`, `phone` | Only field writable with omnichannel routing | [api/availabilities] |

### 3.12 Callback request

`POST /api/v2/channels/voice/callback_requests` (agents; 30 per 10 minutes; returns 201 with no body) ([api/callbacks]).

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| `phone_number_id` | number | required | Line to call back from | [api/callbacks] |
| `requester_phone_number` | string | required, E.164 | | [api/callbacks] |
| `group_ids` | array | optional | First only with omnichannel routing | [api/callbacks] |

Callback needn't be switched on for the line to use the API ([api/callbacks]).

### 3.13 Queue and agent statistics

`/api/v2/channels/voice/stats/...` ([api/stats]). Screen: Talk dashboard.

| Object | Fields | Notes | Source |
| --- | --- | --- | --- |
| Current queue activity | `agents_online`, `calls_waiting`, `callbacks_waiting`, `embeddable_callbacks_waiting`, `average_wait_time`, `longest_wait_time`, `ai_agent_calls` | 2,500 requests per 5 minutes | [api/stats], [api/talk-intro] |
| Account overview | `total_calls`, `total_voicemails`, `average_queue_wait_time`, `max_queue_wait_time`, `max_calls_waiting`, call duration and wrap-up totals/averages; Professional adds inbound/outbound, abandoned in queue, outside hours, exceeded wait, requested voicemail, callbacks, textbacks, hold | | [api/stats] |
| Agents activity | per agent: `agent_state`, `call_status`, `via`, `forwarding_number`, `calls_accepted`, `calls_denied`, `calls_missed`, `calls_unreachable`, `online_time`, `available_time`, `away_time`, `transfers_only_time`, talk and wrap-up time; Professional adds transfers, holds, conferences | | [api/stats] |
| Agents overview | team totals and averages of the above | | [api/stats] |

### 3.14 Blocked number

No API documented; screen: Blocked numbers tab ([hc/blocking]).

| Field | Type | Values / limits | Notes | Source |
| --- | --- | --- | --- | --- |
| Condition | choice | Equal to, Starts with, Ends with | | [hc/blocking] |
| Value | string | E.164 number, pattern, or "Anonymous" | No documented cap | [hc/blocking] |

---

## 4. Screens

### 4.1 Agent call console states

| State | What the agent sees and can do | Source |
| --- | --- | --- |
| Idle | Call icon in the top bar opens the console: state menu (Online, Away, Transfers only, Offline), browser-or-phone choice (globe icon), dial pad with user search and a line picker (default: last used). Ringtone device and tone are set only while Away/Offline and not on a call. | [hc/agent-state], [hc/browser-phone], [hc/outbound], [hc/answering] |
| Ringing | Console pops top right with a ringtone; known callers show name and organisation; Accept and Decline (Accept only with auto-accept); 30 s then the next agent. Callback requests look the same with Call / Decline. | [hc/answering], [hc/receiving-placing], [hc/callback] |
| On call | Ticket opens; call bar in the ticket with mute, hold, transfer, hang up and a timer; User button for the caller's card and history; pause/resume recording if allowed; optional live transcript panel. | [hc/receiving-placing], [hc/pause-recording], [hc/live-transcripts] |
| On hold | Caller hears hold music; agent hears a beep every 15 s; press again to resume. | [hc/hold-mute] |
| Transferring / consulting | Transfer button: search agents (with their state), groups or numbers; for an agent or number the agent talks first, then chooses Add to call, Transfer or Cancel. In a conference: Leave call or End for all. | [hc/transfer], [hc/conference] |
| Wrap-up | After hang-up the agent is kept out of routing to finish the ticket, until they leave wrap-up or the limit ends. | [hc/line-settings], [hc/wrap-up] |

### 4.2 The call on a ticket

- Conversation shows a voice comment: numbers, time, duration, caller and agent, location, consent result, and a
  recording player (admins see "delete recording"; deleted shows "recording not available") ([hc/calls-tickets],
  [hc/recording-options], [hc/recording-consent]).
- Transfer and conference notes; callback attempts as internal notes ([hc/transfer], [hc/conference], [hc/callback]).
- Optional AI transcript and summary as internal notes or collapsible private comments ([hc/transcription-faq]).
- Composer channel menu offers "Call" with saved numbers or a new one ([hc/outbound]).
- For the ticket page itself see [support.md §4](support.md#4-screens-agent-workspace).

### 4.3 Admin screens (Admin Center > Channels > Talk and email > Talk)

| Tab | What admins do | Source |
| --- | --- | --- |
| Settings | Enable voice; queue size and wait; public live recordings; forwarding confirmation; transcripts and summaries (tickets, QA); call quality insights. | [hc/general-settings] |
| Lines | Add (buy number, external number, digital line, SIP line); per-line tabs: general settings, voicemail, routing, overflow, callback, call recording; bulk outbound and priority. | [hc/add-lines], [hc/digital-line], [hc/line-settings] |
| Business verification | Submit documents per country. | [hc/channel-settings], [hc/regulatory] |
| Addresses | Add addresses regulations need. | [hc/channel-settings], [api/addresses] |
| Greetings | Add, record, upload, assign greetings. | [hc/greetings] |
| Blocked numbers | Add block rules. | [hc/blocking] |
| IVR | Build menus and routes. | [hc/ivr] |
| Widget | Classic web widget callback / call-us configurations. | [hc/widget-classic] |
| Dashboard | Queue, today's overview, agent activity; change an agent's state. | [hc/talk-dashboard] |
| History | Call history and credit (being replaced by Usage charges). | [hc/channel-settings] |
| Usage charges | Charges, balance, per-item costs, CSV and monitoring exports. | [hc/channel-settings], [hc/live-dashboard] |
| Team member profile | Voice access tick box and voice role. | [hc/roles] |
| Agent's own profile | Agent forwarding number. | [hc/browser-phone] |

---

## 5. What adding voice would mean for ChatNow

Listed neutrally; no approach or vendor is recommended.

**Building blocks it would share with the roadmap**

| Building block | Where the roadmap puts it | What voice would need from it |
| --- | --- | --- |
| Customer phone on the profile | Release 2 (optional phone, 7 to 20 chars, §1d/§1e) | Matching callers to customers; stored format (E.164) and "Call this number". One phone per customer until merging customers (Release 5). |
| Ticket timeline (TKT-02) and channels | Release 2; channels grow in Release 3 and 6 | A "phone" channel and a call entry (voice comment) in the timeline, with recording and duration. |
| Groups (ADM-01) | Release 4 | Lines routed to a group, default group for voicemail, group-limited outbound. |
| Merge tickets, merge customers | Release 5 | Folding a call ticket into an existing one; phones moving with a merged customer. |
| Agent status and routing (C4, WS-05) | Release 6, for chat only | Online/Away/Offline, least-busy/longest-idle, 30 s offers and capacity would need a call state (one call at a time, wrap-up). Baseline lists "automatic routing of tickets" as Out. |
| Business hours and holidays (ADM-05), triggers (RUL-03), CSAT | Release 7 | Outside-hours voicemail or overflow; triggers on a phone channel; a survey after a call ticket is solved (needs an email). |
| AI assist (AI-01 to AI-03) | Release 9 | Transcripts and summaries; the gateway's redaction and logging would need to cover audio or its transcript. |
| Retention, erasure, audit (PRV-02 to PRV-04) | Release 10 | Recording and voicemail retention, deleting a recording, scrubbing a caller's number from call logs, audit of deletions. |
| Reports, webhooks (Release 11) | Release 11 | Call metrics (volume, wait, abandonment, talk time); call events for webhooks. |
| Data regions (ADR-0002) | Release 2 (EU, UK), Release 12 (more) | Recordings and call logs kept in the workspace's region; the telephony provider's own processing and storage location would need checking per region (Zendesk itself can't host voice data in the UK). |
| File storage (attachments, TKT-04) | Release 3 | Recordings and greetings as stored audio files. |

**External dependency**

- A telephony provider (carrier and programmable voice) for numbers, call control, browser calling, recording and
  usage billing; Zendesk uses Twilio ([hc/getting-started], [hc/recording-faq]).
- Per-country number regulation: UK bundles through the provider, EU per-country documents and addresses
  ([hc/regulatory]).
- Per-minute and per-number costs that vary by country, which ChatNow would pass on, absorb or bundle ([hc/pricing]).
- Recording-consent and monitoring law, which Zendesk leaves to the customer ([hc/recording-options]).
- Network quality for browser calls (WebRTC, ports, bandwidth) ([hc/getting-started]).

**Approaches, by scope** (the decision in question 1)

| Approach | What it covers | What Zendesk calls the equivalent |
| --- | --- | --- |
| None | No phone channel. | |
| Click-to-call links | `tel:` links on the customer's phone; agent logs the call by hand. | |
| Integrate a provider | The business keeps its phone system; ChatNow shows screen pops, call records and recording links on tickets. | Talk Partner Edition, voice comments API |
| Built-in phone | ChatNow sells numbers, routes calls, records, and bills usage. | Zendesk Voice |

---

## 6. Open questions for the owner

1. Voice at all: does ChatNow offer phone support, and if so in which release and through which approach: none,
   click-to-call links only, integrate the business's own phone provider (Zendesk's Talk Partner Edition style), or a
   full built-in phone (Zendesk Voice style)?
2. If built in or integrated: which countries' numbers at first (UK only, UK and EU, more), given UK bundles and EU
   document rules?
3. Usage billing: pass phone costs on at cost, mark them up, include a bundle of minutes, or prepaid credit?
4. Number types offered: local only, or also mobile, national and toll-free?
5. Porting existing numbers in: offered, or forwarding from the old carrier only?
6. Browser calling only, or also forwarding to the agent's own phone (with a press-a-key confirmation)?
7. Digital lines (a call button on the business's site, no number) instead of or as well as phone numbers? Tie it to
   the chat widget (Release 6)?
8. Who can take calls: every agent, or a per-agent voice access switch? Can admins and the owner take calls?
9. Routing: reuse chat's Online/Away/Offline, longest-idle, 30 s offers (C4) for calls, with one call at a time? Does
   "Away" queue calls or skip the agent?
10. Queue limits: maximum queue size and maximum wait, and their defaults?
11. Voicemail: on by default, maximum length, transcribed, and outside business hours?
12. Greetings: fixed default text in English only, text-to-speech, or uploaded/recorded audio?
13. IVR phone trees: in or out? If in, how many levels and which actions (group, voicemail, number, text-back)?
14. Business hours per line, or the one workspace schedule from Release 7?
15. Overflow to an outside number and a failover number for outages: in or out?
16. Callback from the queue (press 2) and callback requests from the widget: in or out?
17. Tickets for abandoned calls: always, never, or a setting?
18. Transfers: to agents, to groups, to outside numbers; warm (talk first) only or cold too? Three-way calls?
19. Wrap-up time: on, default length, and a cap?
20. Outbound calls: from the ticket, the customer page and a dialer? Which caller ID, and can admins restrict lines to
    groups?
21. Unknown callers: create a customer named after the number (Zendesk) or leave the ticket without a customer until
    an agent links one? How does this square with Release 2's "customer email is required"?
22. Call recording: offered; default always, opt-in, opt-out or never; may agents pause (for card payments)?
23. Recording consent prompt: a built-in "this call may be recorded" message, and who words it?
24. Recording retention: its own setting per line (Zendesk: never to 2 years) or part of Release 10 ticket retention?
    Who may delete a recording, and is it audited?
25. May customers play recordings of their own calls in the portal?
26. Where are recordings stored, and must they stay in the workspace's region (EU or UK)? Is a provider that records
    outside the region first acceptable?
27. Transcripts and summaries of calls: part of Release 9 AI assist, and does the 2,000,000-token cap cover them?
28. SMS (texting from a voice number, text-back): in or out?
29. Blocked numbers and anonymous callers: block rules, and does Release 3's "suspend the customer" cover callers?
30. Call reporting: which metrics in Release 11 (volume, wait, abandoned, talk time, missed by agent)?
31. Real-time queue view (calls waiting, longest wait, agents online) for admins: in?
32. Emergency calls from the console: allowed, blocked, or just warned against?
33. Satisfaction survey after a call: by email on the ticket (Release 7 rule) only, or something by phone/SMS?

---

## 7. Where Zendesk's docs disagree

| Topic | One page says | Another says | Sources |
| --- | --- | --- | --- |
| Callback line types | Callback works on phone and SIP-IN lines, not digital. | Callback greeting works only on SIP-IN lines. | [hc/callback], [hc/greeting-order] |
| Callback greeting timing | The callback greeting plays after the available-agents greeting and offers press 2. | It plays only after the caller presses 2. | [hc/callback], [hc/greeting-order] |
| Away state | Away agents aren't offered calls; calls queue. | Away agents count as online for routing; unified status says Away gets email only. | [hc/agent-state], [hc/how-routed], [hc/unified-status] |
| `answered_by_id` | Optional on a voice comment. | Required on the partner voicemail-ticket endpoint. | [api/voice-comments], [api/tpe-basics] |
| Queue-time field name | Field table: `exceeded_queue_time`. | Sample response: `exceeded_queue_wait_time`. | [api/exports] |
| Voicemail transcription languages | English only. | 35 languages (newer announcement). | [hc/getting-started], [hc/voicemail-transcription] |
| Recording by plan | Recording is a per-minute usage item on any voice plan. | Recording options page lists Professional and up. | [hc/getting-started], [hc/pricing], [hc/recording-options] |
| Number types at purchase | Local, mobile or toll-free. | Purchase steps name local and toll-free only. | [hc/getting-started], [hc/add-lines] |
| Line settings layout | One settings list per line. | Separate Routing, Overflow, Callback, Voicemail and Call recording tabs. | [hc/line-settings], [hc/digital-line], [hc/ivr], [hc/callback] |
| Who may listen/barge | Talk team lead, or Talk agent plus a Support admin, team lead or advisor role. | Only Talk team leads. | [hc/live-dashboard], [hc/roles] |
| Digital-line caller | Always "Caller Unknown". | Gets a unique ID; or identified if authenticated in messaging. | [hc/unknown-callers], [hc/calls-tickets], [hc/voice-api-messaging] |
| Recording storage for API comments vs Talk | Talk stores recordings (Twilio then AWS). | API-added voice comments store only a link. | [hc/recording-faq], [api/voice-comments] |
| Stats description | `total_accepted_transfers` named "accepted". | Described as "started". | [api/stats] |
| Voice AI agent add-on | Needs the Contact Center add-on. | Voice pricing lists an AI agent connection fee on Voice lines. | [hc/voice-ai], [hc/pricing] |

Not covered: the classic Talk "History" tab in detail, focus mode, desktop notifications, keypad/DTMF during a call
and the mobile-SDK call button were not read (no article fetched beyond titles). Exact UK and EU per-minute rates are
not on any page read: the pricing page's calculators don't render outside a browser, and the outbound rate table was
missing from its text. The Talk dashboard metrics reference and Explore voice reports were read only at summary level.

---

## Sources

[api/talk-intro]: https://developer.zendesk.com/api-reference/voice/talk-api/introduction/
[api/phone-numbers]: https://developer.zendesk.com/api-reference/voice/talk-api/phone_numbers/
[api/lines]: https://developer.zendesk.com/api-reference/voice/talk-api/lines/
[api/addresses]: https://developer.zendesk.com/api-reference/voice/talk-api/addresses/
[api/greetings]: https://developer.zendesk.com/api-reference/voice/talk-api/greetings/
[api/ivrs]: https://developer.zendesk.com/api-reference/voice/talk-api/ivrs/
[api/exports]: https://developer.zendesk.com/api-reference/voice/talk-api/incremental_exports/
[api/availabilities]: https://developer.zendesk.com/api-reference/voice/talk-api/availabilities/
[api/callbacks]: https://developer.zendesk.com/api-reference/voice/talk-api/callback_requests/
[api/stats]: https://developer.zendesk.com/api-reference/voice/talk-api/stats/
[api/recordings]: https://developer.zendesk.com/api-reference/voice/talk-api/recordings/
[api/tpe-intro]: https://developer.zendesk.com/api-reference/voice/talk-partner-edition-api/introduction/
[api/tpe-basics]: https://developer.zendesk.com/api-reference/voice/talk-partner-edition-api/basics/
[api/tpe-calls]: https://developer.zendesk.com/api-reference/voice/talk-partner-edition-api/calls/
[api/voice-comments]: https://developer.zendesk.com/documentation/ticketing/managing-tickets/adding-voice-comments-to-tickets/
[api/audit-events]: https://developer.zendesk.com/documentation/ticketing/reference-guides/ticket-audit-events-reference/ †
[hc/getting-started]: https://support.zendesk.com/hc/en-us/articles/4408821196314-Getting-started-with-voice-support
[hc/general-settings]: https://support.zendesk.com/hc/en-us/articles/4408838035866-Activating-the-voice-channel-and-configuring-general-settings
[hc/channel-settings]: https://support.zendesk.com/hc/en-us/articles/4576052164762-Configuring-voice-channel-settings
[hc/add-lines]: https://support.zendesk.com/hc/en-us/articles/4408824192026-Adding-Zendesk-phone-lines-for-voice
[hc/line-settings]: https://support.zendesk.com/hc/en-us/articles/4408823877146
[hc/digital-line]: https://support.zendesk.com/hc/en-us/articles/1260805715389-Adding-a-digital-voice-line
[hc/line-types]: https://support.zendesk.com/hc/en-us/articles/8712714248602-Choosing-the-right-line-type-for-voice
[hc/voice-api-messaging]: https://support.zendesk.com/hc/en-us/articles/5531102360090-Using-the-Voice-API-powered-by-Zendesk-messaging
[hc/widget-classic]: https://support.zendesk.com/hc/en-us/articles/4408824310426-Configuring-Zendesk-Talk-settings-for-Web-Widget-Classic
[hc/regulatory]: https://support.zendesk.com/hc/en-us/articles/360002069468-Zendesk-Talk-and-Zendesk-Text-number-address-requirements
[hc/porting]: https://support.zendesk.com/hc/en-us/articles/4408834776858-Porting-numbers-for-Zendesk-Talk
[hc/pricing]: https://support.zendesk.com/hc/en-us/articles/4408846483482-Zendesk-Talk-number-availability-and-pricing
[hc/plan-types]: https://support.zendesk.com/hc/en-us/articles/4408833956122-About-Zendesk-Talk-plan-types
[hc/tpe]: https://support.zendesk.com/hc/en-us/articles/4408819751194-Understanding-Talk-Partner-Edition
[hc/greetings]: https://support.zendesk.com/hc/en-us/articles/4408821594650-Managing-outgoing-greetings
[hc/greeting-order]: https://support.zendesk.com/hc/en-us/articles/4408888506906-In-what-order-do-Talk-greetings-play
[hc/voicemail]: https://support.zendesk.com/hc/en-us/articles/4408831899930-Configuring-voicemail-options
[hc/ivr]: https://support.zendesk.com/hc/en-us/articles/4408885628698
[hc/routing-howto]: https://support.zendesk.com/hc/en-us/articles/4803312464538-How-do-I-set-up-call-routing-in-Zendesk-voice
[hc/bh-routing]: https://support.zendesk.com/hc/en-us/articles/4408845919002-Routing-calls-based-on-business-hours
[hc/overflow]: https://support.zendesk.com/hc/en-us/articles/4408832017690
[hc/group-routing]: https://support.zendesk.com/hc/en-us/articles/4408885952922-Routing-incoming-calls-to-groups-of-agents
[hc/how-routed]: https://support.zendesk.com/hc/en-us/articles/4408881816858-How-are-calls-routed-to-my-agents-in-Voice-formerly-Talk
[hc/callback]: https://support.zendesk.com/hc/en-us/articles/4408884087706-Turning-on-customer-callback
[hc/blocking]: https://support.zendesk.com/hc/en-us/articles/4408834961050-Blocking-unwanted-callers
[hc/agent-state]: https://support.zendesk.com/hc/en-us/articles/4408829114138-Setting-your-agent-state-for-calls
[hc/answering]: https://support.zendesk.com/hc/en-us/articles/4408821359002-Receiving-incoming-calls
[hc/receiving-placing]: https://support.zendesk.com/hc/en-us/articles/4408844104986-Receiving-and-placing-calls-in-Zendesk
[hc/calls-tickets]: https://support.zendesk.com/hc/en-us/articles/4408821302810-Understanding-how-voice-calls-become-tickets
[hc/unknown-callers]: https://support.zendesk.com/hc/en-us/articles/4408845588250-Understanding-how-Talk-handles-unknown-callers
[hc/outbound]: https://support.zendesk.com/hc/en-us/articles/4408836235162-Making-outbound-calls
[hc/transfer]: https://support.zendesk.com/hc/en-us/articles/4408838843546-Transferring-calls
[hc/conference]: https://support.zendesk.com/hc/en-us/articles/4408836444442
[hc/hold-mute]: https://support.zendesk.com/hc/en-us/articles/4408838789658-Putting-calls-on-hold-or-mute
[hc/recording-options]: https://support.zendesk.com/hc/en-us/articles/4408831738266
[hc/recording-consent]: https://support.zendesk.com/hc/en-us/articles/4408838605210
[hc/recording-faq]: https://support.zendesk.com/hc/en-us/articles/4408828042010-Zendesk-call-recording-FAQ
[hc/privacy]: https://support.zendesk.com/hc/en-us/articles/4408821829402-Complying-with-Privacy-and-Data-Protection-Law-in-Zendesk-Talk
[hc/data-hosting]: https://support.zendesk.com/hc/en-us/articles/4408883599130-Regional-Data-Hosting-Policy
[hc/transcription-faq]: https://support.zendesk.com/hc/en-us/articles/7470764710298-Call-transcription-and-summarization-FAQ
[hc/live-transcripts]: https://support.zendesk.com/hc/en-us/articles/11082814266906-Using-live-call-transcripts-in-Zendesk-Talk
[hc/voice-ai]: https://support.zendesk.com/hc/en-us/articles/10169333291290-About-voice-AI-agents
[hc/live-dashboard]: https://support.zendesk.com/hc/en-us/articles/4408885902490-Monitoring-calls-with-the-live-calls-dashboard
[hc/explore-metrics]: https://support.zendesk.com/hc/en-us/articles/4409156145434-Metrics-and-attributes-for-Zendesk-Voice
[hc/csat-voice]: https://support.zendesk.com/hc/en-us/articles/4408885775258-Can-my-customers-give-a-satisfaction-rating-through-Zendesk-Voice
[hc/emergency]: https://support.zendesk.com/hc/en-us/articles/4411085317018-Emergency-calling-in-Talk
[hc/text]: https://support.zendesk.com/hc/en-us/articles/4408823788314-Getting-started-with-Text
[hc/browser-phone]: https://support.zendesk.com/hc/en-us/articles/4408823796890-Setting-up-your-browser-or-phone-for-calls †
[hc/roles]: https://support.zendesk.com/hc/en-us/articles/4408882966170-Giving-agents-access-to-voice †
[hc/wrap-up]: https://support.zendesk.com/hc/en-us/articles/6864127496346-Can-I-disable-the-agent-wrap-up-feature-after-calls †
[hc/talk-dashboard]: https://support.zendesk.com/hc/en-us/articles/4408827894554-Overview-of-the-Zendesk-Talk-dashboard †
[hc/pause-recording]: https://support.zendesk.com/hc/en-us/articles/4408820271002 †
[hc/sip-in]: https://support.zendesk.com/hc/en-us/articles/8397091234586-Adding-a-SIP-IN-line †
[hc/outbound-callerid]: https://support.zendesk.com/hc/en-us/articles/4408893291930-Standardizing-your-outbound-caller-ID †
[hc/outbound-cc]: https://support.zendesk.com/hc/en-us/articles/10904751873690-Making-outbound-calls-in-Contact-Center †
[hc/billing-faq]: https://support.zendesk.com/hc/en-us/articles/4408843695130-Zendesk-Talk-billing-FAQ †
[hc/auto-recharge]: https://support.zendesk.com/hc/en-us/articles/4408827516698-Can-I-auto-recharge-my-Voice-formerly-Talk-balance †
[hc/voicemail-transcription]: https://support.zendesk.com/hc/en-us/articles/10162920696090-Announcing-improved-voicemail-transcription-for-Zendesk-Voice †
[hc/language-support]: https://support.zendesk.com/hc/en-us/articles/4408821324826-Zendesk-language-support-by-product †
[hc/ocr]: https://support.zendesk.com/hc/en-us/articles/4409149119514-About-omnichannel-routing †
[hc/unified-status]: https://support.zendesk.com/hc/en-us/articles/5133523363226-About-unified-agent-status †
[hc/schedules]: https://support.zendesk.com/hc/en-us/articles/4408842938522-Setting-your-schedule-with-business-hours-and-holidays †
[hc/stir-shaken]: https://support.zendesk.com/hc/en-us/articles/4410699438746-How-do-I-prevent-calls-to-my-end-users-from-displaying-as-spam †
[hc/real-time-ai]: https://support.zendesk.com/hc/en-us/articles/9752130101914-Using-real-time-AI-suggestions-for-voice-calls †
[hc/live-dashboard-explore]: https://support.zendesk.com/hc/en-us/articles/9757103190810-Using-the-incoming-tickets-real-time-dashboard †
[hc/data-locality-announce]: https://support.zendesk.com/hc/en-us/articles/6352570098202-Announcing-Zendesk-Talk-expansion-of-data-locality-coverage-for-Europe-and-Australia † (not authorised even when signed in)
