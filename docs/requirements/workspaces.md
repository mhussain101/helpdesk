# Workspaces, databases, data regions and subdomains

Current rules only. The tag in square brackets is the section of the old baseline a rule came from; where it came
from and what it replaced: `docs/requirements/archive/`.

## Where data is stored

- Each workspace has its own database, made when its email is verified, in one Neon project per region (ADR-0002,
  ADR-0010). [§1d]
- **A staff login is stored in its workspace's own database**, in that workspace's data region: email, password,
  sessions, lockout, reset links, role and sign-in history. So are the workspace's name and settings (timezone, team
  size, sender name, the "Powered by" switch) and each person's onboarding answers and ticket-email switch. [§1m]
- **The main database** is ChatNow's own, in London, in a Neon project of its own. It holds the **workspace list** (each
  workspace's ID, subdomain, data region, database name and the date it was made), the subdomains held by unfinished
  sign-ups (the subdomain and a date, no email) and old subdomains for their 90 days. Nothing in it names a person. No
  workspace's staff or customers reach it. [§1m]
- **A region database** in each data region, shared by that region's workspaces (the default database of the region's
  Neon project): unfinished sign-ups for their 7 days (email, password as a hash, workspace name, timezone), the list of
  verified staff emails with their workspace, the support addresses that passed their test with theirs (owner, 28 Dec 2026, #203),
  the mail service's IDs of emails to staff for 30 days (`email.md`, #287), and the counts below. [§1m]
- **The app runs in London for now**, for every workspace (ADR-0009). Until the next step an EU password and every EU
  page pass through it; they are stored in, and checked against, the EU workspace's database. The privacy page says so
  before go-live. [§1m]
- Vercel's free plan runs an app in one region only, and its paid plan sends a visitor to the nearest region, not to
  their workspace's. [§1l]
- EU workspaces' customers, tickets and files are stored in Frankfurt and their email goes through Amazon in Frankfurt;
  the app that reads them is in London, until Release 12 adds an app region near each data region. [§1l]
- The promise is exactly what's true: a workspace's customers, tickets, messages, history and staff logins are
  **stored** in its region. Before go-live the privacy page and DPA say that the app runs in London, and what passes
  through it. [§1d]
- **No region is hard-coded.** The regions are one list: an entry has the region's code (`eu`, `uk`), its label, the
  countries it is suggested for, its database connection and its mail domain. Adding a region is adding an entry and its
  database. [§1m]
- **Better Auth's organization tables are dropped.** The role (owner now; admin and agent in Release 4) is a field on
  the staff login, and the workspace's name and settings are one row in its database. Release 4 builds invitations as a
  table of our own in the workspace database. [§1m]

## The data region

- **Data region** is chosen at sign-up, in the last field, after Timezone: EU (Frankfurt) or UK (London) for now. It is
  fixed after sign-up; a move is an operator runbook. [§1d]
- It is pre-selected from the visitor's country, which Vercel reports from their IP address. Each region names the
  countries it is suggested for. **UK**: United Kingdom, Isle of Man, Jersey, Guernsey, Gibraltar. **EU**: the 27 EU
  countries, plus Iceland, Liechtenstein, Norway and Switzerland. [§1m]
- **Any other country, or none**: nothing is pre-selected. The menu's first line reads "Choose a data region" and the
  person must pick; submitting without one shows "Choose a data region from the list" (§1d). [§1m]
- The line under the field: "Where your customers' conversations and your team's sign-in details are stored. You can't
  change this later." The panel line "Your data stored **in the EU or UK**" stays. [§1m]
- The other Neon regions (US East in Virginia and Ohio, US West in Oregon, Singapore, Sydney, São Paulo) come in Release
  12, firmed up closer to the time. Until then the list shows only EU and UK, with no "coming later" entries. [§1d]
- A copy of the app in each data region, starting with the EU. Staff still go straight to `acme.chatnow.help` and its
  own sign-in page; the root site is ChatNow's own (the landing page, sign-up, later the operator's pages) and nobody
  passes through it to reach a workspace. How `acme.chatnow.help` reaches the right copy is chosen then, after trying
  whether one Vercel project can forward requests to another. [§1m]
- A region far from London is offered only together with an app copy near it (Release 12). [§1m]

## Subdomains

- Agents, admins and the owner work at `<subdomain>.chatnow.help`, from Release 2. The landing page, sign-up and, later,
  the operator dashboard are on `chatnow.help`. [§1g]
- The owner can change the subdomain by re-entering their password; the naming rules and availability check of sign-up
  apply. It takes effect at once: everyone is signed out and signs in at the new address, and every staff member is
  emailed. The built-in address changes with it. The old subdomain keeps redirecting and stays reserved, and the old
  address keeps receiving, for 90 days. At most 2 changes in any 30 days. [§1g, §1k]
- **Switching back to the old subdomain counts** as one of the 2 changes in any 30 days. It is done in the same dialog,
  by typing the old subdomain, which only its own workspace can take while it is reserved. [§1k]
- **Subdomain changed**, to every staff member: subject "Acme's helpdesk has a new address". Body: "<Owner's name>
  changed the subdomain from acme to acme-help." then "Sign in at acme-help.chatnow.help. The old address takes you
  there for 90 days." then "Your helpdesk's email address is now acme-help@mail.chatnow.help. The old one keeps
  receiving for 90 days." [§1k]

## What a subdomain opens

- For a signed-out visitor: a simple page with "Contact us" and "Sign in", until an admin switches the help centre on
  (Release 8). An agent already signed in goes straight to the inbox until then, and afterwards sees the help centre
  with "Open inbox" in place of "Sign in". [§1g]
- For a signed-out visitor: the workspace name as the title, a "Contact us" button leading to the form on its own page,
  "Sign in" at the top right (the agent sign-in until 3c; from 3c the customer sign-in, unless the portal is switched
  off: `later/portal.md`), and "Powered by ChatNow" in the footer. No logo or brand colour until Release 8. [§1k]
- **The subdomain's page**: title "Acme", the line "How can we help?", a "Contact us" button, "Sign in" at the top
  right, "Powered by ChatNow" in the footer. [§1k]
- Browser tab titles: a customer's pages end with the business, not ChatNow: "Acme", "Contact Acme", "Check your email ·
  Acme", "Request sent · Acme", "This link no longer works · Acme". Settings is "Settings · ChatNow". [§1k]
