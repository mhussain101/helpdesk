# Area 14: Emails out
Release: R3 · Requirements: REQ-1401 to REQ-1409

Replies emailed to customers, the marks that say what became of them, the 100 a day, Settings, Email (but for support addresses and your own domain, areas 20 and
21), replies that come back, and the emails staff get about their tickets. The same rows are in the owner's test sheet, in the tab "Run – 14 Emails out", with the
setup they start from: "the test page" is the preview's address with `/test-email` after it.

Integration tests (`src/features/customer-email/`, `src/features/staff-mail/staff-mail.test.ts`, `src/features/settings/email-settings.test.ts`) check what nobody can
see or make by hand: "Send again" on the next day; two presses of it at the same moment; a reply that stays on "Sending" for over a minute; what an email's hidden
lines hold; and which of several staff an email about a ticket goes to.

- REQ-1401 (TC-1401, TC-1402, TC-1403, TC-1404, TC-1405, TC-1406, TC-1407, TC-1408, TC-1409, TC-1410, TC-1411): As a support agent, I want my replies emailed to the customer so that they get an answer without signing in anywhere.
- REQ-1402 (TC-1412, TC-1413, TC-1414, TC-1415, TC-1416, TC-1417, TC-1418, TC-1419): As a support agent, I want each reply to show what became of its email so that I know if the customer has it.
- REQ-1403 (TC-1420, TC-1421, TC-1422, TC-1423, TC-1424, TC-1425, TC-1426, TC-1427, TC-1428, TC-1429): As an owner, I want to choose the name on our emails so that customers recognise us.
- REQ-1404 (TC-1430, TC-1431, TC-1432, TC-1433, TC-1434, TC-1435): As an owner, I want every email to a customer to follow what I chose so that we look the same each time.
- REQ-1405 (TC-1436, TC-1437, TC-1438, TC-1439, TC-1440): As an owner, I want the Email page to work on any device so that I can change it wherever I am.
- REQ-1406 (TC-1441, TC-1442, TC-1443, TC-1444, TC-1445, TC-1446): As a support agent, I want to know when a reply didn't go, and to send it again, so that no customer waits for an answer they never got.
- REQ-1407 (TC-1447, TC-1448, TC-1449, TC-1450, TC-1451, TC-1452, TC-1453): As a support agent, I want to know when today's emails are used up so that I don't promise an answer that never leaves.
- REQ-1408 (TC-1454, TC-1455, TC-1456, TC-1457, TC-1458, TC-1459, TC-1460, TC-1461, TC-1462, TC-1463, TC-1464, TC-1465, TC-1466): As a support agent, I want to know that an email never arrived so that I can fix the address and answer again.
- REQ-1409 (TC-1467, TC-1468, TC-1469, TC-1470, TC-1471, TC-1472, TC-1473, TC-1474, TC-1475, TC-1476, TC-1477, TC-1478, TC-1479, TC-1480, TC-1481, TC-1482, TC-1483): As a support agent, I want an email when a customer needs me so that I don't have to keep ChatNow open.

## TC-1401 — A customer isn't emailed about a ticket you typed in yourself
Type: Playwright
Playwright: a public reply is emailed to the customer as it was typed, and its mark and a toast say so

Preconditions: Setup done. Window 1 shows the inbox of qa-emails

Steps:
1. Click "New ticket", at the top right of the list
2. Type you+tom as "Customer email", Tom Baker as "Customer name", Where is my parcel as "Subject", and It was due on Monday. as "Customer's message"
3. Click "Create ticket"
4. Wait two minutes, and look in the inbox and the spam folder of you+tom

Expected: Step 3, on screen: the ticket "Where is my parcel" opens, with "#2" above its title.
Step 4, not there: any email about the ticket.

## TC-1402 — Nothing stands under the reply box when the reply will be emailed
Type: Playwright
Playwright: a public reply is emailed to the customer as it was typed, and its mark and a toast say so

Preconditions: TC-1401 done. "Where is my parcel" is open

Steps:
1. Look at the box at the bottom of the ticket, and under "Send reply"

Expected: On screen: "Reply" is chosen above the box, with "To Tom Baker" under it. Below the box is the violet button "Send reply".
Not there: any line under the button, such as one about emails or a limit.

## TC-1403 — A reply is added at once, and says that it was emailed
Type: Playwright
Playwright: a public reply is emailed to the customer as it was typed, and its mark and a toast say so

Preconditions: TC-1402 done. Keep your eyes on the top of the window and on the ticket

Steps:
1. Type It's on its way. in the reply box, press Enter, and type It should arrive today.
2. Click "Send reply"
3. Watch for ten seconds, without reloading

Expected: Step 2, on screen: the reply is in the ticket at once, on two lines, with your name, and the reply box is empty. The status is Pending.
Step 3, on screen: a small round mark stands after the reply's date and time. It may be a grey clock for a moment, then it is a grey tick in a circle. It is green once the customer's mail server has taken the email.
Step 3, message: "Emailed to " and the address you+tom.
Where: in a white box with a thin edge at the top of the window, in the middle, with a grey tick in a circle in front. It goes by itself after 5 seconds.
Not there: any line under the reply.

## TC-1404 — What you type next stays while a reply is on its way
Type: Playwright
Playwright: a public reply is emailed to the customer as it was typed, and its mark and a toast say so

Preconditions: TC-1403 done

Steps:
1. Type Is there anything else? and click "Send reply"
2. Straight away, type A draft in the reply box, and wait until the new reply has its tick

Expected: Stays the same: A draft is still in the reply box, and the cursor is still in it.
On screen: the new reply has a tick in a circle after its date and time.

## TC-1405 — The customer's email holds your reply and who it is from
Type: Playwright
Playwright: a public reply is emailed to the customer as it was typed, and its mark and a toast say so

Preconditions: TC-1403 done. The inbox of you+tom is open

Steps:
1. Open the first email about the parcel
2. Click "ChatNow" at the end of the email

Expected: Email, from: QA Emails Support, at qa-emails@mail.chatnow.help.
Email, subject: "Re: Where is my parcel [#2]".
Email, text, from top to bottom:
- "It's on its way." and "It should arrive today.", on two lines
- "Priya" and "QA Emails Support", on two lines
- in small letters, "Powered by ChatNow". Only the word "ChatNow" is a link.
Not there: the customer's own message, It was due on Monday.
Step 2, on screen: https://chatnow.help opens.

## TC-1406 — Each email holds only the new reply
Type: Playwright
Playwright: a public reply is emailed to the customer as it was typed, and its mark and a toast say so

Preconditions: TC-1404 done. The inbox of you+tom is open

Steps:
1. Open the second email

Expected: Email, subject: "Re: Where is my parcel [#2]".
Email, text: "Is there anything else?", then "Priya" and "QA Emails Support" on two lines, then "Powered by ChatNow".
Not there: "It's on its way.", or any other earlier message. (Your mail app may fold the earlier email in above it. That is the app, not this email.)

