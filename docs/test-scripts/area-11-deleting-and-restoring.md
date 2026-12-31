# Area 11: Deleting and restoring
Release: R2 · Requirements: REQ-1101 to REQ-1108

**Delete** in a ticket's header takes it away at once, with a bar that offers **Undo**. For 30 days it is in "Deleted tickets", in the Status menu, with **Restore**. Then it is gone for good.
The same rows are in the owner's test sheet, in the tab "Run – 11 Deleting and restoring", with the setup they start from.

Integration tests check what nobody can see or make by hand. `src/features/tickets/deleted-tickets.test.ts`: after 30 full days a ticket is in no list, its address no longer finds it, it can't be restored, and it is
erased with its messages and history, while its customer stays and its number isn't used again; the days left, down to 1; staff who may not delete are refused.
`src/features/auth/daily-cleanup.test.ts`: the daily job erases them in every workspace, also when one fails. Whether that job runs without failures on production is TC-93-02.

- REQ-1101 (TC-1101, TC-1102, TC-1103, TC-1104, TC-1105, TC-1106): As an owner, I want to delete a ticket in one click so that junk is out of my way without a question.
- REQ-1102 (TC-1107, TC-1108, TC-1109, TC-1110, TC-1143): As an owner, I want to undo a delete so that a slip costs me nothing.
- REQ-1103 (TC-1111, TC-1112, TC-1113, TC-1114): As an owner, I want a deleted ticket out of sight everywhere so that nobody works on it by mistake.
- REQ-1104 (TC-1115, TC-1116, TC-1117, TC-1118, TC-1141, TC-1142, TC-1119, TC-1120, TC-1121): As an owner with two windows open, I want to hear that a ticket was deleted so that I never lose a reply or change the wrong thing.
- REQ-1105 (TC-1122, TC-1123, TC-1124, TC-1125, TC-1126, TC-1127, TC-1128, TC-1129, TC-1130, TC-1131, TC-1132): As an owner, I want a list of what was deleted so that I can bring a ticket back days later.
- REQ-1106 (TC-1133, TC-1134): As an owner, I want deleted tickets to stay private so that nobody outside my helpdesk learns about them.
- REQ-1107 (TC-1135): As an owner, I want to know how long I have left so that I can bring a ticket back in time.
- REQ-1108 (TC-1136, TC-1137, TC-1138, TC-1139, TC-1140): As an owner, I want to delete and restore on any device so that I can tidy up wherever I am.

## TC-1101 — "Delete" is easy to find and looks like a warning
Type: Playwright
Playwright: Delete takes a ticket away at once, and a bar says when it is gone for good

Preconditions: Setup done. In Window 1, "Broken lamp" is open

Steps:
1. Look at the top of the ticket, next to "#2 · created" (or just under it, if the window is not very wide)
2. Move the pointer over "Delete", without clicking

Expected: Step 1, on screen: "Edit" in violet, then "Mark as spam", then "Delete" as the last one. "Delete" has red words and a thin red outline, with nothing behind the words.
Step 2, on screen: "Delete" gets a light red fill.

## TC-1102 — Deleting takes the ticket away at once, and a bar says so
Type: Playwright
Playwright: Delete takes a ticket away at once, and a bar says when it is gone for good

Preconditions: TC-1101 done. "Broken lamp" is open in Window 1

Steps:
1. Look at the clock
2. Click "Delete"
3. Read the whole page

Expected: Step 2, on screen: the button turns grey and says "Deleting" for a moment.
Step 3, message: "Ticket #2 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with the date 30 days from today, and the time on your clock when you clicked.
Where: in a box with a thin grey outline at the top, where the ticket was, with the button "Undo" (violet words and outline) at its right.
On screen, under the box: "No ticket open." in bold, and "Choose one from the list."
Goes away: "Broken lamp" from the list on the left, and its customer from the right.
Stays the same: the other three tickets in the list, and the page's address.
Not there: any question such as "Are you sure?".

