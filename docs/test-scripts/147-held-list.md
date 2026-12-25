# #147 The Held list
Release: R3 · Requirements: EML-04, baseline §1k

A web form request whose sender hasn't opened the emailed link is **held**. The owner sees what is waiting under **Held**,
the last choice in the inbox's Status menu: each row has the subject, time, sender, "Waiting for the sender to confirm" and
"Deleted for good in N days", with **Make a ticket** and **Delete**. Choosing a row opens the whole message, with the same
two buttons. Make a ticket does what the sender's confirming would, receipt included, and opens the ticket. Delete is for
good, at once.

The integration tests cover the rest: anyone but the owner refused; one ticket and one receipt however often, or at the
same moment as the sender's link, Make a ticket is pressed; 50 to a page; the days counting down to 1; another
workspace's message never found; deleting messages not freeing the limit of 3 confirm emails to one address; and the
daily job deleting a request held 7 days but not 6, and a message kept 14 days but not 13, in every workspace.

## TC-147-01 — The owner reads held messages, makes a ticket of one and deletes another
Type: Playwright
Playwright: the owner reads held messages, makes a ticket of one and deletes another

Preconditions: A verified account at qa+r{N}-tc14701@<test mailbox> with workspace name and subdomain qa-r{N}-tc14701. An
address you can read, qa+r{N}-tc14701c@<test mailbox>, for the customer. On a preview, use the same browser for both:
sign out to use the web form, and sign in again for the inbox. The customer's emails arrive only if mail.chatnow.help is
set up in Resend for the preview; without it, skip steps 5, 7 and 9 and expect no receipt.

Steps:
1. Sign in, click "Status: All" and choose Held.
2. Signed out, send three requests from the web form as Tom Baker with the customer's address: Subject `Cheap watches`,
   then `Where is my parcel`, then `Refund for order 1042`, each with a message of two lines. Don't open the emailed links.
3. Sign in, choose Held as Status, and click the row Where is my parcel.
4. Type `parcel` in the search box, then click "Make a ticket" above the message. Then click "Clear search" in the box.
5. Check the customer's mailbox. Open the link in the confirm email about Where is my parcel.
6. In the inbox, with Held still chosen, click "Delete" on the row Cheap watches.
7. Open the link in the confirm email about Cheap watches.
8. Make the window about 375 px wide (a phone). Click "Back to inbox" if a ticket is open, then the row Refund for order 1042.
9. In another tab, open the link in the confirm email about Refund for order 1042. Back in the first tab, without
   reloading, click "Delete".
10. Click "Back to inbox", then "Show all statuses".

Expected: Step 1: Held is the menu's last choice, under Deleted tickets; the button then reads "Status: Held", there is
no Sort menu, the list says "Nothing is held." and the main pane "No message open." / "Choose one from the list." Step 3:
three rows, Refund for order 1042 first and Cheap watches last, each with the time, "Tom Baker · <the customer's
address>", "Waiting for the sender to confirm", "Deleted for good in 7 days", "Make a ticket" and a red "Delete"; the
message opens with "Held ·" and its time, its subject as the title, the sender, the reason and the days left, both lines of the message and
"From the web form". Step 4: ticket #2 opens with the search still there; clearing it brings back
the Held list, which has lost that row; under the message are "Tom Baker
created the ticket from the web form" and "<you> made the ticket from a held message". Step 5: one receipt, "Where is my
parcel [#2]"; the link says "This request was already sent. Its reference is #2." Step 6: the row goes at once with no
dialog, and no Undo. Step 7: "This link no longer works". Step 8: the message fills the screen, with "Back to inbox" above it and
two full-width buttons; nothing scrolls sideways. Step 9: the other tab says "Your reference is #3."; "Delete" opens
ticket #3 and deletes nothing. Step 10: "Nothing is held.", then the inbox with both new tickets and the sample.

## TC-147-02 — The days count down, and the daily job deletes
Type: Manual only

Preconditions: A verified workspace, and an address you can read for the customer. The live site: a preview has no daily job.

Steps:
1. Send a request from the web form and don't open its link. In the inbox, choose Held as Status and note the time.
2. The next day, look at the row again.
3. More than 7 days after step 1, look again. Then open the link in the confirm email.

Expected: Step 1: "Deleted for good in 7 days". Step 2: "in 6 days". Step 3: the row is gone, and the link says "This
link no longer works".

## TC-147-03 — The Held list by keyboard, with VoiceOver and in dark mode
Type: Manual only

Preconditions: A verified workspace with two or more held requests. A Mac with Safari, and a phone.

Steps:
1. On the Mac, turn on VoiceOver, choose Held as Status, and press Tab through the first row.
2. Move to the first row's "Delete" and press Space. Press Tab.
3. Switch the Mac to dark mode and open a held message.
4. On the phone, sign in, choose Held as Status, and tap "Make a ticket" on a row.

Expected: Step 1: Tab goes to the row, then "Make a ticket", then "Delete", each with a violet ring; VoiceOver reads the
subject after each button's name. Step 2: the row goes, and Tab goes to the next row, not the top of the page. Step 3:
everything is easy to read, and "Delete" is red. Step 4: the row's buttons are easy to tap, nothing scrolls sideways, and
the ticket opens full screen.