## TC-1407 — Symbols arrive as you typed them
Type: Playwright
Playwright: a public reply is emailed to the customer as it was typed, and its mark and a toast say so

Preconditions: TC-1404 done. Empty the reply box

Steps:
1. Type <b>Free</b> & "easy": 50% off 😀 and click "Send reply"
2. Open the email in the inbox of you+tom

Expected: Step 1, on screen: the reply in the ticket says <b>Free</b> & "easy": 50% off 😀
Step 2, email: it says <b>Free</b> & "easy": 50% off 😀 too, with the same signs.
Not there: the word Free in bold letters, or codes such as &amp;.

## TC-1408 — The marks stay after a reload, and no old notice comes back
Type: Playwright
Playwright: a public reply is emailed to the customer as it was typed, and its mark and a toast say so

Preconditions: TC-1407 done, more than 5 seconds ago

Steps:
1. Reload the page
2. Click "SAMPLE: Unable to sign in after a password reset" in the list, then press the browser's Back button

Expected: Both steps, on screen: "Where is my parcel" with its three replies. Each has a tick in a circle after its date and time.
Both steps, not there: "Emailed to" in a box at the top of the window.

## TC-1409 — The sample customer is never emailed, and the ticket says so
Type: Playwright
Playwright: the sample customer is never emailed, and the ticket says so

Preconditions: Window 1 shows the inbox of qa-emails

Steps:
1. Open the ticket "SAMPLE: Unable to sign in after a password reset"
2. Look under "Send reply"
3. Type Try the newest link. and click "Send reply"
4. Point at the mark after the new reply's date and time

Expected: Step 2, on screen: "Replies to the sample customer aren't emailed.", in small grey letters.
Step 3, on screen: the reply is in the ticket. Its mark is a grey crossed-out envelope.
Step 4, message: "Not emailed", in a small box under the mark.
Not there: a box at the top of the window, a line under the reply, or "Send again".

## TC-1410 — The email arrives in real mail apps, and is easy to read
Type: Manual only
By hand because: only a real mailbox shows if an email lands in spam, and how each mail app draws it.

Preconditions: TC-1407 done. you+tom is in Gmail. A second customer of yours has an address in Outlook or Apple Mail

Steps:
1. Make a ticket for the second customer too, and send a reply of two short paragraphs on it
2. Look for both customers' emails in their inboxes
3. Open them on a computer and on a phone, in light and in dark mode

Expected: Step 2: every email is in the inbox, not in spam.
Step 3, on screen: the lines and paragraphs are as you typed them. The text, "Powered by ChatNow" and its link are easy to read, in dark mode too, and nothing is cut off.

## TC-1411 — Answering the email goes to the helpdesk
Type: Manual only
By hand because: only a real mail app shows where its Reply button writes to. A browser test checks the address that the email gives it.

Preconditions: TC-1405 done. The email is open in the inbox of you+tom

Steps:
1. Click Reply in the mail app, and look at who the answer goes to
2. Leave it without sending

Expected: On screen: the answer goes to qa-emails@mail.chatnow.help.

## TC-1412 — Pointing at a mark says what became of the email
Type: Playwright
Playwright: a reply's mark goes from emailed to delivered to undelivered without a reload, its details say so, and toasts come and go

Preconditions: TC-1403 done. "Where is my parcel" is open in qa-emails

Steps:
1. Point at the mark after a reply's date and time
2. Press Escape, without moving the pointer
3. Move the pointer away, point at the mark again, and move away once more

Expected: Step 1, message: "Emailed to " or "Delivered to ", and the address you+tom.
Where: in a small white box with a thin edge under the mark, with the same mark in front of the words.
Step 2, goes away: the small box.
Step 3, on screen: it opens again when you point at the mark, and shuts when you move away.

## TC-1413 — The mark opens with the keyboard too
Type: Playwright
Playwright: a reply's mark goes from emailed to delivered to undelivered without a reload, its details say so, and toasts come and go

Preconditions: TC-1412 done

Steps:
1. Click in the ticket's title, then press Tab until you reach the mark of a reply
2. Press Escape
3. Press Tab once more

Expected: Step 1, on screen: the mark has a violet ring, and its small box is open under it with "Emailed to " or "Delivered to ", and the address you+tom.
Step 2, goes away: the small box. The violet ring stays on the mark.
Step 3, on screen: the ring has moved on.

## TC-1414 — The notice at the top goes when you leave the ticket
Type: Playwright
Playwright: a reply's mark goes from emailed to delivered to undelivered without a reload, its details say so, and toasts come and go

Preconditions: "Where is my parcel" is open in qa-emails

Steps:
1. Type One more thing. and click "Send reply"
2. As soon as "Emailed to" shows at the top, click the SAMPLE ticket in the list
3. Press the browser's Back button

Expected: Step 2, goes away: the box at the top, at once.
Step 3, not there: the box at the top. The reply has its tick.

## TC-1415 — Marks work with a tap, in a window as narrow as a small phone
Type: Playwright
Playwright: marks, their details and toasts fit a small phone with a long address, and follow dark mode

Preconditions: Chrome on a computer. Press Cmd + Option + I, click the small phone and tablet picture ("Toggle device toolbar") and set the width to 320. "Where is my parcel" is open

Steps:
1. Tap the mark after a reply's date and time
2. Tap the ticket's title
3. Send the reply Thank you., and look at the top

Expected: Step 1, on screen: the small box opens with "Emailed to " or "Delivered to ", and the whole address. It stays inside the reply.
Step 2, goes away: the small box.
Step 3, message: "Emailed to " and the whole address, in a box at the top that stays inside the screen.
Nothing is cut off, and the page doesn't move sideways.

## TC-1416 — A long email address wraps onto more lines
Type: Playwright
Playwright: marks, their details and toasts fit a small phone with a long address, and follow dark mode

Preconditions: The narrow window of TC-1415

Steps:
1. Make a ticket for the customer you+a-very-long-address-that-does-not-fit-on-one-line, with the name Lena Long, the subject Long address and any message
2. Send the reply Hello Lena. and look at the top
3. Tap the mark after its date and time

Expected: Steps 2 and 3, on screen: the whole address can be read, on two or more lines, at the top and in the small box.
Not there: three dots, or a part of the address outside the box.

## TC-1417 — Marks and notices look right in dark mode
Type: Playwright
Playwright: marks, their details and toasts fit a small phone with a long address, and follow dark mode

Preconditions: Your computer is switched to dark mode, and the window is wide again. "Where is my parcel" is open

Steps:
1. Send the reply Good night., and look at the top
2. Point at the mark after its date and time
3. Switch back to light mode

Expected: Step 1, on screen: a dark box with nearly white words at the top. Its tick is light grey.
Step 2, on screen: the mark is light grey, or light green once delivered. The small box is dark too, with nearly white words.
Not there: any white box.

