# Customer logins live in the workspace's database

*Amended 26 Dec 2026: staff logins now live in the workspace's database too ([ADR 0010](0010-staff-logins-live-in-the-workspace-database.md)), and there is no accounts database. Below, "staff logins, which stay in the shared accounts database" and the reasons that compare with it describe the day this was written. The decision stands: a customer login is the workspace's own, and staff and customer logins remain two systems with separate cookies and rules.*

A customer who signs in to a business's portal (Release 3, part 3c) has a login that belongs to that one workspace. It is stored in that workspace's own database, in its data region, and has nothing to do with staff logins, which stay in the shared accounts database ([ADR 0001](0001-one-staff-login-across-workspaces.md), [ADR 0002](0002-a-database-per-workspace.md)). The owner chose it at the Release 3 grilling (24 Dec 2026).

The other way was to put customers in the accounts database beside staff, with one login system for everyone. We chose against it for three reasons:

- a customer's email address and password are the business's customer data, and the promise is that this data is stored in the workspace's region (baseline §1d). The accounts database is in Frankfurt, whatever the region;
- the same email address must be able to be a customer of several businesses, and an agent of another, each with its own password (baseline §1g). In the accounts database one email is one login;
- exporting or deleting a workspace stays one step: its customers' logins go with its database.

## The decision

- Each workspace database holds its customers' logins: the password hash, sessions, verification and reset links, lockouts and sign-in rate limits. A login is tied to a customer record in the same database.
- The rules are the staff rules (password length and leaked-password check, lockout, link lifetimes), except no two-factor and a 30-day idle sign-out (baseline §1g).
- A customer session and a staff session are different cookies, so one browser can hold both at the same subdomain.
- Nothing in the accounts database says who a workspace's customers are.

## Consequences

- There are two login systems to keep safe. Every hardening of staff sign-in (lockout, limits, never revealing who has an account) has to be made for customers as well, and tested there.
- A customer has a separate login for each business they deal with. There is no "one ChatNow account" for customers, and none is wanted.
- Whether the portal reuses Better Auth against the workspace database or has its own small login code is settled in part 3c's spec. *Settled on 1 Jan 2027: Better Auth, a second time ([ADR 0015](0015-customer-logins-use-better-auth-a-second-time.md)).*
