# Area 10: Inbox, search and the sample ticket
Release: R2 · Requirements: REQ-1001 to REQ-1010

The list of tickets that need work, its Status and Sort menus and its pages, the search box, and "Reply to a sample ticket", which opens once for a new owner.
The same rows are in the owner's test sheet, in the tab "Run – 10 Inbox and search", with the setup they start from.

Integration tests (`src/features/tickets/inbox-list.test.ts`, `inbox-page.test.ts` and `sample-ticket.test.ts`, `src/features/search/search.test.ts` and
`search-text.test.ts`) check what the rows leave to them: every sort's tie-break, also across pages, a customer without a name and a former staff
member; the sample ticket made once, even when asked twice at the same moment, and an inbox that opens without it when it can't be made; and which message a
search shows words from, accents, curly quotes, and deleted tickets that are never found.

- REQ-1001 (TC-1001, TC-1002, TC-1003, TC-1004, TC-1005, TC-1006, TC-1007, TC-1008, TC-1009, TC-1010, TC-1011, TC-1012, TC-1013, TC-1014): As a new owner, I want to try answering a customer on a sample ticket so that I know how it works before real tickets come in.
- REQ-1002 (TC-1015, TC-1016, TC-1017, TC-1018): As a support agent, I want the inbox to show what needs work so that I know what to do next.
- REQ-1003 (TC-1019, TC-1020, TC-1021, TC-1022): As a support agent, I want to see only the tickets with one status so that I can work through them.
- REQ-1004 (TC-1023, TC-1024, TC-1025, TC-1026, TC-1027, TC-1028, TC-1029): As a support agent, I want to choose the order of the list so that I see the most important tickets first.
- REQ-1005 (TC-1030, TC-1031, TC-1032): As a support agent, I want the address to remember my list so that I can come back to it or share it.
- REQ-1006 (TC-1033, TC-1034, TC-1035, TC-1036, TC-1037, TC-1038, TC-1039, TC-1040, TC-1041, TC-1042, TC-1043, TC-1044, TC-1045, TC-1046, TC-1047, TC-1048, TC-1049, TC-1050, TC-1051): As a support agent, I want to find any ticket or customer from one box so that I can answer someone quickly.
- REQ-1007 (TC-1052, TC-1053): As a support agent, I want an empty inbox to tell me why it is empty so that I don't think something is broken.
- REQ-1008 (TC-1054, TC-1055, TC-1056, TC-1057, TC-1058, TC-1059, TC-1060): As a support agent with many tickets, I want them 50 to a page so that the list stays quick and I can still reach every one.
- REQ-1009 (TC-1061, TC-1062, TC-1063, TC-1064, TC-1065, TC-1066): As a support agent, I want the inbox and its search to work on any device, and without a mouse, so that I can work wherever I am.
- REQ-1010 (TC-1067, TC-1068, TC-1069): As a blind support agent, I want to hear what the inbox shows so that I can work on my own.

## TC-1001 — The sample ticket's sheet opens by itself and looks right
Type: Playwright
Playwright: a new owner's inbox opens once with a sample ticket to reply to, and their own first ticket is #2

Preconditions: Setup done. In Window 1, qa-inbox is at "Step 3 of 3" with a size chosen

Steps:
1. Click "Go to your inbox"
2. Read the panel that opens on the right

Expected: On screen: the inbox, darkened, with a white panel over its right side. In the panel, from top to bottom:
- the title "Reply to a sample ticket", in bold, with a cross (close) at the far right
- "See how answering a customer works before real tickets come in. Write a reply and add it. Everything is saved on the ticket."
- a light purple-grey box with "Sample customer" in bold, and the date and time in grey. Then four paragraphs: "Hi, this is a sample message so you can try replying." / "I reset my password this morning, but the new one doesn't work: the sign-in page says my email or password is wrong. I've tried three times." / "Can you help me get back into my account?" / "Thanks". Under them, in small grey letters: "Added by ChatNow"
- "Reply", with a large empty box under it. The cursor is in the box
- a violet button, "Add reply", on the right
- at the bottom, under a thin line: "Close" and "Open ticket", both with a violet outline
Not there: a menu to choose a status.

## TC-1002 — An empty reply is refused
Type: Playwright
Playwright: a new owner's inbox opens once with a sample ticket to reply to, and their own first ticket is #2

Preconditions: TC-1001 done. The "Reply" box is empty

Steps:
1. Click "Add reply"

Expected: Message: "Enter a reply"
Where: just under the box, in red, with a red circle and exclamation mark in front. The box has a thick red outline, and the cursor is in it.
Stays the same: the panel is still open.

## TC-1003 — A reply of only spaces and empty lines is refused
Type: Playwright
Playwright: a new owner's inbox opens once with a sample ticket to reply to, and their own first ticket is #2

Preconditions: The panel is open

Steps:
1. Type three spaces in the box, press Enter, and type three more spaces
2. Click "Add reply"

Expected: Message: "Enter a reply"
Where: just under the box, in red, with a red circle and exclamation mark in front. The box has a thick red outline, and the cursor is in it.
Stays the same: the panel is still open.

## TC-1004 — The message goes away as soon as you type
Type: Playwright
Playwright: a new owner's inbox opens once with a sample ticket to reply to, and their own first ticket is #2