## TC-1418 — Marks and notices work on a real phone
Type: Manual only
By hand because: how it looks and feels on a real phone.

Preconditions: A phone, signed in at qa-emails, with "Where is my parcel" open

Steps:
1. Send the reply From my phone., and look at the top
2. Tap the mark after its date and time, then tap somewhere else
3. Do the same with the phone in dark mode

Expected: Step 1, message: "Emailed to " and the address you+tom, easy to read, and not under the phone's own clock or camera.
Step 2, on screen: the mark is easy to hit. Its box opens, and shuts when you tap elsewhere.
Step 3: everything is as easy to read in dark mode.

## TC-1419 — A blind person hears what became of a reply
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: A Mac with VoiceOver on (Cmd + F5). "Where is my parcel" is open in qa-emails, with the cursor in the reply box

Steps:
1. Type Are you there?, go to "Send reply" with Tab, and press Space
2. Wait ten seconds, without pressing anything
3. Go to the mark of that reply

Expected: Step 2, you hear: "Emailed to " and the address you+tom, by itself.
Step 3, you hear: "Emailed to " or "Delivered to ", with the address, and that it is a button.

## TC-1420 — The Email page shows your address and what customers see
Type: Playwright
Playwright: Settings, Email shows the helpdesk's address to copy and what customers see on emails, to its own staff only

Preconditions: Window 1 shows the inbox of qa-emails

Steps:
1. Click the cog, then "Email"
2. Read the wide pane from top to bottom, down to the first line across it
3. Scroll to the end of the page

Expected: Step 1, on screen: "Email" has a grey fill and a violet line on its left in the menu.
Step 2, on screen, from top to bottom:
- the title "Email"
- "Your helpdesk's email address", a grey box with qa-emails@mail.chatnow.help and a white button "Copy". Under it: "Email sent to this address becomes a ticket, and your replies come from it."
- "Sender name", a field with QA Emails Support. Under it: "The name customers see on your emails."
- a violet switch with a white knob and a tick, "Show "Powered by ChatNow" on emails" and "· On"
- a violet button, "Save changes"
Step 3, on screen: "You can email customers 100 times a day." and, in bold, how many are "used today."
(What is between the two belongs to area 20.)

## TC-1421 — "Copy" copies the address
Type: Playwright
Playwright: Settings, Email shows the helpdesk's address to copy and what customers see on emails, to its own staff only

Preconditions: TC-1420 done

Steps:
1. Click "Copy", and look at the button
2. Wait 3 seconds
3. Paste into the address bar of a new tab, without pressing Enter

Expected: Step 1, on screen: the button says "Copied", with a tick in front.
Step 2, on screen: it says "Copy" again.
Step 3: qa-emails@mail.chatnow.help, with nothing before or after it.

## TC-1422 — The switch changes nothing until "Save changes"
Type: Playwright
Playwright: Settings, Email shows the helpdesk's address to copy and what customers see on emails, to its own staff only

Preconditions: TC-1420 done

Steps:
1. Click the switch beside "Show "Powered by ChatNow" on emails"
2. Reload the page

Expected: Step 1, on screen: the knob moves to the left, the violet goes, and the words after it say "· Off".
Step 2, on screen: the switch is on again, with "· On".

## TC-1423 — Only your own helpdesk's staff can open the Email page
Type: Playwright
Playwright: Settings, Email shows the helpdesk's address to copy and what customers see on emails, to its own staff only

Preconditions: Window 2 is signed in at qa-other (setup, step 3)

Steps:
1. In Window 2, go to https://qa-other.chatnow.help/settings/email
2. Go to https://qa-emails.chatnow.help/settings/email

Expected: Step 1, on screen: the page "Email" of QA Other, with qa-other@mail.chatnow.help.
Step 2, on screen: the page "Sign in". Being signed in at qa-other doesn't open qa-emails.
Step 2, not there: the sender name or the address of qa-emails.

## TC-1424 — An empty sender name is refused, and the switch stays as you turned it
Type: Playwright
Playwright: a sender name needs 1 to 60 characters, and is saved together with the switch

Preconditions: TC-1422 done. Window 1 shows Settings, Email

Steps:
1. Click the switch, so that it is off
2. Clear "Sender name", type one space and click "Save changes"

Expected: Message: "Enter a sender name".
Where: under "Sender name", in red, with a red circle and an exclamation mark in front. The field has a thick red edge, and the cursor is in it.
Stays the same: the switch is still off, with "· Off".
Goes away: "The name customers see on your emails."
Not there: "Changes saved".

## TC-1425 — A sender name of 61 characters is refused
Type: Playwright
Playwright: a sender name needs 1 to 60 characters, and is saved together with the switch

Preconditions: TC-1424 done

Steps:
1. Clear "Sender name" and paste this, which has 61 characters: The Extraordinarily Long Named Trading Company of London Ltd.
2. Click "Save changes"

Expected: Message: "Use 60 characters or fewer".
Where: under "Sender name", in red, with a red circle and an exclamation mark in front. The field has a thick red edge, and the cursor is in it.
Stays the same: what you pasted, and the switch.
Not there: "Changes saved".

## TC-1426 — The message goes as soon as you change the sender name
Type: Playwright
Playwright: a sender name needs 1 to 60 characters, and is saved together with the switch

Preconditions: TC-1425 done, with "Use 60 characters or fewer" showing

Steps:
1. Press Backspace once, without saving

Expected: Goes away: "Use 60 characters or fewer", and the thick red edge.
On screen: "The name customers see on your emails." is under the field again.

## TC-1427 — A sender name of 60 characters is saved, without the spaces around it
Type: Playwright
Playwright: a sender name needs 1 to 60 characters, and is saved together with the switch

Preconditions: TC-1426 done

Steps:
1. Clear "Sender name" and paste this, which has 60 characters, with a space before and after it: The Extraordinarily Long Named Trading Company of London Ltd
2. Click "Save changes"
3. Reload the page

Expected: Step 2, message: "Changes saved", in green in a box with a green edge, above "Your helpdesk's email address".
Step 3, on screen: "Sender name" has the 60 characters, with no space before them. The switch is off.
Step 3, not there: "Changes saved".

## TC-1428 — The button shows that it is saving
Type: Playwright
Playwright: a sender name needs 1 to 60 characters, and is saved together with the switch

Preconditions: TC-1427 done

Steps:
1. Type QA Customer Care as "Sender name"
2. Click "Save changes" and watch the button

Expected: On screen: the button turns grey and says "Saving" for a moment, then is violet with "Save changes" again.
Message: "Changes saved", in green in a box above the first field.

## TC-1429 — A sender name we filled in ourselves can be saved, however long
Type: Playwright
Playwright: a sender name needs 1 to 60 characters, and is saved together with the switch

Preconditions: In Window 2, signed in at qa-other. "Sender name" was never changed there

