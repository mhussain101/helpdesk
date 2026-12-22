# Zendesk AI (AI agents, Copilot, triage, admin AI): feature baseline for ChatNow

Date: 2026-12-21

Sources: Zendesk's public help centre (support.zendesk.com) and developer API reference
(developer.zendesk.com) only. No trial, no third-party sites. Every row cites its page; the links are collected at
the end of this file. Everything is written in our own words; API field names, tags and setting names are listed as
facts. Pages read only through a search engine's extract of them are marked † in the Sources list. Two pages
returned "not authorised" even with the owner's help-centre sign-in (the AI agent reporting dashboard guide and an
async translation announcement); they are listed as not read. Zendesk's AI documentation is in heavy flux in 2026
(packaging change in May, resolution tiers in May, a new procedure editor in December, legacy removals in 2027), so
dates are given wherever a page gives them. Bot widget mechanics (buttons, carousels, citations,
switchboard, AI disclaimer) are in [chat.md](chat.md); voice AI agents, call transcripts and summaries in
[voice.md](voice.md). This file does not repeat their field lists.

**Summary.** Zendesk sells three layers of AI. (1) **AI agents** answer customers on their own on messaging (web
widget, WhatsApp, Messenger), email, web form, API and voice. Until May 2026 they came as **Essential** (answers
from the help centre, included in plans) and **Advanced** (the former Ultimate product: dialogues, generative
procedures, API integrations, analytics; a paid add-on). On 11 May 2026 Zendesk merged the two: the Advanced
features are now part of every Suite and Support plan, Essential and the old bot builder are legacy (development
stopped 31 Aug 2026, removal in 2027). An agent is built from **knowledge sources**, **topics** (formerly use
cases) each answered by a **generative procedure** (plain-language policy the AI follows) or a scripted
**dialogue**, **actions** and **API integrations**, **entities**, **segments**, **instructions** and a **persona**;
it escalates to a human group when it cannot resolve. (2) **Copilot** (agent copilot) helps human agents: auto
assist (drafts replies and proposes actions from procedures, the agent approves), suggested first replies,
suggested macros, writing tools, ticket summaries, similar tickets, merge suggestions, suggested assignees,
translation. A small allowance of these (5 uses per agent per month, pooled, at most 500) is included in
Professional plans and up; the paid **Copilot add-on** unlocks auto assist, workflows on triage values and
unlimited use. (3) **Intelligent triage** labels each new ticket with topic, sentiment, language and entities,
with confidence; using these in triggers needs the add-on. Around these sit **admin copilot** (insights,
recommendations, a chat that can create triggers and macros after the admin confirms), an AI trial setup that
builds an AI agent, views, fields and articles from the company website, and **launchpad** (builds procedures and
articles from ticket history). **Pricing**: AI agents are billed per **automated resolution**. Since May 2026 the
newer model gives each account a dollar **resolution allowance** per agent seat ($2 to $10 a month by plan, at
most $5,000 a year) that is spent only on LLM-verified resolutions, with overage billed or switched off; an early
access "ZenAI Unlimited" model bills per **outcome** (a resolved and closed ticket, by AI or human). For ChatNow,
baseline Slice 10 (AI-01 to AI-06) puts agent-only assist in Release 9; nothing is Built. Of the 166 features
inventoried, 19 are placed in a release by the roadmap or baseline (17 Release 9, 2 Release 10), 132 are Owner to
decide (all customer-facing AI agent items, because the baseline contradicts itself, see section 5) and 15 are
Not planned.

ChatNow column key: **Built** (done in Release 1/1b), **Release N** (where the roadmap or baseline puts it: Release 9
AI assist, Slice 10; Release 10 privacy), **Not planned** (enterprise-only, sized for large accounts, legacy, or a
separate Zendesk product), **Owner to decide** (nothing in `docs/ROADMAP.md` or `docs/requirements/baseline.md`
settles it; every customer-facing AI agent item is here because of the contradiction in section 5). "Differs" notes
cite the baseline rule.

---

## 2. Feature inventory

### 2.1 Customer-facing AI agents: product and packaging

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| AI agent (one product since May 2026) | AI chatbot that converses, plans next steps, takes actions in connected systems and escalates; Essential/Advanced split removed 11 May 2026, rollout to 12 Jun 2026. | Owner to decide | [hc/ai-agents-about], [hc/packaging-2026] |
| Legacy AI agents (Essential, bot builder, answers, intents, zero-training agents) | Older generations; bot builder legacy since 2 Feb 2025, zero-training since 11 May 2026, Essential removal planned 2027. | Not planned (legacy) | [hc/ai-agents-about], [hc/ai-glossary] |
| Autoreplies with articles (legacy) | Email/web form auto-reply suggesting up to 3 help centre articles; legacy since 31 Jul 2025. | Owner to decide (see knowledge.md q34) | [hc/ai-agents-about] |
| Channels | Messaging (web widget, social messaging), email (incl. API and web form), voice (needs a Zendesk voice plan). One agent type per channel. | Owner to decide | [hc/ai-agents-start], [hc/create-agent] |
| One active agent per channel endpoint | One per messaging channel, per support address or web form, per phone line. | Owner to decide | [hc/create-agent] |
| Several agents per account, per brand | Each agent is tied to one brand and its help centre. | Not planned (one brand per workspace, §1e) | [hc/create-agent] |
| Voice AI agent | Answers calls 24/7, small talk, procedures, actions, ticket field updates; filler phrases during slow actions; not for emergency calls. | Owner to decide (no voice channel in the roadmap; [voice.md](voice.md) §2.6 marks it Not planned) | [hc/voice-agent] |
| Employee service AI agents | Internal helpdesk agents in help centre, Slack, Teams. | Not planned (customer support only, §1e) | [hc/ai-overview] |
| Forethought AI agents | Separate omnichannel AI suite for teams not on Zendesk. | Not planned | [hc/ai-agents-about], [hc/allowance] |
| Third-party bots via switchboard | Other bots take part in conversations; control passed with `passControl`. | Owner to decide | [api/switchboard], [hc/passcontrol-workflow] |
| AI Agents API | Programmatic conversations, ticket workflows, escalations, exports, user data; its own conventions. | Owner to decide (webhooks Release 11) | [api/ai-agents] |

### 2.2 AI agents: knowledge and answering

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Help centre as source | Brand's help centre connects automatically at creation; at least one source required. | Owner to decide | [hc/create-agent], [hc/knowledge-sources] |
| Several sources per agent | Help centres and external sources mixed; Zendesk warns many sources cost accuracy and speed. | Owner to decide | [hc/knowledge-sources] |
| Web crawler source | Imports public pages; not for SSO sites; caps on pages and depth; not live search. | Owner to decide | [hc/knowledge-import-legacy], [hc/create-agent] |
| Knowledge connectors | Confluence, Salesforce and Freshdesk help centres, CSV files (older import model). | Not planned | [hc/knowledge-import-legacy] |
| Sync schedule | External sources about every 24 h; help centre searched live. | Owner to decide | [hc/knowledge-sources] |
| Restricted articles | Signed-in customers get answers from articles they may view; anonymous only from public ones. | Owner to decide | [hc/knowledge-sources] |
| Generative replies | AI writes an answer from the sources; 100+ languages; sources in any language. | Owner to decide | [hc/gen-replies-faq] |
| Show sources | Toggle (on by default) listing cited articles under the answer (messaging, email). | Owner to decide | [hc/persona] |
| Search rules | Limit which sources/articles are searched, by article, locale, label, URL, or segment. | Owner to decide | [hc/search-rules] |
| Fallback reply | Sent when no topic matches and no answer can be generated; can offer escalation. | Owner to decide | [hc/create-agent] |
| Knowledge-only mode | With no topics the agent answers only from sources. | Owner to decide | [hc/ai-agents-start] |

### 2.3 AI agents: conversation design

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Topics (formerly use cases) | Recognise what the customer wants and route to a procedure or dialogue ("reply method"). | Owner to decide | [hc/ai-glossary], [hc/procedures-about] |
| Generative procedures | Plain-language policy the AI follows flexibly: asks, collects details, checks conditions, runs integrations, answers, escalates. Written once for all languages. | Owner to decide | [hc/procedures-about] |
| Natural-language procedure editor | Procedures written as text instead of visual maps: read-only text since Oct 2026, editing Dec 2026, all procedures text from Jan 2027. | Owner to decide | [hc/procedures-nl], [hc/procedures-about] |
| Legacy procedure builder | Describe policy, AI draws a procedure map, refine by chat, publish; version history and restore. | Not planned (legacy) | [hc/procedures-create] |
| Fixed components in procedures | Some steps run exactly as configured inside an otherwise generative flow. | Owner to decide | [hc/procedures-about] |
| Scripted dialogues | If-then flows with blocks; not available to email agents. | Owner to decide | [hc/ai-agents-start], [hc/escalation] |
| Templates | Shared dialogues that procedures and dialogues link to. | Owner to decide | [hc/ai-glossary] |
| Rich messages | Buttons, carousels, forms (not in generative procedures); HTML/Markdown toggle in dialogues. Widget-side limits are in [chat.md](chat.md). | Owner to decide | [hc/procedures-create], [hc/messaging-settings] |
| Several topics in one conversation | Email handles them together; messaging and voice one at a time. | Owner to decide | [hc/procedures-about] |
| Instructions | Up to 40 (messaging) or 20 (email) rules shaping how answers are worded, e.g. phrases to avoid. Cannot change facts or cause escalation. | Owner to decide | [hc/instructions] |
| Persona: name, company, business profile | Identity the agent uses; business profile is 1 to 2 factual English sentences. | Owner to decide | [hc/persona], [hc/create-agent] |
| Tone of voice | Professional (default), Informal, Enthusiastic, or Custom with a written description. | Owner to decide | [hc/persona] |
| Answer length | Short 30–60, Medium 60–90, Long 90–120, Very long 120–150 words (approximate). | Owner to decide | [hc/persona] |
| Avatar and display name | Shown in the widget (messaging); JPG/PNG/GIF under 100 KB. | Owner to decide | [hc/persona], [hc/create-agent] |
| System replies | Greeting, wrap-up (helpful/unhelpful), escalation, fallback, failed escalation, BSAT question. | Owner to decide | [hc/create-agent], [hc/escalation], [hc/bsat] |
| Languages | 92 listed languages for answers and procedures; 29 with automatic translation of system replies and dialogues; default language for unknown locale. | Owner to decide | [hc/languages], [hc/create-agent] |
| Entities | Detect typed data (email, card, IBAN, SSN, custom regex or lists) and keep it as session data; can mask it. | Owner to decide | [hc/entities] |
| Parameters | Saved details from CRM, session or integrations; agent skips questions it already has answers to. | Owner to decide | [hc/procedures-about], [hc/parameters] |
| Segments | Groups of customers by session parameters (locale, customer type) that tailor flows and search rules. | Owner to decide | [hc/segments-ai] |
| Inactivity timer | Messaging conversation inactive after 15 min by default, up to 480. | Owner to decide | [hc/persona] |

