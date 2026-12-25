# #92 Delete a ticket, undo and restore
Release: R2 · Requirements: TKT-09, TKT-02, baseline §1d

Deleting is quick, and a slip costs nothing. **Delete**, in red beside Edit in a ticket's header, removes the ticket at
once with no dialog. A bar at the top of the main pane says "Ticket #120 deleted. It's deleted for good in 30 days, on
23 Jan 2027, 14:05." with **Undo**, above "No ticket open."; that is also what the deleted ticket's own address shows,
with the days left. **Deleted tickets**, after a line, is in the Status menu above Held (#147) (the button then reads
"Status: Deleted"). Each row says "#120 · Priya Shah" and, on the next line, "Deleted for good on 23 Jan 2027, 14:05",
with a **Restore** button, the last deleted first; there is no Sort menu, and the footer says "Deleted tickets stay 30
days, then they're gone for good." With none, "No deleted tickets." and **Show all statuses**. Undo and Restore do the
same: the ticket opens as it was, with "deleted the ticket" and "restored the ticket" lines in its history. Until then
it is in no other list and can't be replied to or changed. On the last day the bar says "in 1 day". What happens when
the time is up: #93.

The integration tests cover the rules: a restored ticket is as it was, its Updated time included; the days left on day
0, 1 and 29; the deleted ticket is missing from the inbox under every status, the customer page, the customer panel and
search (by number, subject, message, reply and note); replies, notes and every change are refused; a new ticket never
takes its number; anyone but the workspace's owner, or another workspace's ticket, is refused.

## TC-92-01 — An owner deletes a ticket, undoes it, and restores one from Deleted tickets
Type: Playwright
Playwright: an owner deletes a ticket, undoes it, and restores one from Deleted tickets

Preconditions: A verified account at qa+r{N}-tc9201@<test mailbox> with workspace name and subdomain qa-r{N}-tc9201,
with no tickets but the sample ticket (#90). A computer browser about 1280 px wide.

Steps:
1. Sign in. Create two tickets for `sam@example.com` (Customer name Sam Lee): Subject `Broken lamp`, then Subject `Where
   is my parcel`, each with any message. Open Broken lamp and set its Priority to High.
2. Open the same ticket in a second tab and type `A new lamp is on its way.` as a reply, without adding it.
3. In the first tab, click "Delete".
4. In the second tab, click "Send reply".
5. In the first tab, press Tab once, then Enter.
6. In the second tab, click "Send reply" again, then close that tab.
7. In the first tab, reload the page, click "Delete", and reload the page again.
8. Search for `lamp`, then for `#2`. Click "Clear search" in the search box.
9. Open Where is my parcel and look at "Other tickets" on the right. Then click "Open customer".
10. Click the Inbox icon in the rail. Choose "Number, newest first" as Sort. Click "Status: All" and choose Deleted tickets.
11. Click "Restore".
12. Click "Show all statuses".
13. Make the window about 375 px wide (a phone). Click "Delete", then "Back to inbox".

Expected: Step 3: no dialog; at once a bar says "Ticket #2 deleted. It's deleted for good in 30 days, on" and the date
and time 30 days from now, such as "23 Jan 2027, 14:05.", with Undo, above "No ticket open.", and the list shows only
Where is my parcel and the sample. Step 4: under the box, "This ticket was deleted. Restore it to add this."; what you
typed stays. Step 5: Tab goes to Undo and Enter brings Broken lamp back, open, still High, ending with "<you> deleted
the ticket" and "<you> restored the ticket", each with the time; the list has it again. Step 6: the reply is added. Step
7: the bar is still there after the reload. Step 8: each says 'No tickets or customers match' with what you typed in
quotes. Step 9: "No other tickets"; Sam Lee's page lists only Where is my parcel. Step 10: after a line, the menu's
last choices are Deleted tickets and Held; then the button reads "Status: Deleted", the Sort menu is gone, and the list has one row:
Broken lamp, "#2 · Sam Lee", and under that, on one line of its own, "Deleted for good on" and the same date and time as
in the bar, with a Restore button, and "Deleted tickets stay 30 days, then they're gone for good." at the foot. Step 11:
Broken lamp opens with a second "restored the ticket" line, and the list says "No deleted tickets." Step 12: all three
tickets, still sorted by number. Step 13: the bar fills the screen under "Back to inbox", and its Undo is 44 px high;
then the list, without Broken lamp.

## TC-92-02 — The days count down
Type: Manual only

Preconditions: The account from TC-92-01, with Broken lamp still deleted, on a later day than it was deleted, and
the address the bar was at when you deleted it.

Steps:
1. Sign in, click "Status: All" and choose Deleted tickets. Note the row's date and time.
2. Open the deleted ticket's address.

Expected: Step 1: the date and time are the ones shown on the day you deleted it. Step 2: the bar says "in" and 30 less
one for each full 24 hours since you deleted it, such as "in 29 days" the next day, then the same date and time.

## TC-92-03 — Delete and Undo with a screen reader, on a real phone, and in dark mode
Type: Manual only

Preconditions: The account from TC-92-01, with a ticket open. A Mac with Safari and VoiceOver (Cmd F5), and a real
phone.

Steps:
1. On the Mac, turn on VoiceOver, Tab to "Delete" and press Space. Then press Tab and Space.
2. Turn off VoiceOver, switch the Mac to dark mode, click "Delete", and choose Deleted tickets as Status.
3. On the phone, sign in, choose Deleted tickets as Status and tap "Restore".

Expected: Step 1: VoiceOver says "Ticket #… deleted. It's deleted for good in 30 days, on …"; Tab reaches Undo, and the
ticket comes back. Step 2: the red Delete, the bar, the rows and Restore are easy to read. Step 3: the row's words
aren't cut off, Restore is easy to tap, and the ticket opens with "Back to inbox" at its top.
