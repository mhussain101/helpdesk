# Area 8: Customers
Release: R2 to R3c · Requirements: REQ-801 to REQ-812

The Customers list, "New customer", a customer's page with their details and tickets, the pane "Customer" beside a ticket, and "Change customer".
The same rows are in the owner's test sheet, in the tab "Run – 08 Customers", with the setup they start from.

Integration tests (`src/features/customers/customers.test.ts`, `src/features/tickets/ticket-customer.test.ts`) check what nobody can see or make by
hand: customers saved without a name before names were required, two requests racing to add the same email, the same email in two workspaces,
and requests with another workspace's customer or ticket.

- REQ-801 (TC-801): As a support agent, I want a list of our customers so that I can see who we help.
- REQ-802 (TC-802, TC-803, TC-804, TC-805, TC-806, TC-807, TC-808, TC-809, TC-810, TC-811, TC-812, TC-813, TC-814, TC-815): As a support agent, I want to add a customer so that I have their details before they write.
- REQ-803 (TC-816, TC-817): As a support agent, I want the list in order of name, and to keep my place in it, so that I find someone quickly.
- REQ-804 (TC-818, TC-819, TC-820, TC-821, TC-822, TC-823, TC-824, TC-825, TC-865, TC-866, TC-867, TC-868): As a support agent, I want to see and correct a customer's details so that they stay right.
- REQ-805 (TC-826, TC-827, TC-828, TC-829): As a support agent, I want to use a customer's email address elsewhere so that I don't have to type it over.
- REQ-806 (TC-830, TC-831, TC-832, TC-833, TC-834): As a support agent, I want to see all of a customer's tickets in one place so that I know their history.
- REQ-807 (TC-835, TC-836, TC-837, TC-838, TC-863): As a support agent, I want to see who is asking while I answer so that I don't have to look them up.
- REQ-808 (TC-839, TC-840, TC-841, TC-842, TC-843, TC-844, TC-845, TC-846, TC-847, TC-848): As a support agent, I want to move a ticket to the right customer so that it isn't under the wrong name.
- REQ-809 (TC-849, TC-850, TC-851): As a business, I want nobody else to see my customers so that their details stay private.
- REQ-810 (TC-852, TC-853, TC-854, TC-855, TC-856, TC-857, TC-858, TC-864): As a support agent, I want customers to work on any device so that I can help from anywhere.
- REQ-811 (TC-859, TC-860, TC-861): As a blind person, I want to hear each field, choice and mistake so that I can look after customers on my own.
- REQ-812 (TC-862): As a business with many customers, I want the list in pages so that it stays quick to use.

## TC-801 — The Customers page looks right
Type: Playwright
Playwright: Customers starts with the sample customer, and leaving New customer saves nothing

Preconditions: Setup done

Steps:
1. In Window 1, click the icon with two people, under the inbox icon at the far left
2. Read the page and the browser tab

Expected: On screen, at the far left: the icon with two people is violet on light grey, with a violet bar at its left edge.
On screen, in the left pane, from top to bottom:
- the title "Customers", and the violet button "New customer"
- the box "Search tickets and customers"
- one customer: "Sample customer" in bold, with "sample.customer@example.com" in grey under it
- at the bottom, in small grey letters: "1–1 of 1"
On screen, in the right pane: "No customer open." and "Choose one from the list."
Browser tab: "Customers · ChatNow".
Not there: the buttons "Previous" and "Next".

## TC-802 — "New customer" looks right
Type: Playwright
Playwright: Customers starts with the sample customer, and leaving New customer saves nothing

Preconditions: TC-801 done

Steps:
1. Click "New customer"
2. Look at the panel that opens

Expected: Where: a white panel from the right edge, over the page, which is dimmed.
On screen, from top to bottom:
- the title "New customer", and a cross at the top right
- "Email", empty, with the cursor in it
- "Name", empty
- "Phone", with "Optional" in grey at the far right: a box with the flag and the code of the country you are in, such as "+44", and next to it an empty field
- at the bottom, "Cancel" with a violet outline and "Add customer" in violet

## TC-803 — Leaving "New customer" saves nothing
Type: Playwright
Playwright: Customers starts with the sample customer, and leaving New customer saves nothing

Preconditions: TC-802 done, with "New customer" open

Steps:
1. Type nobody@example.com as Email and Nobody as Name, and click "Cancel"
2. Click "New customer" again, type the same, and press Escape
3. Click "New customer" again, type the same, and click the cross at the top right
4. Click "New customer" again

Expected: Steps 1 to 3, on screen, each time: the panel shuts, and the list still has only "Sample customer".
Step 4, on screen: the panel opens with every field empty.

## TC-804 — An email and a name are needed
Type: Playwright
Playwright: New customer refuses each bad field under itself, with the cursor in the first

Preconditions: TC-803 done, with "New customer" open and empty

Steps:
1. Click "Add customer"
2. Type the letter p, without clicking anywhere first

Expected: Message under "Email": "Enter a valid email address"
Message under "Name": "Enter a name"
Where: each just under its field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Step 2, on screen: the p is in "Email".
Not there: a message under "Phone".
Stays the same: the panel is still open.

## TC-805 — An email address without an @ is refused
Type: Playwright
Playwright: New customer refuses each bad field under itself, with the cursor in the first

Preconditions: TC-804 done

Steps:
1. Replace what is in Email with priya-at-example.com
2. Type Priya Shah as Name
3. Click "Add customer"

Expected: Message: "Enter a valid email address"
Where: just under "Email", in red, with a red circle and exclamation mark in front. The field has a thick red outline. The cursor is in it.
Stays the same: "Email" and "Name" still have what you typed.
Goes away: the message under "Name".

## TC-806 — A name of only spaces is refused
Type: Playwright
Playwright: New customer refuses each bad field under itself, with the cursor in the first

Preconditions: TC-805 done

Steps:
1. Replace what is in Email with priya@example.com
2. Clear Name and type three spaces in it
3. Click "Add customer"