## TC-1103 — The date and time in the bar are in your helpdesk's time zone
Type: Playwright
Playwright: Delete takes a ticket away at once, and a bar says when it is gone for good

Preconditions: TC-1102 done, with the bar for "Broken lamp" in Window 1

Steps:
1. Copy the page's address, and write down the date and time in the bar
2. Click the cog at the bottom left
3. Choose "Tokyo" (under Asia) as Timezone
4. Click "Save changes"
5. Go to the address you copied
6. Go back to Settings, choose your own timezone again and click "Save changes"

Expected: Step 5, on screen: the same bar, with the time it is in Tokyo at that moment: 9 hours later than you wrote down if you are in London (8 if the date is in summer time). After midnight there, the date is one day later too.
Stays the same: "in 30 days".

## TC-1104 — The bar is still there after a reload, and in another window
Type: Playwright
Playwright: Delete takes a ticket away at once, and a bar says when it is gone for good

Preconditions: TC-1103 done. You have the address of "Broken lamp", and your own timezone is back

Steps:
1. In Window 1, go to the address and reload the page
2. In Window 2, go to the same address

Expected: On screen, both times: "Ticket #2 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with the date and time you wrote down, "Undo", "No ticket open." and "Choose one from the list."
Not there: the ticket itself, or "Broken lamp" in the list.

## TC-1105 — The browser's Back and Forward are right after deleting
Type: Playwright
Playwright: a double click deletes a ticket once, and Back and Forward stay right

Preconditions: TC-1104 done, in Window 1

Steps:
1. Click "Where is my parcel" in the list, then "Wrong colour"
2. Click "Delete"
3. Press the browser's Back button
4. Press the browser's Forward button
5. Click "Undo"

Expected: Step 2, message: "Ticket #4 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with your own date and time.
Step 3, on screen: "Where is my parcel" is open. "Wrong colour" isn't in the list.
Step 4, on screen: the bar for ticket #4 again, with "Undo".
Step 5, on screen: "Wrong colour" is open, and back in the list.

## TC-1106 — A double click deletes only once
Type: Playwright
Playwright: a double click deletes a ticket once, and Back and Forward stay right

Preconditions: TC-1105 done. "Wrong colour" is open in Window 1

Steps:
1. Double-click "Delete"
2. Look at the list
3. Double-click "Undo"
4. Read the last lines of the conversation

Expected: Step 1, message: "Ticket #4 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with your own date and time.
Step 2, on screen: "Where is my parcel" and the sample ticket are still there.
Step 4, on screen: the last two lines are "Priya Shah deleted the ticket" and "Priya Shah restored the ticket", each with the date and time of your double click.
Not there: a second line with the same date and time for either of them.

## TC-1107 — "Undo" brings the ticket back as it was
Type: Playwright
Playwright: Undo brings a deleted ticket back as it was, also with the keyboard alone

Preconditions: "Broken lamp" is still deleted (TC-1104). You have its address

Steps:
1. In Window 1, go to the address
2. Click "Undo"
3. Read the ticket from top to bottom

Expected: Step 2, on screen: the button turns grey and says "Restoring" for a moment. Then "Broken lamp" is open again.
Step 3, on screen: Status "Open", Priority "High" and Assignee "Priya Shah". In the conversation: "The lamp arrived broken." and the internal note "Check the depot." On the right: Sam Lee.
Goes away: the bar.

## TC-1108 — The conversation says who deleted and restored the ticket, and when
Type: Playwright
Playwright: Undo brings a deleted ticket back as it was, also with the keyboard alone

Preconditions: TC-1107 done, with "Broken lamp" open

Steps:
1. Scroll to the end of the conversation
2. Read the last two lines

Expected: On screen, in small grey letters in the middle, with the name in bold:
- "Priya Shah deleted the ticket", then the date and time you clicked "Delete"
- "Priya Shah restored the ticket", then the date and time you clicked "Undo"

## TC-1109 — Deleting and undoing doesn't move the ticket in the list
Type: Playwright
Playwright: Undo brings a deleted ticket back as it was, also with the keyboard alone

