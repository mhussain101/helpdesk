# The customer portal (3c)

Current rules only. The tag in square brackets is the section of the old baseline a rule came from; where it came
from and what it replaced: `docs/requirements/archive/`.

## Rules

- **Words**: customers see "requests"; staff see "tickets". [§1k]
- **Getting a login**: "Sign up" on the customer sign-in page asks for name, email and password, then sends a link that
  works for 24 hours, as for staff. Anyone may sign up; a customer record is made on confirming if none exists, and
  someone who already wrote in then sees their earlier requests. Every receipt and reply email carries a "View your
  request" link, which leads to sign-in or sign-up with the email filled in. Forgot password as for staff (60-minute
  link). Unfinished sign-ups are deleted after 7 days. Nothing ever reveals whether an email has a login. [§1k]
- **Sign-in protection** is the staff rule (§1a): 5 wrong passwords lock the login for 15 minutes, with an email at each
  lock; 20 failed sign-ins per IP per 15 minutes. [§1k]
- **Customer logins are stored in the workspace's own database**, in its data region, apart from staff logins
  (ADR-0007). [§1k]
- **My requests**: the subject, reference, status ("Open", "Awaiting your reply", "Solved": Slice 3) and last update,
  most recently updated first. Tickets a staff member created for the customer are included; CC'd and deleted ones are
  not. [§1k]
- **A request page**: the public messages only, oldest first, with a reply box. Never internal notes or history lines.
  [§1k]
- **New request**: a button opens the form with their name and email filled in. No confirmation email and no bot check,
  since they are signed in. [§1k]
- **A reply in the portal** behaves exactly like a reply by email: it joins the ticket, reopens it by the rule below,
  and emails staff. The customer gets no copy by email. Replying to a Solved request is allowed. [§1k]
- **Mark as solved** (§1i): a button on any request not yet solved, with no confirm dialog. The request then shows as
  solved, with a line saying a reply reopens it. Staff are not emailed. [§1k]
- **Release 3**: a customer can **"Mark as solved"** an open request in the portal; the history says "Solved by
  customer", and a later reply reopens it as Open (§1e). [§1i]
- **Profile**: name, time zone and password. Not their email (a second email arrives with merging customers, Release 5),
  and no "delete my account" until Release 10. [§1k]
- **What staff see**: the customer page gets one line, whether the customer has a login and since when. "Verify now" and
  "Resend verification" (§1f) are dropped: a customer can send themselves a new link. [§1k]
- **A suspended customer** can still sign in and sees their old requests. Anything new they send is held and looks sent
  to them, so nothing tells them they are blocked. [§1k]
- **For 3c: an upload link** *(Owner; its screens, limits and wording are settled when 3c is planned, #168)*. An agent
  sends the customer a link to a page for that one ticket, where they only choose files and press submit, without seeing
  the ticket; afterwards they land on their requests in the portal. The link works for whoever has it, for 4 days, and
  stops once the customer has submitted or an agent has replied on the ticket. Anything too big for email goes this way.
  [§1l]
- **Separate sign-in pages** for customers and for agents, as Zendesk has; the customer page links to the other with
  "Agent? Sign in here". The same email can be an agent's login and a customer's. [§1g]
- **Customer logins**: the same password rule as agents, no two-factor, signed out after 30 days idle. [§1g]
- **Personal time zone for customers**, chosen in their profile; their browser's time zone until they choose. [§1g]
- Customer-facing statuses: New, Open and On-hold show "Open", Pending shows "Awaiting your reply", Solved and Closed
  show "Solved" (WEB-03, WEB-05). [§3 Slice 3]
