# Helpdesk

A shared inbox for small support teams: a business's customers write in by email, web form or chat, and the business's staff answer from one place.

## Language

### Tenancy and people

**Workspace**:
One business's own space in the product: its staff, settings and customer conversations, sealed off from every other business.
_Avoid_: Organization (Better Auth's name for it, which code may use but product talk should not), tenant, account

**Owner**:
The person who signed the workspace up; the only role that can delete the workspace or hand it to someone else.
_Avoid_: Admin (a different, lesser role), account holder

**Workspace address**:
The short name the owner picks at sign-up that identifies their workspace on the web (the `acme` in `acme.<domain>`); unique across the product, never reused while held.
_Avoid_: Subdomain (on screen), slug (in product talk), URL

**Unfinished sign-up**:
A sign-up whose email address has not been verified yet: the person, their workspace (holding its workspace address) and their owner membership, waiting on the emailed link.
_Avoid_: Pending account, unverified user (in product talk)

**Staff member**:
A person who works in one or more workspaces (owner, admin or agent), with one login and one password across all of them.
_Avoid_: User (too broad: customers are users too), agent (a specific role)

**Organisation**:
A company that customers belong to, grouped by their email domain, inside one workspace.
_Avoid_: Company, workspace

**Data region**:
Where a workspace's own data (its customers, tickets, messages and history) is stored, chosen at sign-up and fixed after it. EU or UK for now.
_Avoid_: Region (alone, when it could mean where the app runs), location

### Tickets and customers

**Customer**:
A person who asks a workspace for help, known by an email address that is unique within that workspace. The same email in two workspaces is two customers.
_Avoid_: Requester (except as the ticket's column name), contact, end user, user

**Ticket**:
One customer request and everything said and done about it, numbered #1, #2, … within its workspace without gaps.
_Avoid_: Case, issue, conversation (kept for chat)

**Public reply**:
A message on a ticket meant for the customer. Emailed from Release 3; before that it is labelled "Not emailed".
_Avoid_: Response, comment

**Internal note**:
A message on a ticket only staff can ever see.
_Avoid_: Private comment, private reply

**Ticket history**:
The append-only record of every change to a ticket (who, what, when, before and after), shown as lines in its timeline.
_Avoid_: Audit log (the workspace-wide one comes in Release 10), activity

## Flagged ambiguities

- "Organization" in code (`organization` table, Better Auth's `organization` plugin) means **Workspace**. In product talk **Organisation** means a customer's company. Never use one for the other.
- "Waiting" is a chat status (Release 6). A ticket that needs staff is **New**; don't call a ticket "waiting".
- "Database" alone is ambiguous: say **accounts database** (shared: logins, workspaces, addresses) or **workspace database** (one per workspace, ADR-0002).