### 2.4 AI agents: actions and integrations

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Configured actions | Update session parameters, add conversation labels, read/write CRM (ticket) data. | Owner to decide | [hc/actions] |
| Custom actions | Single-endpoint API calls set up in Admin Center; the default for new integrations since 9 Dec 2026. | Owner to decide (webhooks Release 11) | [hc/actions], [hc/integration-builder] |
| Action flows | Multi-step sequences across Zendesk and other systems, started by an event; count is limited. | Owner to decide | [hc/actions] |
| Integration builder (legacy since 9 Dec 2026) | No-code API connector: parameters, environments, auth, JSON body, success/failure/fallback scenarios, JSONata output mapping. | Not planned (legacy) | [hc/integration-builder] |
| Backend API requirements | REST or GraphQL, answer within 30 s, JSON preferred; several auth types. | Owner to decide | [hc/backend-api] |
| Ticket field updates by the AI | Agent sets group, fields and tags before handing off. | Owner to decide | [hc/escalation], [hc/voice-agent] |
| Customer authentication | Signed-in (authenticated) customers unlock restricted content and account lookups. | Owner to decide | [hc/knowledge-sources], [hc/custom-integration] |

### 2.5 AI agents: handoff, email behaviour and tickets

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Escalation to a human | When the agent cannot resolve, or the customer asks; moves the conversation to a group. | Owner to decide | [hc/escalation], [hc/voice-agent] |
| Availability check before escalating | Escalate only when agents are online; otherwise fall back (e.g. to email). | Owner to decide | [hc/escalation] |
| Collect details before handoff | Name, email, reason, order number; tags and fields set for routing. | Owner to decide | [hc/escalation], [hc/create-agent] |
| Transfer group | Default Support group for escalated messaging tickets; per-path override. | Owner to decide | [hc/messaging-settings], [hc/escalation] |
| Handoff context for the agent | Full transcript in the ticket; voice adds an AI call summary and a link to the log. | Owner to decide | [hc/voice-agent], [hc/ai-agent-tickets] |
| Handback | Agent becomes first responder until the ticket closes; then the AI answers the next conversation. | Owner to decide | [hc/handoff] |
| AI agent tickets | Every bot-only conversation is a read-only ticket with an "AI agent" badge; becomes normal on escalation. | Owner to decide | [hc/ai-agent-tickets] |
| Agent takeover | Admin or permitted agent takes over an ongoing AI conversation. | Owner to decide | [hc/ai-agent-tickets] |
| Email AI agent | Replies to emails and web form/API requests, after a delay (recommended 15 min, max 720); opening and closing line templates per language. | Owner to decide | [hc/persona], [hc/email-agent] |
| Email sender identity | System user (no seat) or a dedicated user (takes a seat). | Owner to decide | [hc/email-agent] |
| Auto-skip unsuitable email | Mail to non-connected addresses is screened for sales and similar; tagged and sent to humans with no AI reply. | Owner to decide | [hc/email-agent] |
| Email: older than 3 days, agent replies | Default trigger ignores agent replies and tickets older than 3 days. | Owner to decide | [hc/email-agent] |
| Prevent handoff entirely | Community question on running the AI with no human option. | Owner to decide | [hc/zero-handoff] |

### 2.6 AI agents: building, testing, publishing, measuring

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Creation wizard | Brand and knowledge, language and tone, system replies, suggested topics from past tickets, test, activate. | Owner to decide | [hc/create-agent] |
| Topic recommendations from past tickets | Shows likely automation rate and proposes articles and procedures to approve or decline; refreshed weekly. | Owner to decide | [hc/create-agent] |
| Launchpad | Analyses ticket history, generates topics, procedures and articles, tests readiness, then recommends more (Nov 2026). | Owner to decide | [hc/launchpad] |
| Test widget | Try the agent; test conversations use no resolutions. | Owner to decide | [hc/conv-logs], [hc/simulator] |
| Conversation simulator | Generated multi-turn conversations from customer profiles and scenarios; pass rate per procedure (messaging, email). | Owner to decide (compare AI-05) | [hc/simulator] |
| Pre-launch scenario tests in the wizard | Scenario runs with pass/fail; a scenario passes if most runs pass. | Owner to decide | [hc/create-agent] |
| Activate on channels / publish | Changes go live when saved/published; to switch an agent off, remove its channels one by one. | Owner to decide | [hc/ai-on-off], [hc/persona] |
| Conversation logs | Every AI conversation with filters, outcome, resources used, the AI's plan per message, actions and API calls. | Owner to decide | [hc/conv-logs] |
| BSAT (bot satisfaction) | 1–5 rating (emoji or stars) after a dialogue, a procedure or a knowledge answer; not for escalated chats; messaging only. | Owner to decide | [hc/bsat] |
| AI agents dashboard | Conversations, evaluation, satisfaction, topics, knowledge tabs; hourly. | Owner to decide | [hc/ai-dashboard] |
| Automated resolution billing | Pay only for requests resolved without a human. | Owner to decide | [hc/ar-tiers], [hc/ar-manage] |
| Resolution tiers (May 2026) | Verified (LLM-checked, billed), contained (not billed), assisted escalation (not billed). | Owner to decide | [hc/ar-tiers] |
| Resolution allowance | Dollar pool per seat per month; overage allowed or paused; no rollover. | Not planned (no billing in MVP, §1) | [hc/allowance] |
| Outcome-based pricing (EAP) | Bill per resolved-and-closed ticket, AI or human; Copilot assists included. | Not planned | [hc/obp-outcomes], [hc/ar-docs] |
| QA for AI agents | Score bot conversations with QA scorecards; BotQA dashboard (escalation rate). | Not planned (separate QA add-on) | [hc/qa-bots] |

