# #89 Inbox status filter, sorting and pages
Release: R2 · Requirements: WS-01, baseline §1d

The inbox is a queue to work from. Under "Inbox" and "New ticket" sit two menus side by side, 36 px (44 px on a
phone). **Status** reads "Status: All" and offers All statuses, New, Open, Pending, On-hold and Solved, then,
after a line, Deleted tickets (#92) and Held (#147); "All statuses", the default, leaves out Solved. **Sort** reads "Sort: Updated" and offers, each in one fixed direction:
"Updated, newest first" (the default), "Priority, Urgent first", "Requester, A to Z" (the email for a customer saved
without a name), "Status, New to Solved", "Assignee, A to Z" (Unassigned first) and "Number, newest first". In every sort
the ticket with the higher number comes first when two tie. The list shows 50 tickets to a page, with "1–50 of 64"
under it and Previous and Next only when they go somewhere. The status, sort, page and open ticket are in the
address, so a reload or a copied link shows the same list; choosing a status or a sort goes back to the first page.
A status with no tickets says "No On-hold tickets." with **Show all statuses**; when every ticket is solved, "All
statuses" says "Every ticket is solved." / "Choose Solved in Status to see them."; an inbox with no tickets at all
still says "No tickets yet.".

The integration tests cover the rules: each status shows only its own tickets and All statuses leaves out Solved;
each of the six sorts gives its order, with its tie-break and across pages; 51 tickets give "1–50 of 51" then "51–51
of 51"; a status or sort the inbox hasn't got is the default, a page that isn't a number is the first and one past
the end is the last; and an empty workspace is told apart from an empty status.

## TC-89-01 — An owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list
Type: Playwright
Playwright: an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list

Preconditions: A verified account at qa+r{N}-tc8901@<test mailbox> with workspace name and subdomain qa-r{N}-tc8901,
with no tickets but the sample ticket (#90), shown below as "the sample": #1, Normal, New, from Sample customer and
assigned to you. A computer browser about 1280 px wide.

Steps:
1. Sign in. In the inbox, click "Status: All" and choose On-hold. Then choose All statuses again.
2. Create three tickets, in this order: for `sam@example.com` (Customer name Sam Lee), Subject `Refund for order
   1042`, Priority Normal; for `zoe@example.com` (Customer name Zoe Adams), Subject `Can't sign in`, Priority Urgent;
   for `ana@example.com` (Customer name Ana Diaz), Subject `Where is my parcel`, Priority High. Any message.
3. Click "Status: All" and look at the menu. Press Escape.
4. Choose On-hold as Status. Then click "Show all statuses".
5. Click "Sort: Updated" and look at the menu. Choose "Priority, Urgent first". Then choose "Requester, A to Z".
6. On the open "Where is my parcel" ticket, choose Unassigned as Assignee and Pending as Status. Then choose in turn
   the sorts "Status, New to Solved", "Assignee, A to Z" and "Number, newest first".
7. Choose the sort "Priority, Urgent first" and the status New. Click "Refund for order 1042" in the list. Reload the
   page (or copy the address into a new tab).
8. In the address bar, replace everything after `/inbox` with `?status=closed&sort=subject&page=two` and press Enter.
   Then try `/inbox?page=9`.
9. Open "Where is my parcel" and choose Solved as its Status. Then choose Solved in the list's Status menu.
10. Choose All statuses, then open each of the other three tickets (the sample too) and set it to Solved. Then choose Solved in the
    list's Status menu.
11. Make the window about 375 px wide (a phone) and open the inbox.

Expected: Step 1: the buttons read "Status: All" and "Sort: Updated" and are 36 px high; with On-hold chosen the
button reads "Status: On-hold", the address ends `/inbox?status=on-hold`, and the list says "No On-hold tickets.";
All statuses puts the address back to `/inbox` and shows the sample. Step 2: the list shows Where is my parcel, Can't
sign in, Refund for order 1042, the sample, with "1–4 of 4" under it and no Previous or Next. Step 3: the menu offers All statuses, New, Open,
Pending, On-hold and Solved, then Deleted tickets and Held after a line, with a tick on All statuses; Escape shuts it and the focus is back on the button. Step
4: the list says "No On-hold tickets." with a "Show all statuses" button, the address ends `?status=on-hold`, and
"Where is my parcel" is still open beside it; the button brings back all four tickets and "Status: All". Step 5: the
menu offers "Updated, newest first" (ticked), "Priority, Urgent first", "Requester, A to Z", "Status, New to Solved",
"Assignee, A to Z" and "Number, newest first". By priority the button reads "Sort: Priority", the address ends
`?sort=priority`, and the order is Can't sign in, Where is my parcel, Refund for order 1042, the sample. By requester: Where is
my parcel (Ana Diaz), Refund for order 1042 (Sam Lee), the sample (Sample customer), Can't sign in (Zoe Adams).
Step 6: by status: Can't sign in, Refund for order 1042, the sample, Where is my parcel. By assignee: Where is my
parcel (Unassigned), Can't sign in, Refund for order 1042, the sample. By number: Where is my parcel, Can't sign in,
Refund for order 1042, the sample. Step 7: the list shows
Can't sign in, then Refund for order 1042, then the sample; opening Refund leaves the address ending `?status=new&sort=priority`;
after the reload the buttons read "Status: New" and "Sort: Priority", the same three tickets are listed and Refund for
order 1042 is still open and highlighted. Step 8: no error either time: the buttons read "Status: All" and "Sort:
Updated" and all four tickets are listed, with "1–4 of 4". Step 9: once solved, "Where is my parcel" leaves the list
("1–3 of 3") but stays open; under Solved it is the only ticket listed ("1–1 of 1"). Step 10: with all four solved,
All statuses says "Every ticket is solved." and "Choose Solved in Status to see them."; Solved lists all four. Step
11: the list fills the screen and both menus are 44 px high.

## TC-89-02 — Pages of 50, in the sort's order
Type: Manual only

Preconditions: The account from TC-89-01, signed in. A computer browser.

Steps:
1. Create tickets until 51 are not Solved (any customer, subject and message). Give the first one you create
   Priority Low and leave the rest Normal.
2. Open the inbox with "Status: All" and "Sort: Updated" and look under the list. Click "Next".
3. Click "Previous". Choose the sort "Priority, Urgent first", scroll to the end of the list, then click "Next".
4. On that second page, choose the status New.
5. Click "Next" again, open the ticket listed, and reload the page.

Expected: Step 2 shows 50 tickets and "1–50 of 51" with Next and no Previous; Next shows one ticket, the oldest, and
"51–51 of 51" with Previous and no Next; the address ends `?page=2`. Step 3: by priority the first page ends with the
lowest-numbered Normal ticket, and the second page holds only the Low one. Step 4 goes back to the first page: the
address has no `page`, and the count starts "1–50". Step 5: the address ends `?status=new&sort=priority&page=2`, and
after the reload the list is still on its second page with that ticket open and highlighted.

## TC-89-03 — The menus by keyboard, and on a real phone
Type: Manual only

Preconditions: The account from TC-89-01, signed in, with a few tickets that are not Solved. A computer browser
(Chrome, then Safari), no mouse used; then a real phone.

Steps:
1. On the computer, press Tab until the focus ring is on "Status: All". Press Enter, move with the arrow keys to
   Pending and press Enter.
2. Tab to the Sort button, press the down arrow, then End, then Enter.
3. Open the Status menu again and press Escape. Open it again and press Tab.
4. On the phone, sign in and open the inbox. Tap "Status: All" and choose New; tap "Sort: Updated" and choose
   "Requester, A to Z". Tap a ticket, then "Back to inbox".

Expected: Each button shows the violet focus ring when reached. Step 1: Enter opens the menu with the focus on its
first item, the arrows move through the items, and Enter on Pending shows only Pending tickets with the button
reading "Status: Pending". Step 2 sorts by number ("Sort: Number"). Step 3: Escape and Tab each shut the menu with
the focus back on the button and nothing changed. Step 4: both menus are easy to tap (44 px), each opens fully on
screen under its button, and the list shows New tickets by requester; "Back to inbox" returns to that same list, with
"Status: New" and "Sort: Requester".
