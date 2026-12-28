# #193 People copied in on an email become CCs, and a CC's reply joins the ticket
Release: R3 · Requirements: TKT-05, EML-01, EML-02, baseline §1k (CCs), §1l (CCs, Wording for part 3b)

Everyone else on an email's To and Cc lines becomes a CC on its ticket, with one line in the history. A CC's own email joins the
ticket as the customer's would, with a "CC" tag beside their name, and is emailed on to nobody but staff who ask for emails. An
email never removes a CC, and never brings back one that a staff member removed.

The page /test-email stands in for the mail service. Its "To" and "Cc" take several addresses, with commas between them.

The integration tests cover the rest: a suspended customer and the sample customer are never added; names that are missing, and
filled in later; someone left out is named once and added once there is room; a CC's reply emails the assignee; a CC who was
removed makes a new ticket; a held email brings its CCs; the sample ticket.

## TC-193-01 — Copied in by email, and a CC's reply
Type: Playwright
Playwright: people copied in on an email become CCs, and a CC's reply joins the ticket with their tag and reopens it

Preconditions: A verified account at qa+r{N}-tc19301@<test mailbox> with workspace name and subdomain qa-r{N}-tc19301, on a
preview where replies can be emailed. Four addresses you can read: Tom's (the customer), Sam's, Ana's and Lee's. A computer
browser about 1280 px wide, and a second window with the preview's address and /test-email at the end.

Steps:
1. In the second window, set From to `Tom Baker <Tom's address>`, To to the address in Settings, Email, and Cc to
   `Sam Lee <Sam's address>, Ana Diaz <Ana's address>, ` and then the address you signed up with. Click "Send". In the first
   window, reload the inbox and open "Where is my parcel".
2. Send the reply `Is this the right address?`.
3. In the second window, click "Start a new email". Set From to `Sam Lee <Sam's address>`, To to the address in Settings, Email,
   Cc to `Lee Wong <Lee's address>`, Message to `I can answer that.` and "In reply to ticket #" to 2. Click "Send". Reload
   the ticket.
4. Click the X on Lee's chip. In the second window, start a new email from Tom, again to the address in Settings, Email and in
   reply to ticket 2, with Lee and ten made-up people on Cc: `Lee Wong <Lee's address>, Person 1 <p1@example.com>, ` and so
   on to `Person 10 <p10@example.com>`. Click "Send" and reload the ticket. Don't reply on it again, as those ten addresses
   aren't real.

Expected: Step 1: the line over the reply box has the chips "Sam Lee" and "Ana Diaz" and nobody else, and the history says "Tom
Baker copied in Sam Lee and Ana Diaz". Only Tom gets a receipt. Step 2: the toast says "Emailed to <Tom's address> and 2 CCs",
all three get the reply, and the status is Pending. Step 3: Sam's message has "Sam Lee", a "CC" tag and "By email"; the
history says "Sam Lee replied, so status changed from Pending to Open" and "Sam Lee copied in Lee Wong"; the status is Open and
Lee has a chip. Tom and Ana get no email. Step 4: there are 10 chips, up to "Person 8", without Lee, and the history says "Person
9 wasn't added as a CC: a ticket can have at most 10", and the same for Person 10.

## TC-193-02 — "Reply to all" from real mailboxes
Type: Manual only

Preconditions: A preview that Amazon calls (docs/runbooks/189-amazon-receiving.md), with a workspace on it. Three mailboxes of
your own, two of them in different apps, for example Gmail and Apple Mail.

Steps:
1. From the first mailbox, email the address in Settings, Email, with the other two on the Cc line. Open the ticket and send a
   reply.
2. From the second mailbox, press "Reply to all" on that reply and send an answer. Reload the ticket and send another reply.
3. Look at the emails in the first and the second mailbox.

Expected: Step 1: both others are CCs, with the names their emails go by in your address book or their addresses, and all three
mailboxes get the reply. Step 2: the answer joins the ticket with the "CC" tag, without the text it quotes, nobody is added
twice, and the ticket is Open. Step 3: in both, everything is in one conversation.

## TC-193-03 — On a phone, in dark mode and with a screen reader
Type: Manual only

Preconditions: The ticket from TC-193-01. An iPhone or an Android phone, and a Mac with VoiceOver.

Steps:
1. On the phone, in light and in dark mode, open the ticket and look at Sam's message and the history lines.
2. On the Mac, with VoiceOver on, go through the conversation to Sam's message.

Expected: Step 1: the "CC" tag sits after "Sam Lee" and is easy to read, long lines wrap and nothing scrolls sideways. Step 2:
VoiceOver says "Sam Lee", "CC", then the date and time.
