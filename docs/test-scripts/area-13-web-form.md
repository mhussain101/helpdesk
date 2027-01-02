# Area 13: Web form
Release: R3a to R3c · Requirements: REQ-1301 to REQ-1309

The form on the business's own page, /contact, where a customer asks for help; the email that confirms it; the ticket it makes; and "One more thing", which
asks for a phone number. Files on the form are in `199-files-on-the-web-form.md`, and the business's own page is in area 12.
The same rows are in the owner's test sheet, in the tab "Run – 13 Web form", with the setup they start from.

Integration tests (`src/features/web-form/`) check what nobody can see or make by hand: one ticket and one receipt however often the link is opened, or twice at once; the
link after 7 days; the clean-up of requests nobody confirmed; a known customer with no name, who gets the one typed; the minute after the 10th send from one internet
address, to the moment (TC-1350's browser test sends again from another address instead of waiting); the 3 emails a day to one address and the 200 a day for one helpdesk; the bot check's own answers; and the daily job sending a link that couldn't go.

- REQ-1301 (TC-1301, TC-1302, TC-1303, TC-1304): As a customer, I want a short form on the business's own page so that I can ask for help without an account.
- REQ-1302 (TC-1305, TC-1306, TC-1307, TC-1308, TC-1309, TC-1310, TC-1311, TC-1312, TC-1313, TC-1314, TC-1315, TC-1316, TC-1317, TC-1318, TC-1319, TC-1320): As a customer, I want to be told exactly what is wrong so that I can put it right.
- REQ-1303 (TC-1321, TC-1322, TC-1323, TC-1324): As a customer, I want the form to keep what I typed so that I never have to start again.
- REQ-1304 (TC-1325, TC-1326, TC-1327, TC-1328, TC-1329, TC-1330, TC-1331): As a customer, I want to know that my request is on its way, and what is left to do, so that I don't send it twice.
- REQ-1305 (TC-1332, TC-1333, TC-1334, TC-1335, TC-1336, TC-1337, TC-1338, TC-1339, TC-1340, TC-1341, TC-1379): As a customer, I want to confirm my request with one click so that the business can answer me.
- REQ-1306 (TC-1342, TC-1343, TC-1344, TC-1345, TC-1346): As an owner, I want each request to arrive as a ticket so that I can answer it like any other.
- REQ-1307 (TC-1347, TC-1348, TC-1349, TC-1350, TC-1351, TC-1352, TC-1353, TC-1354): As an owner, I want bots and floods to be stopped so that my inbox and my customers aren't bothered.
- REQ-1308 (TC-1355, TC-1356, TC-1357, TC-1358, TC-1359, TC-1360, TC-1361, TC-1362, TC-1363, TC-1364, TC-1365, TC-1366, TC-1367): As a customer, I want to leave a phone number if I like so that the business can still reach me if an email doesn't arrive.
- REQ-1309 (TC-1368, TC-1369, TC-1370, TC-1371, TC-1372, TC-1373, TC-1374, TC-1375, TC-1376, TC-1377, TC-1378): As a customer, I want the form to work on my device so that I can ask for help wherever I am.

## TC-1301 — The form asks for what the business needs to know
Type: Playwright
Playwright: the web form asks for what the business needs, and opens for staff too, but not where there is no helpdesk

Preconditions: Setup done. Window 2 shows https://qa-form.chatnow.help

Steps:
1. Click "Contact us"
2. Read the page and the browser tab

Expected: On screen, from top to bottom:
- at the top left "QA Form", and at the top right a white button with a violet edge, "Sign in"
- in the middle, the large title "Contact QA Form"
- a white card with four empty fields of one line, "First name", "Surname", "Email" and "Subject", and a taller empty one, "Message"
- "Files (optional)", with a white button with a violet edge and a paperclip, "Choose files", and under it in small grey letters "Up to 5 files, 20 MB in total. Photos, videos, PDFs and documents."
- Cloudflare's box, or on a preview the box "I'm not a robot"
- a violet button, "Send request", as wide as the fields
- under the card, in small letters, "Powered by ChatNow"
Browser tab: "Contact QA Form".
Not there: the ChatNow logo, or anything in red.

## TC-1302 — The message box can be made taller
Type: Playwright
Playwright: the web form asks for what the business needs, and opens for staff too, but not where there is no helpdesk

Preconditions: Window 2 shows https://qa-form.chatnow.help/contact

Steps:
1. Drag the bottom right corner of "Message" down
2. Reload the page

Expected: Step 1, on screen: the box grows with the pointer, and what is under it moves down. The box doesn't get wider.
Step 2, on screen: the box has its first height again.

## TC-1303 — Staff who are signed in can open the form too
Type: Playwright
Playwright: the web form asks for what the business needs, and opens for staff too, but not where there is no helpdesk

Preconditions: Window 1 is signed in to qa-form

Steps:
1. In Window 1, go to https://qa-form.chatnow.help/contact

Expected: On screen: the title "Contact QA Form", with the empty form.
Not there: the inbox.

## TC-1304 — There is no form at an address without a helpdesk
Type: Playwright
Playwright: the web form asks for what the business needs, and opens for staff too, but not where there is no helpdesk

Preconditions: Window 2 is open

Steps:
1. In Window 2, go to https://qa-nobody-here.chatnow.help/contact

Expected: On screen: the title "There's no helpdesk at this address", with the link "Go to chatnow.help".
Not there: a form.

## TC-1305 — An empty form says what is missing, all at once
Type: Playwright
Playwright: the web form refuses each bad field under itself, with the cursor in the first, and keeps what was typed

Preconditions: Window 2 shows https://qa-form.chatnow.help/contact, with every field empty

Steps:
1. Wait for the tick in the box, and click "Send request"

Expected: Message, one under each field: "Enter your first name", "Enter your surname", "Enter a valid email address", "Enter a subject" and "Enter a message"
Where: each just under its field, in red, with a red circle and exclamation mark in front. All five fields have a thick red outline, and the cursor is in "First name".
Stays the same: you are still on "Contact QA Form".
Not there: a message about files, which are optional.

## TC-1306 — A first name of only spaces is refused
Type: Playwright
Playwright: the web form refuses each bad field under itself, with the cursor in the first, and keeps what was typed

Preconditions: Window 2 shows https://qa-form.chatnow.help/contact

Steps:
1. Type three spaces as First name
2. Fill in the rest: Surname Baker, Email you+c1, Subject Where is my parcel, Message It was due on Monday.
3. Wait for the tick in the box, and click "Send request"

Expected: Message: "Enter your first name"
Where: just under "First name", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Not there: any other red message.

## TC-1307 — A first name of 51 characters is refused
Type: Playwright
Playwright: the web form refuses each bad field under itself, with the cursor in the first, and keeps what was typed

Preconditions: TC-1306 done

Steps:
1. Paste 51 letters as First name
2. Wait for the tick in the box, and click "Send request"

Expected: Message: "Use 50 characters or fewer"
Where: just under "First name", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Stays the same: the field still has all you pasted.

## TC-1308 — The surname is needed
Type: Playwright
Playwright: the web form refuses each bad field under itself, with the cursor in the first, and keeps what was typed

Preconditions: TC-1307 done

Steps:
1. Type Tom as First name
2. Clear "Surname"
3. Wait for the tick in the box, and click "Send request"

Expected: Message: "Enter your surname"
Where: just under "Surname", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Not there: any other red message.

## TC-1309 — A surname of 51 characters is refused
Type: Playwright
Playwright: the web form refuses each bad field under itself, with the cursor in the first, and keeps what was typed

Preconditions: TC-1308 done

Steps:
1. Paste 51 letters as Surname
2. Wait for the tick in the box, and click "Send request"

Expected: Message: "Use 50 characters or fewer"
Where: just under "Surname", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Stays the same: the field still has all you pasted.

## TC-1310 — An email address that isn't complete is refused
Type: Playwright
Playwright: the web form refuses each bad field under itself, with the cursor in the first, and keeps what was typed

Preconditions: TC-1309 done

Steps:
1. Type Baker as Surname
2. Type tom@example as Email
3. Wait for the tick in the box, and click "Send request"

Expected: Message: "Enter a valid email address"
Where: just under "Email", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Stays the same: the field still says tom@example.

## TC-1311 — A subject of only spaces is refused
Type: Playwright
Playwright: the web form refuses each bad field under itself, with the cursor in the first, and keeps what was typed

Preconditions: TC-1310 done

Steps:
1. Type you+c1 as Email
2. Type three spaces as Subject
3. Wait for the tick in the box, and click "Send request"

Expected: Message: "Enter a subject"
Where: just under "Subject", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Not there: any other red message.

## TC-1312 — A subject of 251 characters is refused
Type: Playwright
Playwright: the web form refuses each bad field under itself, with the cursor in the first, and keeps what was typed

Preconditions: TC-1311 done

Steps:
1. Paste 251 letters as Subject
2. Wait for the tick in the box, and click "Send request"

Expected: Message: "Use 250 characters or fewer"
Where: just under "Subject", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Stays the same: the field still has all you pasted.

## TC-1313 — A message of only spaces is refused
Type: Playwright
Playwright: the web form refuses each bad field under itself, with the cursor in the first, and keeps what was typed

Preconditions: TC-1312 done

Steps:
1. Type Where is my parcel as Subject
2. Type three spaces as Message
3. Wait for the tick in the box, and click "Send request"

Expected: Message: "Enter a message"
Where: just under "Message", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Not there: any other red message.

## TC-1314 — A message of 20,001 characters is refused
Type: Playwright
Playwright: the web form refuses each bad field under itself, with the cursor in the first, and keeps what was typed

Preconditions: TC-1313 done

Steps:
1. Paste 20001 letters as Message
2. Wait for the tick in the box, and click "Send request"

Expected: Message: "Keep it under 20,000 characters"
Where: just under "Message", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Stays the same: the field still has all you pasted.

## TC-1315 — Nothing you typed is lost when two fields are wrong
Type: Playwright
Playwright: the web form refuses each bad field under itself, with the cursor in the first, and keeps what was typed

Preconditions: TC-1314 done

Steps:
1. Type two lines as Message: It was due on Monday. and Is it lost?
2. Clear "Surname" and "Subject"
3. Wait for the tick in the box, and click "Send request"

Expected: Messages: "Enter your surname" and "Enter a subject"
Where: each just under its field, in red, with a red circle and exclamation mark in front. Both fields have a thick red outline, and the cursor is in "Surname", the first of the two.
Stays the same: First name says Tom, Email your address, and Message both lines.

## TC-1316 — A message goes away as soon as you change its field
Type: Playwright
Playwright: the web form refuses each bad field under itself, with the cursor in the first, and keeps what was typed

Preconditions: TC-1315 done, with both messages on screen

Steps:
1. Type B as Surname, without clicking "Send request"

Expected: Goes away: "Enter your surname", its red icon and the thick red outline.
Stays the same: "Enter a subject" is still under "Subject".

## TC-1317 — The box has to be ticked
Type: Playwright
Playwright: the web form turns away bots and floods, and keeps what was typed

Preconditions: A preview (its address is in a pull request), with a helpdesk on it. Its form is open in a private window

Steps:
1. Fill in Tom, Baker, you+c1, Where is my parcel and It was due on Monday.
2. Don't tick "I'm not a robot". Click "Send request"

Expected: Message: "Tick the box to show you're not a robot"
Where: just under the box "I'm not a robot", in red, with a red circle and exclamation mark in front.
Stays the same: everything you typed.

## TC-1318 — That message goes away as soon as you tick the box
Type: Playwright
Playwright: the web form turns away bots and floods, and keeps what was typed

Preconditions: TC-1317 done, with the message on screen

Steps:
1. Tick "I'm not a robot", without clicking "Send request"

Expected: Goes away: "Tick the box to show you're not a robot" and its red icon.

## TC-1319 — The longest names, subject and message allowed are accepted
Type: Playwright
Playwright: the web form takes the longest name, subject and message allowed, and tidies the email

Preconditions: Window 2 shows https://qa-form.chatnow.help/contact

Steps:
1. Paste 50 letters as First name, and 50 as Surname
2. Type you+c4 as Email
3. Paste 250 letters as Subject
4. Paste 20000 letters as Message
5. Wait for the tick in the box, and click "Send request"

Expected: On screen: the title "Check your email to send your request".
Not there: anything in red.

## TC-1320 — Capital letters and spaces in an email address do no harm
Type: Playwright
Playwright: the web form takes the longest name, subject and message allowed, and tidies the email

Preconditions: TC-1319 done

Steps:
1. Go to https://qa-form.chatnow.help/contact
2. Fill in Tom, Baker, Where is my parcel and It was due on Monday.
3. As Email, type a space, then you+c3 with your own name in capital letters, then a space
4. Wait for the tick in the box, and click "Send request"

Expected: On screen: the title "Check your email to send your request", with your address in small letters and without the spaces.
Email: "Confirm your request to QA Form Support" arrives at that address.

## TC-1321 — A reload keeps what you typed
Type: Playwright
Playwright: what is typed on the web form stays in its own tab until the request is sent, and no ticket is made yet

Preconditions: Window 2 shows https://qa-form.chatnow.help/contact

Steps:
1. Fill in Tom, Baker, you+c1 and Where is my parcel, and as Message two lines: It was due on Monday. and Is it lost?
2. Reload the page

Expected: Stays the same: all five fields, and both lines of the message.

## TC-1322 — Leaving the form and coming back keeps it too
Type: Playwright
Playwright: what is typed on the web form stays in its own tab until the request is sent, and no ticket is made yet

Preconditions: TC-1321 done

Steps:
1. Click "QA Form", at the top left
2. Click "Contact us"

Expected: Step 1, on screen: the page "QA Form" with "How can we help?".
Step 2, on screen: the form, with everything you typed.

## TC-1323 — Another tab doesn't show what you typed
Type: Playwright
Playwright: what is typed on the web form stays in its own tab until the request is sent, and no ticket is made yet

Preconditions: TC-1322 done

Steps:
1. In Window 2, open a new tab and type the address https://qa-form.chatnow.help/contact
2. Look at the form, then close that tab

Expected: On screen: the form, with every field empty.

## TC-1324 — One business's form doesn't show what you typed at another, on a preview
Type: Manual only
By hand because: it needs a preview, where all helpdesks share one address. The browser tests run with real subdomains.

Preconditions: A preview with two helpdesks on it, QA One (qa-one) and QA Two (qa-two), made as in area 12, TC-1294

Steps:
1. In a private window, open the preview's address, click "Sign in", type qa-one and click "Continue"
2. In the same tab, open the preview's address with /contact after it, and type Tom as First name
3. Open the preview's address with /sign-in after it, click "Use another subdomain", type qa-two and click "Continue"
4. Open the preview's address with /contact after it

Expected: Step 2, on screen: "Contact QA One".
Step 4, on screen: "Contact QA Two", with every field empty.

## TC-1325 — The button says that the request is being sent
Type: Playwright
Playwright: what is typed on the web form stays in its own tab until the request is sent, and no ticket is made yet

Preconditions: TC-1323 done. The form in Window 2 is filled in for you+c1

Steps:
1. Wait for the tick in the box, and click "Send request"
2. Watch the button

Expected: On screen, for a moment: the button is grey and says "Sending request". Then the page "Check your email to send your request" opens.

## TC-1326 — The page after sending says what is left to do
Type: Playwright
Playwright: what is typed on the web form stays in its own tab until the request is sent, and no ticket is made yet

Preconditions: TC-1325 done

Steps:
1. Read the page and the browser tab

Expected: On screen:
- the large title "Check your email to send your request"
- a white card: "We sent a link to <you+c1>. Your request is sent when you open it. The link works for 7 days.", with your address in bold
- "QA Form" at the top left, "Sign in" at the top right, and "Powered by ChatNow" at the bottom
Browser tab: "Check your email · QA Form".

## TC-1327 — A reload of that page changes nothing
Type: Playwright
Playwright: what is typed on the web form stays in its own tab until the request is sent, and no ticket is made yet

Preconditions: TC-1326 done

Steps:
1. Reload the page
2. Look in the inbox of you+c1

Expected: Step 1, stays the same: the page.
Step 2, email: one email "Confirm your request to QA Form Support", not two.

## TC-1328 — The business has no ticket until you confirm
Type: Playwright
Playwright: what is typed on the web form stays in its own tab until the request is sent, and no ticket is made yet

Preconditions: TC-1327 done. Don't open the link in the email yet

Steps:
1. In Window 1, open the inbox of qa-form and reload it

Expected: On screen: only the sample ticket.
Not there: "Where is my parcel".

## TC-1329 — The form is empty again once the request is sent
Type: Playwright
Playwright: what is typed on the web form stays in its own tab until the request is sent, and no ticket is made yet

Preconditions: TC-1326 done

Steps:
1. In Window 2, go back in the browser
2. Click "QA Form", at the top left, and then "Contact us"

Expected: On screen, both times: the form "Contact QA Form", with every field empty and the box not ticked. Cloudflare's box may tick itself again.

## TC-1330 — A double click sends one request
Type: Playwright
Playwright: a double click sends one request, and the page after sending is only for who sent one

Preconditions: Window 2 shows https://qa-form.chatnow.help/contact

Steps:
1. Fill in Tom, Baker, you+c2, Broken lid and The lid is broken.
2. Wait for the tick in the box, and double-click "Send request"
3. Wait two minutes and look in the inbox of you+c2

Expected: Step 2, on screen: the title "Check your email to send your request".
Step 3, email: one email "Confirm your request to QA Form Support", not two.

## TC-1331 — That page needs a request
Type: Playwright
Playwright: a double click sends one request, and the page after sending is only for who sent one

Preconditions: Window 1 has never sent a request on this form

Steps:
1. In Window 1, go to https://qa-form.chatnow.help/contact/check-email

Expected: On screen: the form "Contact QA Form". The address ends in /contact.
Not there: "Check your email to send your request", or anyone's address.

## TC-1332 — The email says what it is for
Type: Playwright
Playwright: the emailed link makes one ticket with a receipt, in any browser, and a wrong link makes none

Preconditions: TC-1325 done

Steps:
1. Read the email in the inbox of you+c1

Expected: Email:
- From: QA Form Support, with the address qa-form@mail.chatnow.help
- Subject: "Confirm your request to QA Form Support"
- "You wrote to QA Form Support about "Where is my parcel". Confirm your email address to send your request:"
- a violet button, "Send my request"
- "The link works for 7 days, once. If this wasn't you, ignore this email and nothing is sent."
- "Powered by ChatNow", in small letters

## TC-1333 — The link sends the request, also in another browser
Type: Playwright
Playwright: the emailed link makes one ticket with a receipt, in any browser, and a wrong link makes none

Preconditions: TC-1332 done

Steps:
1. Click "Send my request" in the email. It may open in any browser window
2. Read the page and the browser tab

Expected: On screen:
- the large title "Request sent"
- a white card: "Your reference is #2. We'll reply by email to <you+c1>.", with the number and your address in bold
- a second white card, "One more thing", which TC-1355 tests
Browser tab: "Request sent · QA Form".

## TC-1334 — A receipt follows
Type: Playwright
Playwright: the emailed link makes one ticket with a receipt, in any browser, and a wrong link makes none

Preconditions: TC-1333 done

Steps:
1. Read the newest email in the inbox of you+c1
2. Click "Reply" and look at the address, but don't send it

Expected: Step 1, email:
- From: QA Form Support, with the address qa-form@mail.chatnow.help
- Subject: "Where is my parcel [#2]"
- "We've got your request and we'll reply by email."
- "Your reference is #2. To add anything, reply to this email."
- "QA Form Support", then in small letters "Powered by ChatNow"
Step 2, on screen: your reply is to qa-form@mail.chatnow.help.

## TC-1335 — The link sends the request once
Type: Playwright
Playwright: the emailed link makes one ticket with a receipt, in any browser, and a wrong link makes none

Preconditions: TC-1334 done

Steps:
1. Click "Send my request" in the first email again
2. Look in the inbox of you+c1
3. In Window 1, reload the inbox

Expected: Step 1, on screen: the title "Request sent", with "This request was already sent. Its reference is #2."
Step 2, email: nothing new.
Step 3, on screen: "Where is my parcel" is there once.

## TC-1336 — A changed link doesn't work
Type: Playwright
Playwright: the emailed link makes one ticket with a receipt, in any browser, and a wrong link makes none

Preconditions: TC-1335 done, with its page open

Steps:
1. Change the last four letters of the address in the address bar and press Enter
2. Read the page and the browser tab

Expected: On screen: the large title "This link no longer works", and a white card with "Send your request again." and a violet button, "Contact us", as wide as the card.
Browser tab: "This link no longer works · QA Form".
Not there: a reference, or the card "One more thing".

## TC-1337 — A link without its end doesn't work
Type: Playwright
Playwright: the emailed link makes one ticket with a receipt, in any browser, and a wrong link makes none

Preconditions: TC-1336 done

Steps:
1. Go to https://qa-form.chatnow.help/contact/confirm

Expected: On screen: the title "This link no longer works", with "Send your request again." and "Contact us".

## TC-1338 — A link doesn't work at another helpdesk
Type: Playwright
Playwright: the emailed link makes one ticket with a receipt, in any browser, and a wrong link makes none

Preconditions: The email of TC-1332

Steps:
1. Copy the address of "Send my request" (right-click it), and paste it in the address bar
2. Change qa-form to qa-form-two and press Enter

Expected: On screen: the title "This link no longer works". At the top left is "QA Form Two".
Not there: the reference #2, or your address.

## TC-1339 — "Contact us" leads back to the form
Type: Playwright
Playwright: the emailed link makes one ticket with a receipt, in any browser, and a wrong link makes none

Preconditions: TC-1337 done

Steps:
1. Click "Contact us"

Expected: On screen: the title "Contact QA Form", with the form.

## TC-1340 — Code in a request shows as plain text
Type: Playwright
Playwright: the emailed link makes one ticket with a receipt, in any browser, and a wrong link makes none

Preconditions: Window 2 shows https://qa-form.chatnow.help/contact

Steps:
1. Fill in Tom, Baker and you+c2. As Subject type <b>Lid</b> & "box", and as Message <i>Broken</i>
2. Wait for the tick in the box, and click "Send request"
3. Open the newest email of you+c2, read it, and click "Send my request"
4. In Window 1, open the ticket

Expected: Step 3, email: it says: about "<b>Lid</b> & "box"", with the signs as you typed them. Nothing is in bold.
Step 4, on screen: the ticket's title is <b>Lid</b> & "box" and its message is <i>Broken</i>, with the signs as you typed them. Nothing is in italics.

## TC-1341 — Both emails arrive in a real inbox, and look right
Type: Manual only
By hand because: a real inbox and its spam folder.

Preconditions: TC-1334 done

Steps:
1. In the inbox of you+c1, look for both emails
2. Check the spam folder
3. Look at both, in light and in dark mode

Expected: Email: both arrived within a few minutes, and neither is in spam. Both come from QA Form Support.
On screen: "Send my request" is a violet button with white letters. All words are easy to read, in light and in dark mode.

## TC-1342 — A request arrives as a new ticket that nobody has yet
Type: Playwright
Playwright: the emailed link makes one ticket with a receipt, in any browser, and a wrong link makes none

Preconditions: TC-1333 done. Window 1 shows the inbox of qa-form

Steps:
1. Click the ticket "Where is my parcel"

Expected: On screen, above the title "Where is my parcel": "#2 · created <today, such as 31 Dec> from the web form".
"Status" says New, "Priority" says Normal and "Assignee" says Unassigned.

## TC-1343 — The ticket has the customer's words, and says how it came
Type: Playwright
Playwright: the emailed link makes one ticket with a receipt, in any browser, and a wrong link makes none

Preconditions: TC-1342 done

Steps:
1. Read the conversation

Expected: On screen: a light violet-grey box from "Tom Baker", with the time and "From the web form". The message is on two lines, as typed: "It was due on Monday." and "Is it lost?"
Under it: "Tom Baker created the ticket from the web form".

## TC-1344 — Whoever sends a request becomes a customer
Type: Playwright
Playwright: the emailed link makes one ticket with a receipt, in any browser, and a wrong link makes none

Preconditions: TC-1343 done

Steps:
1. In Window 1, open Customers
2. Click "Tom Baker"

Expected: On screen: the title "Tom Baker", with your address you+c1 as Email and "Tom Baker" as Name.
Under "Tickets": "Where is my parcel".

## TC-1345 — A known customer sees the same pages as a stranger
Type: Playwright
Playwright: a customer who is known keeps their saved name, and sees the same pages as a stranger

Preconditions: TC-1344 done, with Tom Baker's page open in Window 1

Steps:
1. In Window 1, change Name to Thomas B. and click "Save changes"
2. In Window 2, go to https://qa-form.chatnow.help/contact and send a request as Tom, Baker, you+c1, Second parcel and It is late too.
3. Click "Send my request" in the newest email

Expected: Step 2, on screen: the title "Check your email to send your request", with "We sent a link to <you+c1>. Your request is sent when you open it. The link works for 7 days."
Step 3, on screen: the title "Request sent", with "Your reference is #4. We'll reply by email to <you+c1>." The number may be another one.
Not there: "Thomas B.", or anything that says that the business knows you.

## TC-1346 — A known customer keeps the name you saved
Type: Playwright
Playwright: a customer who is known keeps their saved name, and sees the same pages as a stranger

Preconditions: TC-1345 done

Steps:
1. In Window 1, open Customers and reload the page
2. Click "Thomas B."

Expected: On screen: one customer with your address you+c1, called "Thomas B.". Under "Tickets" are both "Where is my parcel" and "Second parcel".
Not there: "Tom Baker" with that address.

## TC-1347 — The fourth request in a day for one address looks the same, but sends no email
Type: Playwright
Playwright: the web form turns away bots and floods, and keeps what was typed

Preconditions: Window 2 shows https://qa-form.chatnow.help/contact

Steps:
1. Fill in Tom, Baker, you+c7, Too many and One of four.
2. Duplicate the tab three times (right-click the tab). Each has the same words
3. In each of the four tabs: wait for the tick in the box, and click "Send request"
4. Wait five minutes and count the emails in the inbox of you+c7

Expected: Step 3, on screen, all four times: the title "Check your email to send your request", with "We sent a link to <you+c7>. Your request is sent when you open it. The link works for 7 days."
Step 4, email: three emails "Confirm your request to QA Form Support", not four.

## TC-1348 — Another address still gets its email
Type: Playwright
Playwright: the web form turns away bots and floods, and keeps what was typed

Preconditions: TC-1347 done

Steps:
1. In Window 2, go to https://qa-form.chatnow.help/contact and send a request as Ann, Lee, you+c8, First one and Hello.

Expected: On screen: the title "Check your email to send your request".
Email: "Confirm your request to QA Form Support" arrives at you+c8.

## TC-1349 — The eleventh request in a minute is refused, and nothing you typed is lost
Type: Playwright
Playwright: the web form turns away bots and floods, and keeps what was typed

Preconditions: Nobody has sent a request from your internet connection in the last minute. Window 2 shows https://qa-form.chatnow.help/contact

Steps:
1. Fill in Tom, Baker, you+c9, Flood and One of eleven.
2. Duplicate the tab ten times. Click through the eleven tabs until each box has its tick
3. Go through the tabs again and click "Send request" in each, all within one minute

Expected: On screen, in the first ten tabs: the title "Check your email to send your request".
In the eleventh, message: "There are too many people trying to send us a message from your location. Try again in a minute."
Where: at the top of the white card, in red letters in a box with a thin red edge. You see it without scrolling.
Stays the same: everything you typed.

## TC-1350 — You can send it a minute later, in the same place
Type: Playwright
Playwright: the web form turns away bots and floods, and keeps what was typed

Preconditions: TC-1349 done, with its message on screen

Steps:
1. Wait one minute
2. Wait for the tick in the box, and click "Send request"

Expected: On screen: the title "Check your email to send your request".

## TC-1351 — Cloudflare's box is on the live site and ticks itself
Type: Manual only
By hand because: Cloudflare's real box is on the live site only. The browser tests use the box that stands in for it.

Preconditions: Window 2, on the live site

Steps:
1. Go to https://qa-form.chatnow.help/contact
2. Look at the box above "Send request"

Expected: On screen: a box from Cloudflare, as wide as the fields. Within a few seconds it has a green tick. It may ask for a click.
Not there: "I'm not a robot", or a puzzle with pictures.

## TC-1352 — Cloudflare's box follows dark mode and fits a phone
Type: Manual only
By hand because: Cloudflare's real box is on the live site only. The browser tests use the box that stands in for it.

Preconditions: A phone that is not signed in to qa-form

Steps:
1. On the phone, open https://qa-form.chatnow.help/contact in light mode and scroll down to the box
2. Switch the phone to dark mode and reload

Expected: On screen: the box fits in the card, light in light mode and dark in dark mode. Nothing is cut off, and the page doesn't move sideways.

## TC-1353 — A request can't be sent when Cloudflare can't be reached
Type: Manual only
By hand because: Cloudflare's real box is on the live site only. The browser tests use the box that stands in for it.

Preconditions: Chrome on a computer, with the form open on the live site in Window 2

Steps:
1. Open the developer tools (Cmd + Option + I), and there the tab "Network"
2. Right-click a line that has "challenges.cloudflare.com" and choose "Block request domain". Reload the page
3. Fill in Tom, Baker, you+c8, Blocked and Hello.
4. Click "Send request"

Expected: Message: "We couldn't check you're not a robot. Try again in a moment."
Where: at the top of the white card, in red letters in a box with a thin red edge. You see it without scrolling.
Stays the same: everything you typed.

## TC-1354 — The box comes back by itself once Cloudflare can be reached
Type: Manual only
By hand because: Cloudflare's real box is on the live site only. The browser tests use the box that stands in for it.

Preconditions: TC-1353 done, with its message on screen

Steps:
1. In the developer tools, switch the blocking off
2. Click "Send request", without reloading
3. Wait for the tick in the box, and click "Send request" again

Expected: Step 2, on screen: Cloudflare's box appears. Everything you typed is still there.
Step 3, on screen: the title "Check your email to send your request".

## TC-1355 — You are asked for a number once the request is sent
Type: Playwright
Playwright: a customer who confirms a request is asked once for a phone number, which staff then see

Preconditions: Window 2 shows https://qa-form.chatnow.help/contact

Steps:
1. Send a request as Mia, Wood, you+c5, Broken lid and The lid is broken.
2. Click "Send my request" in the email

Expected: On screen, in a second white card under "Request sent", from top to bottom:
- the title "One more thing"
- "Phone number", with "Optional" at the far right in small grey letters
- a flag with its code and a small arrow, and an empty field beside it
- in small grey letters, "In case our emails don't reach you, we'll call or message you instead."
- a violet button, "Save number", and beside it "No thanks" in violet letters

## TC-1356 — The country is the one you are in
Type: Playwright
Playwright: the card for a phone number starts in the customer's own country, and never replaces a saved number

Preconditions: TC-1355 done

Steps:
1. Look at the flag and the code

Expected: On screen, in the United Kingdom: its flag and "+44". In another country: that country's flag and code.

## TC-1357 — "No thanks" takes the card away
Type: Playwright
Playwright: a customer who confirms a request is asked once for a phone number, which staff then see

Preconditions: TC-1356 done

Steps:
1. Click "No thanks"

Expected: Goes away: the card "One more thing".
Stays the same: "Request sent" with your reference.

## TC-1358 — The card is back when you open the link again
Type: Playwright
Playwright: a customer who confirms a request is asked once for a phone number, which staff then see

Preconditions: TC-1357 done

Steps:
1. Click "Send my request" in the same email again

Expected: On screen: "This request was already sent.", with its reference, and the card "One more thing" under it.

## TC-1359 — Saving without a number is refused
Type: Playwright
Playwright: a customer who confirms a request is asked once for a phone number, which staff then see

Preconditions: TC-1358 done

Steps:
1. Click "Save number"

Expected: Message: "Enter a valid phone number"
Where: under the flag and the number, in place of the grey help, in red, with a red circle and exclamation mark in front. The field for the number has a thick red outline.
Not there: "Thanks, we've saved your number."

## TC-1360 — The cursor goes to the number when it is refused
Type: Playwright
Playwright: a customer who confirms a request is asked once for a phone number, which staff then see

Preconditions: TC-1359 done

Steps:
1. Click "Save number" again, and then type 1 without clicking anything

Expected: On screen: the cursor is in the field for the number, which now says 1.

## TC-1361 — A wrong number is refused, and your number and country stay
Type: Playwright
Playwright: a customer who confirms a request is asked once for a phone number, which staff then see

Preconditions: TC-1360 done

Steps:
1. Click the flag and choose Germany (+49)
2. Clear the number and type 123
3. Click "Save number"

Expected: Message: "Enter a valid phone number"
Where: under the flag and the number, in red, with a red circle and exclamation mark in front. The field for the number has a thick red outline.
Stays the same: the German flag, "+49" and 123.

## TC-1362 — The message goes away as soon as you change the number
Type: Playwright
Playwright: a customer who confirms a request is asked once for a phone number, which staff then see

Preconditions: TC-1361 done, with the message on screen

Steps:
1. Type a 4 after 123, without clicking "Save number"

Expected: Goes away: "Enter a valid phone number", its red icon and the thick red outline. The grey help is back.

## TC-1363 — A good number is saved, and you are thanked
Type: Playwright
Playwright: a customer who confirms a request is asked once for a phone number, which staff then see

Preconditions: TC-1361 done

Steps:
1. Click the flag and choose United Kingdom (+44)
2. Clear the number and type 020 7946 0000
3. Click "Save number" and watch the button

Expected: Step 3, on screen, for a moment: the button is grey and says "Saving".
Then, message: "Thanks, we've saved your number."
Where: in place of the card, in green letters in a box with a thin green edge.
Goes away: the card "One more thing".
Stays the same: "Request sent" with your reference.

## TC-1364 — You aren't asked again, and the page never shows your number
Type: Playwright
Playwright: a customer who confirms a request is asked once for a phone number, which staff then see

Preconditions: TC-1363 done

Steps:
1. Click "Send my request" in the same email again
2. Look all over the page

Expected: On screen: "Request sent" with "This request was already sent.".
Not there: the card "One more thing", or your number.

## TC-1365 — Staff see the number
Type: Playwright
Playwright: a customer who confirms a request is asked once for a phone number, which staff then see

Preconditions: TC-1364 done. Window 1 is 1300 px wide or more

Steps:
1. In Window 1, open the ticket "Broken lid" of Mia Wood
2. Look at the panel "Customer" on the right
3. Click "Open customer"

Expected: Step 2, on screen: "+44 20 7946 0000".
Step 3, on screen: the title "Mia Wood". Her number is shown with the flag of the United Kingdom, "+44" and 020 7946 0000.

## TC-1366 — A customer whose number you have isn't asked
Type: Playwright
Playwright: the card for a phone number starts in the customer's own country, and never replaces a saved number

Preconditions: TC-1365 done

Steps:
1. In Window 2, send another request as Mia, Wood, you+c5, Second lid and It broke again.
2. Click "Send my request" in the newest email

Expected: On screen: the title "Request sent", with your reference.
Not there: the card "One more thing", or the number you saved.

## TC-1367 — A number that was saved meanwhile is never replaced
Type: Playwright
Playwright: the card for a phone number starts in the customer's own country, and never replaces a saved number

Preconditions: Window 2 shows https://qa-form.chatnow.help/contact

Steps:
1. Send a request as Leo, Hart, you+c6, Lost key and I lost it. Click "Send my request" in the email
2. Open the same link in a second tab
3. In the first tab, type 020 7946 0000 and click "Save number"
4. In the second tab, type 020 7946 0999 and click "Save number"
5. In Window 1, open Customers and click "Leo Hart"

Expected: Step 3, message: "Thanks, we've saved your number."
Step 4, goes away: the card "One more thing". No message shows in its place.
Step 5, on screen: the number is 020 7946 0000.

## TC-1368 — The form looks right in dark mode
Type: Playwright
Playwright: the web form's pages follow the device's dark mode and fit a window 320 px wide

Preconditions: Window 2 shows https://qa-form.chatnow.help/contact. Your computer is switched to dark mode

Steps:
1. Look at the whole page
2. Wait for the tick in the box, and click "Send request", with every field empty
3. Switch back to light mode

Expected: Step 1, on screen: the background is almost black and the card is dark. Titles and labels are nearly white, "Send request" is violet with white letters, and "Choose files", "Sign in" and "ChatNow" are light violet.
Step 2, on screen: the messages are light red, and easy to read.
Not there: any white or light-coloured box.

## TC-1369 — The pages after it look right in dark mode
Type: Playwright
Playwright: the web form's pages follow the device's dark mode and fit a window 320 px wide

Preconditions: Your computer is switched to dark mode

Steps:
1. In Window 2, send a request at https://qa-form.chatnow.help/contact as Eva, Moss, you+c8, Dark and Hello.
2. Click "Send my request" in the email. If it opens in another window, look at it there
3. Switch back to light mode

Expected: Steps 1 and 2, on screen: the background is almost black and the cards are dark. The titles are nearly white, and "Save number" is violet with white letters.
Not there: any white or light-coloured box.

## TC-1370 — The form fits when you zoom in to 200%
Type: Playwright
Playwright: the web form's pages follow the device's dark mode and fit a window 320 px wide

Preconditions: Window 2 shows https://qa-form.chatnow.help/contact, on a computer

Steps:
1. Make the window about half as wide as your screen
2. Zoom in to 200% (Cmd and +)
3. Wait for the tick in the box, and click "Send request", with every field empty
4. Zoom back to 100% (Cmd and 0)

Expected: Steps 2 and 3, on screen: all fields, messages and buttons are there, one under another, if you scroll down.
Nothing is cut off, and the page doesn't move sideways.

## TC-1371 — The pages after it fit when you zoom in to 200%
Type: Playwright
Playwright: the web form's pages follow the device's dark mode and fit a window 320 px wide

Preconditions: TC-1369 done, with "Request sent" and "One more thing" on screen. Make the window about half as wide as your screen

Steps:
1. Zoom in to 200% (Cmd and +)
2. Go back to 100% (Cmd and 0)

Expected: Step 1, on screen: the title, your reference and address, the flag, the number, "Save number" and "No thanks" are all there.
Nothing is cut off, and the page doesn't move sideways.

## TC-1372 — You can send a request with the keyboard only
Type: Playwright
Playwright: a request and a phone number can be sent with the keyboard alone

Preconditions: A preview, with a helpdesk on it. Its form is open in a private window, in light mode

Steps:
1. Press Tab until the cursor is in "First name"
2. Type Tom, press Tab, and go on like that with Baker, you+c1, Keys and Hello.
3. Press Tab from "Message" to "Send request"
4. Go back to "I'm not a robot" with Shift + Tab, and press Space
5. Press Tab, and then Enter

Expected: Steps 1 and 2, on screen: a clear violet outline moves in this order: "First name", "Surname", "Email", "Subject", "Message".
Step 3, on screen: it goes on to "Choose files", "I'm not a robot" and "Send request". It is never nowhere in between.
Step 4, on screen: the box has a tick.
Step 5, on screen: the title "Check your email to send your request".

## TC-1373 — You can save a number with the keyboard only
Type: Playwright
Playwright: a request and a phone number can be sent with the keyboard alone

Preconditions: A page "Request sent" with the card "One more thing", on a computer (send a request as in TC-1355, from you+c1)

Steps:
1. Press Tab until the flag has the outline
2. Press Tab, type 020 7946 0000, and press Tab twice
3. Press Shift + Tab, and then Enter

Expected: Step 1, on screen: a violet outline round the flag and its code.
Step 2, on screen: the outline moves from the number to "Save number" and then to "No thanks".
Step 3, message: "Thanks, we've saved your number.", in green.

## TC-1374 — The form is easy to fill in on a phone
Type: Manual only
By hand because: how it looks and works on a real phone.

Preconditions: A phone that is not signed in to qa-form

Steps:
1. On the phone, open https://qa-form.chatnow.help/contact in light mode, then in dark mode
2. Tap "First name", and then "Email"
3. Fill in the form for you+c3 and tap "Send request"

Expected: Step 1, on screen: everything is easy to read and to tap. Nothing is cut off, and the page doesn't move sideways.
Step 2, on screen: the phone offers your own name and email address. For "Email" its keyboard has an @. The page doesn't zoom in.
Step 3, on screen: the title "Check your email to send your request".

## TC-1375 — The emails and the page they open are easy to use on a phone
Type: Manual only
By hand because: how it looks and works on a real phone.

Preconditions: TC-1374 done

Steps:
1. Open the email on the phone and tap "Send my request"
2. Open the receipt and tap Reply. Don't send it

Expected: Step 1, on screen: "Send my request" is a violet button that is easy to tap. It opens "Request sent", and nothing is cut off.
Step 2, on screen: the reply is to qa-form@mail.chatnow.help.

## TC-1376 — A phone number is easy to leave on a phone
Type: Manual only
By hand because: how it looks and works on a real phone.

Preconditions: TC-1375 done, with "One more thing" on the phone

Steps:
1. Tap the field for the number
2. Tap the flag, and choose your country
3. Type your own number and tap "Save number"

Expected: Step 1, on screen: the phone shows its number keys, and may offer your own number.
Step 2, on screen: the phone's own list, with the countries' names and codes.
"Save number" and "No thanks" are side by side, and easy to tap.
Step 3, message: "Thanks, we've saved your number."

## TC-1377 — A screen reader says what is wrong on the form
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: Window 2 shows https://qa-form.chatnow.help/contact. VoiceOver is on (Cmd + F5)

Steps:
1. Wait for the tick in the box, and click "Send request", with every field empty
2. Listen
3. Press Tab to go through the fields

Expected: VoiceOver says "First name" and "Enter your first name" after step 1, and says each field's name and its message in step 3.
Not there: a field "Topic", which is only for bots.

## TC-1378 — A screen reader says that your number was refused or saved
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: The card "One more thing" is on screen (send a request as in TC-1355, from you+c4). VoiceOver is on

Steps:
1. Click "Save number" with no number
2. Type 020 7946 0000 and click "Save number"

Expected: Step 1: VoiceOver says "Enter a valid phone number".
Step 2: VoiceOver says "Thanks, we've saved your number."

## TC-1379 — A customer who is signed in gets "New request" and not the web form
Type: Playwright
Playwright: a customer who is signed in sends a new request, and it waits in Held once they are suspended

Preconditions: In Window 2, Tom is signed in at https://qa-form.chatnow.help/portal. Window 3 is a private window where nobody is signed in

Steps:
1. In Window 2, click "QA Form" at the top left, then "Contact us"
2. In Window 2, open https://qa-form.chatnow.help/contact
3. In Window 3, open https://qa-form.chatnow.help/contact

Expected: Steps 1 and 2, on screen: the large title "New request", with Tom's name and email under "From", and no field for either.
Step 3, on screen: the large title "Contact QA Form", and the form with "First name", "Surname" and "Email".
