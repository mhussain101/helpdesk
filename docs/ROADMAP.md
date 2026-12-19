# Roadmap: releases a real team could use

Source for every rule: [`docs/requirements/baseline.md`](requirements/baseline.md) (distilled from your old PRD and decisions D1–D90).
Each release is a GitHub milestone. Each bullet is roughly one ticket: one PR, one preview link, at most a day.
Before each release: `/grill-with-docs` → `/to-spec` → `/to-tickets`. The bullets below are a starting point for that grilling, not a fixed spec.

The old MVP was about 90 stories across 11 epics. That's months of work. The order below gets something **sellable to a 3-person email support team** first (Releases 0–3), then adds what makes it better than the alternatives.

---

## Release 0: Walking skeleton (target: day 1–2)
*Proves the pipeline end to end: code → PR → CI → preview → production.*

- [ ] Next.js app deployed on Vercel at a real URL, with a "Helpdesk" landing page
- [ ] CI (lint, typecheck, unit test, build) required on `main`
- [x] Drizzle set up with a first migration (auth + workspace tables); PGlite locally and in CI
- [ ] Neon connected on Vercel
- [x] Sign up (email, password, workspace name) → lands on an **empty inbox page** showing the workspace name
- [x] Sign in / sign out
- [x] One Playwright smoke test: sign up → see empty inbox

## Release 1: Safe sign-up (≈ week 1)
*Slice 1 rules, added one ticket at a time on top of the skeleton.*

- [ ] Workspace subdomain picked at sign-up: rules, reserved names, race-safe uniqueness (TEN-01, D81)
- [ ] Password rule: 8+ characters with a capital, number and symbol; breached-password list (D73)
- [ ] Email verification: link valid 24 hours, "Check your email" holding page (D72, D74, D77)
- [ ] Holding page: resend (1-minute wait, 3 per day), change address (3 max), 5 presses per hour per IP (D79, D82, D84, D87)
- [ ] 3 wrong passwords lock the account; "account locked" email; reset link valid 60 minutes (D69, D71, IAM-01)
- [ ] Field-level form errors in the agreed style (D61, D62)
- [ ] Audit rows written for sign-in, failed sign-in and sign-out (D8, D9)
- [ ] Unfinished sign-ups deleted after 7 days (D65)

## Release 2: Tickets (≈ week 2)
*An agent can run their support from this.*

- [ ] Create a ticket for a customer; per-workspace ticket numbers
- [ ] Inbox list with status badges in your design colours (C22–C27), sortable
- [ ] Ticket page: public reply vs internal note, clearly different (WS-03)
- [ ] Statuses New → Open → Pending → On-hold → Solved → Closed; priority, assignee
- [ ] Ticket history (who, what, when, before and after) (TKT-02)
- [ ] Customer page listing their tickets (WS-08)
- [ ] Search tickets and customers (TKT-08)
- [ ] Soft delete + 30-day restore (TKT-09)

## Release 3: Email in and out (≈ weeks 3–4). **First version you could sell.**

- [ ] Public web form creates a ticket; bot check; rate limit (WEB-01)
- [ ] Requester gets an email with `[#101]`; agent replies are emailed (EML-03)
- [ ] Inbound address per workspace: forwarded emails become tickets, replies thread onto them (EML-01, EML-02)
- [ ] Spam and auto-reply "suspended" queue (EML-04)
- [ ] Send from the business's own verified domain (SPF/DKIM)
- [ ] Attachments (TKT-04)
- [ ] Customer portal: see my requests and reply (WEB-03, WEB-05)

## Release 4: A team (≈ week 5)
- [ ] Invite agents (7-day link), roles (owner, admin, agent), deactivate (IAM-07)
- [ ] Two-factor (TOTP) for staff, recovery codes (IAM-02, D75)
- [ ] Groups and per-agent ticket scope (ADM-01, IAM-06)

## Release 5: Work the queue faster (≈ week 6)
- [ ] Views (starter set + personal/shared) (RUL-01)
- [ ] Macros (RUL-02)
- [ ] Custom ticket fields (ADM-03)
- [ ] Bulk update (TKT-06)

## Release 6: Live chat (≈ weeks 7–9)
Your differentiator ("chat in every plan"). Its own grilling session first: it has the most open questions (baseline §8, items 5–7).

## Release 7: Rules, business hours, SLAs · Release 8: Knowledge base · Release 9: AI assist · Release 10: Privacy/audit/retention · Release 11: Reports, webhooks, Slack, onboarding
In that order unless customer conversations say otherwise.

---

## Decisions you need to make (and when)

| Decision | Needed by | Default if you don't decide |
| --- | --- | --- |
| Product name and domain | Release 1 (subdomains, sender address) | Build on the `*.vercel.app` URL with workspace in the path; switch to subdomains when the domain is bought |
| Owner must set up two-factor before first use? | Release 4 | No. Two-factor is required for everyone from Release 4 on. |
| Hosting region (EU) | Before the first real customer | Vercel + Neon in Frankfurt (`eu-central-1`) from day one |
| Pricing | Before the first real customer | Not needed to build |
| Chat open questions (baseline §8, items 5–7) | Release 6 grilling | |