Preconditions: TC-1003 done, so "Enter a reply" shows

Steps:
1. Type the letter T in the box, without pressing the button

Expected: Goes away: "Enter a reply" and the thick red outline.

## TC-1005 — A reply that is too long is refused, and kept
Type: Playwright
Playwright: a new owner's inbox opens once with a sample ticket to reply to, and their own first ticket is #2

Preconditions: The panel is open. Copy a text of more than 20,000 characters, such as a very long web page

Steps:
1. Clear the box and paste the text in it
2. Click "Add reply"

Expected: Message: "Keep it under 20,000 characters"
Where: just under the box, in red, with a red circle and exclamation mark in front. The box has a thick red outline, and the cursor is in it.
Stays the same: your whole text is still in the box, and the panel is still open.

## TC-1006 — "Close" adds nothing
Type: Playwright
Playwright: a new owner's inbox opens once with a sample ticket to reply to, and their own first ticket is #2

Preconditions: The panel is open

Steps:
1. Clear the box and type Never added
2. Click "Close" at the bottom of the panel
3. Read the list on the left

Expected: Step 2, on screen: the panel is gone and the inbox isn't dark any more.
Step 3, on screen: one ticket. Its subject starts with "SAMPLE: Unable to sign in" and is cut short with …. On its right are the date and time. Under it: "#1 · Sample customer · Priya Shah", and the violet label "New". Under the list: "1–1 of 1".
On the right: "No ticket open." and "Choose one from the list."

## TC-1007 — The sheet never opens again
Type: Playwright
Playwright: a new owner's inbox opens once with a sample ticket to reply to, and their own first ticket is #2

Preconditions: TC-1006 done

Steps:
1. In Window 1, reload the page
2. Click the circle "PS" at the bottom left, then "Sign out"
3. Sign in with you+j1 and its password

Expected: Steps 1 and 3, on screen: the inbox with the one ticket.
Not there: the panel "Reply to a sample ticket".

## TC-1008 — The sample ticket is a real ticket, made by ChatNow
Type: Playwright
Playwright: a new owner's inbox opens once with a sample ticket to reply to, and their own first ticket is #2

Preconditions: TC-1007 done

Steps:
1. Click the ticket in the list

Expected: On screen, in the middle, from top to bottom:
- in small grey letters: "#1 · created", today's date, "by ChatNow"
- the title "SAMPLE: Unable to sign in after a password reset"
- three menus: Status "New", Priority "Normal", Assignee "Priya Shah"
- the message from "Sample customer", with "Added by ChatNow" under it
- in the middle, in small letters: "ChatNow created the ticket", with the date and time
On the right, under "Customer": "Sample customer" and sample.customer@example.com.
Not there: "Never added".

## TC-1009 — Your own first ticket is number 2
Type: Playwright
Playwright: a new owner's inbox opens once with a sample ticket to reply to, and their own first ticket is #2

Preconditions: TC-1008 done

Steps:
1. Click "New ticket"
2. Type sam@example.com as Customer email, and Sam Lee as Customer name
3. Type Broken lamp as Subject
4. Type as Customer's message: It arrived in pieces and I would like a refund.
5. Choose Unassigned as Assignee, and click "Create ticket"

Expected: On screen: the new ticket, with the title "Broken lamp". Above the title: "#2 · created", today's date, "by Priya Shah".

## TC-1010 — "Open ticket" opens the ticket and adds nothing
Type: Playwright
Playwright: "Open ticket" on the sample ticket's sheet opens the ticket and adds nothing

Preconditions: In Window 1, qa-inbox-three is at "Step 3 of 3" with a size chosen

Steps:
1. Click "Go to your inbox"
2. In the panel, type Not sent in the box
3. Click "Open ticket"
4. Click the browser's Back button

Expected: Step 3, on screen: the panel is gone. The ticket "SAMPLE: Unable to sign in after a password reset" is open, with Status "New". Under its title are only the customer's message and "ChatNow created the ticket".
Step 4, on screen: the inbox, with "No ticket open."
Not there: "Not sent", or the panel "Reply to a sample ticket" after step 4.

## TC-1011 — The sheet looks right in dark mode
Type: Playwright
Playwright: the sample ticket's sheet follows dark mode, and works with the keyboard alone

Preconditions: Your computer is switched to dark mode. In Window 2, qa-inbox-two is at "Step 3 of 3" with a size chosen

Steps:
1. Click "Go to your inbox"
2. Look at the panel

Expected: On screen: the panel is a dark purple-grey, on an almost black page. The title and the text are nearly white, and the date, the time and "Added by ChatNow" are light grey. The customer's message is in a slightly lighter box. "Add reply" is violet with white letters. "Close" and "Open ticket" have a light violet outline and letters.
All text is easy to read.
Not there: any white or light-coloured box.

## TC-1012 — The sheet works with the keyboard only, and Escape shuts it
Type: Playwright
Playwright: the sample ticket's sheet follows dark mode, and works with the keyboard alone

Preconditions: TC-1011 done, with the panel open and the cursor in the box

Steps:
1. Press Tab four times, and look where the outline is each time
2. Press Shift + Tab until the outline is on the cross at the top
3. Press Escape
4. Read the list, then switch your computer back to light mode