Steps:
1. In Settings, Workspace, change "Workspace name" to The Extraordinarily Long Named Trading Company of London Ltd, and click "Save changes"
2. In the question about the sender name, click "Proceed"
3. Click "Email", then "Save changes"
4. Change "Workspace name" back to QA Other in the same way

Expected: Step 3, on screen: "Sender name" says The Extraordinarily Long Named Trading Company of London Ltd Support, which has 68 characters.
Step 3, message: "Changes saved".
Step 3, not there: "Use 60 characters or fewer". That is only for a name you type yourself.

## TC-1430 — A reply comes from the new sender name, without "Powered by ChatNow"
Type: Playwright
Playwright: every email to a customer uses the saved sender name and switch, and only replies count as used today

Preconditions: TC-1428 done: the sender name of qa-emails is QA Customer Care, and the switch is off

Steps:
1. Open "Where is my parcel", and send the reply It has arrived.
2. Open the new email in the inbox of you+tom

Expected: Email, from: QA Customer Care, at qa-emails@mail.chatnow.help.
Email, text: "It has arrived.", then "Priya" and "QA Customer Care" on two lines.
Not there: "Powered by ChatNow", or QA Emails Support.

## TC-1431 — A sender name with symbols arrives as you typed it
Type: Playwright
Playwright: every email to a customer uses the saved sender name and switch, and only replies count as used today

Preconditions: TC-1430 done

Steps:
1. In Settings, Email, type Smith & Sons, "Care" Team as "Sender name", and click "Save changes"
2. On "Where is my parcel", send the reply Is it the right size?
3. Open the new email in the inbox of you+tom
4. Change "Sender name" back to QA Customer Care and click "Save changes"

Expected: Step 3, email, from: Smith & Sons, "Care" Team, at qa-emails@mail.chatnow.help. Some mail apps leave out the quotation marks.
Step 3, email, text: it ends with "Priya", then Smith & Sons, "Care" Team.

## TC-1432 — The emails about a web form request follow your choice too
Type: Playwright
Playwright: every email to a customer uses the saved sender name and switch, and only replies count as used today

Preconditions: TC-1431 done. Window 2

Steps:
1. In Window 2, go to https://qa-emails.chatnow.help/contact
2. Type Tom, Baker, you+tom, Wrong size and It is too small. in the five fields, tick "I'm not a robot" and click "Send request"
3. Open the email in the inbox of you+tom, and click "Send my request"
4. Open the second email that arrives

Expected: Step 3, email, from: QA Customer Care. Subject: "Confirm your request to QA Customer Care".
Step 4, email, from: QA Customer Care. Subject: "Wrong size" and the ticket's number, such as [#3]. It says "We've got your request and we'll reply by email.", then "Your reference is #3. To add anything, reply to this email.", then "QA Customer Care".
Both emails, not there: "Powered by ChatNow".

## TC-1433 — Your customer pages keep "Powered by ChatNow"
Type: Playwright
Playwright: every email to a customer uses the saved sender name and switch, and only replies count as used today

Preconditions: TC-1432 done, with the switch still off

Steps:
1. In Window 2, go to https://qa-emails.chatnow.help
2. Go to https://qa-emails.chatnow.help/contact

Expected: Both times, on screen: "Powered by ChatNow" at the bottom of the page.

## TC-1434 — The switch puts "Powered by ChatNow" back
Type: Playwright
Playwright: every email to a customer uses the saved sender name and switch, and only replies count as used today

Preconditions: TC-1433 done. Window 1 shows Settings, Email

Steps:
1. Click the switch, so that it is on, and click "Save changes"
2. On "Where is my parcel", send the reply Good to hear.
3. Send another request on the web form, with the subject Late again, and confirm it as in TC-1432
4. Look at the three new emails in the inbox of you+tom

Expected: Email, all three: "Powered by ChatNow" is the last line, in small letters.

## TC-1435 — Only replies count towards the 100 a day
Type: Playwright
Playwright: every email to a customer uses the saved sender name and switch, and only replies count as used today

Preconditions: TC-1434 done

Steps:
1. In Settings, Email, write down how many are "used today."
2. On "Where is my parcel", add the internal note Called him.
3. On the SAMPLE ticket, send the reply Any news?
4. Look at the number in Settings, Email again
5. On "Where is my parcel", send the reply Goodbye., and look at the number once more

Expected: Step 4: the number is the same. The note, the sample customer and the emails about web form requests don't count.
Step 5: the number is one higher.

## TC-1436 — The Email page fits a window as narrow as a small phone
Type: Playwright
Playwright: the Email page fits a narrow window, follows dark mode and works with the keyboard alone

Preconditions: Chrome on a computer. Press Cmd + Option + I, click the small phone and tablet picture ("Toggle device toolbar") and set the width to 320. Signed in at qa-emails

Steps:
1. Go to https://qa-emails.chatnow.help/settings/email
2. Scroll down to the end
3. Clear "Sender name", and click "Save changes". Then reload the page

Expected: Step 1, on screen: only this page, with the link "Settings" and an arrow at the top, and the large title "Email" under it. "Copy" can be seen whole beside or under the address.
Step 2, on screen: "Save changes" is as wide as the field.
Step 3, message: "Enter a sender name", under the field.
Nothing is cut off, and the page doesn't move sideways.

## TC-1437 — The Email page looks right in dark mode
Type: Playwright
Playwright: the Email page fits a narrow window, follows dark mode and works with the keyboard alone

Preconditions: Your computer is switched to dark mode, and the window is wide again. Window 1 shows Settings, Email

Steps:
1. Look at the page
2. Click the switch twice, then "Save changes"
3. Switch back to light mode

Expected: Step 1, on screen: dark panes with a thin edge, and the box with your address darker still. Titles and what is in the fields are nearly white. "Copy" is light violet.
Step 2, on screen: you can see at once if the switch is on or off.
Step 2, message: "Changes saved", in light green in a box with a green edge.
Not there: any white or light-coloured box.

## TC-1438 — You can use the Email page with the keyboard only
Type: Playwright
Playwright: the Email page fits a narrow window, follows dark mode and works with the keyboard alone

Preconditions: Window 1 shows Settings, Email. In Safari, first turn on Settings, Advanced, "Press Tab to highlight each item on a webpage"

Steps:
1. Click in the title "Email", then press Tab four times
2. Go back to the switch with Shift + Tab, and press Space twice
3. Go to "Sender name", and press Enter

Expected: Step 1, on screen: a clear violet outline moves from "Copy" to "Sender name", the switch and "Save changes". It skips the box with your address.
Step 2, on screen: the switch goes off, then on again, and the words after it change too.
Step 3, message: "Changes saved". Enter did the same as "Save changes".

## TC-1439 — The Email page works on a real phone
Type: Manual only
By hand because: how it looks and feels on a real phone.

Preconditions: A phone, signed in at qa-emails, with Settings, Email open

Steps:
1. Tap "Copy", and paste into a note
2. Tap the switch twice, then tap in "Sender name"
3. Do the same with the phone in dark mode