Preconditions: TC-1108 done, in Window 1. The list says "Sort: Updated"

Steps:
1. Find "Broken lamp" in the list, and write down its place and the time at its right
2. With "Broken lamp" open, click "Delete", then "Undo"
3. Look at the list again

Expected: Step 1, on screen: "Broken lamp" is the second ticket, between "Wrong colour" and "Where is my parcel".
Stays the same, in step 3: its place, and the time at its right.
Not there: the time you clicked "Delete" or "Undo".

## TC-1110 — You can delete and undo with the keyboard only
Type: Playwright
Playwright: Undo brings a deleted ticket back as it was, also with the keyboard alone

Preconditions: TC-1109 done. "Broken lamp" is open in Window 1. In Safari, first turn on Settings, Advanced, "Press Tab to highlight each item on a webpage"

Steps:
1. Click on the empty space to the right of the ticket's title
2. Press Tab until "Delete" has an outline (Shift + Tab goes back)
3. Press Enter
4. Press Tab once
5. Press Enter

Expected: Step 2, on screen: a clear violet outline around "Delete", and around nothing else. It comes after "Edit" and "Mark as spam".
Step 3, message: "Ticket #2 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with your own date and time.
Step 4, on screen: the outline is around "Undo".
Step 5, on screen: "Broken lamp" is open again, with the outline around "Delete".

## TC-1143 — "Undo" brings back a reply or note that you hadn't sent
Type: Playwright
Playwright: Undo brings back a reply or note that wasn't sent, in the window it was typed in

Preconditions: TC-1110 done. "Broken lamp" is open in Window 1. You have a small picture on your computer

Steps:
1. Under the conversation, type in "Your reply": A new lamp is on its way.
2. Click "Attach files" and choose the picture
3. Click "Delete", then "Undo", and look at the box
4. Click "Internal note", click "Mark as spam", then "Undo", and look at the box again
5. In Window 2, open "Broken lamp" and look at the box
6. In Window 1, open "Where is my parcel" and look at the box
7. In Window 1, open "Broken lamp" again and look at the box
8. Empty the box, and click the cross beside the picture's name

Expected: Step 3, on screen: "Reply" is still chosen, "A new lamp is on its way." is in "Your reply", and the picture's name and size are under it.
Step 4, message after "Mark as spam": "Ticket #2 marked as spam and deleted, and Sam Lee is suspended. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with your own date and time.
Step 4, on screen after "Undo": "Internal note" is still chosen, the same words are in "Your internal note", which is yellow, and the picture is under it. Sam Lee isn't suspended.
Steps 5 and 6, on screen: "Your reply" is empty, with no file under it.
Step 7, on screen: the box is as it was in step 4, with the same words and the picture.
Step 8, on screen: "Your internal note" is empty, with no file under it.
Not there, in any step: "A new lamp is on its way." in the conversation.

## TC-1111 — Search doesn't find a deleted ticket
Type: Playwright
Playwright: a deleted ticket is in no search, list or customer page, and its number isn't used again

Preconditions: "Broken lamp" is open in Window 1 (TC-1143)

Steps:
1. Click "Delete"
2. Click the search box above the list, type #2 and press Enter
3. Search for lamp
4. Search for arrived broken (words from its message)
5. Search for depot (a word from its internal note)

Expected: Message, for each search: "No tickets or customers match" and what you typed in quotes, such as: No tickets or customers match "lamp".
Where: in the middle of the list on the left, with the button "Clear search" under it.
Not there: "Broken lamp".

## TC-1112 — Its customer is still there, without the deleted ticket
Type: Playwright
Playwright: a deleted ticket is in no search, list or customer page, and its number isn't used again

Preconditions: TC-1111 done: "Broken lamp" is deleted

Steps:
1. Search for Sam Lee
2. Click "Sam Lee" in the list, and look at "Tickets" on their page
3. Click "Clear search" in the search box, and open "Where is my parcel"
4. Look at "Other tickets" on the right