Expected: Message: "Enter a name"
Where: just under "Name", in red, with a red circle and exclamation mark in front. The field has a thick red outline. The cursor is in it.
Stays the same: "Email" still says priya@example.com, and has no message now.

## TC-807 — A name of 102 characters is refused
Type: Playwright
Playwright: New customer refuses each bad field under itself, with the cursor in the first

Preconditions: TC-806 done

Steps:
1. Clear Name and type exactly: Maximilian Alexander Bartholomew Christopher Edward Montgomery Fitzgerald Wellington-Smythe of Hartley
2. Click "Add customer"

Expected: Message: "Use 100 characters or fewer"
Where: just under "Name", in red, with a red circle and exclamation mark in front. The field has a thick red outline. The cursor is in it.
Stays the same: both fields still have what you typed.
(101 characters are still accepted, on purpose: see TC-815.)

## TC-808 — A phone number that can't be right is refused
Type: Playwright
Playwright: New customer refuses each bad field under itself, with the cursor in the first

Preconditions: TC-807 done

Steps:
1. Replace Name with Priya Shah
2. Type 12345 as the phone number
3. Click "Add customer"

Expected: Message: "Enter a valid phone number"
Where: just under "Phone", in red, with a red circle and exclamation mark in front. The field has a thick red outline. The cursor is in it.
Stays the same: the three fields still have what you typed.
Goes away: the message under "Name".

## TC-809 — A message goes away as soon as you change its field
Type: Playwright
Playwright: New customer refuses each bad field under itself, with the cursor in the first

Preconditions: TC-808 done. Clear Email and Name and click "Add customer", so that all three fields have a message

Steps:
1. Type one letter in Name, without pressing the button
2. Type one more digit in the phone number

Expected: Step 1, goes away: "Enter a name" and the red outline of that field.
Step 1, stays the same: the messages under "Email" and "Phone", with their red outlines.
Step 2, goes away: "Enter a valid phone number" and the red outline of that field.

## TC-810 — The country you chose stays after a mistake
Type: Playwright
Playwright: New customer refuses each bad field under itself, with the cursor in the first

Preconditions: Click "Cancel", and then "New customer", so that every field is empty

Steps:
1. Click the box with the flag and choose "Germany (+49)"
2. Type 030 1234567 as the phone number
3. Click "Add customer"

Expected: Message under "Email": "Enter a valid email address"
Message under "Name": "Enter a name"
Stays the same: the German flag, "+49" and 030 1234567.

## TC-811 — Adding a customer opens their page
Type: Playwright
Playwright: a customer is added once, another with the same email is refused, and the list is in order of name

Preconditions: Click "Cancel", and then "New customer", so that every field is empty

Steps:
1. Type Priya@Example.com as Email
2. Type Priya Shah as Name, with two spaces before it
3. Choose "United Kingdom (+44)" and type +44 20 7946 0000 as the number
4. Click "Add customer"

Expected: On screen: the button turns grey and says "Adding customer" for a moment. Then the panel shuts.
On screen, in the right pane: the large title "Priya Shah", with "priya@example.com" in small letters under it. The phone number says "020 7946 0000", next to the British flag and "+44".
On screen, in the list: "Priya Shah" is there, above "Sample customer", on light grey with a violet bar at its left edge. The bottom says "1–2 of 2".

## TC-812 — A double click adds a customer only once
Type: Playwright
Playwright: a customer is added once, another with the same email is refused, and the list is in order of name

Preconditions: TC-811 done

Steps:
1. Click "New customer"
2. Type sam@example.com as Email and Sam Lee as Name
3. Click "Add customer" twice, as fast as you can

Expected: On screen: the panel shuts and Sam Lee's page opens. "Sam Lee" is in the list once, and the bottom says "1–3 of 3".

## TC-813 — An email address another customer has is refused
Type: Playwright
Playwright: a customer is added once, another with the same email is refused, and the list is in order of name

Preconditions: TC-812 done

Steps:
1. Click "New customer"
2. Type PRIYA@EXAMPLE.COM as Email and Someone Else as Name
3. Click "Add customer"

Expected: Message: "Another customer has that email. Open customer"
Where: just under "Email", in red, with a red circle and exclamation mark in front. The field has a thick red outline. The cursor is in it. "Open customer" is a violet, underlined link.
Stays the same: both fields still have what you typed.

## TC-814 — The message's link opens the customer who has that address
Type: Playwright
Playwright: a customer is added once, another with the same email is refused, and the list is in order of name

Preconditions: TC-813 done

Steps:
1. Click "Open customer" in the message

Expected: On screen: the panel shuts, and Priya Shah's page opens. "Priya Shah" is on light grey in the list.
Stays the same: the bottom of the list says "1–3 of 3".

## TC-815 — A name of 101 characters is accepted and fits
Type: Playwright
Playwright: a customer is added once, another with the same email is refused, and the list is in order of name

Preconditions: TC-814 done

Steps:
1. Click "New customer"
2. Type long@example.com as Email
3. Type exactly this as Name: Maximilian Alexander Bartholomew Christopher Edward Montgomery Fitzgerald Wellington-Smythe of Hartle
4. Click "Add customer"

Expected: On screen, in the right pane: the whole name as the title, over several lines, inside the pane.
On screen, in the list: the start of the name on one line, cut off with "…".
The page doesn't move sideways.

## TC-816 — The list is in order of name
Type: Playwright
Playwright: a customer is added once, another with the same email is refused, and the list is in order of name

Preconditions: TC-815 done

Steps:
1. Click "New customer"
2. Type zed@example.com as Email
3. Type aaron cole as Name, in small letters
4. Click "Add customer"

Expected: On screen, in the list, from top to bottom: "aaron cole", "Maximilian Alexander …", "Priya Shah", "Sam Lee", "Sample customer". The bottom says "1–5 of 5".

