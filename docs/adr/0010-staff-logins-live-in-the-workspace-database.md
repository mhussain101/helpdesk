# Staff logins live in the workspace's database

A staff member's login (email, password, sessions, lockout, sign-in history) is stored in their own workspace's database, in its data region. The shared accounts database goes. In its place are a **main database**, which holds the workspace list and nothing about a person, and a small **region database** in each data region. The owner chose it on 26 Dec 2026, while reviewing #209, which would have put every login in London.

It replaces [ADR 0001](0001-one-staff-login-across-workspaces.md), and amends [ADR 0002](0002-a-database-per-workspace.md), [ADR 0007](0007-customer-logins-live-in-the-workspace-database.md) and [ADR 0009](0009-the-app-and-logins-run-in-london.md). The rules are in baseline §1m.

What it gives:

- a business's staff emails and passwords are stored in the region it chose, as its customers and tickets are;
- the one database shared by everyone names no person: only subdomains, regions and database names;
- exporting or deleting a workspace takes its staff logins with it, in one step;
- staff logins and customer logins ([ADR 0007](0007-customer-logins-live-in-the-workspace-database.md)) are stored in the same place.

## The other ways

- **Every login in London**, as ADR 0009 first said. An EU business's staff emails and passwords would be stored in the UK.
- **One accounts database per region**, holding that region's logins in today's tables. It was the smaller change. The owner chose the workspace's own database.
- **Keeping "one email belongs to one workspace"** (ADR 0001, 22 Dec). With logins in each workspace's database nothing enforces it, so it would need a list of every staff email in the product, checked in every region at each sign-up, invitation and change of email. ADR 0001 turned down a login per workspace only because it meant rebuilding how logins are stored, and this is that rebuild.
- **A scrambled fingerprint of each staff email in the main database**, to find a workspace from an email in one step. It would leave a trace of every staff email in London.

## The decision

- **A staff login belongs to one workspace.** The same email in two workspaces is two logins, each with its own password, lockout and sign-in history. Signing up with an email that already has a workspace makes another workspace. The "You already have an account" email and the kept sign-up form (#6, #42, #44) are removed: nothing is looked up, so nothing can be revealed.
- **The main database** is in London, in a Neon project of its own (`DATABASE_URL`). It holds the workspace list (each workspace's ID, subdomain, data region, database name and the date it was made), the subdomains held by unfinished sign-ups (the subdomain and a date, no email), old subdomains for their 90 days, and the count of "Forgot your subdomain?" presses per IP address, with the address scrambled with a secret key. Not the workspace's name or settings.
- **A region database** per data region, shared by that region's workspaces: the default database of that region's Neon project. It holds unfinished sign-ups (email, password as a hash, workspace name, timezone, their verification link and the holding page's email counts), the list of verified staff emails with their workspace, the reminder counts per address, and the per-IP counts for failed sign-ins, holding-page presses and web form sends.
- **The workspace database** also holds its staff's logins (email, password, sessions, lockout, reset links, roles, sign-in history), the workspace's name and settings (timezone, team size, sender name, the "Powered by" switch), and each person's onboarding answers and ticket-email switch.
- **Signing in** at `acme.chatnow.help` looks up "acme" in the workspace list, then checks the password and keeps the session in that workspace's database. "Sign in" on the root site asks for the subdomain and needs only the workspace list.
- **Signing up** puts the unfinished sign-up in the region database of the region picked and holds its subdomain in the main database. A workspace still gets its database when its email is verified ([ADR 0002](0002-a-database-per-workspace.md)): the login then moves into it and leaves the region database. The verification link and the holding page's cookie carry the region's code, so the root site knows which region database to open.
- **"Forgot your subdomain?"** looks in every region's list of verified staff emails. Each region that finds the address sends its own reminder, naming every subdomain there that the address signs in at.
- **Sign-in emails** (verification, password reset, lockout, the reminder) go through Amazon in the login's own region, from `accounts@chatnow.help`.
- **No region is hard-coded.** The regions are one list, and an entry gives a region's code, label, suggested countries, database connection and mail domain. Adding a region is adding an entry and its database.
- **Sign-up suggests a data region from the visitor's country**, which Vercel reports, not from the browser's timezone. When the country is unknown or no region lists it, nothing is pre-selected and the person chooses.
- **Today's test logins** are moved by a one-off script, each into its own workspace's database, with its sign-in history. Everyone signs in again once.
- **The app stays in London** for every workspace ([ADR 0009](0009-the-app-and-logins-run-in-london.md)).

## The next step, not built now

A copy of the app in each data region, starting with the EU, so that an EU workspace's pages and passwords no longer pass through London. Staff keep going straight to their own subdomain and its sign-in page: the root site is ChatNow's own, and nobody passes through it to reach a workspace. Something has to send `acme.chatnow.help` to the app copy in Acme's region, either a lookup in front of every request or a DNS entry per workspace. Vercel's documentation doesn't confirm that one project can forward requests to another, so that is tried before the way is chosen. A region far from London is offered only together with an app copy near it, because an app in London with a distant database is slower, not faster.

## Consequences

- Until that step, an EU password and every EU page pass through the app in London. They are stored in, and checked against, the EU workspace's database. The privacy page and DPA must say so before go-live.
- Nothing limits how many workspaces one verified email can open, beyond the 3 emails a day per address and the per-IP limits. Each one makes a database.
- A lockout, a password reset and "Your recent sign-ins" cover one workspace. Someone who works for two businesses has two passwords.
- The list of verified staff emails in a region database is a copy, and can fall out of step with the workspace databases. The worst case is a reminder that is missing, or one that leads to a sign-in page where the address no longer works.
- A deleted workspace's staff logins go with its database, but its rows in the main database and in its region database have to be removed with it.
- Whoever reads across workspaces (the operator dashboard, the daily cleanup) reads each region in turn. Workspace names are not in the main database.
- A staff member can now be a real foreign key in the workspace database. ADR 0002's "no foreign key across databases" no longer applies to them.
- There are still two login systems in a workspace database, staff and customers, with separate cookies and rules ([ADR 0007](0007-customer-logins-live-in-the-workspace-database.md)).
- Better Auth is set up once per workspace database, with no `organization` plugin: the role is a field on the staff login, the workspace's name and settings are one row in its database, and Release 4 builds invitations as a table of our own (owner, 26 Dec; spec #212). Before its email is verified a sign-up is ours alone, in the region database, with no Better Auth in it.
- An email can't count as verified before the workspace's database exists, since the login is stored there. If the database can't be made, the link keeps working and the person is asked to press it again. ADR 0002's "made on first use" no longer applies to a new workspace.
- Each Vercel preview keeps its own Neon branch of the main database and of each region's project.
