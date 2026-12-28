# #194 Change customer: keep the old customer as a CC
Release: R3 · Requirements: TKT-05, baseline §1l (Small rules, Wording for part 3b)

The Change customer form has the box "Keep Tom Baker copied in as a CC", ticked to start with. Ticked, the old customer becomes a
CC, their messages keep their name with the "CC" tag, and the history line says they were kept. Unticked, their messages become
the new customer's, and an email that copies them in later doesn't bring them back: only a staff member can.

There is no box when the old customer can't be a CC: they are suspended, the sample customer, a staff member or the helpdesk's own
address; it is the sample ticket, also once it has a real customer; or the ticket goes to the sample customer. Nor when the ticket
has 10 CCs, unless the new customer is one of them, which makes room.

The integration tests cover each of those cases, and the later email.

## TC-194-01 — Move a ticket with the box ticked, then unticked
Type: Playwright
Playwright: a ticket moves to another customer, and the old one stays as a CC only while the box is ticked

Preconditions: A verified account at qa+r{N}-tc19401@<test mailbox> with workspace name and subdomain qa-r{N}-tc19401, on a
preview where replies can be emailed. Two addresses you can read: Tom's and Ana's. A computer browser about 1280 px wide.

Steps:
1. Sign in. Create a ticket for Tom's address (Customer name Tom Baker) with Subject `Where is my parcel` and any message. In the
   "Customer" pane on the right, click "Change customer".
2. Type Ana's address, wait a moment, type Ana Diaz as Customer name and click "Change customer".
3. Send the reply `It's on its way.`
4. Click "Change customer" and type Tom's address. Wait for the line under the field, untick the box and click "Change customer".
5. Send the reply `It arrives today.`
6. Click "Open customer", then "Suspend customer". Open the ticket again and click "Change customer".

Expected: Step 1: the box "Keep Tom Baker copied in as a CC" is above the buttons, ticked. Step 2: the pane shows Ana Diaz; the
line over the reply box has the chip "Tom Baker"; the first message still says "Tom Baker", now with a "CC" tag; the history says
"Priya Shah changed customer from Tom Baker to Ana Diaz and kept Tom Baker as a CC" (with your name). Step 3: the toast says
"Emailed to <Ana's address> and 1 CC", and both get the email. Step 4: under the field "Known customer: Tom Baker", and the box
says "Keep Ana Diaz copied in as a CC"; after the change there are no chips, the first message has no "CC" tag, and the history
says "Priya Shah changed customer from Ana Diaz to Tom Baker". Step 5: the toast says "Emailed to <Tom's address>", and Ana gets
nothing. Step 6: the form has no box.

## TC-194-02 — A ticket with 10 CCs
Type: Manual only

Preconditions: The account from TC-194-01. A computer browser about 1280 px wide.

Steps:
1. Create a ticket for `lee@example.com` (Customer name Lee Wong). With "Add CC" over the reply box, add `p1@example.com` to
   `p10@example.com`. Don't reply on this ticket, as those addresses aren't real.
2. Click "Change customer" and type `new@example.com`. Wait a moment.
3. Replace it with `p1@example.com` and wait a moment. Click "Change customer".

Expected: Step 2: there is no box. Step 3: "Known customer: p1@example.com", and the box "Keep Lee Wong copied in as a CC" appears,
ticked; after the change there are still 10 chips, without p1@example.com and with "Lee Wong" last.

## TC-194-03 — On a phone, in dark mode and with a screen reader
Type: Manual only

Preconditions: The account from TC-194-01, with a ticket whose customer isn't suspended. An iPhone or an Android phone, and a Mac
with VoiceOver.

Steps:
1. On the phone, in light and in dark mode, open the ticket, tap "Customer: …", then "Change customer". Tap the box's words twice.
   Type a new email address and a name, and tap "Change customer".
2. On the Mac, with VoiceOver on, go through the Change customer form with the Tab key and press Space on the box.

Expected: Step 1: the words untick and tick the box, a long name wraps, nothing scrolls sideways, and with the keyboard up the box
and both buttons can be reached. Step 2: VoiceOver says "Keep <name> copied in as a CC", a tick box, and whether it is ticked.
