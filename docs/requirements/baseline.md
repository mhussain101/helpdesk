# Product rules: where each one is

One file per area, current rules only. Read the file for the area you are changing, and any other its ticket touches.
Colours, layout and components are in `docs/DESIGN.md`.

| File | Holds |
| --- | --- |
| [`product.md`](product.md) | What ChatNow is, who is who, form errors, quality rules |
| [`sign-in.md`](sign-in.md) | Sign-up, verifying, sign-in, lockout, limits, reset, "Forgot your subdomain?", sign-in history, onboarding |
| [`workspaces.md`](workspaces.md) | Databases, data regions, subdomains and what they open |
| [`settings.md`](settings.md) | The Settings pages, Change subdomain, "Your details" |
| [`customers.md`](customers.md) | Customer records, phone numbers, Ask for details |
| [`tickets.md`](tickets.md) | Tickets, statuses, inbox, search, deleting, the sample ticket |
| [`email.md`](email.md) | The mail service, addresses, daily limits, sending, receiving, email wording |
| [`ccs.md`](ccs.md) | People copied in on a ticket |
| [`web-form-and-held.md`](web-form-and-held.md) | The web form, held messages, spam, suspending a customer |
| [`files.md`](files.md) | Attachments, file links, storage |
| [`email-setup.md`](email-setup.md) | 3b: support addresses that forward in, and sending from an own domain |
| [`later/portal.md`](later/portal.md) | 3c: the customer portal |
| [`later/chat.md`](later/chat.md) | Release 6: live chat |
| [`later/help-centre.md`](later/help-centre.md) | Release 8: the help centre |
| [`later/releases.md`](later/releases.md) | Releases 4, 5, 7, 9 to 11, go-live; open questions |

**Changing a rule**: edit it in its area file, so that only the new rule is there, and add a line to
[`archive/replaced.md`](archive/replaced.md) with the old rule, the date and who decided. Never cross text out here.

**The owner's tag**: `[owner, <date>, #<issue>]` means that the owner chose or confirmed every sentence it ends, so a
session builds them without asking. Claude's own choice is never under it: its sentences end with
`[#<issue>, decision N]`, until the owner confirms it. The row in the decision log (`docs/decisions.md` and `docs/decisions/`) then says so by opening with
"**The owner's choice**", "**Confirmed by the owner**" or "**Chosen by the owner**".
`scripts/requirements-tags.test.mts` checks it.

## Finding an old citation

This file held every rule until 28 Dec 2026. Code, tickets and test scripts still cite its sections ("baseline §1k").
Each rule ends with the section it came from, so `grep -rn "§1k" docs/requirements --exclude-dir=archive` finds them.
For an ID such as `D73`, see [`ids.md`](ids.md).

| Section | Now in |
| --- | --- |
| §1a Release 1 | `sign-in.md` |
| §1b Release 1b | `sign-in.md` |
| §1c design | `product.md`, `sign-in.md`, `docs/DESIGN.md` |
| §1d Release 2 | `product.md`, `workspaces.md`, `customers.md`, `tickets.md`, `later/releases.md` |
| §1e Zendesk Support | `sign-in.md`, `customers.md`, `tickets.md`, `later/releases.md` |
| §1f contradictions settled | `customers.md`, `later/chat.md`, `later/help-centre.md`, `later/releases.md` |
| §1g Zendesk Admin Center | `product.md`, `sign-in.md`, `workspaces.md`, `settings.md`, `web-form-and-held.md`, `files.md`, `later/portal.md`, `later/releases.md` |
| §1h chat | `later/chat.md` |
| §1i help centre | `later/portal.md`, `later/help-centre.md` |
| §1j Release 2 tickets | `sign-in.md`, `customers.md`, `tickets.md` |
| §1k Release 3, 3a | `product.md`, `workspaces.md`, `settings.md`, `customers.md`, `tickets.md`, `email.md`, `ccs.md`, `web-form-and-held.md`, `files.md`, `email-setup.md`, `later/portal.md`, `later/releases.md` |
| §1l Release 3b | `workspaces.md`, `settings.md`, `customers.md`, `tickets.md`, `email.md`, `ccs.md`, `web-form-and-held.md`, `files.md`, `email-setup.md`, `later/portal.md` |
| §1m logins per region | `sign-in.md`, `workspaces.md` |
| §1 the product | `product.md` |
| §2 roles | `product.md` |
| §3 the first slices | `product.md`, `sign-in.md`, `tickets.md`, `email.md`, `files.md`, `later/portal.md`, `later/chat.md`, `later/help-centre.md`, `later/releases.md` |
| §4 quality rules | `product.md` |
| §8 open questions | `product.md`, `later/releases.md` |

§5 to §7 (the first tech stack, the dropped process, the old code) are history: archive only.
