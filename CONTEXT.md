# Helpdesk

A shared inbox for small support teams: a business's customers write in by email, web form or chat, and the business's staff answer from one place.

## Language

### Tenancy and people

**Workspace**:
One business's own space in the product: its staff, settings and customer conversations, sealed off from every other business.
_Avoid_: Organization (Better Auth's name for it, which code may use but product talk should not), tenant, account

**Owner**:
The person who signed the workspace up, one per workspace: an admin who alone controls the workspace itself (its name, time zone, subdomain, data retention, billing and admins) and can delete it or hand it to someone else.
_Avoid_: Account holder

**Admin**:
A person who runs the support team: everything an agent does, plus Settings (agents, groups, fields, rules).
_Avoid_: Owner (has more rights), administrator

**Agent**:
A person who manages tickets.
_Avoid_: Staff (on screen), user

**Subdomain**:
The short name the owner picks at sign-up that identifies their workspace on the web (the `acme` in `acme.<domain>`), where its agents work and its customers get help; unique across the product, never reused while held.
_Avoid_: Workspace address (its name until 21 Dec 2026, still in older text and code), slug (in product talk), URL

**Root site**:
ChatNow's own site at the product's bare domain (`chatnow.help`): the landing page, sign-up, and help for staff who don't know their subdomain. Nobody works there: staff and customers use their workspace's subdomain.
_Avoid_: Front door, main site, home page

**Unfinished sign-up**:
A sign-up whose email address has not been verified yet: the person, their workspace (holding its subdomain), waiting on the emailed link.
_Avoid_: Pending account, unverified user (in product talk)

**Staff member**:
Any owner, admin or agent, when all three are meant. Each has one staff login, for their own workspace; a person who works for two businesses is a staff member of each.
_Avoid_: User (too broad: customers are users too), agent (a specific role)

**Staff login**:
A staff member's email and password for one workspace, kept in that workspace's database, in its data region. The same email in two workspaces is two logins, and neither is a customer login.
_Avoid_: Account, user

**Organisation**:
A company that customers belong to, grouped by their email domain, inside one workspace.
_Avoid_: Company, workspace

**Data region**:
Where a workspace's own data is stored: its customers, tickets, messages and history, and its staff's logins. Chosen at sign-up and fixed after it. EU or UK for now.
_Avoid_: Region (alone, when it could mean where the app runs), location

**Workspace list**:
ChatNow's own record of who has which subdomain: every workspace with its data region and where its database is, the subdomains that unfinished sign-ups hold, and those that workspaces left in the last 90 days. It says nothing about a person.
_Avoid_: Workspace directory (in the code, what opens the workspaces' databases), accounts database

### Tickets and customers

**Customer**:
A person who asks a workspace for help, known by an email address that is unique within that workspace. The same email in two workspaces is two customers.
_Avoid_: Requester (except as the ticket's column name), contact, end user, user

**Ticket**:
One customer request and everything said and done about it, numbered #1, #2, … within its workspace without gaps.
_Avoid_: Case, issue, conversation (kept for chat)

**Request**:
The customer's word for a ticket. Customers "send a request" and see "My requests"; staff see the same thing as a ticket.
_Avoid_: Ticket (on anything a customer reads), enquiry, case

**Customer portal**:
The signed-in part of a workspace's subdomain where a customer sees their own requests, replies to them and marks them as solved.
_Avoid_: Customer area, account, help centre (the articles, a different thing)

**Customer login**:
A customer's email and password for one workspace's portal, kept in that workspace's database. The same email in two workspaces is two logins, and neither is a staff login.
_Avoid_: Account, user, portal account

**Upload link**:
A link an agent sends with a public reply, to a page where whoever has it adds files to that one ticket without signing in and without seeing its messages.
_Avoid_: File request, file link (a link in an email that opens one file), attachment link

**CC**:
A person copied on a ticket: a customer, emailed every public reply, whose own reply joins the ticket. Never the ticket's customer, and never a staff member.
_Avoid_: Collaborator, participant, follower (an internal watcher, Release 4)

**Public reply**:
A message on a ticket meant for the customer. Emailed from Release 3; before that it is labelled "Not emailed".
_Avoid_: Response, comment

**Internal note**:
A message on a ticket only staff can ever see.
_Avoid_: Private comment, private reply

**Conversation**:
One live chat between a customer and a workspace's agents, kept apart from tickets. It is open (shown as "Waiting" or with the name of the agent who has it) until it is ended; an agent can turn it into one or more tickets.
_Avoid_: Chat session, ticket, "closed" (a ticket status: a conversation is **ended**)

**Ticket history**:
The append-only record of every change to a ticket (who, what, when, before and after), shown as lines in its timeline.
_Avoid_: Audit log (the workspace-wide one comes in Release 10), activity

**Notification**:
A line in a staff member's own list in the product, opened from the bell, telling them something happened on a ticket assigned to them (or on an unassigned one). Never an email.
_Avoid_: Alert, email notification (say "email to staff")

### Email

**Built-in address**:
The email address every workspace has from the start, its subdomain at ChatNow's mail domain for its data region (`acme@eu.mail.chatnow.help` or `acme@uk.mail.chatnow.help`). Until go-live the live site has one mail domain for every region (`acme@mail.chatnow.help`). Email sent to it becomes a ticket.
_Avoid_: Inbound address, forwarding address, system address

**Support address**:
One of a business's own email addresses (`support@acme.com`) whose mail it forwards to its built-in address, so that email sent there becomes a ticket. A workspace can have several.
_Avoid_: Forwarding address, external address, inbound address

**Own domain**:
The business's own email domain (`acme.com`), which it proves it controls so that its emails to customers can come from an address at it. One per workspace.
_Avoid_: Custom domain, sending domain, verified domain (as its name)

**Reply address**:
The one support address a workspace's emails to customers come from, once its own domain is verified and that address has been shown to forward in. Until then they come from the built-in address.
_Avoid_: From address, sender address, default address

**Customer email**:
An email a workspace sends one of its customers: a public reply, a receipt, the email that confirms a web form request, "Ask for details", or an email about their customer login. Never a ChatNow email.
_Avoid_: Workspace mail, outgoing email, notification

**ChatNow email**:
An email ChatNow itself sends from its own address, to staff about a ticket, about an account, or as a forwarding test. "Email to staff" is one kind of it.
_Avoid_: System email

**Held message**:
An incoming email, web form request or message from the customer portal that has not become a ticket, kept in the Held list until a staff member lets it through or it is deleted: a form request not yet confirmed, an automatic reply, a delivery failure notice, mail from the business itself, a mail loop, an email judged on arrival to be spam or to carry a virus, or mail from a suspended customer.
_Avoid_: Suspended ticket, suspended queue (Zendesk's names, still in older text), quarantine

**Suspended customer**:
A customer a staff member has blocked: whatever they send is held, never made into a ticket, until an admin lifts the suspension.
_Avoid_: Blocked customer (a block is chat's 30-day IP block), banned

### Help centre

**Help centre**:
A workspace's public site of articles at its subdomain, which customers read without signing in (signed-in customers may see more), switched on by an admin. Articles sit in sections, inside categories.
_Avoid_: Guide, help center (US spelling on screen), FAQ

**Article request**:
An agent's note to the help centre's editors, asking for a new article or flagging one that needs fixing ("Fix"); kept in its own list, never a ticket.
_Avoid_: Knowledge request, ticket

## Flagged ambiguities

- "Organization" in old migrations and ADRs means **Workspace**; the code has no such name since #221. In product talk **Organisation** means a customer's company. Never use one for the other.
- "Waiting" is a chat status (Release 6). A ticket that needs staff is **New**; don't call a ticket "waiting".
- "Dashboard" is not a screen staff have: every staff member lands in the inbox, which shows each ticket with its assignee. The word is kept for the reports dashboard (Release 11) and the operator dashboard on the product's own site.
- "Suspended" describes a **customer**, never a message. A message that is waiting is **held**. Older text says "suspended queue" for the Held list.
- "Spam" is two things. **Mark as spam** is a staff member's action on a ticket: it deletes the ticket and suspends its customer, and holds nothing. A message **held as spam** is an email the mail service judged spam on arrival.
- "Database" alone is ambiguous: say **main database** (ChatNow's own: the workspace list, and nothing about a person), **region database** (one per data region, shared by its workspaces: unfinished sign-ups, the list of verified staff emails, the support addresses whose test has passed, the own domains, and limit counts) or **workspace database** (one per workspace: its customers, tickets and staff logins, ADR-0002, ADR-0010). "Accounts database" was the shared one that held every staff login; nothing current has that name.
