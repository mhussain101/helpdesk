# The customer portal (3c)

Current rules only. The tag in square brackets is the section of the old baseline a rule came from; where it came
from and what it replaced: `docs/requirements/archive/`.

## Rules

- **Words**: customers see "requests"; staff see "tickets". [§1k]
- **Getting a login**: "Sign up" on the customer sign-in page asks for first name, surname, email and password, then
  sends a link that works for 24 hours, as for staff. Anyone may sign up, unless the business chose otherwise ("The
  Customer portal settings", below); a customer record is made on confirming if none exists, and someone who already
  wrote in then sees their earlier requests. The name they type fills an empty customer name and never replaces a saved
  one, as on the web form; they change it in Profile. "Check your email" has "Send the email again" and no "Change email
  address": they sign up again. Every receipt and reply email carries a "View your request" link, which leads to sign-in
  or sign-up with the email filled in. Forgot password as for staff (60-minute link). Unfinished sign-ups are deleted
  after 7 days. Nothing ever reveals whether an email has a login. [§1k; owner, 1 Jan 2027, #168]
- **Sign-in protection** is the staff rule (§1a): 5 wrong passwords lock the login for 15 minutes, with an email at each
  lock; 20 failed sign-ins per IP per 15 minutes. [§1k]
- **Customer logins are stored in the workspace's own database**, in its data region, apart from staff logins
  (ADR-0007). [§1k]
- **My requests**: the subject, reference, status ("Open", "Awaiting your reply", "Solved": Slice 3) and last update,
  most recently updated first, 20 at a time with "Show more". Tickets a staff member created for the customer are
  included; CC'd and deleted ones are not. A search box and a status menu (All, Open, Awaiting your reply, Solved):
  search matches the reference number, the subject and the public messages of their own requests, by the staff search's
  rules (`tickets.md`, "Search"): every word, in any order, and the start of a word is enough. Never internal notes.
  [§1k; owner, 1 Jan 2027, #168]
- **A request page**: the public messages only, oldest first, with a reply box. Never internal notes or history lines.
  It names the request's CCs ("Copied in"). A request that isn't theirs, is deleted or never existed gets one page, "We
  can't find that request"; someone who was only copied in on it sees that page too. [§1k; owner, 1 Jan 2027, #168]
- **CCs from the portal**: an optional "CC" field on New request, and "Add someone" beside "Copied in" on a request. A
  customer adds and never removes, as by email; at most 10 a ticket; staff members, the business's own addresses, the
  sample customer and the customer themselves are refused, as in the reply box (`ccs.md`). A suspended customer can be
  added and is left out of emails, as there. Adding is saved at once and written in the ticket's history. The new CC is
  sent nothing then: they get the agent's later replies by email, and still never see the request in the portal. [owner,
  1 Jan 2027, #168]
- **New request**: a button opens the form with their name and email filled in. No confirmation email and no bot check,
  since they are signed in. Nothing on the ticket marks a message as sent from the portal. [§1k; owner, 1 Jan 2027,
  #168]
- **A reply in the portal** behaves exactly like a reply by email: it joins the ticket, reopens it by the rule below,
  and emails staff. The customer gets no copy by email. Replying to a Solved request is allowed. [§1k]
- **Mark as solved** (§1i): a button on any request not yet solved, with no confirm dialog. The request then shows as
  solved, with a line saying a reply reopens it. Staff are not emailed. [§1k]
- **Release 3**: a customer can **"Mark as solved"** an open request in the portal; the history says "Solved by
  customer", and a later reply reopens it as Open (§1e). [§1i]
- **Profile**: name, phone number, time zone and password, with a link to "Your recent sign-ins". It shows their email,
  which they can't change here (a second email arrives with merging customers, Release 5): "To change your email
  address, write to Acme Support." No "delete my account" until Release 10. [§1k; owner, 1 Jan 2027, #168]
- **The phone number in Profile** is optional, with the country menu used everywhere (`customers.md`). It is the number
  on their customer record, whoever saved it: they see it, change it or remove it. [owner, 1 Jan 2027, #168]
- **A customer's recent sign-ins**: the staff page's rules (`sign-in.md`, "Your recent sign-ins"). Their own last 10
  events, newest first, each with its time in their time zone, IP address and browser: "Signed in", "Wrong password",
  "Sign-in refused: login locked", "Signed out", "Signed out after 30 days idle", "Signed out: password changed",
  "Signed out: password reset", "Signed out by Acme Support". Only the customer sees them; staff don't until the audit
  log (Release 10). Rows are kept until Release 10 sets how long, and go when the login ends. [owner, 1 Jan 2027, #168]
- **What staff see**: the customer page gets one line, whether the customer has a login and since when. "Verify now" and
  "Resend verification" (§1f) are dropped: a customer can send themselves a new link. [§1k]
- **What staff can do about a customer's login**, on the customer's page under that line, when there is one:
  - "Send password reset", for any agent: the usual reset email, at most one a minute, counted with the other emails
    about customers' logins.
  - "Sign out everywhere", for whoever may suspend customers (the owner; admins from Release 4): ends their sessions;
    the login stays.
  - "End login", for the same people, after a confirm dialog: the login, its sessions and its list of sign-ins are
    deleted. The customer record and every request stay. They can sign up again and see all their requests.
  - The customer is emailed nothing about the last two. Their own recent sign-ins show "Signed out by Acme Support";
    nothing else records it until the audit log (Release 10). [owner, 1 Jan 2027, #168]
- **A suspended customer** can still sign in and sees their old requests. Anything new they send is held and looks sent
  to them, so nothing tells them they are blocked: a held reply shows on the request's page and a held new request in My
  requests, to them only. A held new request has no reference until it is let through. Staff see each in the Held list,
  as "From a suspended customer". [§1k; owner, 1 Jan 2027, #168]
- **An upload link**. An agent ticks "Include an upload link" in the reply box; that reply's email carries a button to a
  page for that one ticket, where the customer only chooses files and presses submit, without seeing the ticket's
  messages. Anything too big for email goes this way. [§1l; owner, 1 Jan 2027, #168]
  - **Who can use it**: whoever has the link, with no sign-in, for 4 days, until files are sent through it or an agent
    replies on the ticket again. A ticket has one working link at a time: a new one ends the earlier. [owner, 1 Jan 2027,
    #168]
  - **Limits**: 10 files, 50 MB each, of the types allowed everywhere (`files.md`). [owner, 1 Jan 2027, #168]
  - **What the files become**: one message from the ticket's customer, whoever used the link, with the fixed words "Sent
    3 files". It reopens the ticket and emails staff exactly as a customer's reply does. A suspended customer's upload is
    held. [owner, 1 Jan 2027, #168]
  - **Afterwards** a signed-in customer lands on My requests; anyone else sees "Files sent", with a button to sign in.
    [owner, 1 Jan 2027, #168]
- **Emails about a customer's login** (confirm your email, choose a new password, your login was locked, you already
  have a login) come from the business, as the web form's confirm email does: its sender name, and its reply address or
  built-in address. Never from ChatNow's own address. [owner, 1 Jan 2027, #168]
- **Their limits**: at most 200 a day per workspace, a count of their own, apart from the 200 automatic emails
  (`email.md`), so a flood of sign-ups can't stop receipts and a flood of form requests can't stop password resets. Past
  it the pages look the same and nothing is sent. Per address the staff limits: 3 confirm emails in 24 hours, one reset
  a minute. [owner, 1 Jan 2027, #168]
- **A bot check on sign-up**: the web form's (`web-form-and-held.md`), on the sign-up page only. Sign-in and forgot
  password keep their limits per IP address. [owner, 1 Jan 2027, #168]
- **Signing up with an address that already has a login**: the page is the same, "Check your email", and the email says
  they already have a login, with a link to sign in and one to choose a new password. It counts as one of that address's
  3 emails in 24 hours. [owner, 1 Jan 2027, #168]
- **When staff change the email address of a customer who has a login**, the login ends and they are signed out
  everywhere: it was proven for the old address, and someone else may have that mailbox. They sign up again with the new
  address and see all their requests. Staff are told before saving. [owner, 1 Jan 2027, #168]
- **Files in the portal**: a signed-in customer attaches files to a reply or a new request with the staff limits, 10
  files a message and 50 MB each, not the web form's. A file on a request opens only while they are signed in. [owner, 1
  Jan 2027, #168]
- **Changing the password in Profile** asks for the current password and the new one, and signs out their other devices.
  No email is sent. [owner, 1 Jan 2027, #168]
- **The Customer portal settings**: a Settings page "Customer portal", for whoever may change settings (the owner;
  admins from Release 4), with two settings. [owner, 1 Jan 2027, #168]
  - "Customer portal", on by default. Off: the customer sign-in, sign-up and portal pages answer "not found", "Sign in"
    on the subdomain's page opens the agent sign-in, and emails carry no "view your request". Logins are kept and work
    again when it is switched back on. Upload links keep working; "Files sent" then offers no sign-in.
  - "Who can sign up": "Anyone" (the default) or "Only people who have written to us", meaning an address that is
    already a customer's, however it came to be one. With the second, anyone else sees the same "Check your email" and
    is sent nothing.
- **Separate sign-in pages** for customers and for agents, as Zendesk has; the customer page links to the other with
  "Agent? Sign in here". The same email can be an agent's login and a customer's. [§1g]
- **Customer logins**: the same password rule as agents, no two-factor, signed out after 30 days idle. [§1g]
- **Personal time zone for customers**, chosen in their profile; their browser's time zone until they choose. [§1g]
- Customer-facing statuses: New, Open and On-hold show "Open", Pending shows "Awaiting your reply", Solved and Closed
  show "Solved" (WEB-03, WEB-05). [§3 Slice 3]