### 2.7 Agent-facing AI (Copilot)

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Auto assist: reply suggestion | In place of the composer, a drafted reply from procedures, articles or similar solved tickets; agent approves or edits. | Release 9 (AI-02, differs: our sources are last 20 public messages and top 5 KB articles) | [hc/auto-assist] |
| Auto assist: suggested actions | Proposes up to 4 actions defined in procedures (plus "set Solved"); some pre-approved actions run on their own. | Owner to decide (differs: Slice 10 "human always sends") | [hc/auto-assist], [hc/auto-assist-procedures] |
| Auto assist: manual instructions | Tells the agent which steps to do by hand. | Owner to decide | [hc/auto-assist] |
| Confidence mode | Suggest only when a quality score passes a threshold; otherwise "Generate suggestion" on demand. | Owner to decide | [hc/auto-assist], [hc/auto-assist-setup] |
| Tag mode | Suggest only on tickets tagged `agent_copilot_enabled` by a trigger (messaging, email). | Owner to decide | [hc/auto-assist-setup] |
| Procedures for auto assist | Knowledge-admin documents: when to use, steps, actions, macros, articles, availability by brand/group/tag. | Owner to decide | [hc/auto-assist-procedures] |
| AI-generated procedure drafts | Weekly, up to 3 drafts per brand from 90 days of solved tickets; max 20 unreviewed. | Owner to decide | [hc/ai-procedures] |
| Suggested first replies | First-reply draft from a macro, else an article (email/web form) or LLM text (messaging); being discontinued 19 Jan 2027. | Release 9 (AI-02 covers reply drafts) | [hc/sfr], [hc/sfr-setup] |
| Suggested macros | Shared macros used on similar past tickets shown at the top of the macro menu, with confidence (add-on). | Owner to decide (macros Release 5) | [hc/suggested-macros] |
| Macro suggestions for admins | Proposes new shared macros from repeated agent replies; weekly. | Owner to decide | [hc/macro-suggestions-admin], [hc/admin-recs] |
| Writing tools | Expand, simplify, make friendlier, make more formal, on selection or whole reply; undo. | Owner to decide (Release 9 candidate) | [hc/writing] |
| Custom prompt in writing tools | Agent types an instruction (fix grammar, bullets); has no ticket context. | Owner to decide | [hc/writing] |
| Rewrite in your tone | Rewrites to match earlier messages with this customer (add-on). | Owner to decide | [hc/writing] |
| Communication guidelines | Per-brand style rules applied to suggestions and tone rewrites; on by default. | Owner to decide | [hc/comm-guidelines] |
| Ticket summary | On-demand recap of public comments (internal notes optional) in a pinned banner; refresh at most every 5 min. | Release 9 (AI-03, differs on trigger and format) | [hc/summaries] |
| Summary stored in a ticket field | Latest summary saved to a field usable in views, macros, API, reports (add-on). | Owner to decide | [hc/summaries-setup], [hc/copilot-allowance] |
| Custom summaries | Admin-written summary instructions chosen by ticket tags (add-on). | Owner to decide | [hc/custom-summaries] |
| Similar tickets | Resolved tickets like this one in a Related tickets panel and search; email/web form, not chat or voice. | Owner to decide | [hc/similar] |
| Merging suggestions | Same requester's tickets from 2 weeks either side, same brand, to merge. | Owner to decide (merge is Release 5, §1e) | [hc/merge-suggestions], [hc/copilot-about] |
| Suggested assignees | Ranks agents who solved similar tickets, for reassignment. | Owner to decide | [hc/assignees], [hc/agent-copilot] |
| Quick answers for agents | AI answer above the agent's knowledge search (see knowledge.md). | Release 9 (AI-02, as knowledge.md) | [hc/ai-overview] |
| Draft in the customer's language | Auto assist suggestions shown in the agent's language and sent in the customer's. | Release 9 (baseline §4 i18n: preferred language drives AI draft language) | [hc/auto-assist], [hc/translate-settings] |
| Conversation translation | Detects a different language, translates inbound and outbound per conversation; show original; also used after an AI agent hands off. | Owner to decide | [hc/translate], [hc/translate-settings], [hc/multilingual] |
| "Translated by AI" disclosure | Optional note on translated messages sent to customers. | Owner to decide | [hc/translate-settings] |
| Translation glossary | Fine-tunes term translations (add-on). | Owner to decide | [hc/translate-settings] |
| Voice call summary and transcript | Post-call transcript and AI summary on the ticket; live suggestions during calls. | Release 9 (if voice ships; shared with AI-03, as [voice.md](voice.md) §2.6) | [hc/copilot-about] |
| QA autoscoring | AI scores every conversation on categories (greeting, empathy, tone, solution offered…). | Owner to decide | [hc/qa-autoscoring], [hc/ai-overview] |
| Quality score | Automatic quality score per interaction, with a dashboard. | Owner to decide | [hc/ai-overview], [hc/ai-on-off] |
| Spotlight | Flags churn risk, escalation, outliers in conversations. | Not planned | [hc/qa-spotlight] |
| Included allowance | 5 uses per agent per month, pooled, max 500; features pause at the cap, no overage. | Release 9 (AI-01, differs: our cap is 2,000,000 tokens a month per workspace) | [hc/copilot-allowance] |
| Group access per feature | "Who has access" lists groups for each Copilot feature. | Owner to decide | [hc/auto-assist-setup], [hc/sfr-setup] |

### 2.8 Intelligent triage

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Topic (intent) prediction | Labels a new ticket with a topic from a 3-level taxonomy, with confidence. | Release 9 (AI-04, differs: 10 seeded intents) | [hc/triage], [hc/triage-topics] |
| Sentiment prediction | Five levels from very positive to very negative, tuned so a problem alone is not negative. | Release 9 (AI-04) | [hc/triage] |
| Language detection | About 150 languages, with confidence. | Owner to decide | [hc/triage] |
| Priority prediction | Not offered by Zendesk; sentiment can drive SLA instead. | Release 9 (AI-04 suggests priority; Zendesk has none) | [hc/triage-workflows] |
| Entities | Admin-defined details (product names) extracted into a custom field. | Owner to decide | [hc/triage-about], [hc/triage-workflows] |
| Confidence fields | Companion fields per prediction: High, Medium or Low. | Owner to decide | [hc/triage], [hc/triage-analyze] |
| Dynamic reclassification | Topic and sentiment re-evaluated on each customer reply (email: latest message; messaging: whole chat). | Owner to decide | [hc/triage] |
| Prebuilt industry topics | Pre-trained topics tailored to the account's tickets; generic set without history. | Owner to decide (§8 q12: generic or tailored) | [hc/triage-topics] |
| Custom topics | Up to 500, name ≤255 chars, description ≤650; category/subcategory/topic. | Owner to decide | [hc/triage-topics] |
| Topic recommendations | Flags overlapping or duplicate topics. | Owner to decide | [hc/triage-topics] |
| Values written to ticket fields | Fields filled at once; agents can change them. | Release 9 (differs: AI-04 says "suggested") | [hc/triage], [hc/triage-display] |
| Triage in triggers, views, SLAs, routing | Route, deflect, escalate, auto-reply by topic, sentiment, language, entity (add-on). | Owner to decide (rules Release 7) | [hc/triage-workflows] |
| Channel and exclusion settings | Per prediction: which channels; exclude agent-created tickets; show in ticket context. | Owner to decide | [hc/triage] |
| Voice transcript classification | Classifies post-call transcripts. | Owner to decide | [hc/triage] |
| Triage reporting | Trends of topics, sentiment, language; report agent corrections. | Owner to decide (reports Release 11) | [hc/triage-about], [hc/triage-display] |
| Triage via API | Values are custom ticket fields, read like any other. | Owner to decide | [hc/triage-api] |
| Version management (sandbox to production) | Save, compare and deploy Copilot and triage settings. | Not planned (no sandbox) | [hc/version-mgmt] |

### 2.9 Knowledge AI (detail in [knowledge.md](knowledge.md) §2.13)

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Writing tools in the article editor | Expand, simplify, tone; up to 5 suggestions. | Owner to decide (knowledge.md q36) | [knowledge.md](knowledge.md) |
| AI article summaries and translations | Summary box; machine translation in the editor. | Owner to decide (differs: KB-04 human translations) | [knowledge.md](knowledge.md), [hc/ai-overview] |
| Generative search and quick answers for customers | AI answer above help centre search results. | Owner to decide (knowledge.md q35) | [knowledge.md](knowledge.md) |
| Knowledge recommendations | Admin copilot suggests articles to create, update, translate from tickets. | Owner to decide | [hc/admin-copilot], [knowledge.md](knowledge.md) |
| Articles generated for an AI agent | Launchpad and the trial setup write articles as AI sources. | Owner to decide | [hc/launchpad], [hc/trial-setup] |

### 2.10 Admin AI

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| AI trial setup from the company website | After verification, enter a website URL; creates an AI agent, views, custom fields, help centre articles and a sample ticket. | Owner to decide (differs: §1e says a business description waits for Release 9) | [hc/trial-setup] |
| Company questions at sign-up | Zendesk asks about the company before verification (questions not listed). | Owner to decide | [hc/trial-setup] |
| Sample ticket with AI reply and suggestion | Shows an AI answer and an AI-suggested reply. | Owner to decide (differs: §1e sample ticket has no AI) | [hc/trial-setup] |
| Admin copilot chat | Answers setup questions, creates or updates triggers, macros, action flows, articles and procedures after preview and confirm. | Owner to decide | [hc/admin-copilot] |
| Weekly insights | Flags week-on-week changes (resolution time, reopens, CSAT, wait). | Owner to decide | [hc/admin-recs] |
| Recommendations | Unused/duplicate rules, routing, macro content, security, QA, Copilot usage, triage automations. | Owner to decide | [hc/admin-recs], [hc/macro-content-recs] |
| Custom agents | Admin-built task agents run by action flows; 100 per account, procedures ≤10,000 chars; free until 31 Jan 2027. | Not planned | [hc/custom-agents] |
| AI hub / Overview page | Status of AI features; per-feature on/off; no global switch; each AI agent switched off separately. | Release 9 (AI-01 kill switch, differs: one switch) | [hc/ai-on-off] |
| Agentic analytics (analyst copilot) | Ask business questions in plain language; included until 31 Jan 2027. | Owner to decide | [hc/ai-overview] |

### 2.11 Trust, data and safety

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| No LLM training on customer data | Vendors contractually barred from training on Service Data. | Owner to decide | [hc/ai-data-use], [hc/gen-ai] |
| Zero data retention at LLM vendors | Requests held in memory only. | Owner to decide | [hc/gen-ai], [hc/ai-trust] |
| Proprietary model training on sanitised data | Zendesk may train its own models on customer data with names and emails removed; excluded under a BAA. | Not planned (we build no models) | [hc/ai-data-use], [hc/ai-trust] |
| Regional inference | Inference kept in the data's region where supported; OpenAI EU endpoints for EU customers. | Owner to decide (data regions EU/UK, ADR-0002) | [hc/ai-data-use], [hc/gen-replies-faq] |
| PII sanitised before the LLM | AI agent text sanitised before it goes to OpenAI. | Release 9 (AI-01 gateway redacts personal data) | [hc/gen-replies-faq] |
| Entity masking | Entities can replace detected data with a placeholder like `<EMAIL>`. | Owner to decide | [hc/entities] |
| Permanent redaction | Agents redact sensitive content in tickets, including AI agent tickets. | Release 10 (redaction, §1e) | [hc/ai-trust], [hc/ai-agent-tickets] |
| AI redaction suggestions | Highlights data for agents to redact (privacy add-on). | Owner to decide | [hc/ai-trust] |
| Erasure of AI data | Deletion schedules can target bot-only conversations. | Release 10 (PRV-02 erases AI logs; PRV-06 retention) | [hc/ai-agent-tickets] |
| Human approval before sending | Auto assist output reaches customers only after an agent approves. | Release 9 (Slice 10: human always sends) | [hc/ai-trust], [hc/auto-assist] |
| Customer not told about auto assist | Customers cannot see that auto assist drafted a reply. | Owner to decide (§8 q12 "AI-assisted" label) | [hc/auto-assist] |
| AI agent identified to customers | Messaging shows the agent as an AI agent with its name/avatar; messages with the AI author subtype carry a disclaimer (see [chat.md](chat.md) §2). | Owner to decide | [hc/ai-trust], [hc/persona] |
| Agents see AI work | Bot badge on AI tickets; pre-approved actions logged in events; tags for accepted suggestions. | Release 9 (AI-06) | [hc/ai-agent-tickets], [hc/auto-assist], [hc/sfr-setup] |
| Grounding (RAG) | Outputs grounded in customer-defined material. | Release 9 (AI-02 grounded in KB) | [hc/ai-trust] |
| Prompt-injection defences | Not described in any page read. | Release 9 (AI-05 planted injection tickets) | [hc/ai-trust] |
| Governance | NIST AI RMF-based programme, impact assessments, ISO and FedRAMP, HIPAA BAA. | Not planned | [hc/ai-trust] |
| PII warning in greeting | Suggests a welcome line asking customers not to share personal data. | Owner to decide | [hc/gen-replies-faq] |

