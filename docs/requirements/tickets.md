# Tickets, the inbox and search

Current rules only. The tag in square brackets is the section of the old baseline a rule came from; where it came
from and what it replaced: `docs/requirements/archive/`.

## Tickets

- Numbers: gapless per workspace, starting at #1, kept in a counter that rises in the same transaction that makes the
  ticket. A deleted ticket keeps its number; numbers are never reused. No chosen starting number yet. [§1d]
- New-ticket form: customer email (a known one picks that customer, a new one makes one, with a required name field),
  subject (1 to 250 characters), the customer's message, priority (default Normal), assignee (default you). The ticket
  starts as New. Its first message is the customer's, marked "Added by <staff name>". [§1d]
- A "New ticket" button sits in the list header at all times and on the empty inbox, under today's empty-inbox line.
  [§1d]
- Statuses: New, Open, Pending, On-hold, Solved, Closed (TKT-01). A status menu on the ticket page changes it at any
  time to anything but Closed. The public-reply button carries a status choice defaulting to **Pending**; an internal
  note leaves the status alone. Replying to a Solved ticket is allowed and sets the chosen status. **On-hold** means
  waiting on someone other than the customer. **Closed** isn't shown until automatic closing comes with rules (Release
  7). [§1d]
- Statuses stay the fixed six (New, Open, Pending, On-hold, Solved, Closed); no admin-defined statuses. [§1e]
- A ticket never goes back to **New** once it has left it. The status menu offers New only while the ticket is New.
  [§1e]
- New is violet and On-hold is cyan (`docs/DESIGN.md`). **Waiting** is a chat status only (Release 6). [§1d]
- Priority: Low, Normal, High, Urgent; sorting puts Urgent first. [§1d]
- Public reply and internal note are unmistakable (WS-03). A reply from before Release 3 is labelled "Not emailed" and
  is never sent. [§1d]