Expected: Step 1: the note has qa-emails@mail.chatnow.help.
Step 2, on screen: the switch is easy to hit. The page doesn't zoom in when you tap the field, and nothing is cut off.
Step 3: everything is as easy to read in dark mode.

## TC-1440 — A blind person can use the Email page
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: A Mac with VoiceOver on (Cmd + F5). Window 1 shows Settings, Email

Steps:
1. Go to "Copy" and press Space
2. Clear "Sender name", go to "Save changes" and press Space
3. Type QA Customer Care, go to the switch, and press Space twice
4. Go to "Save changes" and press Space. Turn VoiceOver off

Expected: Step 1, you hear: "Copied".
Step 2, you hear: "Sender name", that it is not valid, and "Enter a sender name".
Step 3, you hear: the words of the switch, that it is a switch, that it is on, then off, then on.
Step 4, you hear: "Changes saved".

## TC-1441 — A reply that can't be sent says so, and nothing is lost
Type: Playwright
Playwright: a reply that can't be sent says so and stays, and Send again sends it once, to the address the customer has now

Preconditions: You can't stop the mail service by hand. The browser test stops it

Steps:
1. Write a reply, choose Solved in "Then set status to" and click "Send reply" while the mail service is down
2. Wait a few seconds
3. Reload the page

Expected: Step 1, on screen: the reply is in the ticket, with a grey clock after its date and time, and the status is Solved.
Step 2, message: "Not sent", in a box at the top for 5 seconds, with a red exclamation mark.
Step 2, on screen: the mark is a red circle with an exclamation mark. Under the reply, in red: an exclamation mark, "Not sent · Send again". "Send again" is violet and underlined.
Step 3, stays the same: the reply, the red mark, the red line, and the status Solved.

## TC-1442 — "Send again" sends the reply once, even when you click it twice
Type: Playwright
Playwright: a reply that can't be sent says so and stays, and Send again sends it once, to the address the customer has now

Preconditions: It needs a reply that wasn't sent. The browser test makes one

Steps:
1. Once the mail service works again, double-click "Send again"
2. Look in the customer's inbox

Expected: Step 1, goes away: the red line, at once.
Step 1, on screen: the mark is a grey clock, then a grey tick in a circle.
Step 1, message: "Emailed to " and the customer's address, at the top.
Step 2, email: the reply, one time.
Stays the same: the ticket's status, and the number of replies in it.

## TC-1443 — "Send again" says so when it fails again
Type: Playwright
Playwright: a reply that can't be sent says so and stays, and Send again sends it once, to the address the customer has now

Preconditions: You can't stop the mail service by hand. The browser test stops it

Steps:
1. Click "Send again" while the mail service is still down
2. Wait a few seconds

Expected: Step 1, on screen: the red line goes, and the mark is a grey clock. Pointing at it says "Sending".
Step 2, message: "Not sent", at the top once more.
Step 2, on screen: the red mark and "Not sent · Send again" are back.

## TC-1444 — "Send again" uses the address the customer has now
Type: Playwright
Playwright: a reply that can't be sent says so and stays, and Send again sends it once, to the address the customer has now

Preconditions: It needs a reply that wasn't sent. The browser test makes one

Steps:
1. On the customer's page, change their email address and save it
2. On the ticket, click "Send again" under the reply that wasn't sent

Expected: Email: the reply arrives at the new address, and not at the old one.
On screen: the mark of this reply says "Emailed to " and the new address. An earlier reply still says the old address, as that is where it went.

## TC-1445 — "Send again" works with the keyboard only
Type: Playwright
Playwright: a reply that can't be sent says so and stays, and Send again sends it once, to the address the customer has now

Preconditions: It needs a reply that wasn't sent. The browser test makes one

Steps:
1. Press Tab until "Send again" has the violet outline
2. Press Enter

Expected: Step 2, on screen: the violet ring moves to the mark of that reply, whose small box says "Sending", then "Emailed to " and the address.

## TC-1446 — "Not sent" is easy to read in dark mode and on a small phone
Type: Playwright
Playwright: a reply that can't be sent says so and stays, and Send again sends it once, to the address the customer has now

Preconditions: It needs a reply that wasn't sent. The browser test makes one

Steps:
1. Look at a reply that wasn't sent in a window 320 px wide
2. Switch to dark mode

Expected: Step 1, on screen: the red mark, "Not sent" and "Send again" can all be seen. "Send again" is tall enough to hit with a thumb.
Step 2, on screen: "Not sent" is light red, and "Send again" is light violet.
Nothing is cut off, and the page doesn't move sideways.

## TC-1447 — The 100th reply of a day still goes, and then a warning shows
Type: Playwright
Playwright: the 100th reply of a day is emailed, and the next is saved but not sent, with a warning under the box

Preconditions: It needs 100 replies in one day. The browser test sends them

Steps:
1. Send 99 replies, and look under "Send reply"
2. Send the 100th reply

Expected: Step 1, not there: any line under "Send reply".
Step 2, message: "Emailed to " and the customer's address, at the top. The reply has its tick.
Step 2, message: "Today's limit of 100 emails is used up. Your reply is saved, and you can send it again tomorrow."
Where: under "Send reply", in red, with a red circle and an exclamation mark in front.

## TC-1448 — The 101st reply is saved, but not sent
Type: Playwright
Playwright: the 100th reply of a day is emailed, and the next is saved but not sent, with a warning under the box

Preconditions: It needs 100 replies in one day. The browser test sends them

Steps:
1. Send one more reply
2. Look in the customer's inbox

Expected: Step 1, message: "Not sent: today's limit of 100 emails is used up", at the top for 5 seconds.
Step 1, on screen: the reply is in the ticket, with a red mark. Under it, in red: "Not sent: today's limit of 100 emails is used up · Send again".
Step 2, not there: an email with this reply.

## TC-1449 — "Send again" says the same until tomorrow
Type: Playwright
Playwright: the 100th reply of a day is emailed, and the next is saved but not sent, with a warning under the box

Preconditions: It needs 100 replies in one day. The browser test sends them

Steps:
1. Click "Send again" under the 101st reply

Expected: Message: "Not sent: today's limit of 100 emails is used up", at the top once more.
Stays the same: the red line with "Send again" under the reply.
Not there: an email with this reply.

## TC-1450 — The limit still shows after a reload, and in Settings
Type: Playwright
Playwright: the 100th reply of a day is emailed, and the next is saved but not sent, with a warning under the box

Preconditions: It needs 100 replies in one day. The browser test sends them

Steps:
1. Reload the ticket
2. Open Settings, Email, and scroll to the end

Expected: Step 1, stays the same: the red line under the 101st reply, and the red warning under "Send reply".
Step 2, on screen: "You can email customers 100 times a day. 100 used today."

## TC-1451 — The warning isn't there where nothing would be emailed
Type: Playwright
Playwright: the 100th reply of a day is emailed, and the next is saved but not sent, with a warning under the box

