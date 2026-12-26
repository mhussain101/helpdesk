# One staff login across workspaces

*Replaced 26 Dec 2026 by [ADR 0010](0010-staff-logins-live-in-the-workspace-database.md): a staff login belongs to one workspace and is stored in that workspace's database, and the same email in two workspaces is two logins. Sign-up no longer looks an email up, so the "You already have an account" email and the kept sign-up form below are removed. Kept for the history.*

A staff member has one login (email, password, lockout state) that can belong to many workspaces, which is how Better Auth's user and organization tables already work. The baseline's rule that "the same email in two workspaces is two separate people" (§4, PRD §20) applies to customers (portal accounts, Release 3), not to staff. We chose this over a separate login per workspace because that would mean working against Better Auth, and because a lockout or password reset would otherwise be per workspace, which staff would find confusing.

## Consequences

- Locking a staff member's account (D69) locks them out of every workspace they belong to.
- In Release 1 an email can own only one workspace. Signing up again with a known email shows the normal "Check your email" page, creates nothing, and emails that address "You already have an account" (amended below). Letting one login start a second workspace is a later, separate decision.
- Customer identities must not reuse the staff `user` table as it stands, since its email is unique across the whole product.

## Amended 19 Dec 2026 (Release 1 grilling)

The second consequence no longer holds. Sign-up must not reveal which emails have accounts: signing up with a known email shows the same "Check your email" page as any new sign-up, and that address is emailed "You already have an account" with sign-in and reset links. An email can still own only one workspace in Release 1. Shipped with ticket #6.

## Amended 20 Dec 2026 (Release 1b grilling)

A sign-up with a known email no longer creates nothing. It keeps its form (workspace name, workspace address, timezone, and the password only as a hash) and holds its workspace address, so that "Change email address" on the holding page can create the sign-up for a new address exactly as a normal change would. Otherwise the difference between the two cases would reveal who has an account. The kept form is deleted with other unfinished sign-ups after 7 days. See baseline §1b.

## Amended 22 Dec 2026 (Zendesk Admin Center grilling)

A login no longer spans workspaces: **one email belongs to one workspace**, whether owner, admin or agent. Agents and admins sign in at their own subdomain, so a login that opened several would have no single home, and an admin who can set an agent's password must never open another business with it. Better Auth's tables stay as they are: an email is still unique across the product, and a user has exactly one membership. Someone who works for two businesses needs a second email. An admin who invites an email already in use isn't told so; that person is emailed instead. The first consequence above (a lockout reaching every workspace) no longer arises, and letting one login start a second workspace is ruled out. The rejected alternative was Zendesk's: the same email with a separate login per workspace, which means rebuilding how logins are stored. "Workspace address" above is now called the subdomain. See baseline §1g.
