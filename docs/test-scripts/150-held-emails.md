# #150 Automatic replies, delivery failures, own and staff mail, and loops are held
Release: R3 · Requirements: EML-04, baseline §1k

An email that shouldn't become a ticket by itself waits under **Held** for 14 days, with the first of these reasons that
applies: "May contain a virus" and "Looks like spam" (#189), "Delivery failure notice", "Automatic reply", "From one of your own
addresses", "From a staff member", "From a suspended customer" (#186) and "Too many emails from this sender" (the 21st and later
from one sender in any hour). Nothing is ever sent to its sender. **Make a
ticket** handles it as if it had never been held: it joins the ticket it answers when it is from that ticket's customer, or
else becomes a new ticket.

Automatic mail is recognised by its headers, never its wording. On a preview the page /test-email stands in for the mail
service; its "Kind of email" adds the header a real one has, or the mail service's verdict.

The integration tests cover the rest: the headers of Gmail's, Outlook's and older systems' automatic mail; the order of the
reasons; the 20th and 21st email in an hour, also when several come at once, and the next one after the hour; the same email
twice; an email from another workspace's address or staff, which isn't held; and the daily job deleting one after 14 days.

## TC-150-01 — Automatic replies, failure notices, your own mail and a loop are held, and one is let through
Type: Playwright
Playwright: automatic replies, failure notices, staff mail and a loop are held, and one let through joins its ticket

Preconditions: A verified account at qa+r{N}-tc15001@<test mailbox> with workspace name and subdomain qa-r{N}-tc15001, on a
preview. The customers' addresses below are made up, so emails to them reach nobody.

Steps:
1. In a second tab, open the preview's address with /test-email at the end. As From type `Tom Baker <tom.tc15001@example.com>`,
   with the < and >; as To, qa-r{N}-tc15001@mail.chatnow.help; as Subject `Where is my parcel`; as Message
   `It was due on Monday.` Click "Send".
2. In the first tab, reload the inbox, open "Where is my parcel" and send the reply `Is this the right address?`, leaving
   Pending as its status.
3. In the second tab, click "Start a new email". Fill in the same From and To, `Out of office` as Subject, `I am away until
   Monday.` as Message, 2 as "In reply to ticket #", and choose "Automatic reply" as "Kind of email". Click "Send", then
   "Send" again.
4. Click "Start a new email". From `Mail Delivery <mailer-daemon@example.com>`, to the same To, send Subject `Undelivered
   mail` with "Delivery failure notice" as "Kind of email".
5. Click "Start a new email". Send one with your own sign-in address, qa+r{N}-tc15001@<test mailbox>, as From, the same To and
   `A note to myself` as Subject. Leave "Kind of email" as it is.
6. In the first tab, reload the page. Click "Status: All" and choose Held.
7. Click the row Out of office, read it, and click "Make a ticket" above the message.
8. Click "Make a ticket" on the row A note to myself.

Expected: Step 1 says "Ticket #2 made". Step 3 says "Held in qa-r{N}-tc15001: Automatic reply. Nothing was sent.", and the
second time "Already held in qa-r{N}-tc15001 from this email: Automatic reply. Nothing new was held or sent." Step 4 says
"Held in qa-r{N}-tc15001: Delivery failure notice. Nothing was sent." and step 5 the same with "From a staff member". Step 6:
ticket #2 is still Pending with nothing new. Held has three rows, A note to myself first and Out of office last, each with its
sender, its reason and "Deleted for good in 14 days". Step 7: the message ends "By email". The button opens ticket #2, which
is now Open and ends with "I am away until Monday." and "Tom Baker replied, so status changed from Pending to Open". Step 8
opens the new ticket #3, "A note to myself", from your address, by email, whose last history line is "<you> made the ticket
from a held message". Your own mailbox gets no receipt.

## TC-150-02 — The 21st email in an hour is held
Type: Manual only

Preconditions: The workspace from TC-150-01, and /test-email open on the preview.

Steps:
1. Click "Start a new email". From `Loop <loop.tc15002@example.com>`, to the workspace's address, send Subject `Loop`.
2. Do step 1 another 20 times, clicking "Start a new email" each time.
3. In the inbox, choose Held as Status.
4. More than an hour after the last one, send one more.

Expected: The first 20 each say "Ticket #… made". The 21st says "Held in qa-r{N}-tc15001: Too many emails from this sender.
Nothing was sent." Step 3 shows it with that reason. Step 4 makes a ticket again.

## TC-150-03 — A real out-of-office reply and a real failure notice on the live site
Type: Manual only

Preconditions: The live site, where a real email becomes a ticket (TC-1551). A verified workspace there. Two mailboxes that aren't the
address you sign in with: one on Gmail and one on Outlook, if you can.

Steps:
1. From each mailbox, email <subdomain>@mail.chatnow.help. Then turn on its automatic (out-of-office) reply, for everyone.
2. In ChatNow, reply to each ticket. Wait a few minutes, then reload the inbox and choose Held as Status.
3. From the address you sign in with, email <subdomain>@mail.chatnow.help.
4. In Gmail, look at the receipt from step 1: open its menu, "Show original", and search for "Auto-Submitted".
5. Turn the automatic replies off.

Expected: Step 2: each automatic reply is in Held as "Automatic reply", its ticket is unchanged, and the mailbox gets nothing
in answer to it. If one is on its ticket or made a new one, note the mail app: its headers didn't reach us. Step 3: it is in
Held as "From a staff member", and no receipt arrives. Step 4 finds "Auto-Submitted: auto-replied".