Preconditions: It needs 100 replies in one day. The browser test sends them

Steps:
1. Click "Internal note" above the box
2. Open the SAMPLE ticket

Expected: Step 1, goes away: the red warning under the button.
Step 2, on screen: only "Replies to the sample customer aren't emailed.", in grey.

## TC-1452 — One helpdesk's limit doesn't stop another
Type: Playwright
Playwright: the 100th reply of a day is emailed, and the next is saved but not sent, with a warning under the box

Preconditions: It needs 100 replies in one day. The browser test sends them

Steps:
1. At another helpdesk, make a ticket and send a reply on it

Expected: Message: "Emailed to " and the customer's address, at the top.
Not there: the warning about today's limit.

## TC-1453 — The limit's words are easy to read in dark mode and on a small phone
Type: Playwright
Playwright: the 100th reply of a day is emailed, and the next is saved but not sent, with a warning under the box

Preconditions: It needs 100 replies in one day. The browser test sends them

Steps:
1. Look at the 101st reply and at the warning under the box in a window 320 px wide
2. Switch to dark mode

Expected: Step 1, on screen: both wrap onto more lines, and "Send again" can be seen whole.
Step 2, on screen: both are light red, and "Send again" is light violet.
Nothing is cut off, and the page doesn't move sideways.

## TC-1454 — The tick turns green once the email is delivered
Type: Playwright
Playwright: a reply's mark goes from emailed to delivered to undelivered without a reload, its details say so, and toasts come and go

Preconditions: Preview setup done (steps 5 to 7). In Window 1, at qa-marks, make a ticket for you+tomp, Tom Baker, with the subject Where is my parcel, and send the reply It's on its way. Leave the ticket open. If the tick is green already, the preview hears from Amazon by itself: skip steps 1 and 2

Steps:
1. In Window 2, on the test page, go to "Deliver a reply". Type the address of qa-marks as "Address of the workspace" and 2 as "Deliver the last reply on ticket #", and click "Deliver"
2. Go back to Window 1, and wait up to a minute without reloading
3. Point at the mark after the reply's date and time

Expected: Step 1, message: "The last reply on ticket #2 in QA Marks was delivered to " and the address you+tomp.
Step 2, on screen: the grey tick in a circle has turned green.
Step 2, not there: a box at the top of the window.
Step 3, message: "Delivered to " and the address you+tomp, with a green tick in front, in the small box under the mark.

## TC-1455 — A reply that couldn't be delivered says so by itself, and its ticket is Open again
Type: Playwright
Playwright: a reply that couldn't be delivered says so and reopens the ticket, without a reload

Preconditions: TC-1454 done. Send the reply Are you there? on the same ticket, and leave it open. Its status is Pending

Steps:
1. In Window 2, on the test page, go to "Bounce a reply". Type the address of qa-marks as "Workspace's address" and 2 as "Bounce the last reply on ticket #", and click "Bounce"
2. Go back to Window 1, and wait up to a minute without reloading
3. Point at the mark of "Are you there?"

Expected: Step 1, message: "The last reply on ticket #2 in QA Marks couldn't be delivered to " and the address you+tomp.
Step 2, message: "Couldn't be delivered to " and the address you+tomp, in a white box at the top of the window, with a red exclamation mark in front. It goes by itself after 5 seconds.
Step 2, on screen: the mark of "Are you there?" is a red circle with an exclamation mark. The status is Open, on the ticket and in the list. The last line of the ticket says "A reply couldn't be delivered, so status changed from Pending to Open".
Step 3, message: "Couldn't be delivered to " and the address, in the small box.
Stays the same: the mark of the first reply.
Not there: a line under the reply, or "Send again", as the address is wrong.

## TC-1456 — What you are typing stays when a reply comes back
Type: Playwright
Playwright: a reply that couldn't be delivered says so and reopens the ticket, without a reload

Preconditions: TC-1455 done. Send the reply Hello? on the same ticket

Steps:
1. Type One more thing in the reply box, without sending it
2. In Window 2, click "Bounce" again for ticket 2
3. Go back to Window 1, and wait for the red mark

Expected: Stays the same: One more thing is still in the reply box.

## TC-1457 — Hearing of the same failure twice changes nothing
Type: Playwright
Playwright: a reply that couldn't be delivered says so and reopens the ticket, without a reload

Preconditions: TC-1456 done

Steps:
1. In Window 2, click "Bounce" for ticket 2 once more
2. Reload Window 1

Expected: Step 1, message: "The last reply on ticket #2 in QA Marks had already bounced. Nothing changed."
Step 2, on screen: there is no new line in the ticket, and the status is Open.

## TC-1458 — A Solved ticket comes back to the inbox
Type: Playwright
Playwright: a reply on a solved ticket that bounces brings that ticket back to Open and names the address, and no other ticket changes

Preconditions: TC-1457 done. Empty the reply box

Steps:
1. Type It is sorted., choose Solved in "Then set status to" and click "Send reply"
2. In Window 2, click "Bounce" for ticket 2
3. In Window 1, click the inbox picture in the narrow bar on the left, and look at the list after a reload
4. Open "Where is my parcel"

Expected: Step 3, on screen: "Where is my parcel" is in the list, with Open. Solved tickets aren't in this list.
Step 4, on screen: the status is Open, and the last line says "A reply couldn't be delivered, so status changed from Solved to Open".

## TC-1459 — A ticket that is Open already stays Open, and moves to the top of the list
Type: Playwright
Playwright: a bounce leaves an Open ticket Open and a deleted one as it was, and the next reply goes to the corrected address

Preconditions: TC-1458 done

Steps:
1. On "Where is my parcel", type Which address is right?, choose Open in "Then set status to" and click "Send reply"
2. Make another ticket, with the subject Broken lamp. It is now the first in the list
3. Open "Where is my parcel" again. In Window 2, click "Bounce" for ticket 2
4. Go back to Window 1, and wait up to a minute without reloading

Expected: Step 4, on screen: the reply has the red mark. The status is still Open. "Where is my parcel" is the first in the list.
Step 4, not there: a new line in the ticket about its status.

## TC-1460 — A deleted ticket stays as it was, but for the mark
Type: Playwright
Playwright: a bounce leaves an Open ticket Open and a deleted one as it was, and the next reply goes to the corrected address

Preconditions: TC-1459 done

Steps:
1. On "Where is my parcel", type All done., choose Solved in "Then set status to" and click "Send reply". Wait for its tick
2. Click "Delete". Don't close the bar with "Undo"
3. In Window 2, click "Bounce" for ticket 2
4. In Window 1, click "Undo"

Expected: Step 3, message: "The last reply on ticket #2 in QA Marks couldn't be delivered to " and the address you+tomp.
Step 4, on screen: the ticket is back. "All done." has the red mark. The status is still Solved, and the last lines say only that you deleted the ticket and restored it.
Not there: "A reply couldn't be delivered, so status changed from Solved to Open".