Expected: Step 1, on screen: a clear light violet outline goes to "Add reply", then "Open ticket", then "Close". The fourth time it leaves the panel's buttons, but it never goes to anything in the inbox behind the panel.
Step 2, on screen: the outline is round the cross.
Step 3, on screen: the panel is gone.
Step 4, on screen: one ticket, #1, still with the label "New".

## TC-1013 — The sheet fits a phone
Type: Manual only
By hand because: a real phone, its keyboard and how it zooms.

Preconditions: A phone in light mode, where qa-inbox-four is at "Step 3 of 3" with a size chosen

Steps:
1. Tap "Go to your inbox"
2. Scroll the panel to its end
3. Tap the "Reply" box, type Thanks for getting in touch. and press Return
4. Type Try the newest reset link.

Expected: Step 1, on screen: "Reply to a sample ticket" fills the whole screen.
Step 2, on screen: "Add reply" is as wide as the box. At the bottom, "Open ticket" and under it "Close" are as wide as the screen. All three can be tapped easily.
Steps 3 and 4: the page doesn't zoom in when you tap the box, and you can reach "Add reply" while the phone's keyboard is open. Nothing is cut off, and the page doesn't move sideways.

## TC-1014 — A double press on "Add reply" adds one reply and sets the ticket to Pending
Type: Playwright
Playwright: "Add reply" on the sample ticket, pressed twice on a phone, adds one reply and sets the ticket Pending

Preconditions: TC-1013 done, with the two lines in the box

Steps:
1. Tap "Add reply" twice, quickly
2. Read the ticket that opens

Expected: Step 1, on screen: the button turns grey and says "Adding reply" for a moment. Then the ticket "SAMPLE: Unable to sign in after a password reset" opens.
Step 2, on screen: Status is "Pending". Under the customer's message and "ChatNow created the ticket", there is one white box with "Priya Shah", the date and time, "Not emailed" and your two lines. Under that: "Priya Shah changed status from New to Pending", with the date and time.
Not there: a second reply.

## TC-1015 — A new ticket comes at the top of the list
Type: Playwright
Playwright: the inbox lists the tickets that need work, the last changed first, and shows which one is open

Preconditions: TC-1009 done. In Window 1, the inbox of qa-inbox is open

Steps:
1. Click "New ticket" and create a ticket for zoe@example.com, name Zoe Adams, Subject Can't sign in, message I forgot my password. Priority Urgent
2. Create one for ana@refunds.example, name Ana Diaz, Subject Where is my parcel, message I ordered 2 lamps and they never came. Priority High
3. Create one for ben@example.com, name Ben Ode, Subject Refund for order 1042, message Please pay me back. Priority Low
4. Read the list

Expected: On screen, from top to bottom: "Refund for order 1042", "Where is my parcel", "Can't sign in", "Broken lamp", "SAMPLE: Unable to sign in after a password reset". Under the list: "1–5 of 5".
Not there: "Previous" or "Next".

## TC-1016 — The list looks right
Type: Playwright
Playwright: the inbox lists the tickets that need work, the last changed first, and shows which one is open

Preconditions: TC-1015 done, in a window at least 1280 px wide

Steps:
1. Look at the part above the list
2. Look at the five tickets

Expected: Step 1, on screen, from top to bottom: "Inbox" in bold with the violet button "New ticket" on its right; a search box; two white buttons next to each other, "Status: All" and "Sort: Updated", each with a small arrow.
Step 2, on screen: every ticket has its subject in bold, with the date and time in grey on the right. A subject that is too long is cut short with ….
Under each subject in grey: "#5 · Ben Ode · Priya Shah", "#4 · Ana Diaz · Priya Shah", "#3 · Zoe Adams · Priya Shah", "#2 · Sam Lee · Unassigned", "#1 · Sample customer · Priya Shah". It may be cut short with ….
On the right of that line, each has a rounded violet label with a dot and "New". Before the label, #4 has one small arrow up and "High" in black, and #3 has a double arrow up and "Urgent" in red. The others have no priority there.

## TC-1017 — You can see which ticket is open
Type: Playwright
Playwright: the inbox lists the tickets that need work, the last changed first, and shows which one is open

Preconditions: TC-1016 done

Steps:
1. Click "Can't sign in" in the list
2. Click "Broken lamp" in the list

Expected: Step 1, on screen: "Can't sign in" opens in the middle. In the list, it has a light grey background and a violet bar on its left.
Step 2, on screen: "Broken lamp" opens, and now only that ticket has the grey background and the bar.
Stays the same: the order of the list. Opening a ticket doesn't move it.

## TC-1018 — A ticket you solve leaves the list, but stays open
Type: Playwright
Playwright: the inbox lists the tickets that need work, the last changed first, and shows which one is open

Preconditions: TC-1017 done

Steps:
1. Click "Refund for order 1042" in the list
2. Choose Solved as its Status
3. Read the list

Expected: Step 3, on screen: "Where is my parcel", "Can't sign in", "Broken lamp" and "SAMPLE: Unable to sign in after a password reset". Under the list: "1–4 of 4".
Stays the same: "Refund for order 1042" is still open in the middle, with Status "Solved".
Not there: "Refund for order 1042" in the list.

## TC-1019 — The Status menu has every choice
Type: Playwright
Playwright: an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list