### 2.12 Reporting on AI

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Conversation metrics | Total, understood, unassisted, assisted escalations, automated resolutions, by tier. | Owner to decide | [hc/ai-dashboard] |
| BSAT score | Share of 4–5 ratings; ratings requested and given. | Owner to decide | [hc/ai-dashboard] |
| Custom resolution labels | Resolved, informed, escalated to agent or by email, unresolved, escalation failed. | Owner to decide | [hc/conv-logs] |
| Topic and knowledge tabs | Which topics and articles the AI used. | Owner to decide | [hc/ai-dashboard] |
| Agent overview page | Per-agent resolutions, volume, understood conversations. | Owner to decide | [hc/launchpad] |
| Verified resolution rate, unassisted rate | Analyst copilot dashboard metrics. | Owner to decide | [hc/ai-analyst-dashboard] |
| Usage dashboards | Resolution allowance in dollars by tier and brand; Copilot monthly uses. | Owner to decide | [hc/allowance], [hc/copilot-allowance] |
| Auto assist acceptance rate | Per procedure, and a Copilot agent productivity dashboard. | Owner to decide (compare the 60% target, Slice 10) | [hc/auto-assist-search] |
| Accepted-suggestion tag | `accepted_suggested_first_reply` added when a suggestion is sent as is. | Owner to decide | [hc/sfr-setup] |
| Intelligent triage dashboard | Classification trends, by agent. | Owner to decide | [hc/copilot-allowance] |

---

## 3. Objects and settings

### 3.1 AI agent

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Channel type | enum | messaging, email (incl. API and web form), voice | Chosen at creation; one per agent. | [hc/create-agent] |
| Brand | ref | one | Its help centre connects automatically. | [hc/create-agent] |
| Name | text | default "<brand> AI agent" | Messaging: shown at the top of the widget; email: workspace only. | [hc/create-agent] |
| Default language | locale | one | Used when the customer's locale is unknown. | [hc/create-agent] |
| Languages for translation | locale list | the 29 auto-translated languages | System replies and dialogues translated by AI. | [hc/create-agent], [hc/languages] |
| Channels activated | list | channel endpoints | "Activate on channels"; one active agent per endpoint. | [hc/create-agent] |
| Who can build | role | Client admin (AI agents workspace); procedures also Client editor | Integration builder: Client admin only. | [hc/create-agent], [hc/procedures-create], [hc/integration-builder] |
| Workspace areas | navigation | Build (Knowledge, Personalization, Audiences, Settings), Launch (Integrations), Optimize (Analysis, Agent overview, Recommendations), Actions | Admin-only AI agents workspace. | [hc/procedures-about], [hc/search-rules], [hc/messaging-settings], [hc/launchpad], [hc/ai-dashboard] |

### 3.2 Persona and tone settings (Build > Personalization > Persona)

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Agent name | text | | Matches creation name. | [hc/persona] |
| Company name | text | | Which company it works for. | [hc/persona] |
| Business profile | text | 1–2 short factual English sentences; no instructions or marketing | Same idea as the owner's "Tell us about your business" step. | [hc/persona], [hc/create-agent] |
| Display name | text | messaging and voice only | Name customers see. | [hc/persona] |
| Avatar | image | JPG/PNG/GIF, <100 KB, ~50×50 px; or public URL | Messaging only. | [hc/persona], [hc/messaging-settings] |
| Tone of voice | enum | Professional (default), Informal, Enthusiastic, Custom | Custom needs a tone description. | [hc/persona] |
| Pronoun formality | enum | not listed on the page read | Separate article. | [hc/persona] |
| Answer length | enum | Short 30–60, Medium 60–90, Long 90–120, Very long 120–150 words | Only when answering from knowledge. | [hc/persona] |
| Display sources | boolean | on by default; CSV never listed | Messaging and email. | [hc/persona] |
| Voice and speaking speed | per language | voice agents | Locale affects accent and transcript spelling. | [hc/persona], [hc/create-agent] |
| Inactivity duration | minutes | default 15, max 480 | Messaging. | [hc/persona] |
| Email opening/closing lines | text per language | may use first/last/full name; empty = AI-written | Sent exactly as written; not translated. | [hc/persona] |
| Email delay response | minutes | recommended 15, max 720 | Email. | [hc/persona] |

### 3.3 System replies

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Greeting | text | messaging | Opening message. | [hc/create-agent] |
| Wrap-up | text ×2 | Helpful and Unhelpful versions; Unhelpful can offer escalation | Asks for feedback. | [hc/create-agent] |
| Escalation reply | text | option to collect name, email, reason | Email agents: one escalation message box. | [hc/create-agent] |
| Fallback reply | text | option to offer escalation | No topic and no answer. | [hc/create-agent] |
| Failed escalation reply | text | | Runs if escalation fails. | [hc/escalation] |
| Collect BSAT reply | flow | see 3.14 | | [hc/bsat] |

### 3.4 Knowledge source

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Type | enum | Zendesk help centre; external (web crawler, knowledge connector) | Older import model also Confluence, Salesforce, Freshdesk, CSV. | [hc/knowledge-sources], [hc/knowledge-import-legacy] |
| Count per agent | number | no fixed max; "reasonable" | More sources lower accuracy and add latency. | [hc/knowledge-sources] |
| Freshness | schedule | help centre live; external ≈ every 24 h | Older model: daily, weekly, monthly or never. | [hc/knowledge-sources], [hc/knowledge-import-legacy] |
| Restricted content | rule | follows article view permissions; anonymous customers get public only | Older model needed an admin's email and API token. | [hc/knowledge-sources], [hc/knowledge-import-legacy] |
| Crawler: max pages, max depth, exact URL | numbers, boolean | default depth 15 if not exact URL; 5 s wait for dynamic content | Public sites only. | [hc/knowledge-import-legacy] |

### 3.5 Search rule (Build > Audiences > Search rules)

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Name, description | text | name required | Description helps the AI too. | [hc/search-rules] |
| Knowledge sources | list | one or more | | [hc/search-rules] |
| Filter field | enum | Article, Locale, Labels, URL (older accounts) | Labels don't work for Confluence. | [hc/search-rules] |
| Operator | enum | Equals, Does not equal, Contains, Includes any/all/none | | [hc/search-rules] |
| Match | enum | ALL (default), ANY | | [hc/search-rules] |
| When to apply | enum | only when referenced; ALL segments match; ANY segment matches | | [hc/search-rules] |
| Default rule | system | searches everything; editable, not deletable | | [hc/search-rules] |

### 3.6 Topic and generative procedure

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Topic | object | e.g. returns, refunds | Formerly use case; linked to one reply method. | [hc/ai-glossary] |
| Reply method | enum | generative procedure, dialogue | Email agents: procedures only. | [hc/ai-glossary], [hc/ai-agents-start] |
| Procedure name, description | text | | Help the AI pick the procedure. | [hc/procedures-about] |
| Procedure text | plain language | | Natural-language editor for agents made on or after 9 Dec 2026; visual map before. | [hc/procedures-about], [hc/procedures-nl] |
| Steps / blocks | enum | generate answer, ask question, collect parameter, check condition, run integration, CRM action, search or answer from knowledge (with search rule), link to flow, run template, escalate to human or team | Inserted with "/" in the editor. | [hc/procedures-about], [hc/procedures-create], [hc/search-rules] |
| Channel and segment availability | filters | | Tabs Topics / System / Templates; filter by category, channel, segment. | [hc/procedures-about] |
| Versions | history | edit, test, restore | | [hc/procedures-create] |
| Limits | | no buttons or carousels; one procedure request per email reply | | [hc/procedures-create], [hc/email-agent] |

### 3.7 Dialogue blocks (scripted flows)

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Message block | text | HTML/Markdown if rich messaging on | | [hc/messaging-settings] |
| Availability block | condition | agents online / business hours | Put at the start of escalation paths. | [hc/escalation] |
| Escalation block | action | Forward to agent (group or team) or Send an email (no longer recommended) | "Escalate to team" and "Escalation fallback" in Details. | [hc/escalation] |
| Generative replies block | action | with default or chosen search rule | | [hc/search-rules], [hc/gen-replies-faq] |
| Integration / action flow block | action | Success and Fallback outcomes | | [hc/actions] |
| Conditional block, Link to | logic | uses parameters and segments | | [hc/bsat], [hc/segments-ai] |

### 3.8 Instruction

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Internal name | text | never shown or sent to the AI | | [hc/instructions] |
| Instruction text | text | no stated max | Shapes wording only. | [hc/instructions] |
| Status | enum | Active, Inactive | Q&A says new ones start Inactive. | [hc/instructions] |
| Count | number | ≤40 messaging, ≤20 email | | [hc/instructions] |
| Test | action | inline, "Test selected", "Test AI agent" | Delete is permanent. | [hc/instructions] |