## TC-1461 — The next reply goes to the corrected address
Type: Playwright
Playwright: a bounce leaves an Open ticket Open and a deleted one as it was, and the next reply goes to the corrected address

Preconditions: TC-1460 done. You have another address of your own, you+tomnew

Steps:
1. Open the customer Tom Baker, change "Email" to you+tomnew and click "Save changes"
2. Open "Where is my parcel", and send the reply Now it should arrive.
3. Point at the mark of this reply, then at the red mark above it

Expected: Step 2, message: "Emailed to " and the address you+tomnew, at the top.
Step 2, email: it is in the inbox of you+tomnew.
Step 3, message: "Emailed to " and the address you+tomnew. The red mark still says "Couldn't be delivered to " and the address you+tomp.

## TC-1462 — The green and the red mark can be told apart in dark mode and on a small phone
Type: Playwright
Playwright: marks, their details and toasts fit a small phone with a long address, and follow dark mode

Preconditions: TC-1461 done. Switch your computer to dark mode, and make the window 320 px wide (Cmd + Option + I, then the small phone and tablet picture)

Steps:
1. In Window 2, click "Deliver" for ticket 2, and wait up to a minute
2. Tap the mark of the last reply, then the red mark above it
3. Switch back to light mode, and make the window wide again

Expected: Step 2, on screen: the first is a light green tick, and the second a light red exclamation mark. Each opens a dark box with nearly white words: "Delivered to " and "Couldn't be delivered to ", each with its whole address.
Nothing is cut off, and the page doesn't move sideways.

## TC-1463 — A blind person hears that a reply came back
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: A Mac with VoiceOver on (Cmd + F5). Send one more reply on a ticket of qa-marks, leaving it Pending, and leave the cursor in the reply box

Steps:
1. In Window 2, click "Bounce" for that ticket, and go back to Window 1
2. Wait up to a minute, without pressing anything

Expected: Step 2, you hear: "Couldn't be delivered to " and the customer's address, and "A reply couldn't be delivered, so status changed from Pending to Open".
Stays the same: the cursor is still in the reply box.

## TC-1464 — A real failure on the live site reaches the ticket
Type: Manual only
By hand because: only the real mail service can refuse a real address.

Preconditions: Live, Window 1, at qa-emails. You need a Gmail address that nobody has, such as qa-nobody-31122026@gmail.com

Steps:
1. Make a ticket for that address, send the reply Hello, and leave the ticket open
2. Wait ten minutes
3. Send the reply Hello again, and wait ten minutes more

Expected: Step 2, on screen, without a reload: the mark is a red circle with an exclamation mark, and the status went from Pending to Open.
Step 3, on screen: the same for the second reply.

## TC-1465 — Amazon's own news reaches a UK helpdesk's ticket
Type: Manual only
By hand because: only Amazon can send its own news, and only to the one preview it calls.

Preconditions: A preview that Amazon calls (docs/runbooks/189-amazon-receiving.md: ask Claude to set it up), with qa-marks on it. Don't use the test page

Steps:
1. Make a ticket for success@simulator.amazonses.com, Amazon's own test address. Send a reply, and wait a minute without reloading
2. Do the same for an address of your own, and look in its inbox
3. Do the same for bounce@simulator.amazonses.com

Expected: Steps 1 and 2, on screen: the tick is grey, then green within a minute.
Step 2, email: the reply is there.
Step 3, on screen: the mark turns into a red circle with an exclamation mark, and is never green. The status is Open again.

## TC-1466 — Amazon's own news reaches an EU helpdesk's ticket
Type: Manual only
By hand because: only Amazon can send its own news, and only to the one preview it calls.

Preconditions: The same preview as TC-1465, with a helpdesk on it whose data region is EU (Frankfurt)

Steps:
1. Make a ticket for success@simulator.amazonses.com, send a reply, and wait a minute without reloading

Expected: On screen: the tick is grey, then green within a minute.

## TC-1467 — You get no emails about tickets until you ask for them
Type: Playwright
Playwright: a staff member switches on emails about tickets, and Open ticket leads to the ticket even when signed out

Preconditions: Preview setup done. In Window 2, open the test page

Steps:
1. Under "Send an email in", type Tom Baker <you+tomp> as "From", with your own address and the < and >, the address of qa-marks as "To", and Before the switch as "Subject". Click "Send"
2. Wait two minutes, and look in the inbox of you+m3, your sign-in address at qa-marks

Expected: Step 1, message: "Ticket #" and its number, then "made in QA Marks. Its receipt is being sent."
Step 2, not there: an email about this ticket.

## TC-1468 — A new ticket is emailed to you once you turn the switch on
Type: Playwright
Playwright: a staff member switches on emails about tickets, and Open ticket leads to the ticket even when signed out

Preconditions: In Window 1, click your initials at the bottom left, then "Your details". Turn on "Email me about new tickets and customer replies" and click "Save changes"

Steps:
1. On the test page, send in an email from Tom Baker <you+tomp> with the subject Wrong size and the message It is too small.
2. Open the new email in the inbox of you+m3

Expected: Email, from: ChatNow, and not QA Marks.
Email, subject: "New ticket #5: Wrong size", with the number that the test page gave.
Email, text, from top to bottom:
- "Tom Baker (you+tomp) wrote:", with the whole address
- "It is too small."
- a violet button, "Open ticket"
- "You can't answer by replying to this email. To stop these emails, open Your details."

## TC-1469 — A customer's reply is emailed to you, with the new message only
Type: Playwright
Playwright: a staff member switches on emails about tickets, and Open ticket leads to the ticket even when signed out

Preconditions: TC-1468 done

Steps:
1. On the test page, send in an email from the same address, with Any news? as "Message" and the ticket's number as "In reply to ticket #"
2. Open the new email in the inbox of you+m3

Expected: Step 1, message: "Reply added to ticket #" and the number, then "in QA Marks. A reply gets no receipt."
Email, subject: "Tom Baker replied on #5: Wrong size", with that ticket's number.
Email, text: "Tom Baker (you+tomp) wrote:", then "Any news?", the button "Open ticket", and "You can't answer by replying to this email. To stop these emails, open Your details."
Not there: "It is too small."

## TC-1470 — A request on the web form is emailed to you, once the customer confirms it
Type: Playwright
Playwright: a staff member is emailed what customers do on any ticket, and never about their own work

Preconditions: TC-1468 done

Steps:
1. In Window 2, open the web form of qa-marks: the preview's address with /contact after it. If it asks for a subdomain, type qa-marks
2. Fill it in for you+tomp, with the subject From the form and the message Hello there., and send it. Look in the inbox of you+m3
3. Open the email in the inbox of you+tomp, and click "Send my request"
4. Look in the inbox of you+m3 again

Expected: Step 2, not there: an email about it.
Step 4, email, subject: "New ticket #", its number, and ": From the form".
Step 4, email, text: "Tom Baker (you+tomp) wrote:", then "Hello there."