Expected: Step 1, on screen: "Customers · 1", with Sam Lee and their email address under it.
Step 2, on screen: "Where is my parcel" and "Wrong colour".
Step 4, on screen: only "Wrong colour".
Not there, in any step: "Broken lamp".

## TC-1113 — It is in none of the other lists
Type: Playwright
Playwright: a deleted ticket is in no search, list or customer page, and its number isn't used again

Preconditions: TC-1112 done. "Broken lamp" was the only Open ticket when you deleted it

Steps:
1. Click "Status: All" and choose "Open"
2. Click "Show all statuses"

Expected: Step 1, on screen: "No Open tickets." in the middle of the list, with the button "Show all statuses" under it.
Step 2, on screen: "Status: All", with the other three tickets.
Not there: "Broken lamp".

## TC-1114 — A new ticket never takes a deleted ticket's number
Type: Playwright
Playwright: a deleted ticket is in no search, list or customer page, and its number isn't used again

Preconditions: TC-1113 done. "Wrong colour" is #4, the highest number so far

Steps:
1. Open "Wrong colour" and click "Delete"
2. Click "New ticket", and make one for you+k2 with the Subject Spare part and the message Do you have it?
3. Look at its number
4. Press the browser's Back button, and click "Undo"

Expected: Step 3, on screen: "#5", not "#4".
Step 4, on screen: "Wrong colour" is back, and is still "#4".

## TC-1115 — A reply to a ticket that was just deleted isn't sent, and isn't lost
Type: Playwright
Playwright: a ticket deleted in another window takes no reply or change there until it is restored

Preconditions: In Window 1, "Broken lamp" is back: go to its address and click "Undo". It is open in Window 2 too

Steps:
1. In Window 2, type A new lamp is on its way. in the box at the bottom
2. In Window 1, click "Delete"
3. In Window 2, click "Send reply"

Expected: Step 3, in Window 2:
Message: "This ticket was deleted. Restore it to add this."
Where: under the box, in red, with a red circle and exclamation mark in front. The box has a thick red outline, and the cursor is in it.
Stays the same: your words are still in the box.
Not there: your words in the conversation, or an email to Sam Lee (you+k2).

## TC-1116 — An internal note on a deleted ticket isn't added either
Type: Playwright
Playwright: a ticket deleted in another window takes no reply or change there until it is restored

Preconditions: TC-1115 done, in Window 2

Steps:
1. Click "Internal note" above the box
2. Click "Add note"

Expected: Step 1, on screen: the message goes away, and your words are still there.
Step 2, message: "This ticket was deleted. Restore it to add this."
Where: under the box, in red, with a red circle and exclamation mark in front. The box has a thick red outline, and the cursor is in it.
Stays the same: your words are still in the box.

## TC-1117 — Once the ticket is restored, the same words can be sent
Type: Playwright
Playwright: a ticket deleted in another window takes no reply or change there until it is restored

Preconditions: TC-1116 done

Steps:
1. In Window 1, click "Undo"
2. In Window 2, click "Reply" above the box
3. Click "Send reply"
4. Look in the inbox of you+k2

Expected: Step 3, on screen: "A new lamp is on its way." is in the conversation once. The box is empty, and Status says "Pending".
Step 4, email: one reply with "A new lamp is on its way."

## TC-1118 — A new status isn't saved on a deleted ticket
Type: Playwright
Playwright: a ticket deleted in another window takes no reply or change there until it is restored

Preconditions: TC-1117 done. "Broken lamp" is open in both windows

Steps:
1. In Window 1, click "Delete"
2. In Window 2, choose "Solved" as Status
3. In Window 2, click "Undo"
4. In Window 1, reload the page

Expected: Step 2, in Window 2, message: "Ticket #2 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with your own date and time. The ticket is gone there too.
Step 3, in Window 2, on screen: Status still says "Pending".
Not there: a line in the conversation about the change you tried.

## TC-1141 — A new priority isn't saved on a deleted ticket
Type: Playwright
Playwright: a ticket deleted in another window takes no reply or change there until it is restored