## TC-817 — Back and reload keep your place
Type: Playwright
Playwright: a customer is added once, another with the same email is refused, and the list is in order of name

Preconditions: TC-816 done, with aaron cole's page open

Steps:
1. Click "Priya Shah" in the list
2. Press the browser's Back button
3. Reload the page

Expected: Step 1, on screen: Priya Shah's page.
Steps 2 and 3, on screen: aaron cole's page, and "aaron cole" on light grey in the list.

## TC-818 — A customer's page looks right
Type: Playwright
Playwright: a customer's page shows who they are, refuses bad details and saves good ones

Preconditions: TC-817 done

Steps:
1. Click "Priya Shah" in the list
2. Read the right pane

Expected: On screen, from top to bottom:
- in small grey letters "Customer since" and the day you added them, such as "31 Dec", and at the far right the button "Suspend customer", with a red outline
- the large title "Priya Shah"
- "priya@example.com", with a small arrow down
- the heading "Details", with "Name" (Priya Shah), "Email" (priya@example.com) and "Phone" (the British flag, "+44" and 020 7946 0000, with "Optional" at the far right), "Login" (a grey box with "No login"), and the violet button "Save changes"
- in small grey letters "Created" and "Updated", each with a date and time such as "31 Dec 2026, 09:05"
- the heading "Tickets", with "New ticket" with a violet outline at the far right
- a box with "No tickets yet"

## TC-819 — A customer can't lose their name
Type: Playwright
Playwright: a customer's page shows who they are, refuses bad details and saves good ones

Preconditions: TC-818 done

Steps:
1. Clear Name
2. Click "Save changes"

Expected: Message: "Enter a name"
Where: just under "Name", in red, with a red circle and exclamation mark in front. The field has a thick red outline. The cursor is in it.
Stays the same: the title and the list still say "Priya Shah".

## TC-820 — Several mistakes at once each get their own message
Type: Playwright
Playwright: a customer's page shows who they are, refuses bad details and saves good ones

Preconditions: TC-819 done

Steps:
1. Type exactly this as Name: Maximilian Alexander Bartholomew Christopher Edward Montgomery Fitzgerald Wellington-Smythe of Hartley
2. Replace Email with priya-at-example.com
3. Choose "Germany (+49)" and replace the number with 12345
4. Click "Save changes"

Expected: Message under "Name": "Use 100 characters or fewer"
Message under "Email": "Enter a valid email address"
Message under "Phone": "Enter a valid phone number"
Where: each just under its field, in red, with a red circle and exclamation mark in front. All three fields have a thick red outline. The cursor is in "Name".
Stays the same: everything you typed, and the German flag with "+49".

## TC-821 — An email address another customer has is refused here too
Type: Playwright
Playwright: a customer's page shows who they are, refuses bad details and saves good ones

Preconditions: TC-820 done. Reload the page, so that the saved details are back

Steps:
1. Replace Email with SAM@example.com
2. Click "Save changes"
3. Click "Open customer" in the message

Expected: Step 2, message: "Another customer has that email. Open customer"
Step 2, where: just under "Email", in red, with a red circle and exclamation mark in front. The field has a thick red outline. The cursor is in it. "Open customer" is a violet, underlined link.
Step 3, on screen: Sam Lee's page.

## TC-822 — A message goes away as soon as you change its field here too
Type: Playwright
Playwright: a customer's page shows who they are, refuses bad details and saves good ones

Preconditions: TC-821 done. Open Priya Shah's page and reload it. Clear Name, replace Email with priya-at-example.com and click "Save changes", so that both have a message

Steps:
1. Type one letter in Name, without pressing the button

Expected: Goes away: "Enter a name" and the red outline of that field.
Stays the same: "Enter a valid email address", with its red outline.

## TC-823 — New details are saved
Type: Playwright
Playwright: a customer's page shows who they are, refuses bad details and saves good ones

Preconditions: Open Priya Shah's page and reload it

Steps:
1. Replace Name with Priya Patel
2. Replace Email with Priya@EXAMPLE.com
3. Choose "Germany (+49)" and replace the number with 030 1234567
4. Wait until the clock shows a later minute than "Updated"
5. Click "Save changes"

Expected: On screen: the button turns grey and says "Saving" for a moment. Then it says "Save changes" again.
Message: "Changes saved"
Where: next to the button, in small grey letters.
On screen: the title and the list say "Priya Patel". "Email" says "priya@example.com". The box shows the German flag and "+49". "Updated" has the time of now, and "Created" is as it was.

## TC-824 — The new details are there next time
Type: Playwright
Playwright: a customer's page shows who they are, refuses bad details and saves good ones

Preconditions: TC-823 done

Steps:
1. Reload the page

Expected: On screen: "Priya Patel", "priya@example.com", the German flag with "+49", and "030 1234567".
Goes away: "Changes saved".

## TC-825 — A phone number can be removed, and Enter saves
Type: Playwright
Playwright: a customer's page shows who they are, refuses bad details and saves good ones

Preconditions: TC-824 done

Steps:
1. Clear the phone number
2. With the cursor still in that field, press Enter
3. When it says "Changes saved", reload the page

Expected: Step 2, message: "Changes saved", next to the button.
Step 3, on screen: the number is empty, and the flag and code are those of the country you are in.

## TC-826 — The email address opens a small menu
Type: Playwright
Playwright: the email on a customer's page opens a menu, to write to them or copy it

Preconditions: TC-825 done, on Priya Patel's page

Steps:
1. Click "priya@example.com" under the title
2. Click somewhere else on the page
3. Click the address again, and press Escape

Expected: Step 1, on screen: a small white menu just under the address, with "Send email" and "Copy email address".
Steps 2 and 3, on screen: the menu is gone.

## TC-827 — "Send email" opens your own mail app
Type: Manual only
By hand because: only a computer with a mail app shows it. A browser test checks the link itself.

Preconditions: TC-826 done, on a computer with a mail app set up