Preconditions: TC-1018 done

Steps:
1. Click "Status: All"

Expected: On screen, a white menu under the button, from top to bottom: "All statuses" with a violet tick, "New", "Open", "Pending", "On-hold", "Solved", a thin line, "Deleted tickets", "Held".
Not there: a tick on any other choice.

## TC-1020 — The menu shuts without changing anything
Type: Playwright
Playwright: an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list

Preconditions: TC-1019 done, with the menu open

Steps:
1. Press Escape
2. Click "Status: All" again, then click the word "Inbox" above the search box

Expected: Both times, on screen: the menu is gone. The button still says "Status: All", and the list still has four tickets.

## TC-1021 — Each status shows only its own tickets
Type: Playwright
Playwright: an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list

Preconditions: TC-1020 done

Steps:
1. Open "Broken lamp" and choose Open as its Status
2. Open "Where is my parcel" and choose Pending as its Status
3. Click "Status: All" and choose "New"
4. Choose "Open" in that menu, then "Pending", then "Solved"
5. Choose "All statuses"

Expected: On screen, the button says what you chose, such as "Status: New", and the list has:
- New: "Can't sign in" and "SAMPLE: Unable to sign in after a password reset", each with a violet label
- Open: "Broken lamp", with a green label
- Pending: "Where is my parcel", with a blue label
- Solved: "Refund for order 1042", with a grey label. Under the list: "1–1 of 1"
- All statuses: "Where is my parcel", "Broken lamp", "Can't sign in" and "SAMPLE: Unable to sign in after a password reset", in this order. The button says "Status: All"
Not there: the solved ticket under "All statuses".

## TC-1022 — A status without tickets says so, and offers the way back
Type: Playwright
Playwright: an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list

Preconditions: TC-1021 done, with "Where is my parcel" open

Steps:
1. Choose "On-hold" in the Status menu
2. Click "Show all statuses"

Expected: Step 1, on screen, in the middle of the list's place: a small picture of an inbox in a light violet circle, "No On-hold tickets." in bold, and the button "Show all statuses" with a violet outline.
Step 2, on screen: the four tickets, and "Status: All".
Stays the same, both times: "Where is my parcel" is open in the middle.

## TC-1023 — The Sort menu has every choice
Type: Playwright
Playwright: an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list

Preconditions: TC-1022 done

Steps:
1. Click "Sort: Updated"

Expected: On screen, a white menu under the button, from top to bottom: "Updated, newest first" with a violet tick, "Priority, Urgent first", "Requester, A to Z", "Status, New to Solved", "Assignee, A to Z", "Number, newest first".

## TC-1024 — You can sort by priority
Type: Playwright
Playwright: an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list

Preconditions: TC-1023 done

Steps:
1. Choose "Priority, Urgent first"

Expected: On screen: the button says "Sort: Priority". From top to bottom: "Can't sign in" (Urgent), "Where is my parcel" (High), "Broken lamp", "SAMPLE: Unable to sign in after a password reset".

## TC-1025 — You can sort by the customer's name
Type: Playwright
Playwright: an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list

Preconditions: TC-1024 done

Steps:
1. Click "Sort: Priority" and choose "Requester, A to Z"

Expected: On screen: the button says "Sort: Requester". From top to bottom: "Where is my parcel" (Ana Diaz), "Broken lamp" (Sam Lee), "SAMPLE: Unable to sign in after a password reset" (Sample customer), "Can't sign in" (Zoe Adams).

## TC-1026 — You can sort by status
Type: Playwright
Playwright: an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list

Preconditions: TC-1025 done

Steps:
1. Click "Sort: Requester" and choose "Status, New to Solved"

Expected: On screen: the button says "Sort: Status". From top to bottom: "Can't sign in" (New), "SAMPLE: Unable to sign in after a password reset" (New), "Broken lamp" (Open), "Where is my parcel" (Pending).

## TC-1027 — You can sort by who has the ticket, with nobody's tickets first
Type: Playwright
Playwright: an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list

Preconditions: TC-1026 done

Steps:
1. Click "Sort: Status" and choose "Assignee, A to Z"

Expected: On screen: the button says "Sort: Assignee". From top to bottom: "Broken lamp" (Unassigned), "Where is my parcel", "Can't sign in", "SAMPLE: Unable to sign in after a password reset" (all Priya Shah, the highest number first).

## TC-1028 — You can sort by number
Type: Playwright
Playwright: an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list

Preconditions: TC-1027 done

Steps:
1. Click "Sort: Assignee" and choose "Number, newest first"

