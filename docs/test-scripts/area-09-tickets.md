# Area 9: Tickets
Release: R2 to R3b · Requirements: REQ-901 to REQ-911

Creating a ticket, changing its status, priority, assignee and subject, and answering it with a reply or an internal note.
The same rows are in the owner's test sheet, in the tab "Run – 09 Tickets", with the setup they start from.

Integration tests check what nobody can see or make by hand. `new-ticket.test.ts` and `staff-changes.test.ts` in `src/features/tickets/`: numbers without gaps, also for two
tickets made at once or one that fails part way; a create that fails leaves no customer behind; an assignee, priority or status that the page doesn't offer is refused and changes nothing;
another workspace's ticket isn't found; two changes at the same moment each get their true "before"; a reply, its status and its history line are saved together or
not at all; no change alters an earlier history line. `message-text.test.ts`: what becomes a link. `inbox-page.test.ts` (#311): what the inbox shows, what is open and
where a held message's address goes once it is a ticket or gone.

- REQ-901 (TC-901, TC-902): As a helpdesk owner, I want a place to write down a request that reached me by phone or in person so that it isn't forgotten.
- REQ-902 (TC-903, TC-904, TC-905, TC-906, TC-907, TC-908, TC-909, TC-910, TC-911, TC-977, TC-978, TC-979): As a helpdesk owner, I want to be told what is missing or too long so that I can put it right without typing everything again.
- REQ-903 (TC-912, TC-913, TC-914, TC-915, TC-916, TC-917, TC-918, TC-919, TC-920): As a helpdesk owner, I want to create a ticket for a new or a known customer so that every request has a number and someone looking after it.
- REQ-904 (TC-921, TC-922, TC-923, TC-924, TC-925): As a helpdesk owner, I want each ticket to have its own address that only I can open so that I can come back to it safely.
- REQ-905 (TC-926, TC-927, TC-928, TC-929, TC-930, TC-931, TC-932, TC-933, TC-934, TC-935, TC-936, TC-937): As a helpdesk owner, I want to change a ticket's status, priority and assignee so that everyone sees how it stands and what happened.
- REQ-906 (TC-938, TC-939, TC-940, TC-941, TC-942, TC-943, TC-944, TC-945): As a helpdesk owner, I want to correct a ticket's subject so that I can find it again in the list.
- REQ-907 (TC-946, TC-947, TC-948, TC-949, TC-950, TC-951, TC-952, TC-953, TC-954, TC-955, TC-956, TC-957, TC-958, TC-959, TC-960): As a helpdesk owner, I want to answer the customer and set the status in one go so that I can move on to the next ticket.
- REQ-908 (TC-961, TC-962, TC-963, TC-964, TC-965, TC-966, TC-967): As a helpdesk owner, I want to keep a note on a ticket that the customer never sees so that I remember what I know.
- REQ-909 (TC-968): As a helpdesk owner, I want the list to follow the status I choose, also while I read a held message, so that I'm never stuck on it.
- REQ-910 (TC-969, TC-970, TC-971, TC-972, TC-973, TC-974): As a helpdesk owner, I want to work on tickets on any device so that I can answer wherever I am.
- REQ-911 (TC-975, TC-976): As a blind person, I want to hear each field, mistake and entry so that I can work on tickets on my own.

## TC-901 — The New ticket sheet looks right
Type: Playwright
Playwright: New ticket opens a sheet from the right, and leaving it saves nothing

Preconditions: Setup done. The inbox is open, with only the sample ticket

Steps:
1. Click "New ticket", at the top right of the list
2. Read the sheet from top to bottom

Expected: On screen: a white sheet slides in on the right, about a third of the window wide, and the page behind it goes darker. From top to bottom:
- the title "New ticket" and an X
- "Customer email", empty, with the cursor in it and a violet ring round it
- "Subject", empty
- "Customer's message", a larger empty box, and under it in small grey letters: "In their words. It shows as their message, marked "Added by Priya Shah"."
- "Attach files", in violet, with a paperclip
- side by side: "Priority", showing Normal, and "Assignee", showing Priya Shah
- at the bottom: "Cancel", white with a violet edge, and "Create ticket", violet
Not there: a "Customer name" field.

## TC-902 — Leaving the sheet saves nothing
Type: Playwright
Playwright: New ticket opens a sheet from the right, and leaving it saves nothing

Preconditions: The sheet "New ticket" is open

Steps:
1. Type Nothing saved in "Subject" and click "Cancel"
2. Click "New ticket" again and look at "Subject"
3. Press the Escape key
4. Click "New ticket" once more and click the X

Expected: Steps 1, 3 and 4, on screen: the sheet closes and the inbox is as it was, with only the sample ticket in the list and "No ticket open." beside it.
Step 2, on screen: "Subject" is empty again.

## TC-903 — An empty ticket is refused
Type: Playwright
Playwright: New ticket refuses what is missing or too long, and keeps what was typed

Preconditions: The sheet "New ticket" is open, with nothing typed in it

Steps:
1. Click "Create ticket"

Expected: Message under "Customer email": "Enter a valid email address"
Message under "Subject": "Enter a subject"
Message under "Customer's message": "Enter the customer's message"
Where: each just under its field, in red, with a red circle and exclamation mark in front. The three fields have a thick red outline. The third message takes the place of the grey help text.
Stays the same: the sheet is still open. No ticket is added to the list behind it.

## TC-904 — The cursor goes to the first field that needs a change
Type: Playwright
Playwright: New ticket refuses what is missing or too long, and keeps what was typed

Preconditions: The sheet "New ticket" is open, with nothing typed in it

Steps:
1. Click "Create ticket"
2. Type the letter x, without clicking anywhere first

Expected: Step 1, where: the cursor is in "Customer email", with a violet ring round it.
Step 2, on screen: the x is in "Customer email".

## TC-905 — Something that isn't an email address is refused
Type: Playwright
Playwright: New ticket refuses what is missing or too long, and keeps what was typed

Preconditions: The sheet "New ticket" is open

Steps:
1. Type sam in "Customer email", Printer in "Subject" and Hello in "Customer's message"
2. Click "Create ticket"

Expected: Message: "Enter a valid email address"
Where: under "Customer email", in red, with a red circle and exclamation mark in front. The field has a thick red outline and the cursor.
Stays the same: sam, Printer and Hello are still in their fields.

## TC-906 — A new customer needs a name
Type: Playwright
Playwright: New ticket refuses what is missing or too long, and keeps what was typed

Preconditions: The sheet "New ticket" is open

Steps:
1. Type you+sam in "Customer email" and wait a second
2. Type Printer in "Subject" and Hello in "Customer's message"
3. Leave "Customer name" empty and click "Create ticket"

Expected: Message: "Enter the customer's name"
Where: under "Customer name", in red, with a red circle and exclamation mark in front. The field has a thick red outline and the cursor.
Stays the same: the email, subject and message you typed.

## TC-907 — A customer name that is too long is refused
Type: Playwright
Playwright: New ticket refuses what is missing or too long, and keeps what was typed

Preconditions: TC-906 done, and the sheet is still open. In your spare Google Sheet, type =REPT("n",102) in a cell and copy that cell

Steps:
1. Paste into "Customer name"
2. Click "Create ticket"

Expected: Message: "Use 100 characters or fewer"
Where: under "Customer name", in red, with a red circle and exclamation mark in front. The field has a thick red outline and the cursor.
Stays the same: the long name is still there, and so are the email, subject and message.

## TC-908 — A subject that is too long is refused
Type: Playwright
Playwright: New ticket refuses what is missing or too long, and keeps what was typed

Preconditions: TC-907 done, and the sheet is still open. In your spare Google Sheet, type =REPT("s",251) in a cell and copy that cell

Steps:
1. Replace the "Customer name" with Sam Lee
2. Replace the "Subject" with what you copied
3. Click "Create ticket"

Expected: Message: "Use 250 characters or fewer"
Where: under "Subject", in red, with a red circle and exclamation mark in front. The field has a thick red outline and the cursor.
Stays the same: the long subject is still there, and so are the email, name and message.
Goes away: the message under "Customer name".

## TC-909 — A message that is too long is refused
Type: Playwright
Playwright: New ticket refuses what is missing or too long, and keeps what was typed

Preconditions: TC-908 done, and the sheet is still open. In your spare Google Sheet, type =REPT("m",20001) in a cell and copy that cell

Steps:
1. Replace the "Subject" with Printer
2. Replace the "Customer's message" with what you copied
3. Click "Create ticket"

Expected: Message: "Keep it under 20,000 characters"
Where: under "Customer's message", in red, with a red circle and exclamation mark in front. The box has a thick red outline and the cursor.
Stays the same: the long text is still there, and so are the email, name and subject.

## TC-910 — A subject and a message of only spaces count as empty
Type: Playwright
Playwright: New ticket refuses what is missing or too long, and keeps what was typed

Preconditions: TC-909 done, and the sheet is still open

Steps:
1. Replace the "Subject" with three spaces
2. Replace the "Customer's message" with three spaces
3. Click "Create ticket"
4. Close the sheet

Expected: Message under "Subject": "Enter a subject"
Message under "Customer's message": "Enter the customer's message"
Where: each just under its field, in red, with a red circle and exclamation mark in front. Both have a thick red outline.
Step 4, on screen: still only the sample ticket in the list.

## TC-911 — A message goes away once you change that field
Type: Playwright
Playwright: New ticket refuses what is missing or too long, and keeps what was typed

Preconditions: The sheet "New ticket" is open, with nothing typed in it

Steps:
1. Click "Create ticket"
2. Type P in "Subject"
3. Type H in "Customer's message"
4. Close the sheet

Expected: Step 2, goes away: "Enter a subject" and the red outline of "Subject".
Step 2, stays the same: the messages under the other two fields.
Step 3, goes away: "Enter the customer's message" and the red outline of that box. The grey help text is back under it.

## TC-912 — A new customer's email asks for their name
Type: Playwright
Playwright: pressing Create ticket twice makes one ticket, which opens with the customer's words exactly as typed

Preconditions: The sheet "New ticket" is open, with nothing typed in it

Steps:
1. Type you+sam in "Customer email" and wait a second

Expected: Message: "New customer: they're added when you create the ticket."
Where: under "Customer email", in small grey letters.
On screen: a new, empty field "Customer name" between the email and "Subject".

## TC-913 — Pressing Create ticket twice makes one ticket
Type: Playwright
Playwright: pressing Create ticket twice makes one ticket, which opens with the customer's words exactly as typed

Preconditions: TC-912 done, and the sheet is still open

Steps:
1. Type Sam Lee in "Customer name"
2. In "Subject", type three spaces, then Cannot print an invoice, then three spaces
3. In "Customer's message", type Hello, and press Enter
4. On the new line, type <b>Page 2</b> of https://example.com/help. says: see www.example.com.
5. Double-click "Create ticket"

Expected: Step 5, on screen: "Create ticket" turns grey and says "Creating ticket". Then the sheet closes and the ticket opens beside the list.
On screen: the list has two tickets. The new one is first, "Cannot print an invoice", "#2 · Sam Lee · Priya Shah", with today's date and the time, and a violet "New" badge. It has a light grey background and a violet bar on its left.
Not there: a second "Cannot print an invoice".

## TC-914 — A new ticket looks right
Type: Playwright
Playwright: pressing Create ticket twice makes one ticket, which opens with the customer's words exactly as typed

Preconditions: TC-913 done: ticket #2 is open

Steps:
1. Read the ticket from top to bottom

Expected: On screen, from top to bottom:
- in small grey letters: "#2 · created", today's date (such as "31 Dec") and "by Priya Shah". On its right: "Edit" in violet, and "Mark as spam" and "Delete" in red
- the subject in large bold letters: "Cannot print an invoice", without the spaces you typed around it
- three menus: "Status" on New, "Priority" on Normal and "Assignee" on Priya Shah
- the customer's message in a light violet-grey box: "Sam Lee" in bold with the date and time, the message, and "Added by Priya Shah" in small grey letters
- a small centred line: "Priya Shah created the ticket", with the date and time. The name is in bold
- at the bottom: the reply box
Beside the ticket, on the right: "Customer", with Sam Lee. (In a narrower window there is a "Customer" button instead.) Area 8 tests it.

## TC-915 — The customer's words show exactly as typed
Type: Playwright
Playwright: pressing Create ticket twice makes one ticket, which opens with the customer's words exactly as typed

Preconditions: TC-914 done: ticket #2 is open

Steps:
1. Read the customer's message

Expected: On screen, on two lines:
"Hello,"
"<b>Page 2</b> of https://example.com/help. says: see www.example.com."
Not there: "Page 2" in bold letters.

## TC-916 — Web addresses in a message are links
Type: Playwright
Playwright: pressing Create ticket twice makes one ticket, which opens with the customer's words exactly as typed

Preconditions: TC-915 done: ticket #2 is open

Steps:
1. Click https://example.com/help in the message
2. Come back to this tab and click www.example.com

Expected: On screen, before you click: both addresses are violet and underlined. The full stop after each one isn't part of the link.
Step 1: https://example.com/help opens in a new tab. (That page may say it doesn't exist.)
Step 2: https://www.example.com opens in a new tab.
Stays the same: the ticket is still open in this tab.

## TC-917 — The longest subject fits, and shows as typed
Type: Playwright
Playwright: a known customer is recognised in New ticket, and the priority and assignee chosen show in the list

Preconditions: In your spare Google Sheet, type ="<b>Hi</b> "&REPT("s",240) in a cell and copy that cell

Steps:
1. Click "New ticket" and type you+alex in "Customer email"
2. Type Alex Kim in "Customer name" once it shows
3. Paste into "Subject" and type Hello in "Customer's message"
4. Click "Create ticket"

Expected: On screen: ticket #3 opens. Its subject runs over several lines and stays inside the ticket. In the list, its subject is cut off with "…" on one line.
In both places, it starts with "<b>Hi</b>", just like that.
Not there: anything that sticks out, or a bar to scroll sideways.

## TC-918 — A known customer is recognised, whatever the capitals
Type: Playwright
Playwright: a known customer is recognised in New ticket, and the priority and assignee chosen show in the list

Preconditions: TC-913 done: Sam Lee is a customer

Steps:
1. Click "New ticket" and type your you+sam address in CAPITAL LETTERS in "Customer email"
2. Wait a second

Expected: Message: "Known customer: Sam Lee"
Where: under "Customer email", in green, with the name in bold.
Not there: a "Customer name" field.

## TC-919 — A priority and an assignee can be chosen
Type: Playwright
Playwright: a known customer is recognised in New ticket, and the priority and assignee chosen show in the list

Preconditions: TC-918 done, and the sheet is still open

Steps:
1. Type Refund for order 1042 in "Subject" and Please refund my order. in "Customer's message"
2. Choose High in "Priority" and Unassigned in "Assignee"
3. Click "Create ticket"

Expected: On screen: ticket #4 opens, with "Priority" on High and "Assignee" on Unassigned.
In the list, first: "Refund for order 1042", "#4 · Sam Lee · Unassigned", "High" with a small arrow head pointing up in front, and the "New" badge.

## TC-920 — A known customer isn't added twice
Type: Playwright
Playwright: a known customer is recognised in New ticket, and the priority and assignee chosen show in the list

Preconditions: TC-919 done

Steps:
1. Click "Customers" in the bar on the left

Expected: On screen: Alex Kim, Sam Lee and Sample customer, once each, and "1–3 of 3" at the bottom of the list.

## TC-921 — A ticket opens again from its address
Type: Playwright
Playwright: a ticket has its own address, which opens only for its own helpdesk, signed in

Preconditions: TC-920 done

Steps:
1. Click "Inbox" in the bar on the left, then "Refund for order 1042"
2. Click "Cannot print an invoice"
3. Reload the page
4. Press the browser's Back button

Expected: Step 2, on screen: the address changes when the ticket opens, and ends in a long code.
Step 3, on screen: "Cannot print an invoice" is still open, with the list beside it.
Step 4, on screen: "Refund for order 1042" is open again.

## TC-922 — An address without a ticket says so
Type: Playwright
Playwright: a ticket has its own address, which opens only for its own helpdesk, signed in

Preconditions: Signed in at qa-tickets

Steps:
1. Go to https://qa-tickets.chatnow.help/inbox/00000000-0000-4000-8000-000000000000

Expected: Message: "This page could not be found."
Not there: any ticket.

## TC-923 — Another helpdesk can't open the ticket
Type: Playwright
Playwright: a ticket has its own address, which opens only for its own helpdesk, signed in

Preconditions: Another helpdesk of yours, such as qa-confirm from area 3, signed in in a private window

Steps:
1. In your normal window, open "Cannot print an invoice" and copy the address
2. In the private window, paste it, change qa-tickets to qa-confirm, and press Enter

Expected: Message: "This page could not be found."
Not there: the subject, the customer or anything else of the ticket.

## TC-924 — Another helpdesk doesn't know your customers
Type: Playwright
Playwright: a ticket has its own address, which opens only for its own helpdesk, signed in

Preconditions: TC-923 done

Steps:
1. In the private window, go to https://qa-confirm.chatnow.help/inbox
2. Click "New ticket", type you+sam in "Customer email" and wait a second
3. Close the sheet

Expected: Message: "New customer: they're added when you create the ticket."
Not there: "Known customer" or the name Sam Lee.

## TC-925 — A ticket's address asks you to sign in first, then opens the ticket
Type: Playwright
Playwright: a ticket has its own address, which opens only for its own helpdesk, signed in

Preconditions: The address of "Cannot print an invoice" is copied

Steps:
1. In your normal window, click your initials at the bottom left, then "Sign out"
2. Paste the address of the ticket and press Enter
3. Sign in with you+i1 and its password

Expected: Step 2, on screen: the sign-in page. Not there: anything of the ticket.
Step 3, on screen: "Cannot print an invoice" is open.

## TC-926 — The three menus offer the right choices
Type: Playwright
Playwright: status, priority and assignee save at once, each with a line in the history and a change in the list

Preconditions: "Refund for order 1042" is open

Steps:
1. Open "Status", then close it
2. Open "Priority", then close it
3. Open "Assignee", then close it

Expected: Step 1, on screen: New, Open, Pending, On-hold and Solved.
Step 2, on screen: Low, Normal, High and Urgent.
Step 3, on screen: Unassigned and Priya Shah.
Not there: "Closed", or a button to save.

## TC-927 — A new status is saved at once
Type: Playwright
Playwright: status, priority and assignee save at once, each with a line in the history and a change in the list

Preconditions: TC-926 done

Steps:
1. Choose Pending in "Status"

Expected: On screen, at the end of the conversation: a small centred line, "Priya Shah changed status from New to Pending", with the date and time. The name and both statuses are in bold.
In the list: the ticket's badge is blue and says "Pending".

## TC-928 — A ticket never goes back to New
Type: Playwright
Playwright: status, priority and assignee save at once, each with a line in the history and a change in the list

Preconditions: TC-927 done

Steps:
1. Open "Status"
2. Open "Then set status to", under the reply box

Expected: On screen, both times: Open, Pending, On-hold and Solved.
Not there: New.

## TC-929 — A new priority is saved at once
Type: Playwright
Playwright: status, priority and assignee save at once, each with a line in the history and a change in the list

Preconditions: TC-928 done

Steps:
1. Choose Urgent in "Priority"

Expected: On screen, at the end of the conversation: "Priya Shah changed priority from High to Urgent", with the date and time.
In the list: "Urgent" in red, with two small arrow heads pointing up in front, in place of "High".

## TC-930 — A new assignee is saved at once
Type: Playwright
Playwright: status, priority and assignee save at once, each with a line in the history and a change in the list

Preconditions: TC-929 done

Steps:
1. Choose Priya Shah in "Assignee"

Expected: On screen, at the end of the conversation: "Priya Shah changed assignee from Unassigned to Priya Shah", with the date and time.
In the list: "#4 · Sam Lee · Priya Shah".

## TC-931 — Choosing what is already chosen changes nothing
Type: Playwright
Playwright: status, priority and assignee save at once, each with a line in the history and a change in the list

Preconditions: TC-930 done

Steps:
1. Open "Priority" and choose Urgent again
2. Reload the page

Expected: On screen, both times: the conversation still ends with "Priya Shah changed assignee from Unassigned to Priya Shah".
Not there: a line about priority from Urgent to Urgent.

## TC-932 — Changes are still there after a reload
Type: Playwright
Playwright: status, priority and assignee save at once, each with a line in the history and a change in the list

Preconditions: TC-931 done

Steps:
1. Reload the page
2. Read the menus and the conversation

Expected: On screen: "Status" on Pending, "Priority" on Urgent and "Assignee" on Priya Shah.
The conversation has the customer's message, then four lines in this order: created the ticket, changed status, changed priority, changed assignee.

## TC-933 — A changed ticket moves to the top of the list
Type: Playwright
Playwright: status, priority and assignee save at once, each with a line in the history and a change in the list

Preconditions: TC-932 done. "Refund for order 1042" is first in the list

Steps:
1. Click "Cannot print an invoice" and look at the list
2. Choose Low in "Priority" and look at the list again

Expected: Step 1, on screen: opening it doesn't move it. "Refund for order 1042" is still first.
Step 2, on screen: "Cannot print an invoice" is first, with the time of now.

## TC-934 — Each status has its own badge
Type: Playwright
Playwright: each status and priority has its own look in the list, and a solved ticket leaves it until it is opened again

Preconditions: "Refund for order 1042" is open. Watch its badge in the list

Steps:
1. Choose Open in "Status"
2. Choose On-hold
3. Choose Pending

Expected: On screen, in the list: a rounded badge with a dot and the word, each in its own colour:
Step 1: "Open", green.
Step 2: "On-hold", blue-green (cyan).
Step 3: "Pending", blue.
The badges of the other tickets say "New", in violet.

## TC-935 — Only High and Urgent stand out in the list
Type: Playwright
Playwright: each status and priority has its own look in the list, and a solved ticket leaves it until it is opened again

Preconditions: TC-934 done

Steps:
1. Choose High in "Priority" and look at the list
2. Choose Urgent
3. Choose Normal
4. Choose Low

Expected: Step 1, on screen: "High" in dark letters, with one small arrow head pointing up in front.
Step 2, on screen: "Urgent" in bold red letters, with two small arrow heads pointing up in front.
Steps 3 and 4, on screen: no word for the priority, only the status badge.

## TC-936 — A solved ticket leaves the list
Type: Playwright
Playwright: each status and priority has its own look in the list, and a solved ticket leaves it until it is opened again

Preconditions: TC-935 done

Steps:
1. Choose Solved in "Status"
2. Click "Status: All" above the list and choose Solved

Expected: Step 1, on screen: "Refund for order 1042" is gone from the list. It stays open beside it, with "Status" on Solved.
Step 2, on screen: it is the only ticket in the list, with a grey "Solved" badge.

## TC-937 — A solved ticket can be opened again
Type: Playwright
Playwright: each status and priority has its own look in the list, and a solved ticket leaves it until it is opened again

Preconditions: TC-936 done

Steps:
1. Choose Open in "Status", on the ticket
2. Click "Status: Solved" above the list and choose All statuses

Expected: Step 1, on screen: the conversation ends with "Priya Shah changed status from Solved to Open", with the date and time. The list says "No Solved tickets."
Step 2, on screen: "Refund for order 1042" is first in the list, with the green "Open" badge.

## TC-938 — The subject can be edited in place
Type: Playwright
Playwright: the subject is edited in place, and refused when it is empty or too long

Preconditions: "Refund for order 1042" is open

Steps:
1. Click "Edit"

Expected: On screen: the large subject becomes a field "Subject" with Refund for order 1042 in it, all selected, and a violet ring round the field. Under it: "Save subject", violet, and "Cancel".
Goes away: "Edit", "Mark as spam" and "Delete", until you save or cancel.

## TC-939 — An empty subject is refused
Type: Playwright
Playwright: the subject is edited in place, and refused when it is empty or too long

Preconditions: TC-938 done, and the field is still open

Steps:
1. Empty the field and click "Save subject"
2. Type three spaces and press Enter

Expected: Message, both times: "Enter a subject"
Where: under the field, in red, with a red circle and exclamation mark in front. The field has a thick red outline and the cursor.

## TC-940 — A new subject that is too long is refused
Type: Playwright
Playwright: the subject is edited in place, and refused when it is empty or too long

Preconditions: TC-939 done, and the field is still open. In your spare Google Sheet, type =REPT("s",251) in a cell and copy that cell

Steps:
1. Replace the subject with what you copied and press Enter

Expected: Message: "Use 250 characters or fewer"
Where: under the field, in red, with a red circle and exclamation mark in front. The field has a thick red outline and the cursor.
Stays the same: the long subject is still in the field.

## TC-941 — The message goes away once you change the subject
Type: Playwright
Playwright: the subject is edited in place, and refused when it is empty or too long

Preconditions: TC-940 done, and the field is still open

Steps:
1. Empty the field and click "Save subject"
2. Type R

Expected: Step 2, goes away: "Enter a subject" and the red outline.

## TC-942 — Escape and Cancel leave the subject as it was
Type: Playwright
Playwright: the subject is edited in place, and refused when it is empty or too long

Preconditions: The field "Subject" is open on the ticket (click "Edit" if it isn't)

Steps:
1. Type Something else and press the Escape key
2. Press Enter: the cursor is on "Edit", so the field opens again
3. Type Something else and click "Cancel"

Expected: Steps 1 and 3, on screen: the large subject says "Refund for order 1042", and "Edit" is back.
Step 2, on screen: the field has Refund for order 1042 in it.
Not there: a new line in the conversation.

## TC-943 — A new subject is saved
Type: Playwright
Playwright: the subject is edited in place, and refused when it is empty or too long

Preconditions: TC-942 done

Steps:
1. Click "Edit"
2. Type two spaces, then Refund for order 1043, then two spaces, and press Enter

Expected: On screen: the large subject says "Refund for order 1043", and so does the ticket in the list.
At the end of the conversation: "Priya Shah changed subject from Refund for order 1042 to Refund for order 1043", with the date and time. The name and both subjects are in bold.

## TC-944 — Saving the same subject adds no line
Type: Playwright
Playwright: the subject is edited in place, and refused when it is empty or too long

Preconditions: TC-943 done

Steps:
1. Click "Edit", change nothing, and click "Save subject"

Expected: On screen: the subject is still "Refund for order 1043".
Not there: another line in the conversation.

## TC-945 — Pressing Save subject twice adds one line
Type: Playwright
Playwright: the subject is edited in place, and refused when it is empty or too long

Preconditions: TC-944 done

Steps:
1. Click "Edit" and type Refund for order 1044
2. Double-click "Save subject"

Expected: On screen: the subject says "Refund for order 1044". The conversation has one new line, "Priya Shah changed subject from Refund for order 1043 to Refund for order 1044".
Not there: that line twice.

## TC-946 — The reply box looks right
Type: Playwright
Playwright: an owner replies to a ticket, and pressing Send reply twice adds one reply

Preconditions: "Cannot print an invoice" is open

Steps:
1. Look at the bottom of the ticket
2. Open "Then set status to", then close it

Expected: On screen, from top to bottom:
- a switch with two halves: "Reply", with an arrow, chosen (violet letters on light grey), and "Internal note", with a lock
- "To", then "Sam Lee" in bold, and "Add CC" in violet
- an empty white box
- "Attach files" with a paperclip on the left. On the right: "Then set status to", with a menu on Pending, and "Send reply", violet
Step 2, on screen: New, Open, Pending, On-hold and Solved.
Not there: a line that says the reply won't be emailed.

## TC-947 — An empty reply is refused
Type: Playwright
Playwright: an owner replies to a ticket, and pressing Send reply twice adds one reply

Preconditions: TC-946 done

Steps:
1. Click "Send reply"

Expected: Message: "Enter a reply"
Where: under the box, in red, with a red circle and exclamation mark in front. The box has a thick red outline and the cursor.
Not there: anything new in the conversation.

## TC-948 — The message goes away once you type a reply
Type: Playwright
Playwright: an owner replies to a ticket, and pressing Send reply twice adds one reply

Preconditions: TC-947 done

Steps:
1. Type T in the box
2. Take the T out again

Expected: Step 1, goes away: "Enter a reply" and the red outline.

## TC-949 — A reply that is too long is refused
Type: Playwright
Playwright: an owner replies to a ticket, and pressing Send reply twice adds one reply

Preconditions: In your spare Google Sheet, type =REPT("m",20001) in a cell and copy that cell

Steps:
1. Paste into the reply box and click "Send reply"
2. Empty the box

Expected: Message: "Keep it under 20,000 characters"
Where: under the box, in red, with a red circle and exclamation mark in front. The box has a thick red outline and the cursor.
Stays the same: the long text is still in the box after step 1.
Not there: anything new in the conversation.

## TC-950 — Enter starts a new line and sends nothing
Type: Playwright
Playwright: an owner replies to a ticket, and pressing Send reply twice adds one reply

Preconditions: The reply box is empty

Steps:
1. Type Try the newest link. and press Enter
2. Type <b>It lasts an hour:</b> www.example.com/new.

Expected: On screen: both lines are in the box, one under the other.
Not there: a reply in the conversation.

## TC-951 — Switching to a note and back keeps the text
Type: Playwright
Playwright: an owner replies to a ticket, and pressing Send reply twice adds one reply

Preconditions: TC-950 done, and the text is still in the box

Steps:
1. Click "Internal note"
2. Click "Reply"

Expected: Steps 1 and 2, on screen: both lines are still in the box.
Step 2, on screen: the box is white again, and the button says "Send reply".

## TC-952 — Pressing Send reply twice sends one reply
Type: Playwright
Playwright: an owner replies to a ticket, and pressing Send reply twice adds one reply

Preconditions: TC-951 done, and the text is still in the box

Steps:
1. Double-click "Send reply"
2. Look in the inbox of you+sam

Expected: Step 1, on screen: the button turns grey and says "Sending reply". Then the conversation has one new white card with a thin edge: "Priya Shah" in bold, the date and time, a small round mark for its email, and your two lines. Under it: "Priya Shah changed status from New to Pending", with the date and time.
The box is empty again. "Status" and the badge in the list say Pending.
Step 2, email: one email with your two lines. (Area 14 checks what the email looks like.)
Not there: the same reply or email twice.

## TC-953 — A reply shows exactly as typed
Type: Playwright
Playwright: an owner replies to a ticket, and pressing Send reply twice adds one reply

Preconditions: TC-952 done

Steps:
1. Read your reply in the conversation

Expected: On screen, on two lines:
"Try the newest link."
"<b>It lasts an hour:</b> www.example.com/new."
www.example.com/new is violet and underlined; the full stop after it isn't.
Not there: "It lasts an hour:" in bold letters.

## TC-954 — A reply can't be changed or deleted
Type: Playwright
Playwright: an owner replies to a ticket, and pressing Send reply twice adds one reply

Preconditions: TC-953 done

Steps:
1. Move the mouse over your reply and over the customer's message
2. Reload the page

Expected: Step 1, on screen: neither has a button or menu to edit or delete it.
Step 2, on screen: the reply is still there, as you sent it.

## TC-955 — A reply sets the status you choose
Type: Playwright
Playwright: a reply sets the status chosen, and adds no line when the status stays the same

Preconditions: TC-954 done

Steps:
1. Type We are looking into it.
2. Choose On-hold in "Then set status to" and click "Send reply"

Expected: On screen: the reply, and under it "Priya Shah changed status from Pending to On-hold", with the date and time. "Status" says On-hold.
"Then set status to" is back on Pending, ready for the next reply.

## TC-956 — A reply that keeps the status adds no line about it
Type: Playwright
Playwright: a reply sets the status chosen, and adds no line when the status stays the same

Preconditions: TC-955 done

Steps:
1. Type Still looking.
2. Choose On-hold in "Then set status to" and click "Send reply"

Expected: On screen: the conversation ends with your reply "Still looking.".
Not there: a line "changed status from On-hold to On-hold".

## TC-957 — A solved ticket can be answered
Type: Playwright
Playwright: a reply sets the status chosen, and adds no line when the status stays the same

Preconditions: TC-956 done

Steps:
1. Choose Solved in "Status"
2. Type One more thing.
3. Leave "Then set status to" on Pending and click "Send reply"

Expected: On screen: the reply, and under it "Priya Shah changed status from Solved to Pending", with the date and time. The ticket is back in the list, first, with the blue "Pending" badge.

## TC-958 — A half-written reply stays with its own ticket
Type: Playwright
Playwright: a half-written reply stays with its ticket, and the reply box stays in sight while the conversation scrolls

Preconditions: "Cannot print an invoice" is open

Steps:
1. Type Not finished in the reply box, and don't send it
2. Click "Refund for order 1044" in the list
3. Click "Cannot print an invoice"
4. Empty the box

Expected: Step 2, on screen: the reply box of this ticket is empty.
Step 3, on screen: Not finished is still in the box of the first ticket.

## TC-959 — The reply box stays in sight while you read back
Type: Playwright
Playwright: a half-written reply stays with its ticket, and the reply box stays in sight while the conversation scrolls

Preconditions: "Cannot print an invoice" is open. Make the window low enough that the conversation doesn't fit

Steps:
1. Scroll the conversation up to the top and down to the end

Expected: On screen, all the time: the switch, the box and "Send reply" stay at the bottom of the ticket, while the subject, menus and conversation move behind them.

## TC-960 — A reply from an out-of-date tab isn't lost
Type: Playwright
Playwright: a reply that would set New, from a tab opened before the ticket left it, isn't sent, says why and keeps its text

Preconditions: Signed in at qa-tickets

Steps:
1. Click "New ticket" and create one for you+sam with the subject Two tabs and the message Hello
2. Copy its address and open it in a second tab as well
3. In the second tab, type A long answer in the reply box and choose New in "Then set status to"
4. In the first tab, choose Open in "Status"
5. In the second tab, click "Send reply"

Expected: Step 5, on screen: the ticket is still there, and says why the reply wasn't sent. (A ticket never goes back to New.)
Message: "This ticket is no longer New. Check the status and send again."
Where: under "Then set status to", in red, with a red circle and exclamation mark in front. The menu has a thick red outline and the cursor.
Stays the same: A long answer is still in the box.
Not there: "This page couldn't load", or an empty box.

## TC-961 — A note looks different from a reply before you send it
Type: Playwright
Playwright: an internal note looks different from a reply, isn't emailed and leaves the status alone

Preconditions: "Cannot print an invoice" is open

Steps:
1. Click "Internal note"
2. Click in the box

Expected: On screen: "Internal note" in the switch and the box under it turn light yellow. The button says "Add note", in violet.
Step 2, where: the box has a violet ring.
Goes away: "To", "Add CC" and "Then set status to".

## TC-962 — An empty note is refused
Type: Playwright
Playwright: an internal note looks different from a reply, isn't emailed and leaves the status alone

Preconditions: TC-961 done

Steps:
1. Click "Add note"

Expected: Message: "Enter a note"
Where: under the box, in red, with a red circle and exclamation mark in front. The box has a thick red outline and the cursor.
Not there: anything new in the conversation.

## TC-963 — A note that is too long is refused
Type: Playwright
Playwright: an internal note looks different from a reply, isn't emailed and leaves the status alone

Preconditions: TC-962 done. In your spare Google Sheet, type =REPT("m",20001) in a cell and copy that cell

Steps:
1. Paste into the box and click "Add note"

Expected: Message: "Keep it under 20,000 characters"
Where: under the box, in red, with a red circle and exclamation mark in front. The box has a thick red outline and the cursor.
Stays the same: the long text is still in the box.

## TC-964 — A note is added, and can't be confused with a reply
Type: Playwright
Playwright: an internal note looks different from a reply, isn't emailed and leaves the status alone

Preconditions: TC-963 done

Steps:
1. Replace the text with Known bug, fix on Friday.
2. Double-click "Add note"

Expected: On screen, at the end of the conversation and in sight: one light yellow card with a yellow edge. At its top "Internal note" in brown, with a lock. Then "Priya Shah" in bold, the date and time, and "Known bug, fix on Friday."
The box is empty again.
Not there: a mark for an email, or the note twice.

## TC-965 — A note leaves the status alone
Type: Playwright
Playwright: an internal note looks different from a reply, isn't emailed and leaves the status alone

Preconditions: TC-964 done

Steps:
1. Read "Status" and the end of the conversation

Expected: On screen: "Status" still says Pending. The note is the last thing in the conversation.
Not there: a new line "changed status".

## TC-966 — A note isn't emailed to the customer
Type: Playwright
Playwright: an internal note looks different from a reply, isn't emailed and leaves the status alone

Preconditions: TC-965 done

Steps:
1. Wait two minutes and look in the inbox of you+sam, and in its spam folder

Expected: Not there: any email with "Known bug, fix on Friday."

## TC-967 — A note moves the ticket to the top of the list
Type: Playwright
Playwright: an internal note looks different from a reply, isn't emailed and leaves the status alone

Preconditions: TC-966 done

Steps:
1. Click "Refund for order 1044" in the list
2. Click "Internal note", type Check with the bank and click "Add note"

Expected: On screen: "Refund for order 1044" is first in the list, with the time of now.

## TC-968 — Choosing another status leaves an open held message
Type: Playwright
Playwright: choosing another status while a held message is open leaves it and shows that list

Preconditions: Signed in at qa-tickets

Steps:
1. In a private window, go to https://qa-tickets.chatnow.help/contact
2. Type Tom in "First name", Baker in "Surname", you+tom in "Email", Where is my parcel in "Subject" and It was due on Monday. in "Message"
3. Tick "I'm not a robot" and click "Send request". Don't open the link in the email
4. In your normal window, click "Status: All" above the list and choose Held
5. Click "Where is my parcel"
6. Click "Status: Held" and choose New

Expected: Step 5, on screen: the message opens beside the list "Held".
Step 6, on screen: the message closes. The button says "Status: New", the list shows the new tickets, with the sample ticket among them, and beside it: "No ticket open."

## TC-969 — A ticket fills a phone's screen
Type: Playwright
Playwright: tickets fit a phone and a narrow window

Preconditions: Signed in at qa-tickets. Make the window as narrow as a phone, about 375 px

Steps:
1. Click "Inbox", then "Cannot print an invoice"
2. Click "Back to inbox"

Expected: Step 1, on screen: only the ticket, over the full width. "Back to inbox" is at its top. "Status", "Priority" and "Assignee" are under each other, as wide as the screen and easy to tap. The reply box is at the bottom, above the bar with "Inbox", "Customers" and "More". "Send reply" is as wide as the screen.
Step 2, on screen: only the list, over the full width.

## TC-970 — New ticket fills a phone's screen
Type: Playwright
Playwright: tickets fit a phone and a narrow window

Preconditions: TC-969 done, and the window is still narrow

Steps:
1. Click "New ticket"
2. Scroll to the end of the sheet
3. Click the X

Expected: Step 1, on screen: the sheet covers the whole screen.
Step 2, on screen: "Create ticket" is at the bottom, as wide as the sheet, with "Cancel" under it.
Step 3, on screen: the list.

## TC-971 — Nothing sticks out in a very narrow window
Type: Playwright
Playwright: tickets fit a phone and a narrow window

Preconditions: TC-970 done. Make the window as narrow as it goes, or zoom in until it is about 320 px wide

Steps:
1. Open "Cannot print an invoice"
2. Click "Edit", then "Cancel"
3. Click "Internal note", then "Reply"
4. Click "Back to inbox", then "New ticket"

Expected: On screen, every time: all text, fields and buttons are inside the window.
Not there: a bar to scroll sideways.

## TC-972 — Tickets are easy to read in dark mode
Type: Playwright
Playwright: tickets follow the device's dark mode

Preconditions: Set your computer to dark mode, and make the window wide again

Steps:
1. Open "Cannot print an invoice"
2. Click "Internal note"
3. Click "New ticket"
4. Close the sheet and set your computer back to light mode

Expected: Steps 1 to 3, on screen: dark backgrounds and light letters everywhere.
Step 1: the customer's message is on a slightly lighter violet-grey, your replies have a thin edge, and the note is dark yellow with a yellow edge, a lock and "Internal note".
Step 2: the box is dark yellow.
Step 3: the sheet and its fields are dark too.
Not there: a white box, or letters you can hardly read.

## TC-973 — A ticket can be created, changed and answered without a mouse
Type: Playwright
Playwright: a ticket is created, changed and answered with the keyboard alone

Preconditions: The inbox is open. Don't use the mouse. In Safari, first turn on Settings, Advanced, "Press Tab to highlight each item on a webpage"

Steps:
1. Press Tab until "New ticket" has a violet ring, and press Enter
2. Type you+sam, and with Tab and typing fill in the subject Keyboard only and the message Hello
3. Press Tab until you are on "Create ticket", and press Enter
4. With Tab, go to "Edit", press Enter, type Keyboard works and press Enter
5. With Tab, go to "Status", open it with Space (on Windows, Alt + down arrow), go to Open with the arrow keys and press Enter
6. Do the same for "Priority", with High, and for "Assignee", with Unassigned
7. With Tab, go to "Reply", press the right arrow key, go to the box with Tab, type Keyboard note, go to "Add note" with Tab and press Enter

Expected: On screen, all the time: what you are on has a violet ring.
Step 3: the ticket "Keyboard only" opens.
Step 4: the subject says "Keyboard works", and the ring is back on "Edit".
Step 5: the conversation has "Priya Shah changed status from New to Open", and the ring is still on "Status".
Step 6: the conversation has a line for each of the two changes, and the ring stays on the menu you just used.
Step 7: the switch moves to "Internal note", and one note is added.

## TC-974 — Tickets work on a real iPhone and a real Android phone
Type: Manual only
By hand because: only a real phone has its own keyboard and lists.

Preconditions: On each phone, sign in at https://qa-tickets.chatnow.help/sign-in with you+i1

Steps:
1. Tap "New ticket", and tap each field in turn
2. Create a ticket for you+sam with the subject From my phone and a message of two lines, the second one www.example.com. Tap that address once the ticket is open, then come back
3. Change "Status", "Priority" and "Assignee"
4. Tap "Edit", change the subject and tap "Save subject"
5. Tap the reply box and type a few lines. With the keyboard up, scroll the conversation, then tap "Internal note" and "Reply"
6. Tap "Send reply"
7. Tap "Back to inbox"

Expected: Step 1, on screen: "Customer email" brings up the keyboard with @. The page doesn't zoom in on any field.
Step 2, on screen: the ticket fills the screen, and the message keeps its two lines. www.example.com opens in a new tab.
Step 3, on screen: the phone's own list of choices opens. Each choice adds a line to the conversation.
Step 4, on screen: the page doesn't zoom in, and the new subject shows.
Step 5, on screen: the switch, the box and "Send reply" sit just above the keyboard, and the conversation moves behind them. Your text stays when you switch.
Step 6, on screen: one reply is added. When the keyboard closes, there is no empty gap at the bottom.
Step 7, on screen: the ticket is first in the list.
Not there: anything cut off, or the page moving sideways.

## TC-975 — A blind person can create a ticket
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: A Mac with VoiceOver on (press Cmd + F5; the same keys turn it off), and Safari signed in at qa-tickets

Steps:
1. Go to "New ticket" with Tab and press Space
2. Go to "Create ticket" with Tab and press Space
3. Type you+sam and wait two seconds
4. Press the Escape key

Expected: Step 1, you hear: "New ticket" and that it is a dialog, then "Customer email".
Step 2, you hear: "Customer email" again, that it is invalid, and "Enter a valid email address".
Step 3, you hear, by itself: "Known customer: Sam Lee".
Step 4, you hear: "New ticket", the button.

## TC-976 — A blind person can tell a note from a reply
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: TC-975 done, with VoiceOver on. "Cannot print an invoice" is open

Steps:
1. With Tab, go to "Reply" and press the right arrow key
2. Press Tab until you are in the box
3. Press Tab until you are on the button to add it
4. Press Ctrl + Option + left arrow until you are in the conversation, and go through its entries

Expected: Step 1, you hear: "Internal note", and that it is chosen.
Step 2, you hear: "Your internal note".
Step 3, you hear: "Add note".
Step 4, you hear: "Conversation" and that it is a list. A note starts with "Internal note"; a reply starts with your name.

## TC-977 — A New ticket sheet left with Back is there again after Forward
Type: Playwright
Playwright: New ticket is as it was left after Back and Forward, over a dimmed page, and still shuts

Preconditions: Sam Lee has a ticket "Where is my order?". Open Sam Lee's page, and click that ticket

Steps:
1. Click "New ticket" at the top of the list, and type tom@example.com, the name Tom Baker and the message Where is my parcel?
2. Press the browser's Back button, and click in the field "Name"
3. Press the browser's Forward button
4. Press the Escape key
5. Do steps 1 to 3 again, and click the X, "Close". Then once more, and click "Cancel"
6. Press Back, then Forward

Expected: Step 2, on screen: Sam Lee's page, without the sheet. The cursor is in "Name".
Step 3, on screen: the ticket "Where is my order?" is dimmed, with "New ticket" over it. Everything you typed is still there.
Step 3, not there: any part of the page drawn over the sheet.
Steps 4 and 5, on screen: the sheet shuts each time, and the ticket can be used.
Step 6, on screen: the ticket, without the sheet.

## TC-978 — A message about a name goes with the name
Type: Playwright
Playwright: a known customer is recognised in New ticket, and the priority and assignee chosen show in the list

Preconditions: TC-913 done: Sam Lee is a customer. The sheet "New ticket" is open, with nothing typed in it

Steps:
1. Type your you+kim address in "Customer email", wait a second and click "Create ticket"
2. Change the email to your you+sam address and wait a second
3. Change it back to your you+kim address and wait a second

Expected: Step 1, message: "Enter the customer's name", in red under "Customer name".
Step 2, goes away: the "Customer name" field.
Step 3: "Customer name" is back and empty, without the message or a red outline.

## TC-979 — The priority and assignee you chose stay after a message
Type: Playwright
Playwright: New ticket refuses what is missing or too long, and keeps what was typed

Preconditions: The sheet "New ticket" is open, with nothing typed in it

Steps:
1. Choose "Urgent" in "Priority" and "Unassigned" in "Assignee"
2. Click "Create ticket"
3. Click "Create ticket" again

Expected: Steps 2 and 3, on screen: the messages under the fields that are empty.
Steps 2 and 3, stays the same: "Priority" still says "Urgent", and "Assignee" still says "Unassigned".