### 3.9 Entity, parameter, segment

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Entity: preset | enum | email, credit card, IBAN, US SSN, national ID codes | | [hc/entities] |
| Entity: custom rule | enum | regex, expression list (whole words, lemmatisation), synonym CSV | Name: letters, digits, `_`, `-`. | [hc/entities] |
| Entity: Sanitize | boolean | replaces value with a placeholder (`<EMAIL>`) | Where masking applies is not stated. | [hc/entities] |
| Entity: Case sensitive | boolean | | | [hc/entities] |
| Entity data lifetime | duration | 2 h after inactivity | | [hc/parameters] |
| Parameter source | enum | CRM, session, backend integration | Can't reuse system parameter names. | [hc/parameters] |
| `bsatScore` | int | 1–5, -1 "Not now", unset | Session parameter. | [hc/bsat] |
| Segment | rule set | one or more session parameters (locale, language, customer type) | Used in flows, search rules, logs. | [hc/segments-ai] |

### 3.10 Action and integration

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Kind | enum | configured action, custom action, action flow; integration builder (legacy) | Actions menu in the AI agents workspace. | [hc/actions] |
| Scope | enum | agent, topic, dialogue block, procedure | Configured actions at all levels; others block/procedure. | [hc/actions] |
| Integration: name, description | text | | Description tells the AI when to call it. | [hc/integration-builder] |
| Request parameters | list | key, type, test value, required | Collected before the call. | [hc/integration-builder] |
| Environment | object | method, URL, auth, headers, JSON body; one default | Sandbox vs production. | [hc/integration-builder] |
| Auth | enum | none, API key, bearer, basic, OAuth 2.0, AWS SigV4, custom expiring token | | [hc/integration-builder], [hc/backend-api] |
| Scenarios | ordered list | Success (2xx), Failure, Fallback (always last); one fires | JSONata queries. | [hc/integration-builder] |
| Output mapping | key → JSONata | live preview | Becomes session parameters. | [hc/integration-builder] |
| Backend limits | | answer in 30 s; REST or GraphQL | | [hc/backend-api] |

### 3.11 Handoff and escalation settings

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Transfer group | ref | Support group | Launch > Integrations > CRM integration > Messaging settings. | [hc/messaging-settings] |
| Escalate to team | ref | per escalation block | Overrides transfer group. | [hc/escalation] |
| Escalation fallback | ref | dialogue | e.g. failed escalation reply. | [hc/escalation] |
| Precondition | rule | at least one customer or AI message | | [hc/escalation] |
| Email automation (zero-training email agents) | enum | keep active / stop after N topics; reply delay (15 min recommended) | Tag `escalated_by_ultimate` at end. | [hc/escalation] |
| Unsuitable email tag | tag | `escalated_by_support_email` | No setting to turn it off. | [hc/email-agent] |
| Voice routing | rule | Group field set by AI wins, then number's group | Silent greeting avoids a double greeting. | [hc/voice-agent] |
| Handback | event | at Solved → Closed (default 4 days; editable 1 h to 28 days) | Customer must write first. | [hc/handoff] |

### 3.12 AI agent ticket

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Created | event | messaging: first customer message; email: on arrival; voice: call connects | | [hc/ai-agent-tickets] |
| Status | enum | messaging New, email Open while ongoing; Solved on release; Closed 4 days later | | [hc/ai-agent-tickets] |
| Assignee | ref | blank until escalation | Bot icon in lists. | [hc/ai-agent-tickets] |
| Read-only | boolean | except followers, CCs; admins may edit tags, fields, notes | | [hc/ai-agent-tickets] |
| Ends after | duration | 4 days without reply | | [hc/ai-agent-tickets] |
| Resolution type | field | "Automated" | Usable in reports. | [hc/ai-agent-tickets] |
| API scope | param | `?support_type_scope=ai_agent` on `/api/v2/tickets`, `/api/v2/incremental/tickets` | Excluded by default. | [hc/ai-agent-tickets] |
| Deletion | rule | only Solved/Closed; doesn't refund a resolution | | [hc/ai-agent-tickets] |

### 3.13 Email AI agent settings

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Sender | enum | system user (no seat) or chosen user (seat) | Build > Personalization > General > Sender. | [hc/email-agent] |
| Automation trigger (legacy) | trigger | public comment, brand, channel Email, received at address; webhook POST | Ignores agent replies and tickets >3 days old by default. | [hc/email-agent] |
| Customer name variables | fields | `customerFirstName`, `customerLastName`, `customerFullName` | | [hc/email-agent] |

### 3.14 BSAT (bot satisfaction)

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Trigger | enum | end of dialogue (+delay), end of procedure (+delay), knowledge answer shared; or a Link-to block | Once per conversation; never after escalation. | [hc/bsat] |
| Scale | enum | 1–5 emoji (default) or stars; "Not now" | WhatsApp: stars only. | [hc/bsat] |
| Question | text | 3 presets or own, per language | | [hc/bsat] |

### 3.15 Conversation log record

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Time frame | filter | Today … Last month, custom; default 7 days (UTC) | | [hc/conv-logs] |
| Source | enum | Live, AI agent, Test widget, Imported | | [hc/conv-logs] |
| Status | enum | Automated resolution (verified or not), Assisted escalation (agent, email, failure), Unassisted | | [hc/conv-logs] |
| Custom resolution | enum | Resolved, Informed, Escalated to agent, Escalated via email, Unresolved, Escalation failed, Undefined | Messaging and voice. | [hc/conv-logs] |
| Per AI message | detail | topic, AI's plan, procedure step, pre-personalisation text, active instructions, persona | | [hc/conv-logs] |
| Actions and API calls | detail | timestamp, scenario, request and session parameters, errors | | [hc/conv-logs] |
| Retention | | not stated | | [hc/conv-logs] |

### 3.16 Automated resolution and allowance

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Tier | enum | Verified (billed), Contained, Assisted escalation | Verified = no further help asked and an LLM judged it solved. | [hc/ar-tiers] |
| Counted at | event | messaging/email: 72 h after first message; voice: hang-up | | [hc/ar-tiers] |
| Included allowance | $ per seat per month | Suite Team 2, Growth 5, Professional 5, Enterprise 10, Ent. Plus 10; Support plans 2 | Max $5,000 a year; no rollover. | [hc/allowance] |
| Overage | enum | allow (default, pay-as-you-go) or pause | Account owner sets it. | [hc/allowance], [hc/ar-manage] |
| Scope | | AI agents only, not Copilot | | [hc/ar-manage] |

### 3.17 Conversation simulator

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Customer profile | object | fictional customer | Several per run. | [hc/simulator] |
| Scenario | versioned object | preset or own | Can fail if the agent lacks an action. | [hc/simulator] |
| Run | object | scenario version, profiles, channel, conversations per profile | Takes minutes. | [hc/simulator] |
| Result | per conversation | pass/fail, turns, messages, duration, errors | Pass rate = passed / finished. | [hc/simulator] |

### 3.18 Auto assist settings and procedure

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Who has access | groups | all by default | Admin Center > AI > Agent copilot > Auto assist. | [hc/auto-assist-setup] |
| Suggestion modes | toggles | confidence, tag, both; at least one | | [hc/auto-assist-setup] |
| Tag | tag | `agent_copilot_enabled` | Added by a trigger (status New, channel, intent). | [hc/auto-assist-setup] |
| Extra sources | toggles | external connections, crawler, internal-article segments | Text replies only. | [hc/auto-assist-setup] |
| Procedure: name, when to use | text | | Name seen by admins only. | [hc/auto-assist-procedures] |
| Procedure: instructions | rich text | headings, lists; no images | One language, adapts to ticket. | [hc/auto-assist-procedures] |
| Procedure: actions | list | standard, custom, action flows; agent-approved or pre-approved | ≤4 suggested at a time. | [hc/auto-assist-procedures] |
| Procedure: macros, articles | refs | active shared macros; ≤4 articles | | [hc/auto-assist-procedures] |
| Procedure: availability | filters | brands, groups, tags | | [hc/auto-assist-procedures] |
| Procedure: status | enum | Draft, Published, "AI generated" | | [hc/auto-assist-procedures], [hc/ai-procedures] |

### 3.19 Copilot feature settings

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Suggest first replies | toggle + groups | email, web form, messaging; high confidence only | AI > Agent copilot > Suggestions. | [hc/sfr-setup] |
| Suggest ticket assignees | toggle + groups | on by default | Same page. | [hc/assignees] |
| Writing tools | toggle | Expand, Simplify, Friendlier, More formal, Custom prompt, Rewrite in your tone | AI > Agent copilot > Writing tools. | [hc/writing], [hc/comm-guidelines] |
| Communication guidelines | name, text, brands | one set per brand | Custom rules beat inferred tone. | [hc/comm-guidelines] |
| Summarize conversations | toggle, include internal notes | | Under Ticket context. | [hc/summaries-setup] |
| Custom summary | name, description, instructions, tags, active | most matching tags wins | Default summary optional. | [hc/custom-summaries] |
| Allow agents to translate conversations | toggle | all channels | Objects and rules > Tickets > Settings. | [hc/translate-settings] |
| Show AI translation disclosure | toggle | "Translated by AI" note to customers | | [hc/translate-settings] |
| Suggested macros | toggle | shared macros only | Workspaces > Agent tools > Macros. | [hc/suggested-macros] |
| Monthly uses | counter | 5 per agent, pooled, max 500; unlimited with add-on | What counts: each writing tool use, manual summary, merge confirm, opening a similar ticket. | [hc/copilot-allowance] |