## TC-1471 — You are emailed about a ticket that is yours, too
Type: Playwright
Playwright: a staff member is emailed what customers do on any ticket, and never about their own work

Preconditions: TC-1469 done

Steps:
1. In Window 1, open "Wrong size" and choose Priya Shah as "Assignee"
2. On the test page, send in Hello? as a reply to that ticket

Expected: Email, to you+m3: "Tom Baker replied on #5: Wrong size", with "Hello?" and that ticket's number.

## TC-1472 — You get no email about what you do yourself
Type: Playwright
Playwright: a staff member is emailed what customers do on any ticket, and never about their own work

Preconditions: TC-1471 done

Steps:
1. In Window 1, make a ticket for you+tomp with the subject Typed in by me
2. Send a reply on it, and add an internal note
3. Wait two minutes, and look in the inbox of you+m3

Expected: Not there: any email about "Typed in by me".

## TC-1473 — You are emailed when your reply couldn't be delivered
Type: Playwright
Playwright: a staff member switches on emails about tickets, and Open ticket leads to the ticket even when signed out

Preconditions: TC-1472 done. "Typed in by me" is Pending

Steps:
1. On the test page, bounce the last reply on that ticket
2. Open the new email in the inbox of you+m3

Expected: Email, subject: "Your reply on #7 couldn't be delivered", with that ticket's number.
Email, text: "Your reply on #7, "Typed in by me", couldn't be delivered to you+tomp. Check the address is right. The ticket is Open again.", with that number and the whole address. Then the button "Open ticket", and "You can't answer by replying to this email. To stop these emails, open Your details."

## TC-1474 — That email doesn't say Open again when the ticket was Open all along
Type: Playwright
Playwright: a staff member is emailed what customers do on any ticket, and never about their own work

Preconditions: TC-1473 done

Steps:
1. On "Typed in by me", send the reply Second try with Open chosen in "Then set status to"
2. On the test page, bounce the last reply on that ticket
3. Open the new email in the inbox of you+m3

Expected: Email, text: it says "Check the address is right."
Not there: "The ticket is Open again."

## TC-1475 — A customer's symbols and paragraphs arrive in your email as they wrote them
Type: Playwright
Playwright: a staff member is emailed what customers do on any ticket, and never about their own work

Preconditions: TC-1468 done

Steps:
1. On the test page, send in an email with the subject <b>Sale</b> & "more" and a message of two paragraphs: First <i>line</i>, an empty line, then Second line
2. Open the new email in the inbox of you+m3

Expected: Email, subject: it ends with <b>Sale</b> & "more", with the same signs.
Email, text: First <i>line</i>, then an empty line, then Second line.
Not there: bold or slanted letters, or codes such as &lt;.

## TC-1476 — "Open ticket" opens the ticket where you are signed in
Type: Playwright
Playwright: a staff member switches on emails about tickets, and Open ticket leads to the ticket even when signed out

Preconditions: TC-1468 done. The browser of Window 1 is signed in at qa-marks

Steps:
1. In the email "New ticket", right-click "Open ticket", copy the link, and paste it in the address bar of Window 1

Expected: On screen: the ticket "Wrong size", open.
Not there: "Sign in".

## TC-1477 — "Open ticket" asks you to sign in first, then opens the ticket
Type: Playwright
Playwright: a staff member switches on emails about tickets, and Open ticket leads to the ticket even when signed out

Preconditions: TC-1476 done. Window 2 isn't signed in at qa-marks

Steps:
1. Paste the same link in the address bar of Window 2. If it asks for a subdomain, type qa-marks
2. Sign in as you+m3

Expected: Step 1, on screen: the page "Sign in".
Step 2, on screen: the ticket "Wrong size", and not only the inbox.

## TC-1478 — Another helpdesk's staff can't open that link
Type: Playwright
Playwright: a staff member is emailed what customers do on any ticket, and never about their own work

Preconditions: Live. In Window 1, at qa-emails, open "Where is my parcel" and copy its address. Window 2 is signed in at qa-other

Steps:
1. Paste the address in the address bar of Window 2

Expected: On screen: the page "Sign in".
Not there: the ticket, or its customer's name.

## TC-1479 — Emails to you don't use up the day's 100
Type: Playwright
Playwright: a staff member is emailed what customers do on any ticket, and never about their own work

Preconditions: The switch in Your details is on, at qa-marks

Steps:
1. In Settings, Email, write down how many are "used today."
2. On the test page, send in an email with the subject One more
3. Wait for the email in the inbox of you+m3, then reload Settings, Email

Expected: Stays the same: the number "used today."

## TC-1480 — No more emails come once you turn the switch off
Type: Playwright
Playwright: a staff member is emailed what customers do on any ticket, and never about their own work

Preconditions: TC-1479 done

Steps:
1. In "Your details", turn off "Email me about new tickets and customer replies" and click "Save changes"
2. On the test page, send in an email with the subject After the switch
3. Wait two minutes, and look in the inbox of you+m3

Expected: Not there: an email about "After the switch".

## TC-1481 — The emails to you are easy to read on a real phone, in dark mode
Type: Manual only
By hand because: only a real mail app on a real phone shows how the email looks there.

Preconditions: A phone in dark mode, with the inbox of you+m3 in its mail app, and the email of TC-1475 in it

Steps:
1. Open the email of TC-1475
2. Tap "Open ticket"

Expected: Step 1, on screen: the paragraphs are apart. The button and the last line are easy to read, and nothing is cut off.
Step 2, on screen: the ticket, or "Sign in" and then the ticket.

## TC-1482 — Signing in again opens the ticket you had open when you were signed out
Type: Playwright
Playwright: signing in again from the page an open ticket or a waiting inbox turned into opens the ticket, the first time

Preconditions: Live. Window 1 shows "Where is my parcel" at qa-emails, whose replies have a tick

Steps:
1. Open https://qa-emails.chatnow.help in a second tab of Window 1. Click your initials at the bottom left, then Sign out
2. Go back to the tab with the ticket, and wait a minute without reloading
3. Sign in as you+m1

Expected: Step 2, on screen: the page "Sign in".
Step 3, on screen: the ticket "Where is my parcel".
Not there: "Sign in" once more, with empty fields.

## TC-1483 — Signing in again opens the ticket you clicked in an inbox left open
Type: Playwright
Playwright: signing in again from the page an open ticket or a waiting inbox turned into opens the ticket, the first time

Preconditions: TC-1482 done. Window 1 shows the inbox of qa-emails

Steps:
1. Open https://qa-emails.chatnow.help in a second tab of Window 1. Click your initials at the bottom left, then Sign out
2. Go back to the first tab, and click the sample ticket in the list
3. Sign in as you+m1

Expected: Step 2, on screen: the page "Sign in".
Step 3, on screen: the same ticket opens, "SAMPLE: Unable to sign in after a password reset".
Not there: "Sign in" once more, with empty fields.
