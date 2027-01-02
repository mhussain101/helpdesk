# The customer portal (3c)

Current rules only. The tag in square brackets is the section of the old baseline a rule came from; where it came
from and what it replaced: `docs/requirements/archive/`.

## Rules

- **Words**: customers see "requests"; staff see "tickets". [§1k]
- **Getting a login**: "Sign up" on the customer sign-in page asks for first name, surname, email and password, then
  sends a link that works for 24 hours, as for staff. Anyone may sign up, unless the business chose otherwise ("The
  Customer portal settings", below); a customer record is made on confirming if none exists, and someone who already
  wrote in then sees their earlier requests. "Check your email" has "Send the email again" and no "Change email
  address": they sign up again. Every receipt and reply email carries a "View your request" link, which leads to sign-in
  or sign-up with the email filled in. Forgot password as for staff (60-minute link). Unfinished sign-ups are deleted
  after 7 days. Nothing ever reveals whether an email has a login. [§1k; owner, 1 Jan 2027, #168] The name they type
  fills an empty customer name and never replaces a saved one, as on the web form; they change it in Profile. [#168,
  decision 138]
- **An unfinished sign-up** stands alone, as a staff one does: two for one address each keep their own password and
  link, and the first one confirmed ends the others. Signing in with its email and password leads to "Check your email",
  in any browser, as for staff (`sign-in.md`, "Signing in"): wrong passwords there count for the IP address only, and it
  has no lockout, no lock email and no password reset ("Forgot password" answers as always and sends nothing). [owner, 1
  Jan 2027, #458] A login for the address is tried first. [#458] A sign-up's password counts nothing, unless the address
  also has a login: then it counts as a wrong password for that login's lock and for the IP address, or signing up with
  guesses would get round both. A sign-in looks at the address's newest 3 sign-ups, always with the work of 3, so that a
  wrong password takes as long for every address. The link of an older one still works. [owner, 2 Jan 2027, #490]
- **What the daily clean-up removes**, in every workspace's own database: an unfinished sign-up 7 days after it was first
  sent, with its link and the browsers that wait on it ("Send the email again" doesn't keep it longer); reset links past
  their 60 minutes (a used one goes as it is used); and sessions with no visit for 30 days. Nobody is emailed, and a
  login or a customer is never deleted. [#458, #488] It also removes what the limits below no longer need: the IP
  addresses of failed sign-ins after 15 minutes, those of "Send the email again" and "Forgot password?" after an hour,
  and the addresses with no email from the sign-up page for 24 hours. [owner, 2 Jan 2027, #488]
- **After signing in**, and after opening the sign-up link in the browser that signed up, a customer is on the
  business's page (the subdomain's page, which the help centre joins in Release 8), with their menu at the top right in
  place of "Sign in". "My requests" is in that menu. Someone who came from "View your request" gets that request.
  [owner, 1 Jan 2027, #458]
- **Sign-in protection** is the staff rule (§1a): 5 wrong passwords lock the login for 15 minutes, with an email at each
  lock; 20 failed sign-ins per IP per 15 minutes, counted for each workspace by itself (ADR 0007, ADR 0015), where
  staff's are counted per region. [§1k; owner, 1 Jan 2027, #168] As on the staff page, the page says that the login is
  locked whether or not the email could be sent. [#463, #485]
- **Customer logins are stored in the workspace's own database**, in its data region, apart from staff logins
  (ADR-0007). [§1k]
- **My requests**: the subject, reference, status ("Open", "Awaiting your reply", "Solved": Slice 3) and last update,
  most recently updated first, 20 at a time with "Show more". Tickets a staff member created for the customer are
  included; CC'd and deleted ones are not. A search box and a status menu (All, Open, Awaiting your reply, Solved):
  search matches the reference number, the subject and the public messages of their own requests, by the staff search's
  rules (`tickets.md`, "Search"): every word, in any order, and the start of a word is enough. Never internal notes.
  [§1k; owner, 1 Jan 2027, #168] Results come 20 at a time, as the list does, an exact reference first. [#500, decision
  176] "Clear search" keeps the status chosen. [#520, decision 231]
- **"Last update"** on My requests is the time of the newest thing the customer can see on the request: a public
  message, or a change of the status they are shown. The list is ordered by it. An internal note or a change of assignee
  doesn't move it. [#500, decision 168]
- **A request page**: the public messages only, oldest first, with a reply box. Never internal notes or history lines.
  It names the request's CCs ("Copied in"). A request that isn't theirs, is deleted or never existed gets one page, "We
  can't find that request"; someone who was only copied in on it sees that page too. [§1k; owner, 1 Jan 2027, #168]
- **Whose messages a request's page shows**: every public message, also one written by a CC or by a customer the ticket
  belonged to before, under their name (their address when no name is saved), a CC's with "CC" beside it. Email still
  never sends a customer what a CC wrote to the helpdesk only (`ccs.md`). A public reply shows as soon as it is saved,
  whether or not its email went (the day's limit, a failed send, a suspended customer), to a suspended customer too.
  [owner, 1 Jan 2027, #500]
- **CCs from the portal**: an optional "CC" field on New request, and "Add someone" beside "Copied in" on a request. A
  customer adds and never removes, as by email; at most 10 a ticket; staff members, the business's own addresses,
  suspended customers, the sample customer and the customer themselves are refused, as in the reply box (`ccs.md`).
  Adding is saved at once and written in the ticket's history. The new CC is sent nothing then: they get the agent's
  later replies by email, and still never see the request in the portal. [owner, 1 Jan 2027, #168] Someone a staff
  member took off that ticket can't be added again from the portal, as by email (`ccs.md`): "That address can't be
  copied in". On New request the CC field is checked before anything is saved: if an address is refused, the form names
  it and nothing is sent. [#500, decisions 174, 177] With several refused it names the first. An address typed twice
  there counts once, and each person has a history line of their own. The sample ticket never has CCs, whoever it was
  moved to, so every address is refused on it. [#524, decisions 524.1, 524.2, 524.4, 524.5]
- **New request**: a button opens the form with their name and email filled in. No confirmation email, since they are
  signed in. The form has the web form's bot check (`web-form-and-held.md`), so that a script holding a login can't fill
  the inbox; replies have none, and nothing else limits what a signed-in customer sends. They get the usual receipt, as
  for a web form request: it counts in the 200 automatic emails a day and isn't sent past them (`email.md`). Nothing on
  the ticket marks a message as sent from the portal. [§1k; owner, 1 Jan 2027, #168, #500] So its header reads "#105 ·
  created 1 Jan" and its first history line "Tom Baker created the ticket", with no "from the web form" or "by email"
  (`tickets.md`). [#500, decision 172]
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
  events, newest first, each with its time in their time zone, IP address and browser. Only the customer sees them; staff
  don't until the audit log (Release 10). Rows are kept until Release 10 sets how long, and go when the login ends.
  [owner, 1 Jan 2027, #168] The events are in the staff list's words, with "login" for "account": "Signed in", "Wrong
  password", "Sign-in refused: login locked", "Signed out", "Signed out after 30 days idle", "Signed out: password
  changed", "Signed out: password reset", "Signed out by Acme Support". [#168, decision 139]
  A wrong current password in Profile writes "Wrong password". The browser is named as on the staff list ("Safari on
  iOS"). [#500, decision 175]
- **What staff see**: the customer page gets one line, whether the customer has a login and since when. "Verify now" and
  "Resend verification" (§1f) are dropped: a customer can send themselves a new link. [§1k]
- **What staff can do about a customer's login**, on the customer's page under that line, when there is one:
  - "Send password reset", for any agent: the usual reset email, at most one a minute for a login, whoever asked for
    it. It counts with the other emails about customers' logins, not with the 100 a day that agents cause. [owner, 1
    Jan 2027, #458] It isn't offered while the customer is suspended, who is emailed nothing. [owner, 1 Jan 2027, #498]
    Nor while the portal is switched off, when its link would open "Page not found". Staff are told when it wasn't
    sent, as they already see whether there is a login. [#498]
  - "Sign out everywhere", for whoever may suspend customers (the owner; admins from Release 4): ends their sessions;
    the login stays.
  - "End login", for the same people, after a confirm dialog: the login, its sessions and its list of sign-ins are
    deleted. The customer record and every request stay. They can sign up again and see all their requests.
  - The customer is emailed nothing about the last two. After "Sign out everywhere" their own recent sign-ins show
    "Signed out by Acme Support"; after "End login" the list is gone with the login (the brief, 1 Jan 2027). Nothing
    else records either until the audit log (Release 10). [owner, 1 Jan 2027, #168] When the login has just gone,
    "Sign out everywhere" shows no message, only "No login". [#512, decision 512.2]
- **A suspended customer** can still sign in and sees their old requests. Anything new they send is held and looks sent
  to them, so nothing tells them they are blocked: a held reply shows on the request's page and a held new request in My
  requests, to them only. A held new request has no reference until it is let through. Staff see each in the Held list,
  as "From a suspended customer". [§1k; owner, 1 Jan 2027, #168]
- **Only what a suspended customer sends is held.** "Mark as solved" and "Add someone" on their earlier requests take
  effect, with their history lines, and nobody is emailed. [owner, 1 Jan 2027, #500] Profile saves too. [#500, decision
  171]
- **Letting a held portal message through** (`web-form-and-held.md`, "Make a ticket"): a held reply joins the request it
  answered, and reopens it by the usual rule. A held new request becomes a ticket, and its receipt goes then, as a held
  form request's does, unless its customer is still suspended. [#500, decisions 165, 170] A held reply has the subject of
  the request it answered in the Held list, and once let through it shows the time it was sent, as a held email does. One
  whose request was deleted or moved to another customer meanwhile becomes a ticket of its own with that subject, whose
  history says which ticket it answered, and no receipt goes, as for a held email. [#521, decisions 521.1, 521.2, 521.3]
  A held new request shows the time it was sent too, on its ticket and its message. [#522, decision 522.1]
- **A suspended customer's held new request** has a page like any request's, at an address of its own, with "Request
  sent."; once it is let through, that address opens the request it became. A reply on it is held with it: let through
  after its request, it joins that request's ticket; let through first, it becomes a ticket with that request's subject.
  A held message that staff delete, or that expires after its 14 days, is gone from the customer's pages too. Their
  held requests are in their search results. [#500, decisions 170, 176]
- **"Add someone" and "Mark as solved" on a held new request** are kept with it: those CCs are added when it is let
  through, and "solved" shows to them only, so that let through it is a New ticket. [owner, 1 Jan 2027, #500] So are
  those typed in "CC" on the form; someone who can't be a CC any more by then is left out, as from a held email. [#524,
  decision 524.5]
- **An upload link**. An agent ticks "Include an upload link" in the reply box; that reply's email carries a button to a
  page for that one ticket, where the customer only chooses files and presses submit, without seeing the ticket's
  messages. Anything too big for email goes this way. [§1l; owner, 1 Jan 2027, #168]
  - **Who can use it**: whoever has the link, with no sign-in, for 4 days, until files are sent through it or an agent
    replies on the ticket again. A ticket has one working link at a time: a new one ends the earlier. [owner, 1 Jan 2027,
    #168]
  - **What else ends it**: any public reply by an agent that is added after the link was made, emailed or not; a
    change of the ticket's customer, for good; and the ticket being deleted, for as long as it is. A change of the
    customer's email address doesn't: the link works for whoever has it. "Send again" on a reply that wasn't emailed
    gives a new link with 4 days from then. [owner, 1 Jan 2027, #498] An internal note doesn't end it, and opening the
    page uses nothing up. The link is written when the reply's email is sent, as file links are. [#498]
  - **Its page** has no bot check and no limit per IP address: the link is the pass. [owner, 1 Jan 2027, #498] It is at
    the subdomain, outside the portal's pages. The CCs' copy of the reply is the same email, so it carries the button
    too. [#498] Its address is `/send-files`. [#505, decision 505.4]
  - **Limits**: 10 files, 50 MB each, of the types allowed everywhere (`files.md`). [owner, 1 Jan 2027, #168] The
    upload has 2 hours to finish after "Send files" is pressed; after that, "We couldn't upload your files. Try again.",
    and the link still works. [owner, 1 Jan 2027, #498]
  - **What the files become**: one message from the ticket's customer, whoever used the link, with the fixed words "Sent
    3 files". It reopens the ticket and emails staff exactly as a customer's reply does. A suspended customer's upload is
    held. [owner, 1 Jan 2027, #168] It is all or nothing: if a file is refused or the files don't fit in the 1 GB, none
    is kept and the link still works. It never marks the customer's address as known to be theirs. [owner, 1 Jan 2027,
    #498]
  - **Afterwards** a signed-in customer lands on My requests; anyone else sees "Files sent", with a button to sign in.
    [owner, 1 Jan 2027, #168]
- **Emails about a customer's login** (confirm your email, choose a new password, your login was locked, you already
  have a login) come from the business, as the web form's confirm email does: its sender name, and its reply address or
  built-in address. Never from ChatNow's own address. [owner, 1 Jan 2027, #168]
- **Their limits**: at most 200 a day per workspace, a count of their own, apart from the 200 automatic emails
  (`email.md`), so a flood of sign-ups can't stop receipts and a flood of form requests can't stop password resets. Past
  it the pages look the same and nothing is sent. Per address the staff limits: 3 emails from the sign-up page in 24
  hours (confirm emails, and "You already have a login", below), after which "Check your email" says so as the staff
  page does ("Wording", below), for any address alike; and one reset a minute. [owner, 1 Jan 2027, #168, #458] An email
  that was asked for and kept back counts as one that went, here and per IP address (below), so that nothing tells. The
  minute before "Send the email again" is the address's, whichever sign-up its last email was for; a new sign-up waits
  for none. [owner, 2 Jan 2027, #486]
- **After "Send the email again"** the browser waits for the new link for 24 hours from then. If the new email can't
  go, the last link still works. [owner, 2 Jan 2027, #486]
- **"Send the email again" per IP address**: the staff page's limit (`sign-in.md`, "Verifying the email, and the holding
  page"), 5 presses an hour that would send an email, counted for each workspace by itself, then "That's too many tries
  for now. Try again in an hour." [owner, 1 Jan 2027, #458]
- **Forgot password per IP address**: at most 5 presses an hour, counted for each workspace by itself, in its own
  database, then "That's too many tries for now. Try again in an hour." and nothing is sent. [owner, 2 Jan 2027, #555]
  Unlike "Send the email again", every press with a valid email counts, whether or not there is a login and whether or
  not an email goes. The staff page has the same limit and counts apart: presses on one never shut the other
  (`sign-in.md`, "Limits per IP address"). [#555]
- **A suspended customer is never emailed about their login** either: the 3b rule has no exception
  (`web-form-and-held.md`, "Suspending"). The pages look the same to them and nothing is sent. One who has a login still
  signs in with the password they have. [owner, 1 Jan 2027, #458] Nor is the sample customer, whose address gets no mail
  of any kind (`tickets.md`).
- **A bot check on sign-up**: the web form's (`web-form-and-held.md`), on the sign-up page, and on New request in the
  portal ("New request", above). Sign-in and forgot password keep their limits per IP address. [owner, 1 Jan 2027, #168,
  #500]
- **Signing up with an address that already has a login**: the page is the same, "Check your email", and the email says
  they already have a login, with a link to sign in and one to choose a new password. It counts as one of that address's
  3 emails in 24 hours. [owner, 1 Jan 2027, #168, #458]
- **When staff change the email address of a customer who has a login**, the login ends and they are signed out
  everywhere: it was proven for the old address, and someone else may have that mailbox. They sign up again with the new
  address and see all their requests. Staff are told before saving. [owner, 1 Jan 2027, #168] If the
  customer made the login after the agent opened the page, the first save changes nothing and shows the message; the
  next one saves. [owner, 2 Jan 2027, #487]
- **Files in the portal**: a signed-in customer attaches files to a reply or a new request with the staff limits, 10
  files a message and 50 MB each, not the web form's. A file on a request opens only while they are signed in. [owner, 1
  Jan 2027, #168] With the workspace's storage full, the portal says "Files can't be attached right now." and the
  message can go without them. [#500, decision 173] Nor does the "Left out" line of an email or web form request that came
  when it was full say so ("Wording"). [#519, decision 519.1]
  - A file that can't go is named with its reason and comes off; the others stay. [#523, decision 523.1]
  - A new request's files upload when "Send request" is pressed, once the bot check has passed, which is then good for 30
    minutes, as on the web form. [owner, 1 Jan 2027, #500] When the upload fails its files stay in the list, for another
    press. [#523, decision 523.2]
  - With storage full all of the message's files come off, on a reply too, so that the next press sends it without them.
    [#523, decision 523.3]
- **Changing the password in Profile** asks for the current password and the new one, and signs out their other devices.
  No email is sent. [owner, 1 Jan 2027, #168] A wrong current password counts as a wrong password at sign-in: the fifth
  in a row locks the login for 15 minutes, with the lock email. While it is locked the form refuses with the sign-in
  page's sentence, and the session in use stays. [owner, 1 Jan 2027, #500]
- **"View your request"** in an email is the request's own address in the portal, with the email address it was sent to
  for the sign-in page to fill in. The sign-in, sign-up and "Check your email" pages carry only the request's number on.
  [#500, decision 169]
- **The Customer portal settings**: a Settings page "Customer portal", for whoever may change settings (the owner;
  admins from Release 4), with two settings. [owner, 1 Jan 2027, #168]
  - "Customer portal", on by default. Off: the customer sign-in, sign-up and portal pages answer "not found", "Sign in"
    on the subdomain's page opens the agent sign-in, and emails carry no "view your request". Logins are kept and work
    again when it is switched back on. Upload links keep working; "Files sent" then offers no sign-in. Switching it
    off signs every customer out: they sign in again once it is back on. [owner, 1 Jan 2027, #498] Their recent
    sign-ins then show "Signed out by Acme Support", and staff aren't offered "Send password reset" meanwhile. [#498]
  - "Who can sign up": "Anyone" (the default) or "Only people who have written to us". With the second, anyone else sees
    the same "Check your email" and is sent nothing. Their sign-up is kept like any unfinished one, as a suspended
    customer's is, so that every page answers as it does for a customer and nothing tells whether an address is one of
    the business's customers. The choice is checked each time an email would go, so someone who has since become a
    customer is sent the link, and again when a sign-up link is opened: one sent before the choice was made makes no
    login for a stranger. [owner, 1 Jan 2027, #498] They see the page of a link that is too old. [#498] "Written to us"
    means an address that is already a customer's, however it came to be one, also one a staff member typed in: their
    tickets are in My requests too. [#168, decision 140]
- **Separate sign-in pages** for customers and for agents, as Zendesk has; the customer page links to the other with
  "Agent? Sign in here". The same email can be an agent's login and a customer's. [§1g]
- **Customer logins**: the same password rule as agents, no two-factor, signed out after 30 days idle. [§1g]
- **Personal time zone for customers**, chosen in their profile; their browser's time zone until they choose. [§1g] It
  is stored with their login and goes when the login ends. A browser that gives no time zone gets the workspace's.
  Emails keep the workspace's time zone. [#500, decision 167]
  - "Save" in Profile keeps a time zone only when the customer picked one from the menu, which starts on their browser's.
    [owner, 2 Jan 2027, #528, decision 528.1]
  - A browser that gives only "UTC" counts as giving none. [#528, decision 528.2]
  - Until the page's script has loaded, someone who has chosen none sees the workspace's. [#528, decision 528.3]
- Customer-facing statuses: New, Open and On-hold show "Open", Pending shows "Awaiting your reply", Solved and Closed
  show "Solved" (WEB-03, WEB-05). [§3 Slice 3]
- **Links are stored so they can't be read back**: an upload link, like a reset link and a sign-up link, is kept only in
  a form that can't be turned back into the link. Used and expired ones are removed by the daily clean-up, as for staff.
  [owner, 1 Jan 2027, #168]

## Wording

Approved by the owner on 1 Jan 2027 (#168), as drawn on https://claude.ai/artifact/XFoVuSSAx3nm223bEb9C44. "Acme
Support" stands for the business's sender name and "Acme" for its workspace name. Where they go: `docs/DESIGN.md`,
"Release 3c screens". A decision tag here is about the one thing its row of the decision log decides, not the rest
of the wording before it, and that thing is the owner's only if the row says so.

### Customer logins

- **Sign in** (tab title "Sign in · Acme"): the line "See your requests to Acme Support and reply to them."; fields
  "Email" and "Password"; the link "Forgot password?"; the button "Sign in"; "New here? Sign up"; at the foot "Agent?
  Sign in here". Errors: "Email or password is wrong" under Password, for either; "Too many wrong passwords. This login
  is locked for 15 minutes."; "That's too many tries for now. Try again in 15 minutes."
- **Sign up**: the line "Create a login to see your requests to Acme Support and reply to them."; fields "First name",
  "Surname", "Email", "Password" with the rule "At least 10 characters"; the bot check; the button "Sign up"; "Already
  have a login? Sign in". Errors: "Enter your first name", "Enter your surname", "Enter a valid email address", "Use at
  least 10 characters", "This password has appeared in a data breach. Choose a different password", "Tick the box to
  show you're not a robot".
- **Check your email**: "We sent a link to **tom@example.com**. Open it to finish signing up." and "The link works for
  24 hours."; the button "Send the email again", there one minute after each email; "Back to sign in". After pressing:
  "We sent a new link. Earlier links no longer work." Past 3 emails in 24 hours the page says so as the staff page does:
  "We've sent 3 emails to this address in the last 24 hours, which is the most we send. Look for the newest one in your
  spam or junk folder." Past 5 presses an hour from one IP address: "That's too many tries for now. Try again in an
  hour."
- **The sign-up link**: in the browser that signed up, they are signed in and on the business's page, or on the request
  they came for. In another browser, or opened again after it made the login: the sign-in page with "Email address
  verified" and the email filled in [#458, decision 152]. Too old or replaced, or a stranger's once only customers can
  sign up: the page "This link no longer works", "Sign up again to get a new link." and the button "Sign up".
- **Forgot password**: "Enter your email and we'll send you a link to choose a new password."; "Email"; the button "Send
  link"; "Back to sign in". Afterwards, whoever the email belongs to: "If a login exists for that email, we've sent a
  link. The link works for 60 minutes." Past 5 presses an hour from one IP address: "That's too many tries for now. Try
  again in an hour." [owner, 2 Jan 2027, #555]
- **Choose a new password**: "New password" with the rule; the button "Set new password". A link that no longer works:
  "This link has expired, has already been used, or a newer one was sent. Links work once, for 60 minutes." and the
  button "Send a new link".
- **From "View your request"**: the sign-in page with the email filled in; after signing in that request opens. "Sign
  up" carries the email across.
- **The portal switched off**: "Page not found", with the button "Contact us".

### The portal

- **The menu** under the round button with their initials: their name and email, then "My requests", "Profile", "Sign
  out". The business's name in the top bar still opens the subdomain's page, where "Contact us" opens New request for a
  signed-in customer.
- **My requests**: the button "New request"; the search box "Search your requests"; the menu "Status: All" (All, Open,
  Awaiting your reply, Solved); each request's subject, then "#104 · 31 Dec 2026, 16:02" and its status; "Show more".
  With none: "You haven't sent a request yet." Nothing found: "No requests match "kettel"." with "Clear search"; with a
  status chosen and none in it, "No solved requests." (and so for each status): "No open requests." and "No requests
  awaiting your reply." [#520, decision 230]
- **A request**: the back link "My requests"; the subject as the title, the reference and the status; "Copied in:
  sam@example.com" with "Add someone"; their own messages are headed "You", a staff member's "Priya · Acme Support",
  anyone else's by their name, a CC's with the tag "CC" after it (#500);
  "Your reply", "Attach files", "Send reply"; "Mark as solved". Once solved: "You marked this request as solved. Reply
  to open it again." or, when staff solved it, "This request is solved. Reply to open it again." The second is also what
  a customer reads whom staff moved the request to since. [#525, decision 525.1] While it is saved the button says
  "Marking as solved". [#525, decision 525.2] Files left out of a message: "Left out: unboxing.mov (over 50 MB),
  order.zip (that type of file isn't allowed)". With storage full at the time: "Left out: lid.jpg (it couldn't be
  attached)". [#519, decision 519.1]
- **Add someone**: the field "Email address" with the help "They'll get Acme Support's replies by email. They won't see
  this page."; "Add" and "Cancel". Errors: "Enter an email address", "Enter a valid email address", "sam@example.com is
  already copied in", "That's your own address", "A request can have at most 10 people copied in", and "That address
  can't be copied in" for a staff member's address, the business's own, a suspended customer's, the sample
  customer's and one a staff member took off that request (#500), without saying which. [#168, decision 142] With
  nobody copied in, "Add someone" stands alone; while it is saved the button says "Adding". [#524, decision 524.3]
- **New request**: "From" with their name and email; "CC (optional)" with the help "They get Acme Support's replies by
  email. Separate addresses with commas."; "Subject"; "Message"; "Files (optional)" with "Choose files" and the help "Up
  to 10 files, 50 MB each. Photos, videos, PDFs and documents."; the bot check, with "Tick the box to show you're not a
  robot" (#500); the button "Send request". Afterwards the new request's
  page opens with "Request sent. Your reference is **#105**."; a suspended customer's, which is held and has no
  reference, with "Request sent." While it is sent the button says "Sending request", and when the bot check can't be
  reached the card says what the web form's does (`web-form-and-held.md`, "Wording: the web form"). [#522] "Request sent"
  is there again after a reload, and gone once they come to the page another way. [#522, decision 522.2] An address in
  "CC" that is refused has the words of "Add someone", then the address: "That address can't be copied in:
  sam@example.com"; with several, the first is named. [#524, decision 524.1]
- **Errors on a reply and a new request**: "Enter a reply", "Enter a subject", "Use 250 characters or fewer", "Enter a
  message", "Keep it under 20,000 characters", "unboxing.mov wasn't attached: it's over 50 MB.", "order.zip wasn't
  attached: that type of file isn't allowed.", "You can attach at most 10 files to one message.", "lid-photo.jpg
  couldn't be uploaded. Try again.", and with storage full "Files can't be attached right now." [#500, decision 173]
- **We can't find that request**: "It may have been sent from another email address. Requests you were only copied in on
  aren't shown here: you'll still get the replies by email." and the button "My requests".
- **Profile**: "Your details" with "Name", "Email" and its help "To change your email address, write to Acme Support.",
  "Phone (optional)", "Timezone", as staff pages spell it, and its help "Dates and times are shown in this timezone.",
  and the button "Save"; "Password" with "Current password", "New password" and the button "Change password"; then "Your
  recent sign-ins" and "Sign out". Messages: "Saved."; "Password changed. Your other devices have been signed out."
  Errors: "Enter your name", "Use 100 characters or fewer", "Enter a valid phone number", "That isn't your current
  password", "Use at least 10 characters", and after the fifth wrong current password in a row "Too many wrong
  passwords. This login is locked for 15 minutes." (#500)
- **Your recent sign-ins**: the back link "Profile"; the line "The last 10, newest first. Times are in your timezone.";
  each row the event, then its time, then "203.0.113.24 · Safari on iOS". [#500, decision 175]

### The upload link

- **For staff**: the tick box "Include an upload link" in the reply box, with the help "Tom Baker gets a button to send
  up to 10 files of 50 MB each. It works for 4 days, until they send files or you reply again." It isn't offered on a
  reply to a suspended customer or the sample customer. The reply's line: "Emailed to tom@example.com, with an upload
  link". The files arrive as a message reading "Sent 2 files" ("Sent 1 file").
  - When a reply's files went as links too, its line ends ", with its files as links, with an upload link"; the toast and
    each CC's line say it as well. In the email the button comes before those links. [#505, decisions 505.2, 505.3]
  - The customer was suspended while the reply was being typed: it isn't saved and keeps its text, with "This customer
    can't be sent an upload link now. Send your reply again without it.", and the tick box goes. [#505, decision 505.1]
- **The page** (tab title "Send files · Acme"): the title "Send files to Acme Support"; "Acme Support asked you for
  files about your request **Cracked kettle lid** (#104)."; "Files", "Choose files" and the help "Up to 10 files, 50 MB
  each. Photos, videos, PDFs and documents."; the button "Send files", "Sending files" while busy. Errors: "Choose at
  least one file", "You can send at most 10 files", "unboxing.mov can't be sent: it's over 50 MB", "order.zip can't be
  sent: that type of file isn't allowed", "We couldn't upload your files. Try again."
- **Afterwards**: "Files sent", "Thanks. Acme Support has your 2 files and will reply by email." and the button "Sign in
  to see your requests" (left out while the portal is off). A signed-in customer lands on My requests with "Files sent.
  Acme Support has your 2 files." One file: "has your file". [#498, decision 186]
  - It is a page of its own, so a reload keeps it. Opened by someone who sent nothing, it leads to the web form.
    [#506, decision 506.1]
- **A link that no longer works**: "This link no longer works", "Your files were sent already, or the link has expired.
  To send more, reply to Acme Support's email." and the button "Contact us". [#168, decision 144] **Storage full**:
  "Files can't be sent right now", "Reply to Acme Support's email to let them know." It shows when the page is
  opened with no room left, and after "Send files" when the files chosen don't fit; the link still works. [#506, decision
  506.1]

### What staff see

- **History lines**: "Solved by customer" when they press Mark as solved (the rule above); a portal reply writes the
  line an email reply writes, "Tom Baker replied, so status changed from Pending to Open" (`email.md`); "Priya Shah sent
  an upload link"; "Tom Baker sent 2 files by the upload link" ("1 file"), and then the line that says the status
  changed [decision 506.2]; a CC added in the portal reads as one copied
  in by email, "Tom Baker copied in Ana Diaz". [#168, decisions 143, 146]
- **The customer's page**: "Login" with "Has a login since 26 Dec 2026" or "No login"; the buttons "Send password
  reset", "Sign out everywhere" and "End login". The ticket's customer panel shows the line without the buttons.
  Afterwards: "Password reset sent to tom@example.com"; "Tom Baker is signed out everywhere"; "Tom Baker's login has
  ended". Errors: "A reset was sent less than a minute ago. Try again in a minute.", "The email couldn't be sent. Try
  again.", "Today's limit of 200 emails about logins is used up. Try again tomorrow." "Send password reset" is left out
  for a suspended customer and while the portal is off.
- **The End login dialog**: "End Tom Baker's login?"; "They are signed out everywhere and can't sign in any more. Their
  requests stay. They can sign up again with tom@example.com and will see them all."; "End login" and "Cancel".
- **Under the Email field of a customer who has a login**, before saving: "Tom Baker has a login for this address. If
  you change it, that login ends and they sign up again with the new address."
- **Settings, Customer portal**: the switch "Customer portal" with the help "Customers sign in at **acme.chatnow.help**
  to see their requests, reply and send new ones. When it's off, customers are signed out, nobody can sign in and your
  emails carry no link to it. Logins are kept for when you switch it back on." (the words "customers are signed out"
  were added after the approval, #498); "Who can sign up" with "Anyone" ("Someone new becomes a customer
  once they confirm their email address.") and "Only people who have written to us" ("An email address that isn't one of
  your customers' gets no login."); "Save changes".

### The emails

All from the business's sender name and address. In the plain-text version each button is its bare link on a line of its
own.

- **Confirm**: subject "Confirm your email address for Acme Support"; "You asked for a login to see your requests to
  Acme Support and reply to them. Before we open it, we need to know that this email address is yours."; the button
  "Confirm my email address"; "The link works for 24 hours. If you didn't ask for a login, you can ignore this email:
  nothing will be opened in your name."
- **Already has a login**: subject "You already have a login for Acme Support"; "Someone, probably you, tried to sign up
  with this email address. It already has a login for Acme Support, so nothing has changed."; the button "Sign in";
  "Forgotten your password? Choose a new one." (a link); "If this wasn't you, you can ignore this email." In the
  plain-text version that link stands bare on the line under its sentence. [#489, decision 489.1]
- **Forgot password**: subject "Choose a new password for Acme Support"; "You asked to choose a new password for your
  login to Acme Support."; the button "Choose a new password"; "The link works for 60 minutes, once. If you didn't ask,
  you can ignore this email: your password stays as it is."
- **Locked**: subject "Your login for Acme Support was locked"; "Someone entered the wrong password for your login 5
  times, so we locked it for 15 minutes. If this wasn't you, choose a new password:"; the button "Choose a new
  password"; "If it was you, wait 15 minutes and sign in again."
- **The receipt** gains the line "You can also view your request online.", "view your request" being the link. **A
  reply** gains "View your request online" before "Powered by ChatNow", on the same line; with "Powered by ChatNow"
  switched off, the link stands alone (#500).
- **A reply with an upload link**: under the sign-off the button "Send files", then "Up to 10 files, 50 MB each. The
  link works for 4 days, until 4 Jan 2027, or until you've sent your files."