Preconditions: TC-1118 done. "Broken lamp" is open in both windows

Steps:
1. In Window 1, click "Delete"
2. In Window 2, choose "Low" as Priority
3. In Window 2, click "Undo"
4. In Window 1, reload the page

Expected: Step 2, in Window 2, message: "Ticket #2 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with your own date and time. The ticket is gone there too.
Step 3, in Window 2, on screen: Priority still says "High".
Not there: a line in the conversation about the change you tried.

## TC-1142 — A new assignee isn't saved on a deleted ticket
Type: Playwright
Playwright: a ticket deleted in another window takes no reply or change there until it is restored

Preconditions: TC-1141 done. "Broken lamp" is open in both windows

Steps:
1. In Window 1, click "Delete"
2. In Window 2, choose "Unassigned" as Assignee
3. In Window 2, click "Undo"
4. In Window 1, reload the page

Expected: Step 2, in Window 2, message: "Ticket #2 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with your own date and time. The ticket is gone there too.
Step 3, in Window 2, on screen: Assignee still says "Priya Shah".
Not there: a line in the conversation about the change you tried.

## TC-1119 — A new subject isn't saved on a deleted ticket
Type: Playwright
Playwright: a ticket deleted in another window takes no reply or change there until it is restored

Preconditions: TC-1142 done. "Broken lamp" is open in both windows

Steps:
1. In Window 1, click "Delete"
2. In Window 2, click "Edit"
3. Type Broken desk lamp as the subject, in place of the old one
4. Click "Save subject"
5. In Window 2, click "Undo"
6. In Window 1, reload the page

Expected: Step 4, message: "Ticket #2 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with your own date and time.
Step 5, on screen: the title is still "Broken lamp".

## TC-1120 — A new customer isn't saved on a deleted ticket
Type: Playwright
Playwright: a ticket deleted in another window takes no reply or change there until it is restored

Preconditions: TC-1119 done. "Broken lamp" is open in both windows, and Window 2 is wide enough to show the customer on the right

Steps:
1. In Window 1, click "Delete"
2. In Window 2, click "Change customer" on the right
3. Type alex@example.com as Customer email
4. Type Alex Kim as Customer name
5. Click "Change customer"
6. In Window 2, click "Undo"
7. In Window 1, reload the page

Expected: Step 5, message: "Ticket #2 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with your own date and time.
Step 6, on screen: the customer on the right is still Sam Lee.

## TC-1121 — "Delete" and "Undo" clicked in both windows count once
Type: Playwright
Playwright: a ticket deleted in another window takes no reply or change there until it is restored

Preconditions: TC-1120 done. "Broken lamp" is open in both windows

Steps:
1. In Window 1, click "Delete"
2. In Window 2, click "Delete"
3. In Window 2, click "Undo"
4. In Window 1, click "Undo"
5. Read the last lines of the conversation

Expected: Step 2, in Window 2, message: "Ticket #2 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with your own date and time.
Step 4, in Window 1, on screen: "Broken lamp" is open.
Step 5, on screen: these clicks added only two lines: one "deleted the ticket" and one "restored the ticket".
Not there: an error page.

## TC-1122 — "Deleted tickets" is near the end of the Status menu
Type: Playwright
Playwright: Deleted tickets lists what was deleted, the last first, and Restore brings one back

Preconditions: TC-1121 done, in Window 1

Steps:
1. Click "Status: All" above the list

Expected: On screen, from top to bottom: "All statuses" with a tick, "New", "Open", "Pending", "On-hold", "Solved", then a thin line, "Deleted tickets" and "Held".

## TC-1123 — The list of deleted tickets looks right
Type: Playwright
Playwright: Deleted tickets lists what was deleted, the last first, and Restore brings one back

Preconditions: TC-1122 done

Steps:
1. Open "Broken lamp", click "Delete", and write down the date and time in the bar
2. Click "Status: All" and choose "Deleted tickets"
3. Read the list

