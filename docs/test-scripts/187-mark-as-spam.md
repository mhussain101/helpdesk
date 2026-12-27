# #187 Mark as spam
Release: R3 · Requirements: baseline §1k "Mark as spam and suspending", §1l "Suspending"

**Mark as spam**, in red between Edit and Delete in a ticket's header, deletes the ticket and suspends its customer in one
click, with no dialog. The bar says "Ticket #101 marked as spam and deleted, and Tom Baker is suspended. It's deleted for
good in 30 days, on 25 Jan 2027, 14:05." with **Undo**, which brings the ticket back, lifts the suspension and lets through
anything held from them meanwhile, saying nothing more. For a customer who was suspended already, the bar leaves that out
and Undo leaves them suspended. In **Deleted tickets** the row says "· Marked as spam"; **Restore** there doesn't lift the
suspension. The sample ticket has no such button.

The integration tests cover the rest: the customer's other tickets are untouched; a held reply to the ticket joins it
again; a suspension lifted, or set again, since; Undo pressed twice at once; anyone but the owner, the sample ticket or
another workspace's ticket is refused.

## TC-187-01 — An owner marks a ticket as spam, undoes it, and restores one from Deleted tickets
Type: Playwright
Playwright: an owner marks a ticket as spam, undoes it, and restores one from Deleted tickets

Preconditions: A verified account at qa+r{N}-tc18701@<test mailbox> with workspace name and subdomain qa-r{N}-tc18701, on
a preview, with only the sample ticket. A computer browser about 1360 px wide.

Steps:
1. Open the sample ticket and look at the buttons at its top right.
2. Create two tickets for the customer `tom@example.com` (Customer name Tom Baker): Subject `Where is my parcel`, then
   Subject `Cheap watches`, each with any message.
3. With Cheap watches open, click "Mark as spam".
4. In a private window, open the preview's address with /test-email at the end. As From type `Tom Baker
   <tom@example.com>`, with the < and >; as To, qa-r{N}-tc18701@mail.chatnow.help; as Subject `Refund`. Click "Send".
5. In the first window, press Tab once, then Enter.
6. Click "Mark as spam" again. Then click "Status: All" and choose Deleted tickets.
7. Click "Restore".
8. With Cheap watches open, click "Mark as spam" once more, then "Undo".

Expected: Step 1: Edit and Delete, and no "Mark as spam". Step 3: no dialog; at once a bar says "Ticket #3 marked as spam
and deleted, and Tom Baker is suspended. It's deleted for good in 30 days, on" and the date and time 30 days from now,
with Undo; the list still has Where is my parcel. Step 4: "Held in" your workspace's name, then ": From a suspended
customer. Nothing was sent." Step 5: Tab goes to Undo and Enter brings Cheap watches back, open, ending with "<you> marked
the ticket as spam" and "<you> restored the ticket", each with the time; "Suspended" isn't in the customer panel, Refund
is now in the list, and nothing else is said. Step 6: the bar says the same as in step 3; the row in Deleted tickets says
"#3 · Tom Baker · Marked as spam". Step 7: the ticket opens, and the customer panel says "Suspended". Step 8: the bar says
"Ticket #3 marked as spam and deleted. It's deleted for good in 30 days, on" and the time, and nothing about Tom Baker;
after Undo the panel still says "Suspended".

## TC-187-02 — Mark as spam on a phone, with a screen reader and in dark mode
Type: Manual only

Preconditions: The account from TC-187-01, with a ticket whose customer isn't suspended. An iPhone with Safari, and a Mac
with VoiceOver.

Steps:
1. On the phone, open the ticket and look at its top. Tap "Mark as spam", then "Undo".
2. On the Mac, turn on VoiceOver, Tab to "Mark as spam" and press Space. Then press Tab and Space.
3. Turn off VoiceOver, switch the Mac to dark mode and click "Mark as spam".

Expected: Step 1: Edit, Mark as spam and Delete are easy to read and tap, and nothing scrolls sideways; the bar's words
aren't cut off, and the ticket comes back. Step 2: VoiceOver says "Ticket #… marked as spam and deleted, and … is
suspended. It's deleted for good in 30 days, on …"; Tab reaches Undo, and afterwards the cursor is on Mark as spam. Step
3: the red button and the bar are easy to read.
