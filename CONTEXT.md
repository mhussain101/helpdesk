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

## Flagged ambiguities

- "Organization" in code (`organization` table, Better Auth's `organization` plugin) means **Workspace**. In product talk **Organisation** means a customer's company. Never use one for the other.
