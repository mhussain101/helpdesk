# #84 Create a ticket and open it
Release: R2 · Requirements: TKT-01, TKT-02, WS-01, baseline §1d, §1j

**New ticket** in the inbox list header (and on the empty inbox) opens a 480 px side sheet, full screen on a phone:
Customer email, Subject, Customer's message, Priority (Normal by default) and Assignee (you by default), with
**Create ticket** and Cancel. A known email shows "Known customer: …"; a new one shows "New customer: they're added
when you create the ticket." and a Customer name field. After creating, the sheet shuts and the ticket
opens at its own address: "#2 · created … by …" (the sample ticket is #1, #90), the subject as the title, its status, priority and assignee
(changed from there since #86), and the thread: the customer's message, marked "Added by …", and the "created" line. The inbox
lists the tickets, most recently updated first. Times show as "23 Dec 2026, 09:31", in the workspace's time zone, as
"Your recent sign-ins" shows them.

The integration tests cover the rules: numbers are gapless per workspace from #1, two tickets made at once get two
consecutive numbers, and a create that fails part way uses up no number and leaves no customer behind; a known email
is matched ignoring case; the length rules (subject 1 to 250, message 1 to 20,000, name up to 100); an assignee from
another workspace, or a priority that doesn't exist, is refused as a bad request; another workspace's ticket ID isn't
found; and web addresses in a message become links, nothing else.

## TC-84-01 — An owner creates tickets for a new and a known customer, and opens them from the inbox
Type: Playwright
Playwright: an owner creates tickets for a new and a known customer, and opens them from the inbox

Preconditions: A verified account at qa+r{N}-tc8401@<test mailbox> with workspace name and subdomain qa-r{N}-tc8401,
no tickets or customers but the sample ticket and its customer (#90), whose name (from "Set up your helpdesk") is shown below as "you". A computer browser
about 1280 px wide.

Steps:
1. Sign in. Look at the inbox.
2. Click "New ticket". Type anything as Subject and click "Cancel". Click "New ticket" again and press Escape.
3. Click "New ticket" and click "Create ticket" with every field empty.
4. Type `Sam@Example.com` as Customer email, wait a moment and click "Create ticket". Type Sam Lee as Customer name, then 251 letters as
   Subject and 20,001 letters as the message (paste them), and click "Create ticket".
5. Type `<script>alert(1)</script> Can't sign in` as Subject. As the message type `Hello,`, press Enter, then
   `The reset link on https://example.com/help. doesn't work.` Choose High as Priority and click "Create ticket".
6. Click the link `https://example.com/help` in the message, then come back to this tab.
7. Click "New ticket", type `SAM@example.com` as Customer email and wait a moment. Type `Refund for order 1042` as
   Subject and `Please refund my order.` as the message, choose Unassigned and click "Create ticket".
8. Click the "Can't sign in" ticket in the list. Then open Customers in the rail.
9. Make the window about 375 px wide (a phone). Open Inbox, click the "Can't sign in" ticket, then "Back to inbox",
   then "New ticket". Click "Close".

Expected: Step 1 shows one ticket in the list, the sample ticket ("SAMPLE: Unable to sign in after a password reset",
"#1 · Sample customer · <you>", New), and New ticket beside the "Inbox" title; the main pane says "No ticket open.". Step 2 opens a
480 px sheet from the right titled "New ticket", over a dimmed page, with the cursor in Customer email, the help "In
their words. It shows as their message, marked "Added by <you>"." under the message, Priority on Normal and Assignee
on you; Cancel and Escape each shut it, the Subject typed is gone and the list still has only the sample ticket. Step 3 shows "Enter a
valid email address", "Enter a subject" and "Enter the customer's message", each under its field, with the cursor in
Customer email. Step 4 shows "New customer: they're added when you create the ticket." and a Customer name field once
the email is typed; Create ticket shows "Enter the customer's name" under it, with the cursor there. After the second
Create ticket, "Use 250 characters or fewer" under Subject and "Keep it under 20,000 characters" under the message,
with everything typed kept and the cursor in Subject. Step 5 shuts the sheet and opens the ticket: "#2 · created
<today's date> by <you>", the title `<script>alert(1)</script> Can't sign in` written out as text (no alert box),
Status New, Priority High, Assignee you; then Sam Lee's message on a tinted box with its time, its two lines kept and
"Added by <you>" under it, then "<you> created the ticket · <date and time>", written like "23 Dec 2026, 09:31" as the
message's time is. In the list the ticket is highlighted, with its date and time (like "23 Dec 2026, 09:31"), "#2 ·
Sam Lee · <you>", "High" and a New badge. Step 6 opens https://example.com/help (without the full stop) in a new tab.
Step 7 shows "Known customer: **Sam Lee**" in green and no Customer name field; after Create ticket, ticket #3 opens,
and the list shows it first ("#3 · Sam Lee · Unassigned", no priority shown, New), then #2, then the sample ticket.
Step 8 opens #2 again; Customers lists Sam Lee once, beside Sample customer ("1–2 of 2"). Step 9: at 375 px the ticket fills the screen with "Back to inbox" at its
top; that shows the list filling the screen; New ticket opens the sheet full screen, and Close shuts it.

## TC-84-02 — Another workspace's ticket isn't found
Type: Manual only

Preconditions: The account from TC-84-01, with its 2 tickets. A second verified account with workspace name and
subdomain qa-r{N}-tc8402, in a private window.

Steps:
1. In the first workspace, open ticket #2 and copy the address from the browser's address bar.
2. In the private window, signed in to qa-r{N}-tc8402, go to the copied address with qa-r{N}-tc8402 in place of
   qa-r{N}-tc8401.
3. Open the inbox there, click "New ticket", type `sam@example.com` as Customer email and wait a moment.

Expected: Step 2 shows "This page could not be found." and nothing of the first workspace's ticket. Step 3 shows "New
customer: they're added when you create the ticket.": the first workspace's customer isn't known here.

## TC-84-03 — A ticket on a real phone
Type: Manual only

Preconditions: The account from TC-84-01. An iPhone with Safari and an Android phone with Chrome.

Steps:
1. On each phone, sign in. The inbox lists the 2 tickets.
2. Tap "New ticket". Tap Customer email, then Subject, then the message box.
3. Type `sam@example.com`, any subject and a message of two lines (press return between them), and tap
   "Create ticket".
4. In the message, tap a web address if you typed one; come back. Tap "Back to inbox".

Expected: Step 1 shows the list filling the screen above the bottom bar, nothing cut off or scrolling sideways; each
row shows its subject, time, "#… · Sam Lee · …" and a New badge. Step 2 opens the sheet full screen with Close at the
top right, Create ticket full width at the bottom with Cancel under it; Customer email brings up the email keyboard,
and the page doesn't zoom in on any field. Step 3 shows "Known customer: Sam Lee" under the email, then shuts the
sheet and opens the new ticket filling the screen, with "Back to inbox" at its top and the message's two lines kept.
Step 4: a web address opens in a new tab; Back to inbox shows the list with the new ticket first.