### 3.20 Intelligent triage fields on a ticket

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Topic (was Intent) | custom field | prebuilt or custom topic | Name shows "Intent" for add-on buyers before 11 Jun 2026. | [hc/triage], [hc/triage-api] |
| Topic Confidence | custom field | High, Medium, Low | | [hc/triage-api], [hc/triage-analyze] |
| Sentiment | custom field | 5 levels, very positive to very negative | | [hc/triage] |
| Sentiment Confidence | custom field | | | [hc/triage-api] |
| Language | custom field | ~150 languages; not re-evaluated | | [hc/triage] |
| Language Confidence | custom field | | | [hc/triage-api] |
| Entity fields | custom field | admin-defined | | [hc/triage-workflows] |
| Input | | subject + first public comment; then latest message (dynamic) | Not on follow-ups, imports, unconfigured channels. | [hc/triage], [hc/triage-api] |
| Visibility | per form | shown by default with one form | Agents may edit. | [hc/triage-display] |
| Rule language | | triggers, views, reports use values in English only | | [hc/triage-workflows] |
| Topic object | name ≤255, description ≤650, category, subcategory | ≤500 custom; no dashes, underscores, colons | | [hc/triage-topics] |

### 3.21 Admin copilot recommendation

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Area | enum | Copilot, Account, Knowledge, AI agents | | [hc/admin-copilot] |
| Type | enum | workflow cleanup, routing, macro content, trust and safety, QA, Copilot usage, task automation, auto assist, AI procedures | Some need the add-on. | [hc/admin-recs] |
| Actions | | Help me review, open configuration, save, dismiss, mark done | Admin confirms every change. | [hc/admin-recs] |

---

## 4. Screens

Descriptions only; no screenshots were taken or copied.

### 4.1 Customer side

| Screen | What it shows | What the customer can do | Source |
| --- | --- | --- | --- |
| Web widget with AI agent | Agent's display name and avatar at the top; greeting; AI answers with optional source links; buttons and carousels from dialogues. | Ask in free text, pick options, rate (BSAT), ask for a human. | [hc/create-agent], [hc/persona], [hc/bsat] |
| Handoff in the widget | Escalation reply, optional name/email/reason form, then the human joins the same conversation; out-of-office trigger if closed. | Wait, or continue by email. | [hc/create-agent], [hc/handoff], [hc/escalation] |
| Email reply from AI agent | Brand name and support address as sender; opening line, AI answer, closing line, fixed footer. | Reply to continue; ask for a person. | [hc/email-agent], [hc/persona] |
| Help centre answer | AI answer above search results (see knowledge.md). | Rate the answer. | [knowledge.md](knowledge.md) |
| Phone call with AI agent | Voice greeting, conversation, filler while it works, transfer to queue. | Talk, ask for a person. | [hc/voice-agent] |
| Translated agent message | Message in the customer's language, with optional "Translated by AI" note. | | [hc/translate-settings] |

### 4.2 Agent side (Agent Workspace)

| Screen | What it shows | What the agent can do | Source |
| --- | --- | --- | --- |
| AI agent ticket | Bot icon, "AI agent" badge, greyed properties, hidden composer and macros, footer note, transcript. | Read, take over, add internal note (if allowed). | [hc/ai-agent-tickets] |
| Escalated ticket | Normal ticket with transcript, fields the AI set; voice: transcript, summary, recording, log link. | Reply as usual. | [hc/ai-agent-tickets], [hc/voice-agent] |
| Auto assist panel (replaces composer) | Suggested reply, suggested actions, instructions, sources and rationale; auto assist icon. | Approve, edit (in own language), switch off to write manually, "Generate suggestion". | [hc/auto-assist], [hc/auto-assist-procedures] |
| Suggested first reply in composer | Pre-filled draft with a banner naming its macro or article. | Tab to accept, edit, Escape to reject. | [hc/sfr] |
| Writing tools menu | Enhance writing icon in the composer with the options. | Apply to selection, Submit, undo. | [hc/writing] |
| Ticket summary banner | Pinned under the header; collapse, hide, refresh. | View, refresh (5-min limit). | [hc/summaries] |
| Related tickets panel | Resolved similar tickets with hover previews, merge suggestions, badge count. | Open, merge. | [hc/similar], [hc/merge-suggestions] |
| Macro menu | Red badge, top suggested macros with confidence. | Apply, preview, dismiss. | [hc/suggested-macros] |
| Reassign modal | Suggested assignees with similar solved tickets. | Reassign in one click. | [hc/assignees] |
| Triage fields | Topic, sentiment, language in properties; topic/sentiment in ticket context. | Correct the values. | [hc/triage], [hc/triage-display] |
| Translation banner | Detected language; Translate, Stop, Show original, Show translation. | Start or stop translating. | [hc/translate] |

### 4.3 Admin side

| Screen | What it shows | What the admin can do | Source |
| --- | --- | --- | --- |
| Trial automatic setup | Website URL step, progress messages, list of created items, "Ask a question" test page. | Review each item, test, open the trial. | [hc/trial-setup] |
| AI agent creation wizard | Knowledge, language and tone, system replies, topic recommendations with automation rate, test results, activation. | Approve/decline suggestions, test, activate. | [hc/create-agent] |
| AI agents workspace: Build | Knowledge sources, procedures (Topics/System/Templates tabs), persona, audiences, search rules, settings. | Edit, test in side window, save, publish. | [hc/procedures-about], [hc/persona], [hc/search-rules] |
| Procedure editor | Plain text (new) or summary plus procedure map (legacy); "/" inserts. | Write, refine, publish, restore a version. | [hc/procedures-create], [hc/procedures-nl] |
| Conversation simulator | Runs history, procedure pass rates, transcripts in a side panel. | Create scenarios and profiles, run. | [hc/simulator] |
| Conversation logs | Filterable list; per-conversation details, messages, actions, API calls. | Inspect, jump to edit. | [hc/conv-logs] |
| AI agents dashboard and Agent overview | Overview metrics, tabs, filters; recommendations. | Filter, group, act on recommendations. | [hc/ai-dashboard], [hc/launchpad] |
| Admin Center > AI | Overview (AI hub), Agent copilot (Auto assist, Suggestions, Writing tools), Topic/Sentiment/Language, Admin copilot (Recommendations). | Turn features on or off per group. | [hc/ai-on-off], [hc/auto-assist-setup], [hc/triage] |
| Admin copilot panel | Chat, quick prompts, previews of changes. | Ask, confirm changes. | [hc/admin-copilot] |
| Usage pages | Copilot monthly usage; resolution allowance and overage. | Buy more, set overage. | [hc/copilot-allowance], [hc/allowance] |

---

## 5. Differences from our current baseline

### 5.1 The contradiction, stated plainly

- Baseline §1 (line ~291) says ChatNow's AI drafts and summarises for agents but **never answers customers on its
  own**; Slice 10 is titled "agent-only, human always sends".
- Baseline §1 (line ~295) lists a **customer-facing AI agent first** among the V1 items for the 2 to 3 months after
  MVP.