Expected: On screen: the button says "Sort: Number". From top to bottom: "Where is my parcel" (#4), "Can't sign in" (#3), "Broken lamp" (#2), "SAMPLE: Unable to sign in after a password reset" (#1).

## TC-1029 — A ticket you change goes to the top of "Updated"
Type: Playwright
Playwright: an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list

Preconditions: TC-1028 done

Steps:
1. Click "Sort: Number" and choose "Updated, newest first"
2. Click "Can't sign in", and choose High as its Priority

Expected: Step 1, on screen, from top to bottom: "Where is my parcel", "Broken lamp", "Can't sign in" and "SAMPLE: Unable to sign in after a password reset".
Step 2, on screen: "Can't sign in" moves to the top of the list by itself, now with one arrow and "High" in black. The other three keep their order.

## TC-1030 — A reload and a copied address show the same list and ticket
Type: Playwright
Playwright: an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list

Preconditions: TC-1029 done

Steps:
1. Choose "New" as Status and "Priority, Urgent first" as Sort
2. Click "SAMPLE: Unable to sign in after a password reset"
3. Reload the page
4. Copy the address, open a new tab in the same window, and paste it there. Close that tab when you have looked

Expected: Step 2: the address ends in ?status=new&sort=priority.
Steps 3 and 4, on screen: the buttons say "Status: New" and "Sort: Priority". The list has "Can't sign in", then "SAMPLE: Unable to sign in after a password reset". The sample ticket is open, and has the grey background and violet bar in the list.

## TC-1031 — The browser's Back button goes back to the list before
Type: Playwright
Playwright: an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list

Preconditions: TC-1030 done

Steps:
1. Choose "Pending" as Status
2. Click the browser's Back button

Expected: Step 1, on screen: one ticket, "Where is my parcel".
Step 2, on screen: "Status: New" and "Sort: Priority" again, with "Can't sign in" and "SAMPLE: Unable to sign in after a password reset".

## TC-1032 — An address with a mistake in it shows the normal list
Type: Playwright
Playwright: an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list

Preconditions: TC-1031 done

Steps:
1. Go to https://qa-inbox.chatnow.help/inbox?status=closed&sort=subject&page=two
2. Go to https://qa-inbox.chatnow.help/inbox?page=9

Expected: On screen, both times: "Status: All" and "Sort: Updated", with four tickets: "Can't sign in", "Where is my parcel", "Broken lamp", "SAMPLE: Unable to sign in after a password reset". Under the list: "1–4 of 4".
Not there: an error.

## TC-1033 — The search box looks right
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1032 done. Open "Where is my parcel", choose "Internal note" under the messages, type Check the lighthouse depot and click "Add note". Then go to https://qa-inbox.chatnow.help/inbox, choose "New" as Status and "Number, newest first" as Sort

Steps:
1. Look at the box above "Status: New"

Expected: On screen: a white box with a grey edge. In it: a magnifying glass, "Search tickets and customers" in grey, and at the right "⌘K" on a Mac, or "Ctrl K" on another computer.

## TC-1034 — The shortcut goes to the search box
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1033 done

Steps:
1. Click the word "Inbox" above the box
2. Press Cmd + K on a Mac, or Ctrl + K on another computer

Expected: On screen: the cursor is in the search box, which has a violet outline.
Not there: anything the browser itself does with these keys.

## TC-1035 — Results show while you type, in place of the list
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1034 done

Steps:
1. Type refund slowly, without pressing Enter
2. Read what is under the box

Expected: On screen, from top to bottom:
- "Tickets · 2", in small grey bold letters
- "Broken lamp", and under it "#2 · …would like a refund.", with "refund" in darker, bold letters. Its label is "Open"
- "Refund for order 1042", and under it "#5 · Ben Ode · Priya Shah". Its label is "Solved": a search looks in every status
- "Customers · 1", in small grey bold letters
- "Ana Diaz", and under it ana@refunds.example
In the box: "refund" and the violet words "Clear search" instead of the keys. The cursor stays in the box.
Goes away: "Status: New", "Sort: Number" and the list.
The address ends in ?status=new&sort=number&q=refund.

## TC-1036 — A ticket opens next to the results
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1035 done

Steps:
1. Click "Broken lamp" in the results

Expected: On screen: the ticket "Broken lamp" opens in the middle. In the results it has a light grey background and a violet bar on its left.
Stays the same: the results, and "refund" in the box.

## TC-1037 — A customer opens next to the results, also after a reload
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1036 done

Steps:
1. Click "Ana Diaz" in the results
2. Reload the page

Expected: Steps 1 and 2, on screen: Ana Diaz's page is open next to the results, with her ticket "Where is my parcel" on it. "Ana Diaz" has the grey background and violet bar in the results. The box still says "refund".
In the bar on the far left, the inbox picture is still the highlighted one, not the customers one.

## TC-1038 — The start of a word is enough for a ticket, and any part of a name or email for a customer
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1037 done

Steps:
1. Replace the search with REFU
2. Replace it with fund

Expected: Step 1, on screen: "Tickets · 2" with "Broken lamp" and "Refund for order 1042", and "Customers · 1" with "Ana Diaz". Capitals make no difference.
Step 2, on screen: only "Customers · 1" with "Ana Diaz", because of her address, ana@refunds.example.
Not there in step 2: "Tickets".

## TC-1039 — Internal notes are searched too
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1038 done

Steps:
1. Replace the search with depot light

Expected: On screen: "Tickets · 1" with "Where is my parcel". Under it: "#4 · Check the lighthouse depot", with "lighthouse" and "depot" in darker, bold letters.
Not there: "Customers".

## TC-1040 — A ticket needs every word, wherever each one is
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1039 done

Steps:
1. Replace the search with parcel lamp
2. Replace it with parcel pieces

Expected: Step 1, on screen: "Tickets · 1" with "Where is my parcel": one word is in its subject and the other in its message. Under it: "#4 · I ordered 2 lamps and they never came." (it may be cut short), with "lamps" in darker, bold letters.
Not there in step 1: "Broken lamp", which has only one of the words.
Step 2, on screen: No tickets or customers match "parcel pieces".

## TC-1041 — A number finds that ticket first
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1040 done

Steps:
1. Replace the search with 2
2. Replace it with #2

Expected: On screen, both times: "Tickets · 2". First "Broken lamp", with "#2 · Sam Lee · Unassigned" under it. Then "Where is my parcel", because its message has a 2: "#4 · I ordered 2 lamps and they never came.", with the 2 in darker, bold letters.

## TC-1042 — A customer is found by name or email
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1041 done

Steps:
1. Replace the search with lee
2. Replace it with sam@example

Expected: On screen, both times: only "Customers · 1" with "Sam Lee", and sam@example.com under it.
Not there: "Tickets".

## TC-1043 — A search that finds nothing says so, also with odd characters
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1042 done

Steps:
1. Replace the search with 100% "off" _'\

Expected: On screen, in the middle of the list's place: a small picture of an inbox in a light violet circle. Then, in bold: No tickets or customers match "100% "off" _'\". Under it, the button "Clear search" with a violet outline.
Not there: an error.

## TC-1044 — "Clear search" under that message brings back the list as it was
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1043 done

Steps:
1. Click "Clear search" under the message, not the one in the box

Expected: On screen: "Status: New" and "Sort: Number", with "Can't sign in" and "SAMPLE: Unable to sign in after a password reset" under them. The search box is empty.

## TC-1045 — The browser's Back button shows the search again
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1044 done

Steps:
1. Click the browser's Back button

Expected: On screen: the box says 100% "off" _'\ again, with the message under it.

## TC-1046 — "Clear search" in the box brings back the list, ready for the next search
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1045 done

Steps:
1. Click "Clear search" at the right end of the box

Expected: On screen: "Status: New" and "Sort: Number", with "Can't sign in" and "SAMPLE: Unable to sign in after a password reset" under them. The box is empty, and the cursor is in it.

## TC-1047 — Deleting what you typed brings back the list too
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1046 done

Steps:
1. Type lamp and wait for the results
2. Delete the four letters with the Backspace key

Expected: Step 1, on screen: "Tickets · 2", with "Where is my parcel" and "Broken lamp".
Step 2, on screen: "Status: New" and "Sort: Number", with their two tickets.

## TC-1048 — The same search works on the Customers page
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1047 done

Steps:
1. In the bar on the far left, click the customers picture
2. Type LAMP in the box above the list
3. Replace it with sam@example
4. Click "Sam Lee" in the results

Expected: Step 2, on screen: "Tickets · 2", with "Where is my parcel" and "Broken lamp".
Step 3, on screen: "Customers · 1", with "Sam Lee".
Step 4, on screen: Sam Lee's page opens next to the results. In the bar on the far left, the customers picture is the highlighted one.

## TC-1049 — A ticket found on the Customers page opens in the inbox
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1048 done

Steps:
1. Replace the search with lamp
2. Click "Broken lamp" in the results

Expected: On screen: the inbox, with the ticket "Broken lamp" open next to the results. The box still says "lamp". In the bar on the far left, the inbox picture is the highlighted one.

## TC-1050 — The box takes no more than 200 characters
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: TC-1049 done. Copy any text of more than 200 characters, such as a long paragraph

Steps:
1. Clear the box and paste the text in it
2. Press the End key (Cmd + right arrow on a Mac) and read the end of what is in the box
3. Click "Clear search" in the box

Expected: Step 2, on screen: the box has only the first 200 characters of your text.
Not there: an error.

## TC-1051 — A search never finds another helpdesk's tickets or customers
Type: Playwright
Playwright: a helpdesk finds nothing of another one's, and says when every ticket is solved or there are none

Preconditions: TC-1050 done. In Window 2, the inbox of qa-inbox-two is open

Steps:
1. Type lamp in the search box
2. Replace it with sam@example.com
3. Click "Clear search" in the box

Expected: Step 1, on screen: No tickets or customers match "lamp".
Step 2, on screen: No tickets or customers match "sam@example.com".

## TC-1052 — The inbox says when every ticket is solved
Type: Playwright
Playwright: a helpdesk finds nothing of another one's, and says when every ticket is solved or there are none

Preconditions: TC-1051 done. In Window 2, qa-inbox-two has only the sample ticket

Steps:
1. Open the sample ticket and choose Solved as its Status
2. Read the list's place
3. Choose "Solved" in the Status menu

Expected: Step 2, on screen: a small picture of an inbox in a light violet circle, "Every ticket is solved." in bold, "Choose Solved in Status to see them." in grey, and a second violet button "New ticket".
Step 3, on screen: the sample ticket, with the grey label "Solved".

## TC-1053 — The inbox says when there are no tickets at all
Type: Playwright
Playwright: a helpdesk finds nothing of another one's, and says when every ticket is solved or there are none

Preconditions: TC-1052 done, with the sample ticket open

Steps:
1. Click "Delete" at the top right of the ticket
2. Choose "All statuses" in the Status menu
3. Choose "On-hold" in the Status menu

Expected: Steps 2 and 3, on screen, in the list's place: a small picture of an inbox in a light violet circle, "No tickets yet." in bold, "When customers get in touch, their requests appear here." in grey, and a second violet button "New ticket".

## TC-1054 — The list shows 50 tickets, and says how many there are
Type: Playwright
Playwright: the inbox shows 50 tickets to a page in the sort's order, and a search its first 50

Preconditions: TC-1010 done. In Window 1, in qa-inbox-three, make 51 tickets for kate@example.com, name Kate Long, all with the message Where is the lighthouse? Call them Question 1, Question 2 and so on. Give Question 51 the Priority Low

Steps:
1. Go to https://qa-inbox-three.chatnow.help/inbox
2. Scroll the list to its end

Expected: On screen: 50 tickets, from "Question 51" down to "Question 2". Under the list, always in view: "1–50 of 52" and the button "Next" with a violet outline.
Not there: "Previous".

## TC-1055 — "Next" and "Previous" go through the pages
Type: Playwright
Playwright: the inbox shows 50 tickets to a page in the sort's order, and a search its first 50

Preconditions: TC-1054 done

Steps:
1. Click "Next"
2. Click "Previous"

Expected: Step 1, on screen: "Question 1" and "SAMPLE: Unable to sign in after a password reset". Under the list: "51–52 of 52" and "Previous". There is no "Next". The address ends in ?page=2.
Step 2, on screen: the first 50 tickets again, with "1–50 of 52" and "Next".

## TC-1056 — A sort goes on from one page to the next
Type: Playwright
Playwright: the inbox shows 50 tickets to a page in the sort's order, and a search its first 50

Preconditions: TC-1055 done

Steps:
1. Choose "Priority, Urgent first" as Sort
2. Click "Next"

Expected: Step 1, on screen: from "Question 50" down to "Question 1". "Question 51" isn't on this page.
Step 2, on screen: "SAMPLE: Unable to sign in after a password reset", then "Question 51", which has the lowest priority.

## TC-1057 — A reload stays on the second page, with the ticket open
Type: Playwright
Playwright: the inbox shows 50 tickets to a page in the sort's order, and a search its first 50

Preconditions: TC-1056 done

Steps:
1. Click "Question 51"
2. Reload the page

Expected: Step 2, on screen: "51–52 of 52" and "Sort: Priority", with the same two tickets. "Question 51" is open, and has the grey background and violet bar in the list.

## TC-1058 — Choosing a status goes back to the first page
Type: Playwright
Playwright: the inbox shows 50 tickets to a page in the sort's order, and a search its first 50

Preconditions: TC-1057 done, on the second page

Steps:
1. Choose "New" as Status

Expected: On screen: "Status: New", with "1–50 of 52" under the list. The address has no "page" in it.
Stays the same: "Sort: Priority", and "Question 51" is still open.

## TC-1059 — A page that doesn't exist shows the last one
Type: Playwright
Playwright: the inbox shows 50 tickets to a page in the sort's order, and a search its first 50

Preconditions: TC-1058 done

Steps:
1. Go to https://qa-inbox-three.chatnow.help/inbox?page=9

Expected: On screen: "Question 1" and "SAMPLE: Unable to sign in after a password reset", with "51–52 of 52" and "Previous".
Not there: an error, or an empty list.

## TC-1060 — A search shows its first 50 results, and how to find fewer
Type: Playwright
Playwright: the inbox shows 50 tickets to a page in the sort's order, and a search its first 50

Preconditions: TC-1059 done

Steps:
1. Type lighthouse in the search box and scroll to the end of the results
2. Type a space and 51 after it

Expected: Step 1, on screen: "Tickets · 51" at the top, then 50 tickets, from "Question 51" down to "Question 2". Under them, in small grey letters: "Showing the first 50. Add a word to narrow it down."
Step 2, on screen: "Tickets · 1", with "Question 51".
Goes away in step 2: "Showing the first 50. Add a word to narrow it down."

## TC-1061 — The inbox and the search look right in dark mode
Type: Playwright
Playwright: the inbox and its search follow dark mode, work with the keyboard alone, and fit a narrow window

Preconditions: TC-1050 done. Your computer is switched to dark mode. In Window 1, open https://qa-inbox.chatnow.help/inbox

Steps:
1. Look at the list, and click "Status: All"
2. Press Escape, and type refund in the search box
3. Click "Broken lamp" in the results
4. Click "Clear search" in the box, then switch back to light mode

Expected: On screen, every time: an almost black page with dark purple-grey parts. Subjects and names are nearly white, and the smaller text is light grey. In the results, "refund" is nearly white and bold. The open ticket has a slightly lighter background and a light violet bar. The labels are dark, with light letters and a thin light edge. "Clear search" is light violet. The menu has a thin edge.
All text is easy to read.
Not there: any white or light-coloured box.

## TC-1062 — The menus work with the keyboard only
Type: Playwright
Playwright: the inbox and its search follow dark mode, work with the keyboard alone, and fit a narrow window

Preconditions: TC-1061 done, in light mode, at https://qa-inbox.chatnow.help/inbox. In Safari, first turn on Settings, Advanced, "Press Tab to highlight each item on a webpage"

Steps:
1. Press Tab until the outline is on "Status: All", and press Enter
2. Press the down arrow key three times, and Enter
3. Press Tab once. Press the down arrow key, then End, then Enter
4. Hold Shift and press Tab once. Press Enter, then Escape
5. Press Enter, then Tab

Expected: Step 1, on screen: a clear violet outline round the button. Enter opens the menu, with the outline on "All statuses".
Step 2, on screen: the outline moves down one choice at a time. Enter on "Pending" shuts the menu, and the button says "Status: Pending", with the outline back on it. The list has "Where is my parcel".
Step 3, on screen: Tab moves the outline to "Sort: Updated". Its menu opens, and the outline goes to the last choice. The button then says "Sort: Number", with the outline back on it.
Steps 4 and 5, on screen: the menu shuts, the outline is back on "Status: Pending", and nothing else has changed.

## TC-1063 — You can search and open a result with the keyboard only
Type: Playwright
Playwright: the inbox and its search follow dark mode, work with the keyboard alone, and fit a narrow window

Preconditions: TC-1062 done

Steps:
1. Press Cmd + K on a Mac, or Ctrl + K on another computer, and type refund
2. Press Tab twice
3. Press Enter

Expected: Step 2, on screen: the violet outline goes to "Clear search", then to the first result, "Broken lamp".
Step 3, on screen: the ticket "Broken lamp" opens, and the results stay.

## TC-1064 — The inbox fits a narrow window
Type: Playwright
Playwright: the inbox and its search follow dark mode, work with the keyboard alone, and fit a narrow window

Preconditions: TC-1063 done, with "Broken lamp" open next to the results

Steps:
1. Make the window as narrow as it goes, and zoom in until it looks like a phone's screen (Cmd and +, or Ctrl and +)
2. Click "Back to inbox"
3. Click "Clear search" in the box, then click the Status button and the Sort button in turn
4. Zoom back to 100% (Cmd and 0, or Ctrl and 0) and make the window wide again

Expected: Step 1, on screen: only the ticket, with "Back to inbox" at the top. "Inbox", "Customers" and "More" are in a bar at the bottom.
Step 2, on screen: the results for "refund" again, over the whole width. The box doesn't show "⌘K" or "Ctrl K".
Step 3, on screen: the two buttons are next to each other, and each menu opens inside the window. In a very narrow window "Sort: Updated" may be cut short with ….
Nothing else is cut off, and the page doesn't move sideways.

## TC-1065 — The menus work on a phone
Type: Manual only
By hand because: how it looks and taps on a real phone.

Preconditions: TC-1014 done. A phone in light mode, with qa-inbox-four open

Steps:
1. Tap "Back to inbox"
2. Tap "Status: All" and choose "Pending"
3. Tap "Sort: Updated" and choose "Requester, A to Z"
4. Tap the sample ticket, then "Back to inbox"

Expected: Steps 2 and 3, on screen: each menu opens under its button, with the whole menu on the screen and choices that are easy to tap.
Step 4, on screen: the same list again, with "Status: Pending" and "Sort: Requester".
Nothing is cut off, and the page doesn't move sideways.

## TC-1066 — The search works on a phone
Type: Manual only
By hand because: a real phone's keyboard, and how it zooms.

Preconditions: TC-1065 done

Steps:
1. Tap the search box and type password
2. Tap the search key on the phone's keyboard
3. Tap the sample ticket, then "Back to inbox"
4. Tap "Clear search" in the box

Expected: Step 1, on screen: the page doesn't zoom in, and the box doesn't show "⌘K" or "Ctrl K". The phone's keyboard has a search key.
Step 2, on screen: "Tickets · 1", with the sample ticket.
Step 3, on screen: the results again, with "password" in the box.
Step 4, on screen: the list, with "Status: Pending" and "Sort: Requester".

## TC-1067 — A blind person can answer the sample ticket
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: A Mac with VoiceOver on (press Cmd + F5; the same keys turn it off). In Safari, qa-inbox-five is at "Step 3 of 3" with a size chosen

Steps:
1. Press Space on "Go to your inbox" and listen
2. Go to "Add reply" with Tab and press Space
3. Type Hello and go to "Add reply" with Tab again, then press Space

Expected: Step 1, you hear: "Reply to a sample ticket", and that you are in a box to type in, called "Reply".
Step 2, you hear: "Enter a reply", and that you are back in the box.
Step 3, on screen: the ticket "SAMPLE: Unable to sign in after a password reset", with your reply.

## TC-1068 — A blind person can use the menus
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: TC-1067 done, with VoiceOver on. In Safari, sign in at https://qa-inbox.chatnow.help/sign-in with you+j1, and close no panel: none opens

Steps:
1. Press Tab until you reach "Status: All", and press Space
2. Press the down arrow key three times
3. Press Enter

Expected: Step 1, you hear: "Status: All" and that it opens a menu. Then "All statuses", and that it is chosen.
Step 2, you hear: "New", "Open" and "Pending", one at a time.
Step 3, on screen: "Status: Pending", with "Where is my parcel".

## TC-1069 — A blind person hears how much a search found
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: TC-1068 done, with VoiceOver on

Steps:
1. Press Cmd + K
2. Type refund and wait
3. Delete it, type zzzz and wait
4. Turn VoiceOver off

Expected: Step 1, you hear: "Search tickets and customers".
Step 2, you hear, without moving: "2 tickets and 1 customer found".
Step 3, you hear, without moving: "No tickets or customers found".
