# CCs

Current rules only. The tag in square brackets is the section of the old baseline a rule came from; where it came
from and what it replaced: `docs/requirements/archive/`.

## Rules

- People a customer copies in on an email become CCs on the ticket, each a customer record, created if new (TKT-05).
  Agents add and remove CCs from the reply box. At most 10 per ticket. [§1k]
- CCs are copied on every public reply, not on the receipt. A CC's reply joins the ticket and reopens it. CCs never see
  the ticket in the portal. [§1k]
- **Who becomes a CC**: everyone else on an email's To and Cc lines, except the workspace's own addresses, staff members
  and suspended customers. A later email from the customer or a CC that copies in someone new adds them. An email never
  removes a CC: only an agent does. Past 10, the first 10 in the order written are kept, and a history line names who
  was left out. [§1l]
- **One email** carries a reply to the customer with the CCs on its Cc line, so everyone sees who is copied and "reply
  to all" works. **Each person counts** towards the day's emails: a reply to a customer and two CCs is 3. If fewer are
  left than the reply needs, it isn't sent at all. [§1l]
- **A CC's address bounces**: as for the customer's own bounce. The reply's line names the address, the ticket goes back
  to Open and the assignee is emailed. [§1l]
- **When a CC writes** to the helpdesk only, the message joins the ticket and reopens it, and is **not** emailed on to
  the customer or the other CCs: ChatNow never emails one customer's words to another. The agent's next reply goes to
  everyone. [§1l] From 3c the ticket's customer reads it on the request's page in the portal, which shows every public
  message (`later/portal.md`; owner, 1 Jan 2027, #500).
- CCs are added from the reply box of an existing ticket, not on New ticket. [§1l]
- A CC's reply emails staff as a customer's reply does. A reply sent again goes to the customer and CCs the ticket has
  now. [§1l]
- **CCs sit in a "To / CC" row above the reply box.** Adding or removing one is saved at once and written in the
  history; it doesn't wait for a reply to be sent. [§1l]
- **A CC an agent adds** needs only an email address. A new address becomes a customer with no name, shown by its
  address; the name can be added on their page. [§1l]
- **CCs by email, decided before building**: an email never brings back a CC whom a staff member took off that ticket:
  only a staff member can. Each person left out past 10 gets their own line, once per ticket however often emails list
  them, and isn't made a customer for it; a later email that lists them adds them once there is room. A CC whose email
  gives no name is shown by their address. A name given later, by an email that copies them in or comes from them, fills
  an empty saved name and never replaces one; so for any email's sender. A CC's message keeps their name and the "CC"
  tag after they are taken off the CCs, and when the ticket moves to another customer. [§1l]
- **Two more rules for CCs**: the sample ticket never has CCs, also once it is moved to a real customer, nor does any
  ticket of the sample customer; and changing a ticket's customer to one of its CCs takes them off the CCs. [§1l]
- **CCs, decided while building**: with no CCs the row reads "To **Tom Baker**" and "Add CC", without the word "CC". A
  CC who is suspended stays on the ticket with "Suspended" on their chip; replies leave them out of the email, the count
  and the details, and say nothing more. When a second address of the same reply bounces later, only the mark and a
  toast say so: the ticket isn't reopened and the assignee isn't emailed again. [§1l]

- **CCs a customer adds in the portal** (from 3c): [`later/portal.md`](later/portal.md), "CCs from the
  portal". (owner, 1 Jan 2027, #168)

## Wording

- **CCs in the reply box**: the row "To **Tom Baker** CC", each CC by name with a remove button ("Remove Sam Lee from
  the CCs"), then "Add CC". Add CC opens the field "CC's email" with "Add CC" and "Cancel". Under the field: "Known
  customer: **Ana Diaz**", or "New customer: they're added when you add the CC." Errors: "Enter a valid email address",
  "Tom Baker is this ticket's customer", "Sam Lee is already a CC", "A ticket can have at most 10 CCs", "A staff member
  can't be a CC", "That's one of your helpdesk's own addresses", "Ana Diaz is suspended, so they can't be a CC". [§1l]
- **CCs under the reply box**: only a warning. When fewer of the day's emails are left than the reply needs: "This reply
  needs 3 emails and only 2 of today's 100 are left. Your reply is saved, and you can send it again tomorrow." With one
  left: "… only 1 of today's 100 is left. …"; with none, §1k's sentence. [§1l]
- **CCs on a reply**: the mark's details have a line per person ("Delivered to tom@example.com", "Couldn't be delivered
  to sam@example.com"), and the toast says "Emailed to tom@example.com and 2 CCs" ("… and 1 CC"). The line of one that
  wasn't sent: "Not sent: it needs 3 emails and only 2 of today's 100 are left" ("only 1 of today's 100 is left") with
  "Send again". [§1l]
- **More for CCs**: the sample customer's address is refused with "The sample customer can't be a CC"; Add CC says
  "Adding CC" while it saves; screen readers hear the chips as a list named "CCs". [§1l]
- **CCs in the ticket**: a CC's message carries a "CC" tag beside their name, and "By email". History: "Tom Baker copied
  in Sam Lee and Ana Diaz"; "Priya Shah added Sam Lee as a CC"; "Priya Shah removed Sam Lee from the CCs"; "Lee Wong
  wasn't added as a CC: a ticket can have at most 10"; "Sam Lee replied, so status changed from Pending to Open". On a
  customer's page, a ticket they are CC'd on carries the "CC" tag after its subject. [§1l]