- Baseline §1e (line ~233) says the onboarding does **not** ask for a business description for an AI agent ("waits
  for Release 9"), and (line ~252) drops Zendesk's trial checklist because it "lists AI work we don't do". The owner
  has since shown Zendesk's "Tell us about your business" step and wants a similar step to set up an AI agent.
  Zendesk's own version (§2.10) uses that information to build a customer-facing AI agent, views, fields and
  articles.
- Release 9 in the roadmap is "AI assist" with no customer-facing agent. These cannot all hold; every
  customer-facing row in section 2 is "Owner to decide" until question 1 is answered.
- Knowledge.md questions 35 (AI answers in help centre search) depend on the same answer.

### 5.2 Baseline rules versus Zendesk

| Rule | ChatNow baseline | Zendesk |
| --- | --- | --- |
| AI-01 gateway | One gateway redacts personal data, logs every call 30 days, 20 s timeout. | Sanitises AI agent text before OpenAI; entities can mask data; conversation logs kept (retention not stated); backend APIs must answer in 30 s. No single gateway described. |
| AI-01 cap | 2,000,000 tokens a month per workspace; admins can only lower it. | Copilot: 5 uses per agent a month, pooled, max 500, then pause (unlimited with add-on). AI agents: dollar allowance per seat, overage allowed or paused by the owner. No token cap. |
| AI-01 kill switch | One switch. | Per-feature toggles in the AI hub; each AI agent switched off by removing its channels. No global switch. |
| AI-02 drafts | Grounded in the last 20 public messages and top 5 KB articles. | Auto assist reads all public comments and internal notes, procedures (up to 4 articles each), or similar solved tickets; suggested first replies use macros first. Drafts also propose actions, some run without approval. |
| AI-03 summary | For tickets with 4+ messages, at most 5 bullets. | On demand, any length ticket, public comments (internal notes optional), refresh at most every 5 min, format set by admin-written custom summaries. |
| AI-04 triage | Suggested intent, sentiment and **priority** within 10 s, 10 seeded intents. | Topic, sentiment, language, entities written straight into fields with High/Medium/Low confidence; no priority prediction; industry-tuned taxonomy plus up to 500 custom topics. |
| AI-05 evaluation | 50-ticket evaluation set with planted prompt-injection tickets. | Conversation simulator and per-procedure tests for AI agents; procedure test for auto assist. No public mention of prompt-injection testing. |
| AI-06 visibility | Agents see where AI helped. | AI agent tickets badged; pre-approved actions in events; accepted-suggestion tag; customers are not told auto assist drafted a reply; optional "Translated by AI" note to customers. |
| Success target | 60% of drafts sent with light or no edits. | Acceptance rate per auto assist procedure and an agent productivity dashboard; no edit-distance measure described. |
| KB-04 | Human translations. | AI translation of articles, agent conversations, AI agent replies. |
| §4 i18n | Customer's preferred language drives AI draft language. | Suggestions shown in the agent's language, sent in the customer's. |
| §8 q12 | Open: "AI-assisted" label for customers; seeded intents generic or tailored. | No label for assisted replies; AI agents identified as such; topics tailored to each account's tickets. |
| §1 no billing in MVP | No plans or seat limits. | AI priced per verified resolution or per outcome; Copilot as a paid add-on. |

### 5.3 Places Zendesk's own docs disagree

- **Natural-language procedures**: the "about procedures" page says agents created on or after 9 Dec 2026 use the
  text editor; the October announcement says text editing arrives in December and all procedures move in January
  2027 ([hc/procedures-about], [hc/procedures-nl]).
- **Instructions**: the main text says a new instruction applies at once; the Q&A says new instructions start
  Inactive ([hc/instructions]).
- **Admin copilot in the AI agents workspace**: described as early access in one section, unavailable in the Q&A
  ([hc/admin-copilot]).
- **AI-generated procedure drafts**: 90 days of solved tickets on the procedure page; a search extract of an
  announcement cites 30 days for new customers ([hc/ai-procedures], [hc/ai-procedure-drafts-new]).
- **Voice**: an older Talk FAQ says AI agents cannot answer calls; the voice AI agent page says they can
  ([hc/talk-ai-faq], [hc/voice-agent]).
- **Generative replies FAQ** says messaging and email only, and names OpenAI as the LLM; the generative AI page lists
  AWS Bedrock, Azure, Groq, Fireworks, OpenAI, Gemini and ElevenLabs ([hc/gen-replies-faq], [hc/gen-ai]).
- **Model training**: the trust page says customers control proprietary training; the data-use page says Zendesk
  may use Service Data for its own models and names no opt-out ([hc/ai-trust], [hc/ai-data-use]).
- **Copilot packaging**: some pages tie copilot to the old "Advanced AI" add-on, others to the Copilot add-on
  ([hc/merge-suggestions], [hc/copilot-about]).

---

## 6. Open questions for the owner

1. Will ChatNow have an AI agent that answers customers on its own (baseline §1 says never; V1 says first)? If
   yes, in which release, and on which channels: chat widget, email, help centre search, web form?
   **Owner (21 Dec 2026, baseline §1f): yes, in its own release, 9b, straight after Release 9; chat widget first; answers only from published help-centre articles; a person always one tap away. Questions 2 to 35 go to its own grilling.**
2. If yes to 1: answers from the knowledge base only, or also scripted flows, plain-language procedures and actions
   that call the business's systems (order lookups)?
3. If yes to 1: does the onboarding "Tell us about your business and FAQs" step come with it, and does it also
   write starter articles, views or fields (Zendesk does all four), or only describe the business to the AI?
   **Owner (21 Dec 2026, baseline §1f): the "Tell us about your business" step comes with Release 9b, not Release 2; what else it writes is for that grilling.**
4. If yes to 1: is the AI agent free in every plan, capped, or priced per resolution later?
5. If yes to 1: handoff rules: always offer "talk to a person"; only when agents are online; collect name, email
   and reason first; which group receives it?
6. If yes to 1: does every bot-only conversation become a ticket (Zendesk: read-only "AI agent" tickets), or only
   escalated ones?
7. If yes to 1: how is the AI agent shown to customers (name, avatar, an "AI" label), and can it be named per
   workspace?
8. If yes to 1: tone and length settings (Zendesk: 4 tones, 4 lengths) and written instructions: which?
9. If yes to 1: bot satisfaction rating (1–5) separate from ticket CSAT (3 faces, Release 7)?
10. If yes to 1: how do we test before going live: a test widget, simulated conversations, a pass rate threshold?
11. AI-02 drafts: replace or add to the last-20-messages-plus-top-5-articles rule with similar solved tickets,
    macros and internal notes as sources?
12. May AI drafts propose actions (set status, fields, tags) for the agent to approve, or text only?
13. Drafts in the composer: shown automatically on every ticket, only when confident, or only on request?
14. A "first reply" draft special case, or one draft rule for every reply (Zendesk is dropping first replies in
    Jan 2027)?
15. AI-03 summary: keep "4+ messages, ≤5 bullets", or on demand at any length? Include internal notes? Refresh
    limit? Store it on the ticket?
16. AI-04: keep priority prediction (Zendesk has none)? Add language detection and entities?
17. AI-04: write predictions into fields with confidence (Zendesk) or show them as suggestions the agent accepts?
18. AI-04: the 10 seeded intents: generic for everyone, or tailored per workspace (§8 q12)? Can admins add their
    own, and how many?
19. Can rules (Release 7) use predicted intent, sentiment and language as conditions?
20. Writing tools (expand, simplify, friendlier, more formal, custom prompt): in Release 9, later, or never?
21. Per-brand style guidelines for AI text: in?
22. Suggested macros, similar tickets and merge suggestions: in Release 9 alongside macros (Release 5) and merge
    (Release 5)?
23. Live AI translation of conversations for agents: in, and does it show customers a "Translated by AI" note?
24. Should customers ever see that a reply was AI-assisted (§8 q12)? Zendesk does not tell them.
25. AI-01 cap: keep 2,000,000 tokens per workspace a month, or count uses per agent like Zendesk? What do agents
    see when it runs out?
26. Kill switch: one switch for all AI, per-feature switches, per-group access, or all three?
27. Which LLM processing region for EU and UK workspaces, and do we promise zero retention at the provider?
28. Where are AI call logs (30 days, AI-01) shown: to admins in the app, or operator only?
29. AI-05: besides the 50-ticket set, do admins get any testing screen of their own?
30. AI-06: what exactly marks AI help: a badge on the message, a history line, a tag?
31. How is the 60% "light or no edits" target measured, and is it shown to admins?
32. Admin AI help (a chat that proposes triggers and macros, weekly insights, clean-up recommendations): in, and
    when?
33. AI-written knowledge articles from tickets (launchpad, knowledge.md q33 and q36): in?
34. Voice AI agent and call summaries: out until there is a voice channel?
35. Reporting on AI (resolutions, handoff rate, intents, draft acceptance): Release 11 with reports, or Release 9?

---

## Sources

[hc/ai-agents-about]: https://support.zendesk.com/hc/en-us/articles/6970583409690
[hc/ai-agents-start]: https://support.zendesk.com/hc/en-us/articles/8724978128282-Getting-started-with-AI-agents
[hc/ai-glossary]: https://support.zendesk.com/hc/en-us/articles/8357751626266-AI-agents-glossary
[hc/packaging-2026]: https://support.zendesk.com/hc/en-us/articles/10487730059034-Announcing-expanded-access-to-AI-agent-capabilities-for-all-Zendesk-customers
[hc/create-agent]: https://support.zendesk.com/hc/en-us/articles/10488757995034-Creating-an-AI-agent-to-automatically-resolve-customer-issues
[hc/persona]: https://support.zendesk.com/hc/en-us/articles/8357758773658-Customizing-the-identity-tone-of-voice-and-pronoun-formality-for-an-AI-agent
[hc/instructions]: https://support.zendesk.com/hc/en-us/articles/8357749291290-Using-instructions-to-influence-AI-agent-responses
[hc/procedures-about]: https://support.zendesk.com/hc/en-us/articles/10473649691418-About-generative-procedures-for-AI-agents
[hc/procedures-create]: https://support.zendesk.com/hc/en-us/articles/8979864563610-Creating-generative-procedures-to-shape-flexible-conversation-flows-for-AI-agents
[hc/procedures-nl]: https://support.zendesk.com/hc/en-us/articles/11261279498266-Announcing-natural-language-text-procedures-for-AI-agents
[hc/knowledge-sources]: https://support.zendesk.com/hc/en-us/articles/8357749301658-Connecting-knowledge-sources-to-power-generative-replies-in-AI-agents
[hc/knowledge-import-legacy]: https://support.zendesk.com/hc/en-us/articles/10791195957530-Importing-knowledge-sources-to-power-generative-replies-in-AI-agents-AI-agents-Advanced-only
[hc/search-rules]: https://support.zendesk.com/hc/en-us/articles/9185497386394-Configuring-search-rules-for-knowledge-sources-for-AI-agents
[hc/gen-replies-faq]: https://support.zendesk.com/hc/en-us/articles/8357756420506-Generative-replies-FAQs
[hc/languages]: https://support.zendesk.com/hc/en-us/articles/8357749663130-Languages-supported-by-AI-agents
[hc/multilingual]: https://support.zendesk.com/hc/en-us/articles/9466418506010-Best-practices-for-supporting-multiple-languages-in-an-AI-agent
[hc/entities]: https://support.zendesk.com/hc/en-us/articles/8357749740698-Creating-entities-in-conversation-flows-for-AI-agents
[hc/parameters]: https://support.zendesk.com/hc/en-us/articles/9522180655386-Using-parameters-in-AI-agents †
[hc/segments-ai]: https://support.zendesk.com/hc/en-us/articles/9413046533530-Creating-segments-to-target-specific-customers-in-AI-agent-conversations †
[hc/actions]: https://support.zendesk.com/hc/en-us/articles/10783053154202-About-actions-in-AI-agents
[hc/integration-builder]: https://support.zendesk.com/hc/en-us/articles/8357756844442-About-the-integration-builder-for-AI-agents
[hc/custom-integration]: https://support.zendesk.com/hc/en-us/articles/8357756827674-Preparing-to-create-a-custom-integration-for-an-AI-agent
[hc/backend-api]: https://support.zendesk.com/hc/en-us/articles/8357749781274
[hc/escalation]: https://support.zendesk.com/hc/en-us/articles/8357756604186-Configuring-escalation-strategies-and-flows-for-AI-agents
[hc/messaging-settings]: https://support.zendesk.com/hc/en-us/articles/10050437105946-Managing-AI-agents-connected-to-messaging-channels
[hc/email-agent]: https://support.zendesk.com/hc/en-us/articles/9985221852954-Managing-AI-agents-connected-to-email-channels
[hc/handoff]: https://support.zendesk.com/hc/en-us/articles/4408824482586-Managing-conversation-handoff-and-handback
[hc/ai-agent-tickets]: https://support.zendesk.com/hc/en-us/articles/9204149016346-Understanding-AI-agent-tickets-for-AI-agent-only-conversations
[hc/zero-handoff]: https://support.zendesk.com/hc/en-us/articles/9865922621082-Can-I-configure-my-AI-agent-to-prevent-conversation-handoff-to-agents †
[hc/voice-agent]: https://support.zendesk.com/hc/en-us/articles/10169333291290-About-voice-AI-agents
[hc/talk-ai-faq]: https://support.zendesk.com/hc/en-us/articles/10220384522010-Can-I-use-an-AI-agent-in-Zendesk-Talk †
[hc/simulator]: https://support.zendesk.com/hc/en-us/articles/11126903515034-Using-the-conversation-simulator-to-test-your-AI-agents
[hc/conv-logs]: https://support.zendesk.com/hc/en-us/articles/8357749580186-Reviewing-conversation-logs-for-AI-agents
[hc/bsat]: https://support.zendesk.com/hc/en-us/articles/8357749459482-Collecting-AI-agent-satisfaction-BSAT-ratings-for-AI-agents
[hc/ai-dashboard]: https://support.zendesk.com/hc/en-us/articles/11338937099034
[hc/ai-dashboard-reporting]: https://support.zendesk.com/hc/en-us/articles/9510024609178 (not authorised even when signed in; not read)
[hc/ai-analyst-dashboard]: https://support.zendesk.com/hc/en-us/articles/11046706190746-Understanding-the-AI-agents-dashboard-in-analyst-copilot-EAP †
[hc/launchpad]: https://support.zendesk.com/hc/en-us/articles/11469861874586-Announcing-AI-agent-launchpad
[hc/ar-tiers]: https://support.zendesk.com/hc/en-us/articles/9570369117338-About-automated-resolution-tiers
[hc/ar-manage]: https://support.zendesk.com/hc/en-us/articles/6958358659226-Managing-your-automated-resolutions
[hc/ar-docs]: https://support.zendesk.com/hc/en-us/articles/10702364146842-Documentation-resources-for-understanding-automated-resolution-usage
[hc/allowance]: https://support.zendesk.com/hc/en-us/articles/10479587390106-Managing-resolution-allowances
[hc/obp-outcomes]: https://support.zendesk.com/hc/en-us/articles/11212247844762-About-outcome-definitions-for-outcome-based-pricing-EAP
[hc/qa-bots]: https://support.zendesk.com/hc/en-us/articles/7418648293018-Evaluating-the-performance-of-AI-agents-using-Zendesk-QA
[hc/qa-autoscoring]: https://support.zendesk.com/hc/en-us/articles/7043747123354-Understanding-autoscoring-categories †
[hc/qa-spotlight]: https://support.zendesk.com/hc/en-us/articles/7043759586074-Spotlight †
[hc/ai-overview]: https://support.zendesk.com/hc/en-us/articles/10018448457498-Overview-of-AI-in-Zendesk
[hc/copilot-about]: https://support.zendesk.com/hc/en-us/articles/5524125586330-About-Zendesk-Copilot
[hc/copilot-allowance]: https://support.zendesk.com/hc/en-us/articles/10269211633050-Managing-your-Copilot-AI-features-and-usage-allowance
[hc/agent-copilot]: https://support.zendesk.com/hc/en-us/articles/7908817636378
[hc/auto-assist]: https://support.zendesk.com/hc/en-us/articles/9945148867866-About-auto-assist
[hc/auto-assist-setup]: https://support.zendesk.com/hc/en-us/articles/8013454025114-Turning-on-and-configuring-auto-assist
[hc/auto-assist-procedures]: https://support.zendesk.com/hc/en-us/articles/7924047699738-Creating-procedures-for-auto-assist
[hc/auto-assist-search]: https://support.zendesk.com/hc/en-us/articles/8984493142810-Setting-up-auto-assist †
[hc/ai-procedures]: https://support.zendesk.com/hc/en-us/articles/10140109521178-Reviewing-and-publishing-AI-generated-procedures-for-auto-assist
[hc/ai-procedure-drafts-new]: https://support.zendesk.com/hc/en-us/articles/10694123694362-Announcing-AI-generated-procedure-drafts-for-new-Copilot-customers †
[hc/sfr]: https://support.zendesk.com/hc/en-us/articles/7041677653914-Using-AI-to-generate-a-first-reply-in-a-ticket
[hc/sfr-setup]: https://support.zendesk.com/hc/en-us/articles/8037936748570-Turning-on-suggested-first-replies
[hc/writing]: https://support.zendesk.com/hc/en-us/articles/5608712782362-Enhancing-ticket-comments-using-generative-AI
[hc/comm-guidelines]: https://support.zendesk.com/hc/en-us/articles/8761641980698-Using-communication-guidelines-to-improve-AI-assistance-for-agent-comments
[hc/summaries]: https://support.zendesk.com/hc/en-us/articles/8037649972634-Summarizing-ticket-comments-using-generative-AI
[hc/summaries-setup]: https://support.zendesk.com/hc/en-us/articles/8037565521946-Turning-on-and-configuring-AI-generated-ticket-summaries †
[hc/custom-summaries]: https://support.zendesk.com/hc/en-us/articles/11401036085914-Creating-custom-summaries-for-tickets-and-calls
[hc/similar]: https://support.zendesk.com/hc/en-us/articles/6154115110170-Finding-tickets-similar-to-the-current-ticket
[hc/merge-suggestions]: https://support.zendesk.com/hc/en-us/articles/8044075423514-Turning-on-merging-suggestions-for-tickets †
[hc/suggested-macros]: https://support.zendesk.com/hc/en-us/articles/4408826078362-Using-suggested-macros
[hc/macro-suggestions-admin]: https://support.zendesk.com/hc/en-us/articles/5217191091354-Creating-macros-from-macro-suggestions-for-admins †
[hc/macro-content-recs]: https://support.zendesk.com/hc/en-us/articles/10621284039962-Announcing-macro-content-suggestions-and-trust-safety-recommendations †
[hc/assignees]: https://support.zendesk.com/hc/en-us/articles/10865588389146-Turning-on-suggested-assignees
[hc/translate]: https://support.zendesk.com/hc/en-us/articles/6327770807450-Translating-conversations-in-tickets
[hc/translate-settings]: https://support.zendesk.com/hc/en-us/articles/9837507006106
[hc/translate-async]: https://support.zendesk.com/hc/en-us/articles/9753126892570 (not authorised even when signed in; not read)
[hc/triage]: https://support.zendesk.com/hc/en-us/articles/4550640560538-Automatically-classifying-tickets-with-intelligent-triage
[hc/triage-about]: https://support.zendesk.com/hc/en-us/articles/4964463770650-About-intelligent-triage
[hc/triage-workflows]: https://support.zendesk.com/hc/en-us/articles/5222280338202-Intelligent-triage-use-cases-and-workflows
[hc/triage-topics]: https://support.zendesk.com/hc/en-us/articles/8718789695002-Personalizing-intelligent-triage-by-creating-custom-topics
[hc/triage-display]: https://support.zendesk.com/hc/en-us/articles/6298065502874-Configuring-how-agents-can-see-and-update-intelligent-triage-fields
[hc/triage-api]: https://support.zendesk.com/hc/en-us/articles/9853061174298-Can-I-use-the-API-to-access-intent-sentiment-and-language-from-tickets
[hc/triage-analyze]: https://support.zendesk.com/hc/en-us/articles/5201262314266-Analyzing-intelligent-triage-classifications †
[hc/version-mgmt]: https://support.zendesk.com/hc/en-us/articles/11131509804570-Announcing-version-management-for-Agent-Copilot-and-Intelligent-Triage
[hc/admin-copilot]: https://support.zendesk.com/hc/en-us/articles/10013995711386-About-admin-copilot
[hc/admin-recs]: https://support.zendesk.com/hc/en-us/articles/9598690362010-Optimizing-your-account-with-admin-copilot-insights-and-recommendations
[hc/trial-setup]: https://support.zendesk.com/hc/en-us/articles/9748832324634-Zendesk-Suite-trial-Using-AI-to-automatically-set-up-your-Zendesk-account
[hc/custom-agents]: https://support.zendesk.com/hc/en-us/articles/10724438136858-Creating-and-using-custom-AI-agents
[hc/ai-on-off]: https://support.zendesk.com/hc/en-us/articles/10519557362202-Turning-Zendesk-AI-features-on-or-off
[hc/ai-trust]: https://support.zendesk.com/hc/en-us/articles/9196781863578-AI-Trust-at-Zendesk
[hc/ai-data-use]: https://support.zendesk.com/hc/en-us/articles/5729714731290-Zendesk-AI-Data-Use-Information
[hc/gen-ai]: https://support.zendesk.com/hc/en-us/articles/6059285322522-About-generative-AI-features-in-Zendesk
[hc/passcontrol-workflow]: https://support.zendesk.com/hc/en-us/articles/9755691894298 †
[api/ai-agents]: https://developer.zendesk.com/api-reference/ai-agents/introduction/
[api/switchboard]: https://developer.zendesk.com/documentation/conversations/messaging-platform/programmable-conversations/switchboard/ †