Steps:
1. Click "priya@example.com" under the title
2. Click "Send email"
3. Close the new message without sending it

Expected: Step 2, on screen: your mail app opens with a new, empty message to priya@example.com.

## TC-828 — "Copy email address" copies it
Type: Playwright
Playwright: the email on a customer's page opens a menu, to write to them or copy it

Preconditions: TC-827 done

Steps:
1. Click "priya@example.com" under the title
2. Click "Copy email address"
3. Click in "Search tickets and customers" and paste (Cmd and V), then clear it again

Expected: Step 2, message: "Email address copied"
Step 2, where: just under the address, in small grey letters. The menu is gone.
Step 3, on screen: priya@example.com in the box.

## TC-829 — The menu works with the keyboard only
Type: Playwright
Playwright: the email on a customer's page opens a menu, to write to them or copy it

Preconditions: TC-828 done. Reload the page. In Safari, first turn on Settings, Advanced, "Press Tab to highlight each item on a webpage"

Steps:
1. Press Tab until the address under the title has an outline, and press Enter
2. Press the down arrow key, and then Escape
3. Press the up arrow key, and then Enter

Expected: Step 1, on screen: the menu opens, with "Send email" marked.
Step 2, on screen: the mark moves to "Copy email address". Escape shuts the menu, and the violet outline is round the address again.
Step 3, on screen: the menu opens with "Copy email address" marked, and Enter copies it: "Email address copied".

## TC-830 — "New ticket" on a customer's page knows who it is for
Type: Playwright
Playwright: an owner sees a customer's tickets on their page and creates one for them there

Preconditions: TC-829 done

Steps:
1. Click "Sam Lee" in the list
2. Click "New ticket", next to "Tickets"
3. Type Where is my order? as Subject and Please help. as Customer's message
4. Click "Create ticket"

Expected: Step 2, on screen: the panel "New ticket". "Customer email" says sam@example.com, and under it, in green: "Known customer: Sam Lee".
Step 2, not there: a field for the customer's name.
Step 4, on screen: the new ticket, with the title "Where is my order?".

## TC-831 — A customer's page lists only their tickets, newest first
Type: Playwright
Playwright: an owner sees a customer's tickets on their page and creates one for them there

Preconditions: TC-830 done

Steps:
1. Press the browser's Back button
2. Make another ticket the same way, with the Subject Change my address, and press Back
3. Make a third, with the Subject Refund for order 1042, and press Back
4. Look at "Tickets"

Expected: Step 1, on screen: Sam Lee's page, and "Where is my order?" is now under "Tickets".
Step 4, on screen: a table with the columns "#", "Subject", "Status" and "Updated", and three rows, from top to bottom: "#4 Refund for order 1042", "#3 Change my address", "#2 Where is my order?". Each has a violet badge "New" and a date and time such as "31 Dec 2026, 09:31".
Not there: the sample ticket, which is the sample customer's.

## TC-832 — A solved ticket stays in the list, in the same place
Type: Playwright
Playwright: an owner sees a customer's tickets on their page and creates one for them there

Preconditions: TC-831 done

Steps:
1. Click "Where is my order?" in the table
2. Change its Status to "Solved"
3. Press the browser's Back button

Expected: Step 1, on screen: the ticket "Where is my order?".
Step 3, on screen: "Where is my order?" is still the last of the three, now with a grey badge "Solved".

## TC-833 — A long subject is cut off
Type: Playwright
Playwright: an owner sees a customer's tickets on their page and creates one for them there

Preconditions: TC-832 done

Steps:
1. Click "New ticket", type exactly this as Subject: My order 1042 has not arrived and the tracking page has said out for delivery since Monday, so I would like to know where it is, when it will come, and what you will do if it is lost on the way to me in the post
2. Type Please help. as Customer's message, and click "Create ticket"
3. Press the browser's Back button

Expected: On screen: "#5" is at the top of the table. Its subject is on one line, cut off with "…". The other columns are still where they were, and nothing sticks out of the pane.

## TC-834 — Tickets are beside the details in a very wide window
Type: Playwright
Playwright: an owner sees a customer's tickets on their page and creates one for them there

Preconditions: TC-833 done, on a screen at least 1700 px wide. If yours is smaller, zoom out to 67% (Cmd and -)

Steps:
1. Make the window as wide as it goes
2. Make it about 1280 px wide again, or zoom back to 100% (Cmd and 0)

Expected: Step 1, on screen: "Tickets" is to the right of "Details", at the same height.
Step 2, on screen: "Tickets" is under "Details" again.

## TC-835 — The pane beside a ticket shows who is asking
Type: Playwright
Playwright: an owner sees who is asking beside a ticket, and their other tickets

Preconditions: TC-834 done, on Sam Lee's page

Steps:
1. Choose "United Kingdom (+44)", type 020 7946 0000 as the phone number, and click "Save changes"
2. Click "Refund for order 1042" in the table
3. Look at the pane on the right