Expected: On screen, from top to bottom:
- the button "Status: Deleted"
- one row, with "Broken lamp" in bold, under it "#2 · Sam Lee", and under that "Deleted for good on" with the date and time you wrote down
- at the right of the row, the button "Restore" (violet words and outline)
- at the bottom: "Deleted tickets stay 30 days, then they're gone for good."
Not there: the Sort menu, and a status or priority in the row.

## TC-1124 — A deleted ticket can't be opened from the list
Type: Playwright
Playwright: Deleted tickets lists what was deleted, the last first, and Restore brings one back

Preconditions: TC-1123 done, with the list "Status: Deleted"

Steps:
1. Click on the words "Broken lamp" in the row

Expected: Stays the same: everything. The ticket doesn't open, and "No ticket open." is still on the right.

## TC-1125 — The last deleted ticket comes first
Type: Playwright
Playwright: Deleted tickets lists what was deleted, the last first, and Restore brings one back

Preconditions: TC-1124 done

Steps:
1. Click "Status: Deleted" and choose "All statuses"
2. Open "Wrong colour" and click "Delete"
3. Open "Where is my parcel" and click "Delete"
4. Choose "Deleted tickets" in the Status menu

Expected: On screen, from top to bottom: "Where is my parcel", "Wrong colour", "Broken lamp".

## TC-1126 — A long subject leaves room for "Restore"
Type: Playwright
Playwright: Deleted tickets lists what was deleted, the last first, and Restore brings one back

Preconditions: TC-1125 done

Steps:
1. Choose "All statuses" in the Status menu, and open "Spare part"
2. Click "Edit"
3. Type this as the subject, in place of the old one: The lampshade I ordered in blue came in green, and the invoice in the box is for somebody else altogether
4. Click "Save subject"
5. Click "Delete"
6. Choose "Deleted tickets" in the Status menu, and look at the first row

Expected: Step 6, on screen: the subject is on one line, cut off with "…". "Restore" is whole, at the right of it, and nothing overlaps.

## TC-1127 — "Restore" opens the ticket and takes it off the list
Type: Playwright
Playwright: Deleted tickets lists what was deleted, the last first, and Restore brings one back

Preconditions: TC-1126 done. In Window 2, choose "Deleted tickets" in the Status menu too, and leave it like that

Steps:
1. In Window 1, click "Restore" in the row "Broken lamp"
2. Look at the list, and at the last line of the conversation

Expected: Step 1, on screen: the button turns grey and says "Restoring" for a moment. Then "Broken lamp" is open.
Step 2, on screen: the list still says "Status: Deleted", without "Broken lamp". The conversation ends with "Priya Shah restored the ticket" and the date and time.

## TC-1128 — "Restore" on a ticket that is already restored just opens it
Type: Playwright
Playwright: Deleted tickets lists what was deleted, the last first, and Restore brings one back

Preconditions: TC-1127 done. Window 2 still shows "Broken lamp" under "Status: Deleted"

Steps:
1. In Window 2, without reloading, click "Restore" in the row "Broken lamp"
2. Read the last lines of the conversation

Expected: Step 1, on screen: "Broken lamp" is open.
Step 2, on screen: the last line is "Priya Shah restored the ticket", with the date and time you clicked "Restore" in Window 1.
Not there: a second line for this click, or an error page.

## TC-1129 — Your own sorting is kept while you look at deleted tickets
Type: Playwright
Playwright: Deleted tickets lists what was deleted, the last first, and Restore brings one back

Preconditions: TC-1128 done, in Window 1

Steps:
1. Choose "All statuses" in the Status menu, then "Number, newest first" in the Sort menu
2. Choose "Deleted tickets" in the Status menu
3. Choose "All statuses" again

Expected: Step 2, on screen: the last deleted ticket is still first: the long subject, "Where is my parcel", "Wrong colour". The Sort menu is gone.
Step 3, on screen: the Sort menu is back and says "Sort: Number".

## TC-1130 — A solved ticket comes back solved
Type: Playwright
Playwright: a solved ticket comes back solved, and the lists say when they are empty

