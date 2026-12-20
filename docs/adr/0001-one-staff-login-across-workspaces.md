# One staff login across workspaces

A staff member has one login (email, password, lockout state) that can belong to many workspaces, which is how Better Auth's user and organization tables already work. The baseline's rule that "the same email in two workspaces is two separate people" (§4, PRD §20) applies to customers (portal accounts, Release 3), not to staff. We chose this over a separate login per workspace because that would mean working against Better Auth, and because a lockout or password reset would otherwise be per workspace, which staff would find confusing.

## Consequences

- Locking a staff member's account (D69) locks them out of every workspace they belong to.
- In Release 1 an email can own only one workspace. Signing up again with a known email shows the normal "Check your email" page, creates nothing, and emails that address "You already have an account" (amended below). Letting one login start a second workspace is a later, separate decision.
- Customer identities must not reuse the staff `user` table as it stands, since its email is unique across the whole product.

## Amended 19 Dec 2026 (Release 1 grilling)

The second consequence no longer holds. Sign-up must not reveal which emails have accounts: signing up with a known email shows the same "Check your email" page as any new sign-up, and that address is emailed "You already have an account" with sign-in and reset links. An email can still own only one workspace in Release 1. Shipped with ticket #6.