- Messages are plain text: line breaks kept, web addresses made into links. 1 to 20,000 characters ("Keep it under
  20,000 characters"). They can't be edited or deleted. Rich text waits for Release 5. [§1d]
- Subject, customer, status, priority and assignee are editable. Every change, plus creating, deleting and restoring, is
  a small line in the ticket's timeline between the messages: who, what, before and after, when (TKT-02). [§1d]
- Ticket numbers are a gapless per-workspace sequence; rows use UUIDv7. A ticket's type comes in Release 5, its group in
  Release 4. [§3 Slice 2]
- Public reply vs internal note must be unmistakable in the composer (WS-03); a public message never renders an internal
  note (PRD §20 audit decisions). [§3 Slice 2]
- Every change is in an append-only history: who or what, when, before and after (TKT-02). [§3 Slice 2]
- **Times on tickets** are in the workspace's time zone until personal time zones (Release 4). [§1j]
- The ticket page keeps the layout agreed on 21 Dec (`docs/DESIGN.md`); no three-column properties layout. Ticket tabs,
  and recently viewed tickets, come in Release 6. No "+" menu: New ticket, New customer and search are in the list
  headers. [§1e]

## A customer's reply and the status

- A customer's reply turns Pending, Solved and **On-hold** into Open, keeping the assignee. **New stays New.** [§1k]
- **A ticket a customer started** says how it came: the header reads "#101 · created 24 Dec from the web form" or "#101
  · created 24 Dec by email", and its first history line "Tom Baker created the ticket from the web form" or "Tom Baker
  created the ticket by email". [§1k] One sent from the portal (from 3c) says neither: "#105 · created 1 Jan" and "Tom
  Baker created the ticket" (`later/portal.md`, "New request"). [#500, decision 172]
- **A reply from someone who isn't the ticket's customer** becomes a new ticket with the history line "Sam Lee sent this
  in reply to ticket #101", the number a link to that ticket. [§1k]

## Changing a ticket's customer

- **When a ticket's customer is changed, the old customer becomes a CC** unless the agent removes them: the Change
  customer sheet has a tick box, "Keep Tom Baker copied in as a CC", ticked to start with, so a ticket moved off the
  wrong person needn't email them (§1k, #142). A suspended customer and the sample customer are never made a CC this
  way, nor is the old customer when the ticket already has 10. Changing to one of the ticket's CCs takes that person off
  the CCs. [§1l]
- **Change customer**: the tick box "Keep Tom Baker copied in as a CC". History when it stays ticked: "Priya Shah
  changed customer from Tom Baker to Ana Diaz and kept Tom Baker as a CC". [§1l]
- **Change customer, decided before building**: there is no tick box either on the sample ticket, also once it is moved
  to a real customer, when the ticket goes to the sample customer, or when the old customer's address is a staff
  member's or the helpdesk's own. A ticket with 10 CCs shows it only when the new customer is one of them, which makes
  room. An old customer who is kept keeps their messages on the ticket, with the "CC" tag; otherwise those become the
  new customer's, as before. Once a staff member has unticked the box, an email never makes the old customer a CC of
  that ticket: only a staff member can. [§1l]

## The inbox

- Inbox: tickets that are not Solved, Closed or deleted, most recently updated first, 50 per page with Next and
  Previous. The Status filter offers "All statuses" (the default, which leaves out Solved), each status, and Deleted
  tickets as its last choice before Held. Sortable by updated, priority, requester, status, assignee and number (WS-01).
  Each sort has one direction (`docs/DESIGN.md` "The list pane"), and in a tie the ticket with the higher number comes
  first. The sort, status, page and open ticket are in the URL (#89). [§1d]
- Lists updating live within 2 s (WS-01) wait for Release 4, when a second person can be looking. [§1d]
- Agents land in the shared inbox after signing in; no home dashboard (C3b). [§3 Slice 2]

## Search

- One box in the list header, always on screen (TKT-08). Matches ticket number (`12` or `#12`), subject, message text
  including internal notes, and customer name and email. Results grouped as Tickets and Customers; deleted tickets never
  appear. Results show as you type, after a short pause; Enter searches at once. A ticket matches when every word is
  somewhere in its subject and messages, in any order, ignoring case; the start of a word is enough ("refu" finds
  "refunds", "fund" doesn't). A customer matches on any part of their name or email. Tickets come most recently updated
  first, with an exact ticket number on top, Solved ones too; customers A to Z. Each group shows its first 50. [§1d]

## Deleting and restoring

- Deleting has no confirm dialog: an alert bar offers Undo, and gives the days left and the date and time it is gone for
  good. Deleted tickets is a list with Restore, the last deleted first, with no Sort menu; each row gives the date and
  time on a line of its own. After 30 full days the ticket leaves the list and can't be restored; the next daily job, at
  03:00 UTC, erases it with its messages and history. Undo and Restore open the ticket as it was; deleting and restoring
  don't move its Updated time (TKT-09). [§1d]
- **Undo brings back what wasn't sent** (owner, 31 Dec 2026, #389): after "Delete" or "Mark as spam", then "Undo" in the
  same window, an unsent reply or internal note is back in the box, as the kind it was, with its files; a file that was
  still uploading carries on. It is never shown on another ticket or to another person, and what was typed is never saved
  on the server or in the browser's storage, so a reload or another window doesn't have it. A message that was sent
  doesn't come back.
- Soft delete with a 30-day "Deleted tickets" view and restore; hidden from every view, search, report and rule; admins
  and owner can delete, admins can grant it to agents (TKT-09). [§3 Slice 2]

## The sample ticket

- Finishing onboarding makes one sample ticket, a real ticket numbered **#1** (so the first real ticket is #2; a deleted
  sample keeps #1). Customer "Sample customer", `sample.customer@example.com` (`example.com` never gets mail, so in
  Release 3 a reply to it stays "Not emailed"). Subject "SAMPLE: Unable to sign in after a password reset", a customer
  message asking for help, status New, priority Normal, assigned to the owner. Its first message is marked "Added by
  ChatNow", and its "created" history line names ChatNow, not a staff member. [§1e]
- The inbox then opens with a **"Reply to a sample ticket"** side sheet (full screen on phones): "See how answering a
  customer works before real tickets come in. Write a reply and add it. Everything is saved on the ticket." beside the
  sample ticket's message and a reply box with "Add reply"; "Close" and "Open ticket" at the foot. Adding a reply is an
  ordinary public reply (status Pending by default) and opens the ticket; Close changes nothing. [§1e]
- The sample message, four paragraphs: "Hi, this is a sample message so you can try replying." / "I reset my password
  this morning, but the new one doesn't work: the sign-in page says my email or password is wrong. I've tried three
  times." / "Can you help me get back into my account?" / "Thanks". In the sheet the reply box is labelled "Reply" and
  has only "Add reply" with it: no status menu (the reply sets Pending) and no "Replies aren't emailed yet.". The sheet
  opens once; a refresh or a later sign-in doesn't open it again. The sample ticket is only ever a workspace's first
  ticket, made by the request that finishes the owner's onboarding; if it can't be made the owner still reaches their
  inbox, without it. [§1e]
- No "Your trial is ready" checklist (it lists AI work we don't do). [§1e]

## Not built, revisit only if customers ask

- Custom statuses; making a public reply private; a cap on messages per ticket; search keywords (`status:` and the like:
  one box, and views filter); problem/incident linking and task due dates; side conversations and child tickets; light
  agents; seeing the portal as a customer; several brands per workspace; archiving old tickets; several organisations
  per customer and merging organisations; printing a ticket; automatic routing of tickets. [§1e]