Preconditions: TC-1129 done, in Window 1

Steps:
1. Open "Broken lamp", choose "Solved" as Status, and click "Delete"
2. Choose "Deleted tickets" in the Status menu, and click "Restore" in the row "Broken lamp"
3. Choose "All statuses", then "Solved" in the Status menu

Expected: Step 2, on screen: "Broken lamp" is open, and its Status says "Solved".
Step 3, on screen: it isn't under "All statuses", which leaves out solved tickets. It is under "Solved".

## TC-1131 — The list says so when nothing is deleted
Type: Playwright
Playwright: a solved ticket comes back solved, and the lists say when they are empty

Preconditions: TC-1130 done, in Window 1

Steps:
1. Choose "Deleted tickets" in the Status menu
2. Click "Restore" in every row, until there are none
3. Read the list
4. Click "Show all statuses"

Expected: Step 3, on screen, in the middle of the list: a small violet circle with an inbox in it, "No deleted tickets." in bold, and the button "Show all statuses".
Step 4, on screen: the button above the list says "Status: All", and the tickets are there.

## TC-1132 — You can delete every ticket, the sample ticket too
Type: Playwright
Playwright: a solved ticket comes back solved, and the lists say when they are empty

Preconditions: TC-1131 done. Nothing is deleted

Steps:
1. Choose "Solved" in the Status menu, open "Broken lamp" and click "Delete"
2. Choose "All statuses". Open each ticket and click "Delete", with the sample ticket ("SAMPLE: Unable to sign in after a password reset") last
3. Read the list
4. Choose "Deleted tickets", and click "Restore" for "Where is my parcel", then for "Broken lamp"
5. Choose "Open" as Status for "Broken lamp"

Expected: Step 2, after the last one, message: "Ticket #1 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with your own date and time.
Step 3, on screen, in the middle of the list: "No tickets yet." in bold, "When customers get in touch, their requests appear here." and the button "New ticket".
Steps 4 and 5, on screen: both tickets are back.

## TC-1133 — Someone who isn't signed in doesn't see a deleted ticket
Type: Playwright
Playwright: a deleted ticket's address shows nothing to someone signed out or in another helpdesk

Preconditions: TC-1132 done. "Broken lamp" is open in Window 1

Steps:
1. In Window 1, click "Delete" and copy the address
2. In Window 2, click your initials at the bottom left and choose "Sign out"
3. In Window 2, go to the address
4. Sign in with you+k1

Expected: Step 3, on screen: the page "Sign in". Nothing on it says that a ticket was deleted.
Step 4, on screen: the bar "Ticket #2 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with your own date and time, and "Undo".

## TC-1134 — Another helpdesk can't see your deleted ticket
Type: Playwright
Playwright: a deleted ticket's address shows nothing to someone signed out or in another helpdesk

Preconditions: TC-1133 done. In Window 2, sign in to your second helpdesk, such as qa-other

Steps:
1. In Window 2, go to the address you copied, but with qa-other in place of qa-delete
2. Go to https://qa-other.chatnow.help/inbox and choose "Deleted tickets" in the Status menu

Expected: Step 1, message: "404" and "This page could not be found."
Where: in the middle of an otherwise empty page.
Step 2, not there: "Broken lamp".

## TC-1135 — The days count down
Type: Manual only
By hand because: it takes a day's wait. Automated tests check 30 days, 29 days and "in 1 day" with a clock they set themselves.

Preconditions: "Where is my parcel" is open in Window 1. This row takes two days: do steps 1 and 2 today

Steps:
1. Click "Delete"
2. Copy the address, and write down the date and time in the bar
3. Tomorrow, at least 24 hours later, sign in and go to the address
4. Choose "Deleted tickets" in the Status menu

Expected: Step 3, message: "Ticket #3 deleted. It's deleted for good in 29 days, on 23 Jan 2027, 14:05." with the same date and time as yesterday.
Step 4, on screen: "Where is my parcel" says "Deleted for good on" with that same date and time.