Expected: On screen, from top to bottom:
- the title "Customer"
- "Sam Lee" in bold, and under it "sam@example.com", "+44 20 7946 0000" and "Login No login" ("Login" in grey), in plain text
- "Open customer" and "Change customer", with a violet outline
- the heading "Other tickets", with the ones changed last at the top: "My order 1042 has not arrived …" (#5, "New"), "Where is my order?" (#2, "Solved") and "Change my address" (#3, "New"), each with its date and time
Not there: the ticket you are looking at. Clicking the email address opens no menu.

## TC-836 — Another ticket of theirs opens from there
Type: Playwright
Playwright: an owner sees who is asking beside a ticket, and their other tickets

Preconditions: TC-835 done

Steps:
1. Click "Change my address" under "Other tickets"

Expected: On screen: the ticket "Change my address". Under "Other tickets", "Refund for order 1042" is there now, and "Change my address" is not.

## TC-837 — "Open customer" goes to their page
Type: Playwright
Playwright: an owner sees who is asking beside a ticket, and their other tickets

Preconditions: TC-836 done

Steps:
1. Click "Open customer"
2. Press the browser's Back button

Expected: Step 1, on screen: Sam Lee's page, with their details and tickets.
Step 2, on screen: the ticket "Change my address" again.

## TC-838 — The pane becomes a button in a smaller window
Type: Playwright
Playwright: an owner sees who is asking beside a ticket, and their other tickets

Preconditions: TC-837 done

Steps:
1. Make the window about 1000 px wide
2. Click "Customer", next to the ticket's Assignee
3. Click "Change customer" in the panel, and press Escape
4. Press Escape again
5. Make the window wide again

Expected: Step 1, on screen: the pane is gone, and the ticket has a button "Customer" with a violet outline.
Step 2, on screen: a white panel from the right edge, with the title "Customer" and the same as the pane: Sam Lee, the address and number, the two buttons and the other tickets.
Step 3, on screen: the panel is still open, with Sam Lee's details again.
Step 4, on screen: the panel shuts, and the button has a thick violet outline around it.
Step 5, on screen: the pane is back, and the button is gone.

## TC-863 — What you open from that panel can be used
Type: Playwright
Playwright: what opens from the Customer panel of a narrower window can be used, and Back shows the ticket without the panel

Preconditions: TC-838 done, on the ticket "Change my address". Make the window about 1000 px wide

Steps:
1. Click "Customer", and then "Refund for order 1042" under "Other tickets"
2. Click in the large empty box under "Reply"
3. Press the browser's Back button
4. Click "Customer", and then "Open customer"
5. Click in the field "Name"
6. Press the browser's Back button, and make the window wide again

Expected: Step 1, on screen: the ticket "Refund for order 1042", without the panel.
Step 2, on screen: the cursor is in the box.
Steps 3 and 6, on screen: the ticket "Change my address", without the panel.
Step 4, on screen: Sam Lee's page, without the panel.
Step 5, on screen: the cursor is in "Name".

## TC-839 — "Change customer" looks right
Type: Playwright
Playwright: Change customer asks for an email, then a new customer's name, and changes nothing when left

Preconditions: TC-838 done, on the ticket "Change my address"

Steps:
1. Click "Change customer" in the pane

Expected: Where: in the pane, in place of Sam's details.
On screen, from top to bottom:
- "Change customer", in bold
- "Customer email", empty, with the cursor in it
- a ticked box, "Keep Sam Lee copied in as a CC"
- "Change customer" in violet, and "Cancel" in violet letters
Stays the same: "Other tickets", under it.

## TC-840 — An empty email address is refused
Type: Playwright
Playwright: Change customer asks for an email, then a new customer's name, and changes nothing when left

Preconditions: TC-839 done

Steps:
1. Click the violet "Change customer"

Expected: Message: "Enter a valid email address"
Where: just under "Customer email", in red, with a red circle and exclamation mark in front. The field has a thick red outline. The cursor is in it.

## TC-841 — Leaving the form changes nothing
Type: Playwright
Playwright: Change customer asks for an email, then a new customer's name, and changes nothing when left

Preconditions: TC-840 done

Steps:
1. Type alex@example.com and click "Cancel"
2. Click "Change customer" again, type alex@example.com and press Escape
3. Click "Change customer" again

Expected: Steps 1 and 2, on screen: Sam Lee's details are back in the pane, and "Change customer" has a violet outline around it after Escape. The conversation has no new line.
Step 3, on screen: "Customer email" is empty.

## TC-842 — The customer it already has changes nothing
Type: Playwright
Playwright: Change customer asks for an email, then a new customer's name, and changes nothing when left

Preconditions: TC-841 done, with the form open

Steps:
1. Type SAM@example.com and wait a moment
2. Click the violet "Change customer"

Expected: Step 1, on screen: under the field, in green: "Known customer: Sam Lee".
Step 2, on screen: Sam Lee's details are back in the pane.
Stays the same: the conversation has no new line.

## TC-843 — A new customer needs a name
Type: Playwright
Playwright: Change customer asks for an email, then a new customer's name, and changes nothing when left

Preconditions: TC-842 done

Steps:
1. Click "Change customer", type alex@example.com and wait a moment
2. Click the violet "Change customer"

Expected: Step 1, on screen: under the field, in small grey letters: "New customer: they're added when you change the customer." Under that, an empty field "Customer name".
Step 2, message: "Enter the customer's name"
Step 2, where: just under "Customer name", in red, with a red circle and exclamation mark in front. The field has a thick red outline. The cursor is in it.

## TC-844 — A new customer's name of 102 characters is refused
Type: Playwright
Playwright: Change customer asks for an email, then a new customer's name, and changes nothing when left

Preconditions: TC-843 done

Steps:
1. Type exactly this as Customer name: Maximilian Alexander Bartholomew Christopher Edward Montgomery Fitzgerald Wellington-Smythe of Hartley
2. Click the violet "Change customer"

Expected: Message: "Use 100 characters or fewer"
Where: just under "Customer name", in red, with a red circle and exclamation mark in front. The field has a thick red outline. The cursor is in it.
Stays the same: what you typed in both fields.

## TC-845 — The name's message goes away as soon as you change it
Type: Playwright
Playwright: Change customer asks for an email, then a new customer's name, and changes nothing when left

Preconditions: TC-844 done. Clear Customer name and click the violet "Change customer", so that "Enter the customer's name" shows

Steps:
1. Type one letter in Customer name, without pressing the button

Expected: Goes away: "Enter the customer's name" and the red outline of that field.

## TC-846 — A ticket moves to a new customer
Type: Playwright
Playwright: an owner moves a ticket to a new customer, then to a known one

Preconditions: TC-845 done, with alex@example.com in the form

Steps:
1. Replace Customer name with Alex Kim
2. Untick "Keep Sam Lee copied in as a CC"
3. Click the violet "Change customer"

Expected: On screen: the button turns grey and says "Changing customer" for a moment.
On screen, in the pane: "Alex Kim", "alex@example.com", the two buttons, and "No other tickets".
On screen, in the conversation: the message is now under "Alex Kim". Its last line is "Priya Shah changed customer from Sam Lee to Alex Kim", with the date and time.
On screen, in the inbox's list: the ticket says "#3 · Alex Kim · Priya Shah".
Not there: Sam's phone number, or a line for Alex's.

## TC-847 — Both customers' pages follow the move
Type: Playwright
Playwright: an owner moves a ticket to a new customer, then to a known one

Preconditions: TC-846 done

Steps:
1. Click "Open customer"
2. Click "Sam Lee" in the list

Expected: Step 1, on screen: Alex Kim's page. "Change my address" is the only ticket. Alex Kim is in the list, between "aaron cole" and "Maximilian …".
Step 2, on screen: Sam Lee's page, with three tickets: #5, #4 and #2.
Step 2, not there: "Change my address".

## TC-848 — A ticket moves to a customer you already have
Type: Playwright
Playwright: an owner moves a ticket to a new customer, then to a known one

Preconditions: TC-847 done

Steps:
1. Click "Alex Kim" in the list, and then "Change my address"
2. Click "Change customer", type PRIYA@example.com and wait a moment
3. Untick "Keep Alex Kim copied in as a CC" and click the violet "Change customer"

Expected: Step 2, on screen: under the field, in green: "Known customer: Priya Patel".
Step 2, not there: a field for the customer's name.
Step 3, on screen: the pane says "Priya Patel" and "priya@example.com". The conversation's last line is "Priya Shah changed customer from Alex Kim to Priya Patel", with the date and time.

## TC-849 — A customer who doesn't exist isn't found
Type: Playwright
Playwright: a customer isn't found from another helpdesk, nor shown after signing out

Preconditions: TC-848 done

Steps:
1. In Window 1, go to https://qa-confirm.chatnow.help/customers/00000000-0000-4000-8000-000000000000

Expected: On screen: an empty page with only "404" and "This page could not be found."

## TC-850 — Another helpdesk can't open your customer
Type: Playwright
Playwright: a customer isn't found from another helpdesk, nor shown after signing out

Preconditions: TC-849 done

Steps:
1. In Window 1, open https://qa-confirm.chatnow.help/customers, click "Priya Patel" and copy the page's address
2. In Window 2 (another browser), sign in at https://qa-other.chatnow.help/sign-in with you+b5, and open Customers
3. Paste the address you copied, change qa-confirm in it to qa-other, and press Enter

Expected: Step 2, on screen: only "Sample customer" in the list, and "1–1 of 1".
Step 3, on screen: "404" and "This page could not be found."
Not there: Priya Patel, or any of Priya's details.

## TC-851 — A customer's page is closed after signing out
Type: Playwright
Playwright: a customer isn't found from another helpdesk, nor shown after signing out

Preconditions: TC-850 done

Steps:
1. In Window 1, sign out (the round button with your initials, at the bottom left)
2. Paste the address of Priya Patel's page and press Enter
3. Sign in again with you+b4

Expected: Step 2, on screen: the page "Sign in".
Step 2, not there: Priya Patel, or any of Priya's details.

## TC-852 — Customers fit a narrow window
Type: Playwright
Playwright: customers fit a phone and a narrow window, and follow the device's dark mode

Preconditions: TC-851 done, in Window 1, on a computer

Steps:
1. Open https://qa-confirm.chatnow.help/customers and make the window as narrow as it goes
2. Click "Priya Patel"
3. Click "Customers" at the top left
4. Click "New customer"
5. Click the cross, and make the window wide again

Expected: Step 1, on screen: the list fills the window, with "Inbox", "Customers" (in violet) and "More" in a bar at the bottom.
Step 2, on screen: Priya's page fills the window, with a link "Customers" at its top left. The tickets are a list, each with its number, time and badge under the subject.
Step 3, on screen: the list again.
Step 4, on screen: "New customer" fills the window, with "Add customer" over the whole width and "Cancel" under it.
Nothing is cut off, and the page never moves sideways.

## TC-853 — Customers look right in dark mode
Type: Playwright
Playwright: customers fit a phone and a narrow window, and follow the device's dark mode

Preconditions: TC-852 done. Your computer is switched to dark mode

Steps:
1. Look at the list and at Priya Patel's page
2. Click "New customer", look at it, and press Escape
3. Click "Change my address" and look at the pane "Customer"
4. Switch back to light mode

Expected: Every time: the background is almost black, and the panes and the panel are a slightly lighter dark purple-grey. Names and titles are nearly white, and the smaller text is light grey. The fields are dark with a grey edge. The links and the outlines of buttons are light violet.
All text is easy to read, also the badge "New".
Not there: any white or light-coloured box.

## TC-854 — You can add and change a customer with the keyboard only
Type: Playwright
Playwright: a customer can be added and changed with the keyboard alone

Preconditions: TC-853 done, in light mode, at https://qa-confirm.chatnow.help/customers. In Safari, turn on the setting of TC-829

Steps:
1. Reload the page. Press Tab until "New customer" has an outline, and press Enter
2. Type nora@example.com, press Tab, and type Nora Quinn
3. Press Tab twice, type 020 7946 0000 (outside the United Kingdom, a number of the country you are in), and press Enter
4. Press Tab until the field "Name" has an outline, type Nora Quinn-Lee and press Enter

Expected: Step 1, on screen: a clear violet outline shows where you are at every press. Enter opens the panel, with the cursor in "Email".
Step 3, on screen: the outline goes to the box with the flag, and then to the number. Enter adds the customer, and Nora Quinn's page opens.
Step 4, on screen: "Changes saved", and the title "Nora Quinn-Lee".

## TC-855 — You can add a customer on a phone
Type: Manual only
By hand because: how it looks and works on a real phone.

Preconditions: A phone in light mode, signed in at https://qa-confirm.chatnow.help/sign-in with you+b4

Steps:
1. Tap "Customers" in the bar at the bottom
2. Tap "New customer", then "Email", then the number's field
3. Type a new address, such as phone@example.com, and a name
4. Tap "Add customer"
5. Tap "Customers" at the top left

Expected: Step 1, on screen: the list fills the screen above the bar. Nothing is cut off, and the page doesn't move sideways.
Step 2, on screen: the panel fills the screen. "Email" brings up letters with an @ key, and the number brings up the keys of a phone. Tapping a field doesn't zoom in.
Step 4, on screen: the new customer's page fills the screen, with a link "Customers" at the top left.
Step 5, on screen: the list, with the new customer in it.

## TC-856 — You can change and email a customer on a phone
Type: Manual only
By hand because: how it looks and works on a real phone.

Preconditions: TC-855 done

Steps:
1. Tap "Priya Patel"
2. Change the name to Priya Shah and tap "Save changes"
3. Tap the address under the title, and then "Send email"
4. Close the message without sending it

Expected: Step 1, on screen: the fields and "Save changes" are as wide as the screen. Nothing is cut off.
Step 2, on screen: "Changes saved" under the button, and "Priya Shah" as the title.
Step 3, on screen: the phone's mail app, with a new message to priya@example.com.

## TC-857 — A customer's tickets work on a phone
Type: Manual only
By hand because: how it looks and works on a real phone.

Preconditions: TC-856 done

Steps:
1. Go back to the list, tap "Sam Lee" and scroll down to "Tickets"
2. Tap "New ticket", and then the cross
3. Tap a ticket
4. Tap "Back to inbox"

Expected: Step 1, on screen: a list, not a table. Each ticket has its subject on one line, cut off with "…" if it is long, and under it its number, date and time, and badge. Nothing is cut off at the sides.
Step 2, on screen: "New ticket" fills the screen, with "sam@example.com" and "Known customer: Sam Lee" in green.
Step 3, on screen: the ticket.
Step 4, on screen: the inbox.

## TC-858 — You can change a ticket's customer on a phone
Type: Manual only
By hand because: how it looks and works on a real phone.

Preconditions: TC-857 done

Steps:
1. Open "Refund for order 1042" from the inbox, and tap "Customer: Sam Lee", under Assignee
2. Tap "Change customer" and type kim@example.com. Wait a moment, and type Kim Park as Customer name
3. Untick "Keep Sam Lee copied in as a CC" and tap the violet "Change customer"
4. Tap the cross

Expected: Step 1, on screen: the panel "Customer" fills the screen. Every button is easy to tap, and nothing is cut off.
Step 2, on screen: the keyboard has an @ key, the page doesn't zoom in, and you can scroll to the violet button while the keyboard is up.
Step 3, on screen: "Kim Park" and "kim@example.com".
Step 4, on screen: the ticket's button says "Customer: Kim Park", and the conversation's last line is "Priya Shah changed customer from Sam Lee to Kim Park", with the date and time.

## TC-864 — "Change customer" fits a long name with no spaces
Type: Playwright
Playwright: Change customer fits every window when the customer's name is 100 letters with no space

Preconditions: Setup done. Window 1 is about 1300 px wide

Steps:
1. In the inbox, click "New ticket" and fill in:
Customer email: you+long
Customer name: copy this: NNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNN
Subject: Long word as a name
Customer's message: Please help.
Then click "Create ticket"
2. Click "Change customer" in the pane on the right, and read the line beside the tick box. Then click "Cancel"
3. Make the window about 1000 px wide. Click "Customer", next to the ticket's Assignee, and do step 2 again in the panel that opens. Click the cross
4. On a phone, or in a window about 320 px wide, do the rest of step 3 again. The button says "Customer: NNN…" there

Expected: Steps 2, 3 and 4, on screen: beside the tick box, "Keep NNN… copied in as a CC" goes on to more lines, with all the letters of the name. "Change customer" and "Cancel" are under it.
Not there: a bar to scroll the pane or the panel sideways.

## TC-859 — A blind person can add a customer
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: A Mac with VoiceOver on (press Cmd + F5; the same keys turn it off). In Safari, signed in at https://qa-confirm.chatnow.help/customers with you+b4

Steps:
1. Go to "New customer" with Tab and press Space
2. Go to "Add customer" with Tab and press Space
3. Type voice@example.com, press Tab, type Voice Over and press Enter

Expected: Step 1, you hear: "New customer" and that it is a dialog, then "Email" and that it is a required field.
Step 2, you hear: "Email" again, that it is invalid, and "Enter a valid email address".
Step 3, you hear: "Name", that it is invalid, and "Enter a name", when you reach it.
On screen, at the end: Voice Over's page.

## TC-860 — A blind person can copy a customer's address
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: TC-859 done, with VoiceOver on

Steps:
1. Press Tab until you reach the address under the title, and press Space
2. Press the down arrow key, and then Enter

Expected: Step 1, you hear: "voice@example.com" and that it opens a menu. Then "Send email", and that it is in a menu.
Step 2, you hear: "Copy email address", and then, by itself: "Email address copied".

## TC-861 — A blind person hears whose address it is
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: TC-860 done, with VoiceOver on. Open "My order 1042 has not arrived …" from the inbox

Steps:
1. Go to "Change customer" with Tab and press Space
2. Type priya@example.com and wait a moment
3. Clear the field, type new@example.com and wait a moment
4. Press Escape

Expected: Step 1, you hear: "Customer email".
Step 2, you hear, by itself: "Known customer:" and Priya's name.
Step 3, you hear, by itself: "New customer: they're added when you change the customer."
Step 4, you hear: "Change customer", the button you came from.

## TC-862 — The list shows 50 customers at a time
Type: Playwright
Playwright: the list shows 50 customers at a time

Preconditions: VoiceOver off. This needs 51 customers. A browser test checks it before every release, so skip it (leave Result empty) unless you want to add them: c01@example.com and Customer 01, and so on

Steps:
1. Open Customers and scroll to the bottom of the list
2. Click "Next"
3. Click the last customer in the list
4. Click "Previous"

Expected: Step 1, on screen: "1–50 of 51" (your last number may be higher), and "Next" with a violet outline.
Step 1, not there: "Previous".
Step 2, on screen: the rest of the customers, "51–51 of 51" and "Previous". "Next" is gone if there are no more.
Step 3, on screen: that customer's page, and the list stays on the same page.
Step 4, on screen: "1–50 of 51" again. The customer's page stays open.

## TC-865 — Saving with Enter leaves the cursor in the field
Type: Playwright
Playwright: a customer's page shows who they are, refuses bad details and saves good ones

Preconditions: TC-825 done. Reload the page

Steps:
1. Click at the end of Name, and press Enter

Expected: Message: "Changes saved", beside the button.
Stays the same: the name, and the cursor is still in it.

## TC-866 — Whether a customer has a login
Type: Playwright
Playwright: staff see whether a customer has a login, on their page and beside their ticket

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc866, signed in. A customer "Tom Baker" there, added with an
address you can read (qa+r{N}-tc866@…) and the phone number 020 7946 0000.

Steps:
1. Open Tom Baker's page, look under "Phone", and click the box under "Login"
2. Click "New ticket" on their page, type the subject "Where is my parcel?" and any message, and click "Create ticket". Look at the pane on the right
3. In a private window, open the workspace's address with /portal/sign-up at the end. On a preview, which has one address for every
   workspace, first sign in there as the owner and sign out again, so that it remembers the workspace. Sign up as Tom Baker with the
   customer's address and the password `customers-horse-1`, and don't open the link in the email yet
4. Reload the ticket, and then Tom Baker's page
5. In the private window, open the link from the email
6. Reload Tom Baker's page, and then the ticket

Expected:
- Step 1: "Login", between "Phone" and "Save changes", with "No login" in a grey box. Clicking it does nothing: it can't be edited.
- Step 2: "Login", in grey, and "No login" beside it, under the email address and the phone number, in plain text.
- Step 4: still "No login" in both places.
- Step 6: "Has a login since" and today's date in both places, such as "Has a login since 26 Dec 2026".

## TC-867 — Changing the email address of a customer who has a login
Type: Playwright
Playwright: changing the email address of a customer who has a login ends it, and staff are told before saving

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc867, signed in. A customer "Tom Baker" there, added with an
address you can read (qa+r{N}-tc867@…) and the phone number 020 7946 0000. The new address below is another that you can read (qa+r{N}-tc867-new@…).

Steps:
1. On Tom Baker's page, type the new address in "Email", and don't save
2. In a private window, open the workspace's address with /portal/sign-up at the end. On a preview, which has one address for every
   workspace, first sign in there as the owner and sign out again, so that it remembers the workspace. Sign up as Tom Baker with the
   customer's first address and the password `customers-horse-1`, and open the link from the email in that window
3. In a second private window, open /portal/forgot-password in the same way, ask for a link for the first address, and don't open it yet
4. Don't reload Tom Baker's page, where the new address is still in "Email". Click "Save changes"
5. Type the first address back
6. Type the new address again, and click "Save changes"
7. In the first private window, reload the page. Then go to /portal/sign-in, and sign in with the first address and `customers-horse-1`
8. Open the link from the email "Choose a new password"
9. In the first private window, sign up as Tom Baker with the new address, and open the link from the email. Then reload Tom Baker's page

Expected:
- Step 1: no message under "Email". "Login" says "No login".
- Step 4: under "Email", in a box with a grey edge: "Tom Baker has a login for this address. If you change it, that login ends and they sign up
  again with the new address." "Login" says "Has a login since" and today's date. Nothing is saved: the address under the name is still the first one.
- Step 5: the box is gone.
- Step 6: "Changes saved", the box is gone, and "Login" says "No login". The name and the phone number are as they were.
- Step 7: the customer isn't signed in any more, and the sign-in is refused: "Email or password is wrong".
- Step 8: "This link no longer works".
- Step 9: "Has a login since" and today's date, on the same customer's page. There is only one Tom Baker in the list.

## TC-868 — "Sign out everywhere" signs a customer out of every browser
Type: Playwright
Playwright: staff sign a customer out everywhere, and the customer signs in again with the same password

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc868, signed in. A customer "Tom Baker" there, added with an
address you can read (qa+r{N}-tc868@…) and the phone number 020 7946 0000.

Steps:
1. Open Tom Baker's page, and look under "Login"
2. In a private window, open the workspace's address with /portal/sign-up at the end. On a preview, which has one address for every
   workspace, first sign in there as the owner and sign out again, so that it remembers the workspace. Sign up as Tom Baker with the
   customer's address and the password `customers-horse-1`, and open the link from the email in that window
3. On a phone, or in another browser's private window, open /portal/sign-in in the same way, and sign in with that address and password
4. Reload Tom Baker's page, and click "Sign out everywhere"
5. Reload the page in the private window and on the phone
6. Make the window of Tom Baker's page as narrow as a phone, reload it, and click "Sign out everywhere" again
7. In the private window, go to /portal/sign-in, and sign in with the same address and password. Then look in the customer's mailbox

Expected:
- Step 1: "No login", and no button "Sign out everywhere".
- Step 4: the button, with a violet edge, is between "Login" and "Save changes". After the click, above "Name", in a box with a green edge: "Tom
  Baker is signed out everywhere". "Login" still says "Has a login since" and today's date, and the button is still there.
- Step 5: "Sign in" at the top right in both, and no longer the customer's menu.
- Step 6: the same message, though Tom wasn't signed in anywhere. The page moves up so that you can read it.
- Step 7: the customer is signed in again. Nothing has come since the email with the link from step 2.