## TC-1136 — The bar and the list fit a narrow or zoomed-in window
Type: Playwright
Playwright: the bar and Deleted tickets fit a narrow window, and follow dark mode

Preconditions: Chrome on a computer, signed in to qa-delete, with "Broken lamp" open (go to its address and click "Undo")

Steps:
1. Make the window as narrow as it goes, and zoom in to 150% (Cmd and +)
2. Click "Delete"
3. Click "Back to inbox"
4. Choose "Deleted tickets" in the Status menu
5. Zoom back to 100% (Cmd and 0)

Expected: Step 2, on screen, from top to bottom: "Back to inbox" with an arrow, then the bar with its words over several lines, and "Undo" under the words, inside the box.
Step 3, on screen: the list, without "Broken lamp".
Step 4, on screen: in each row, "Restore" is whole, at the right. The date may go on to a second line.
Nothing is cut off, and the page doesn't move sideways.

## TC-1137 — Deleting and restoring look right in dark mode
Type: Playwright
Playwright: the bar and Deleted tickets fit a narrow window, and follow dark mode

Preconditions: TC-1136 done, with the window wide again. Your computer is switched to dark mode

Steps:
1. Look at the list "Status: Deleted"
2. Click "Restore" for "Broken lamp", and look at "Delete"
3. Click "Delete", and look at the bar
4. Switch back to light mode

Expected: Step 1, on screen: the background is almost black, and the list a slightly lighter dark purple-grey. The subjects are nearly white, the smaller text is light grey, and "Restore" is light violet.
Step 2, on screen: "Delete" is light red, with a light red outline.
Step 3, on screen: the bar's words are nearly white on dark purple-grey, in a thin outline, and "Undo" is light violet.
All text is easy to read.
Not there: any white or light-coloured box.

## TC-1138 — You can delete and restore on a phone
Type: Manual only
By hand because: how it looks and feels on a real phone.

Preconditions: "Broken lamp" is deleted (TC-1137). A phone in light mode, signed in at https://qa-delete.chatnow.help/sign-in with you+k1

Steps:
1. Tap "Status: All" and choose "Deleted tickets"
2. Tap "Restore" for "Broken lamp"
3. Tap "Delete"
4. Tap "Undo"
5. Tap "Back to inbox"

Expected: Step 1, on screen: every word in the rows can be read, and "Restore" is whole and easy to tap.
Step 2, on screen: "Broken lamp" fills the screen, with "Back to inbox" at the top.
Step 3, on screen: the bar "Ticket #2 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with your own date and time, under "Back to inbox". "Undo" is easy to tap.
Step 4, on screen: "Broken lamp" again.
Step 5, on screen: the list "Status: Deleted", without "Broken lamp".
Nothing is cut off, and the page doesn't move sideways.

## TC-1139 — A blind person hears that the ticket was deleted, and can undo it
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: A Mac with VoiceOver on (press Cmd + F5; the same keys turn it off). In Safari, "Broken lamp" is open

Steps:
1. Press Tab until you hear "Delete"
2. Press Space
3. Press Tab once
4. Press Space

Expected: Step 1, you hear: "Delete", and that it is a button.
Step 2, you hear, by itself: "Ticket #2 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05.", with your own date and time.
Step 3, you hear: "Undo", and that it is a button.
Step 4, on screen: "Broken lamp" is back. You hear "Delete" again, where the cursor now is.

## TC-1140 — A blind person hears which ticket each "Restore" is for
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: TC-1139 done, with VoiceOver on. "Broken lamp" is open

Steps:
1. Press Space on "Delete"
2. Go to the Status menu, and choose "Deleted tickets" with the arrow keys and Enter
3. Press Tab until you hear "Restore"
4. Press Tab again
5. Go to the "Restore" of "Broken lamp" and press Space

Expected: Steps 3 and 4, you hear: "Restore", that it is a button, and the subject of that row's ticket, such as "Broken lamp" (VoiceOver can wait a few seconds before the subject).
Step 5, on screen: "Broken lamp" is open.
