# Area 16: Held list, suspending and spam
Release: R3a to R3c · Requirements: REQ-1601 to REQ-1613

What shouldn't become a ticket by itself waits under **Held**, the last choice in the Status menu, with the reason and the days it has left: a web form request that its sender hasn't confirmed (7 days), and automatic, risky or unwanted
email (14 days). **Make a ticket** lets a message through and **Delete** ends it, both at once. **Suspend customer** and **Mark as spam** stop someone for good, until it is lifted or undone.
The same rows are in the owner's test sheet, in the tab "Run – 16 Held list and spam", with the setup they start from.

Integration tests check what nobody can see or make by hand. `src/features/held-messages/held-messages.test.ts`: 50 to a page; the days counting down to 1; one ticket and one receipt however often, or at the same moment as the sender's link,
"Make a ticket" is pressed; staff who may not see the list; another workspace's message. `src/features/held-messages/suspended-customer.test.ts`: messages held for another reason, or from someone else, stay held when a suspension is
lifted; a customer whose address was changed meanwhile. `src/features/portal/requests.test.ts`: a held reply from the portal whose ticket was deleted or moved meanwhile, and several let through at once. `src/features/tickets/spam.test.ts`: a suspension lifted, or set again, before Undo; Undo pressed twice at once. `src/lib/automatic-mail.test.ts`: the headers of real automatic mail. `src/features/receiving/receiving.test.ts`: the
order of the reasons; the 20th and 21st email in an hour, and the next one after it. `src/features/auth/daily-cleanup.test.ts`: the daily job deletes a message when its days are over.

- REQ-1601 (TC-1601, TC-1602, TC-1603, TC-1604, TC-1605, TC-1606, TC-1607, TC-1608): As an owner, I want to see what is waiting and why, so that no real customer is missed.
- REQ-1602 (TC-1609, TC-1610, TC-1611, TC-1612, TC-1613): As an owner, I want to make a ticket of a held message so that a real customer gets an answer.
- REQ-1603 (TC-1614, TC-1615, TC-1616): As an owner, I want to delete a held message in one click so that junk is gone.
- REQ-1604 (TC-1617, TC-1618, TC-1619, TC-1620): As an owner, I want the right thing to happen when a message was confirmed or deleted while I looked at it, so that I never delete a real request or make two tickets.
- REQ-1605 (TC-1621, TC-1622): As an owner, I want held messages to stay private so that nobody outside my helpdesk reads them.
- REQ-1606 (TC-1623, TC-1624, TC-1625, TC-1626, TC-1627): As an owner, I want to suspend a customer so that they can't bother us any more.
- REQ-1607 (TC-1628, TC-1629): As an owner, I want to know that a suspended customer isn't emailed so that I don't wait for an answer.
- REQ-1608 (TC-1630, TC-1631, TC-1632, TC-1633, TC-1634, TC-1672, TC-1673): As an owner, I want what a suspended customer sends to be held, without telling them, so that they don't try another way.
- REQ-1609 (TC-1635, TC-1636, TC-1637, TC-1638, TC-1639): As an owner, I want to lift a suspension so that a mistake costs the customer nothing.
- REQ-1610 (TC-1640, TC-1641, TC-1642, TC-1643, TC-1644, TC-1645, TC-1646, TC-1647): As an owner, I want to mark a ticket as spam so that the ticket goes and its sender stops.
- REQ-1611 (TC-1648, TC-1649, TC-1650, TC-1651, TC-1652, TC-1653, TC-1654, TC-1655, TC-1656, TC-1657): As an owner, I want to do all this on any device, and with the keyboard, so that I can keep the inbox clean wherever I am.
- REQ-1612 (TC-1658, TC-1659, TC-1660, TC-1661, TC-1662, TC-1663, TC-1664, TC-1665, TC-1666, TC-1667): As an owner, I want automatic and dangerous email held, with the reason, so that it never becomes a ticket or gets an answer.
- REQ-1613 (TC-1668, TC-1669, TC-1670, TC-1671): As an owner, I want real automatic mail held and old messages deleted, so that Held looks after itself.

## TC-1601 — "Held" is the last choice in the Status menu, and says when nothing is held
Type: Playwright
Playwright: Held is the last choice in Status, and says when nothing is held

Preconditions: Setup done. The inbox is open in Window 1

Steps:
1. Click "Status: All" above the list
2. Choose "Held"
3. Click "Show all statuses"

Expected: Step 1, on screen, from top to bottom: "All statuses" with a tick, "New", "Open", "Pending", "On-hold", "Solved", then a thin line, "Deleted tickets" and "Held".
Step 2, on screen: the button says "Status: Held". In the middle of the list: "Nothing is held." with the button "Show all statuses" under it. On the right: "No message open." in bold, and "Choose one from the list."
Not there, in step 2: the "Sort" button.
Step 3, on screen: "Status: All", with the sample ticket.

## TC-1602 — A request from the web form waits in Held until its sender confirms it
Type: Playwright
Playwright: a request that isn't confirmed waits in Held, where the owner can read all of it

Preconditions: TC-1601 done

Steps:
1. In Window 2, go to https://qa-held.chatnow.help/contact
2. Type Tom in "First name", Baker in "Surname", you@ (Tom's address) in "Email", Where is my parcel in "Subject", and two lines in "Message": It was due on Monday. and Is it lost?
3. Tick the box if it asks you to, and click "Send request"
4. Don't open the link in the email
5. In Window 1, reload the page and look at the list
6. Click "Status: All" and choose "Held"

Expected: Step 3, on screen: "Check your email to send your request".
Step 5, not there: "Where is my parcel". The list only has the sample ticket.
Step 6, on screen: "Where is my parcel" is in the list, with "1–1 of 1" at the bottom.

## TC-1603 — A held message's row says who sent it, why it is held and how long it stays
Type: Playwright
Playwright: a request that isn't confirmed waits in Held, where the owner can read all of it

Preconditions: TC-1602 done. Held is open in Window 1

Steps:
1. Read the row "Where is my parcel" from top to bottom
2. Move the pointer over "Make a ticket", then over "Delete", without clicking

Expected: Step 1, on screen, from top to bottom:
- "Where is my parcel" in bold, and at the right the date and time you sent it
- "Tom Baker · " and Tom's address, in grey
- "Waiting for the sender to confirm"
- "Deleted for good in 7 days", in grey
- "Make a ticket" with violet words and outline, and "Delete" with red words and outline
Step 2, on screen: the violet of "Make a ticket" gets darker, and "Delete" gets a light red fill.

## TC-1604 — The newest held message comes first
Type: Playwright
Playwright: a request that isn't confirmed waits in Held, where the owner can read all of it

Preconditions: TC-1603 done

Steps:
1. In Window 2, send two more requests from the web form, in this order: Ana Diaz, you+ana, Subject Cheap watches, Message Buy now. Then Sam Lee, you+sam, Subject Broken lid, Message It came broken.
2. Don't open the links in the emails
3. In Window 1, reload the page

Expected: Step 3, on screen, from top to bottom: "Broken lid", "Cheap watches", "Where is my parcel", with "1–3 of 3" at the bottom.

## TC-1605 — You can read the whole message before you decide
Type: Playwright
Playwright: a request that isn't confirmed waits in Held, where the owner can read all of it

Preconditions: TC-1604 done

Steps:
1. Click "Where is my parcel" in the list
2. Read the right side from top to bottom

Expected: On screen, on the right, from top to bottom:
- "Held · " and the date and time, in small grey letters. At the far right "Delete", with a red outline, and "Make a ticket", filled violet
- the title "Where is my parcel"
- "Tom Baker" in bold, and Tom's address
- "Waiting for the sender to confirm · Deleted for good in 7 days"
- in a light violet box: "Tom Baker", the date and time, "It was due on Monday." and "Is it lost?" on two lines, and "From the web form"
In the list, the row is light grey with a violet bar at its left edge.
Not there: a box to reply in, or "Customer" on the right.

## TC-1606 — Reload, Back and Forward work with a held message open
Type: Playwright
Playwright: a request that isn't confirmed waits in Held, where the owner can read all of it

Preconditions: TC-1605 done. "Where is my parcel" is open

Steps:
1. Reload the page
2. Click "Cheap watches" in the list
3. Press the browser's Back button
4. Press the browser's Forward button

Expected: Step 1, on screen: "Where is my parcel" is still open, beside the list "Status: Held".
Step 3, on screen: "Where is my parcel" again.
Step 4, on screen: "Cheap watches" again.

## TC-1607 — The search box doesn't look in held messages
Type: Playwright
Playwright: a request that isn't confirmed waits in Held, where the owner can read all of it

Preconditions: TC-1606 done. No ticket is about watches yet

Steps:
1. Type watches in the search box above the list, and press Enter
2. Click "Clear search" in the search box

Expected: Step 1, message: No tickets or customers match "watches".
Where: in the middle of the list, with the button "Clear search" under it.
Stays the same: the held message that was open on the right.
Step 2, on screen: the three held messages again, under "Status: Held".

## TC-1608 — A very long subject is cut off in the list, and whole in the message
Type: Playwright
Playwright: a request that isn't confirmed waits in Held, where the owner can read all of it

Preconditions: TC-1607 done

Steps:
1. In Window 2, send a request as Ana Diaz, you+ana, with the Subject Question about the blue kettle with the glass lid that I bought for my sister in November and the Message Does it switch itself off?
2. In Window 1, reload the page and look at the first row
3. Click it

Expected: Step 2, on screen: the subject ends in "…" on one line, and the date beside it is whole.
Step 3, on screen, on the right: the whole subject, over as many lines as it needs. Nothing is cut off.

## TC-1609 — "Make a ticket" opens the ticket beside the Held list
Type: Playwright
Playwright: a held message is made a ticket once, and its sender gets a receipt

Preconditions: TC-1608 done

Steps:
1. Click "Where is my parcel" in the list
2. Click "Make a ticket" above the message
3. Read the ticket, and the list on the left

Expected: Step 2, on screen: the button turns grey and says "Making ticket" for a moment. There is no question.
Step 3, on screen: the ticket "Where is my parcel", with "#2 · created", today's date and "from the web form". Status is "New", Priority "Normal" and Assignee "Unassigned". In the conversation, from top to bottom: Tom's message, "Tom Baker created the ticket from the web form" and "Priya Shah made the ticket from a held message", each with the date and time.
Goes away: "Where is my parcel" from the list, which still says "Status: Held".

## TC-1610 — The sender gets the usual receipt
Type: Playwright
Playwright: a held message is made a ticket once, and its sender gets a receipt

Preconditions: TC-1609 done

Steps:
1. Look in the inbox of Tom's address

Expected: Email: from "QA Held Support", one only, with the subject "Where is my parcel [#2]". It says: "We've got your request and we'll reply by email." and "Your reference is #2. To add anything, reply to this email."

## TC-1611 — The sender's own link then says the request was sent
Type: Playwright
Playwright: a held message is made a ticket once, and its sender gets a receipt

Preconditions: TC-1610 done

Steps:
1. In Window 2, open the link in the earlier email to Tom, "Confirm your request to QA Held Support"

Expected: On screen: the title "Request sent", and "This request was already sent. Its reference is #2."
Not there: a second "Where is my parcel" in the inbox.

## TC-1612 — A double click on a row's "Make a ticket" makes one ticket
Type: Playwright
Playwright: a held message is made a ticket once, and its sender gets a receipt

Preconditions: TC-1611 done. Held is open in Window 1

Steps:
1. Double-click "Make a ticket" on the row about the blue kettle, without opening it first
2. Click "Status: Held" and choose "All statuses"

Expected: Step 1, on screen: the ticket about the blue kettle is open, and its row is gone from Held.
Step 2, on screen: the blue kettle is in the list once, as #3.

## TC-1613 — A search stays when you make a ticket
Type: Playwright
Playwright: a held message is made a ticket once, and its sender gets a receipt

Preconditions: TC-1612 done. In Window 2, send a request as Ana Diaz, you+ana, Subject Parcel for Ana and Message Has it been sent?. In Window 1, open "Parcel for Ana" from Held

Steps:
1. Type parcel in the search box and press Enter
2. Click "Make a ticket" above the message
3. Click "Clear search" in the search box

Expected: Step 1, on screen: the list has the ticket "Where is my parcel". "Parcel for Ana" is still open on the right.
Step 2, on screen: the ticket "Parcel for Ana" is open. The search box still says "parcel", and the list has both tickets.
Step 3, on screen: "Status: Held" again, without "Parcel for Ana". The ticket stays open.

## TC-1614 — "Delete" on a row takes the message away at once
Type: Playwright
Playwright: a held message is deleted at once and for good

Preconditions: TC-1613 done. The ticket "Parcel for Ana" is open beside the Held list

Steps:
1. Click "Delete" on the row "Cheap watches"
2. Look at the list, and at the ticket

Expected: Step 1, on screen: the button turns grey and says "Deleting" for a moment, and the row goes.
Stays the same: the ticket on the right, and the row "Broken lid".
Not there: a question such as "Are you sure?", or "Undo". This can't be undone.

## TC-1615 — The sender's link stops working once the message is deleted
Type: Playwright
Playwright: a held message is deleted at once and for good

Preconditions: TC-1614 done

Steps:
1. In Window 2, open the link in Ana's email about "Cheap watches" (her first)

Expected: On screen: the title "This link no longer works", then "Send your request again." and a violet button "Contact us", which leads to the web form.
Not there: a ticket "Cheap watches" in the inbox.

## TC-1616 — "Delete" above an open message leads back to the list, and Back doesn't bring it back
Type: Playwright
Playwright: a held message is deleted at once and for good

Preconditions: TC-1615 done

Steps:
1. In Window 1, click "Broken lid" in the Held list
2. Click "Delete" above the message
3. Press the browser's Back button

Expected: Step 2, on screen: the row is gone. On the right: "No message open." and "Choose one from the list."
Step 3, not there: "Broken lid", in the list or on the right.

## TC-1617 — "Delete" doesn't delete a message that its sender has just confirmed
Type: Playwright
Playwright: a held message that was confirmed or deleted meanwhile opens its ticket, or leaves the list

Preconditions: In Window 2, send a request as Tom Baker with Tom's address, Subject Refund for order 1042 and Message I sent it back. In Window 1, open it from Held

Steps:
1. In Window 2, open the link in Tom's newest email
2. In Window 1, without reloading, click "Delete" above the message

Expected: Step 1, on screen: "Request sent", and "Your reference is" with a number, such as #5.
Step 2, on screen: the ticket "Refund for order 1042" opens, with that number. Its conversation has Tom's message and "Tom Baker created the ticket from the web form".
Not there: "made the ticket from a held message". Nothing was deleted.

## TC-1618 — "Make a ticket" makes no second ticket of a message that its sender has just confirmed
Type: Playwright
Playwright: a held message that was confirmed or deleted meanwhile opens its ticket, or leaves the list

Preconditions: In Window 2, send a request as Sam Lee, you+sam, Subject Do you sell lamps and Message A tall one. In Window 1, open Held, but not the message

Steps:
1. In Window 2, open the link in Sam's newest email
2. In Window 1, without reloading, click "Make a ticket" on the row "Do you sell lamps"
3. Click "Status: Held" and choose "All statuses"

Expected: Step 2, on screen: the ticket "Do you sell lamps" opens, with the number that Window 2 says. Its last line is "Sam Lee created the ticket from the web form".
Step 3, on screen: it is in the list once.

## TC-1619 — The address of a message that became a ticket opens the ticket
Type: Playwright
Playwright: a held message that was confirmed or deleted meanwhile opens its ticket, or leaves the list

Preconditions: In Window 2, send a request as Sam Lee, you+sam, Subject Spare part and Message For the lamp. In Window 1, open it from Held and copy the page's address

Steps:
1. Click "Make a ticket" above the message
2. Go to the address you copied

Expected: Step 2, on screen: the ticket "Spare part", beside the list "Status: Held".

## TC-1620 — A message that was deleted in another window just leaves the list
Type: Playwright
Playwright: a held message that was confirmed or deleted meanwhile opens its ticket, or leaves the list

Preconditions: In Window 2, send a request as Zoe Hill, you+zoe, Subject Old news and Message Hello. In Window 1, open Held in two tabs, and open "Old news" in both

Steps:
1. In the first tab, click "Delete" above the message
2. In the second tab, without reloading, click "Make a ticket" above the message

Expected: Step 2, on screen: "No message open." and "Choose one from the list.", and "Old news" is no longer in the list.
Not there: an error, or a ticket "Old news".

## TC-1621 — Someone who isn't signed in can't read a held message
Type: Playwright
Playwright: a held message's address shows nothing to someone signed out or in another helpdesk

Preconditions: In Window 2, send a request as Zoe Hill, you+zoe, Subject Private question and Message Please keep this to yourself. In Window 1, open it from Held and copy the page's address

Steps:
1. In Window 2, which isn't signed in, go to the address

Expected: On screen: the page "Sign in".
Not there: the subject, the message, or Zoe's name or address.

## TC-1622 — Another helpdesk can't read your held message
Type: Playwright
Playwright: a held message's address shows nothing to someone signed out or in another helpdesk

Preconditions: TC-1621 done. In Window 2, sign in to your second helpdesk, such as qa-other

Steps:
1. In Window 2, go to the address you copied, but with qa-other in place of qa-held
2. Sign out of qa-other

Expected: Step 1, on screen: the inbox of qa-other, with "Status: Held" and "No message open."
Not there: "Private question", in the list or on the right.

## TC-1623 — "Suspend customer" is easy to find and looks like a warning
Type: Playwright
Playwright: the owner suspends a customer, whose replies are then saved but not emailed, and lifts it

Preconditions: Window 1 is wide. The ticket "Where is my parcel" is open

Steps:
1. In "Customer" on the right, click "Open customer"
2. Look at the top of Tom Baker's page

Expected: Step 2, on screen: in small grey letters "Customer since" and the date. On the same line, at the far right: "Suspend customer", with red words and a thin red outline.
Not there: "Suspended".

## TC-1624 — Suspending happens at once, and the page says what it means
Type: Playwright
Playwright: the owner suspends a customer, whose replies are then saved but not emailed, and lifts it

Preconditions: TC-1623 done. Tom Baker's page is open

Steps:
1. Click "Suspend customer"
2. Read the top of the page

Expected: Step 1, on screen: the button turns grey and says "Suspending" for a moment, then goes. There is no question.
Step 2, on screen: beside the name, a small red label "Suspended" with a "no entry" sign in front.
Message: "Tom Baker is suspended. Anything new they send is held, and they are emailed nothing."
Where: in a box with a thin grey outline under the name, the first sentence in bold, with the button "Lift suspension" (violet words and outline) at its right.
Goes away: "Suspend customer", and "Ask for details" lower on the page.

## TC-1625 — The Customers list shows who is suspended
Type: Playwright
Playwright: the owner suspends a customer, whose replies are then saved but not emailed, and lifts it

Preconditions: TC-1624 done

Steps:
1. Look at the list of customers on the left
2. Reload the page

Expected: On screen, both times: "Tom Baker" has the red label "Suspended" at the right of the row. No other customer has it.

## TC-1626 — The sample customer can't be suspended
Type: Playwright
Playwright: the owner suspends a customer, whose replies are then saved but not emailed, and lifts it

Preconditions: TC-1625 done

Steps:
1. Click "Sample customer" in the list

Expected: On screen: the page of "Sample customer".
Not there: "Suspend customer".

## TC-1627 — A suspended customer's tickets stay as they were, with "Suspended" beside their name
Type: Playwright
Playwright: the owner suspends a customer, whose replies are then saved but not emailed, and lifts it

Preconditions: TC-1626 done

Steps:
1. Click the inbox icon at the left, and choose "All statuses"
2. Open "Where is my parcel"

Expected: Step 1, on screen: Tom Baker's tickets are still in the list.
Step 2, on screen, on the right: "Tom Baker" with the red label "Suspended".
Stays the same: the ticket's status, and the lines in its conversation. Nothing in it says that Tom was suspended.
Not there: "Ask for details".

## TC-1628 — A warning says that your reply won't be emailed
Type: Playwright
Playwright: the owner suspends a customer, whose replies are then saved but not emailed, and lifts it

Preconditions: TC-1627 done. "Where is my parcel" is open

Steps:
1. Look under the box "Your reply"
2. Click "Internal note"
3. Click "Reply"

Expected: Steps 1 and 3, message: "Tom Baker is suspended, so this reply won't be emailed."
Where: under the box, beside or below "Send reply", in red with an alert sign in front.
Step 2, goes away: that message, as notes are never emailed.

## TC-1629 — A reply to a suspended customer is saved but not emailed
Type: Playwright
Playwright: the owner suspends a customer, whose replies are then saved but not emailed, and lifts it

Preconditions: TC-1628 done

Steps:
1. Type It's on its way. in "Your reply"
2. Choose "Solved" in "Then set status to"
3. Click "Send reply"
4. Read the end of the conversation
5. Wait a few minutes and look in the inbox of Tom's address

Expected: Step 3, message at the top of the ticket, for 5 seconds: "Not emailed: the customer was suspended".
Step 4, on screen: "It's on its way." is in the conversation, with a crossed-out envelope after its date and time. Under it, in grey with the same envelope: "Not emailed: the customer was suspended". Then "Priya Shah changed status from New to Solved".
Not there: "Send again".
Step 5, email: none.

## TC-1630 — The web form looks the same to a suspended customer, and their request is held
Type: Playwright
Playwright: a suspended customer's email, reply and form request are held, and lifting the suspension lets them through

Preconditions: TC-1629 done. Tom is suspended

Steps:
1. In Window 2, send a request as Tom Baker with Tom's address, Subject Wrong colour and Message I asked for blue.
2. Wait a few minutes and look in the inbox of Tom's address
3. In Window 1, choose "Held" as Status

Expected: Step 1, on screen: "Check your email to send your request", as for anyone.
Step 2, email: none.
Step 3, on screen: the row "Wrong colour" says "From a suspended customer" and "Deleted for good in 14 days".

## TC-1631 — A link from before the suspension looks as if it works, but the request is held
Type: Playwright
Playwright: a suspended customer's email, reply and form request are held, and lifting the suspension lets them through

Preconditions: Tom isn't suspended: on Tom's page, click "Lift suspension". In Window 2, send a request as Tom Baker with Tom's address, Subject Before and Message Sent before you suspended me. Then, in Window 1, click "Suspend customer" again

Steps:
1. In Window 2, open the link in Tom's newest email
2. Open the same link again
3. In Window 1, choose "Held" as Status

Expected: Steps 1 and 2, on screen: the title "Request sent", and "We'll reply by email to" with Tom's address.
Not there, both times: a reference number, or "One more thing".
Step 3, on screen: the row "Before" says "From a suspended customer" and "Deleted for good in 14 days".

## TC-1632 — A suspended customer's email is held
Type: Playwright
Playwright: a suspended customer's email, reply and form request are held, and lifting the suspension lets them through

Preconditions: TC-1631 done

Steps:
1. In your mail app, as Tom, send an email to qa-held@mail.chatnow.help with the Subject Cheap kettles and the text Do you sell them?
2. Wait a minute, and reload Held in Window 1
3. Click "Cheap kettles"
4. Look in the inbox of Tom's address

Expected: Step 2, on screen: the row "Cheap kettles" says "From a suspended customer" and "Deleted for good in 14 days".
Step 3, on screen, on the right: "Do you sell them?", with "By email" under it.
Step 4, email: none from QA Held.

## TC-1633 — A suspended customer's answer to a ticket is held, and the ticket doesn't change
Type: Playwright
Playwright: a suspended customer's email, reply and form request are held, and lifting the suspension lets them through

Preconditions: TC-1632 done

Steps:
1. In your mail app, as Tom, open the email "Where is my parcel [#2]" and answer it with Any news on my parcel?
2. Wait a minute, and reload Held in Window 1
3. Choose "Solved" as Status, and open "Where is my parcel"

Expected: Step 2, on screen: a row "Re: Where is my parcel [#2]" says "From a suspended customer" and "Deleted for good in 14 days".
Step 3, on screen: the ticket is still "Solved".
Not there, in the conversation: "Any news on my parcel?"

## TC-1634 — "Make a ticket" lets one message through, and the customer stays suspended
Type: Playwright
Playwright: a suspended customer's email, reply and form request are held, and lifting the suspension lets them through

Preconditions: TC-1633 done. Held is open

Steps:
1. Click "Make a ticket" on the row "Cheap kettles"
2. Look at "Customer" on the right
3. Wait a few minutes and look in the inbox of Tom's address

Expected: Step 1, on screen: the new ticket "Cheap kettles". Its message and the line "Tom Baker created the ticket by email" have the time the email came in, as it did in Held. Its last line is "Priya Shah made the ticket from a held message", with the time you clicked. The other messages from Tom are still in Held.
Step 2, on screen: "Tom Baker" still has the red label "Suspended".
Step 3, email: none.

## TC-1635 — Lifting a suspension lets through what was held, and says how much
Type: Playwright
Playwright: a suspended customer's email, reply and form request are held, and lifting the suspension lets them through

Preconditions: TC-1634 done. From Tom, Held still has "Before" and "Re: Where is my parcel [#2]"

Steps:
1. Open Tom Baker's page, and click "Lift suspension"
2. Read the top of the page and the list of customers
3. Click the inbox icon, and choose "Held" as Status
4. Look in the inbox of Tom's address

Expected: Step 1, on screen: the button turns grey and says "Lifting suspension" for a moment.
Step 2, message: "Suspension lifted. 2 held messages from Tom Baker are now tickets."
Where: in a box with a green outline and green words, under the name.
Goes away: the red label "Suspended", on the page and in the list, and the box with "Lift suspension". "Suspend customer" is back.
Step 3, not there: any message from Tom Baker.
Step 4, email: one, with the subject "Before" and the ticket's number, such as "Before [#10]". None for the answer.

## TC-1636 — An answer that was held is on its ticket, which is open again
Type: Playwright
Playwright: a suspended customer's email, reply and form request are held, and lifting the suspension lets them through

Preconditions: TC-1635 done

Steps:
1. Choose "All statuses", and open "Where is my parcel"

Expected: On screen: the conversation ends with "Any news on my parcel?", with the time the email came in, and "Tom Baker replied, so status changed from Solved to Open", with the time you lifted the suspension. Status says "Open".
Also in the list: "Before".

## TC-1637 — "Send again" sends the reply that wasn't emailed
Type: Playwright
Playwright: the owner suspends a customer, whose replies are then saved but not emailed, and lifts it

Preconditions: TC-1636 done. "Where is my parcel" is open

Steps:
1. Find your reply "It's on its way."
2. Click "Send again"
3. Look in the inbox of Tom's address

Expected: Step 1, on screen: under it, "Not emailed: the customer was suspended · Send again", with "Send again" in violet and underlined.
Step 2, message at the top of the ticket, for 5 seconds: "Emailed to" with Tom's address. The line under the reply goes away, and the crossed-out envelope becomes a tick in a circle.
Not there: "Tom Baker is suspended, so this reply won't be emailed."
Step 3, email: "It's on its way.", once.

## TC-1638 — Lifting says just that when nothing was held
Type: Playwright
Playwright: the owner suspends a customer, whose replies are then saved but not emailed, and lifts it

Preconditions: TC-1637 done

Steps:
1. Open Tom Baker's page, and click "Suspend customer"
2. Click "Lift suspension"
3. Click "Sample customer" in the list, then "Tom Baker" again

Expected: Step 2, message: "Suspension lifted."
Where: in a box with a green outline and green words, under the name.
Step 3, not there: "Suspension lifted." It isn't said twice.

## TC-1639 — Lifting speaks of one message when one was held
Type: Playwright
Playwright: lifting a suspension says when one held message became a ticket

Preconditions: TC-1638 done

Steps:
1. Click "Suspend customer"
2. In Window 2, send a request as Tom Baker with Tom's address, Subject Gift card and Message Do you have them?
3. In Window 1, click "Lift suspension"

Expected: Step 3, message: "Suspension lifted. 1 held message from Tom Baker is now a ticket."
Where: in a box with a green outline and green words, under the name.

## TC-1640 — "Mark as spam" is between "Edit" and "Delete", and looks like a warning
Type: Playwright
Playwright: an owner marks a ticket as spam, undoes it, and restores one from Deleted tickets

Preconditions: Tom isn't suspended. "Where is my parcel" is open in Window 1

Steps:
1. Look at the buttons at the top of the ticket
2. Move the pointer over "Mark as spam", without clicking

Expected: Step 1, on screen: "Edit" in violet, then "Mark as spam", then "Delete". "Mark as spam" has red words and a thin red outline.
Step 2, on screen: it gets a light red fill.

## TC-1641 — The sample ticket can't be marked as spam
Type: Playwright
Playwright: an owner marks a ticket as spam, undoes it, and restores one from Deleted tickets

Preconditions: TC-1640 done

Steps:
1. Open the sample ticket

Expected: On screen, at the top of the ticket: "Edit" and "Delete".
Not there: "Mark as spam".

## TC-1642 — Marking as spam deletes the ticket and suspends its customer
Type: Playwright
Playwright: an owner marks a ticket as spam, undoes it, and restores one from Deleted tickets

Preconditions: TC-1641 done

Steps:
1. Open "Where is my parcel", and look at the clock
2. Click "Mark as spam"
3. Read the whole page

Expected: Step 2, on screen: the button turns grey and says "Marking as spam" for a moment. There is no question.
Step 3, message: "Ticket #2 marked as spam and deleted, and Tom Baker is suspended. It's deleted for good in 30 days, on 25 Jan 2027, 14:05." with the date 30 days from today, and the time on your clock when you clicked.
Where: in a box with a thin grey outline at the top, where the ticket was, with the button "Undo" (violet words and outline).
On screen, under the box: "No ticket open." and "Choose one from the list."
Goes away: "Where is my parcel" from the list.

## TC-1643 — The customer's other tickets stay
Type: Playwright
Playwright: an owner marks a ticket as spam, undoes it, and restores one from Deleted tickets

Preconditions: TC-1642 done

Steps:
1. Look at the list
2. Reload the page
3. Open another ticket of Tom Baker, such as "Gift card"
4. Press the browser's Back button

Expected: Step 1, on screen: Tom's other tickets are still there.
Steps 2 and 4, message: "Ticket #2 marked as spam and deleted, and Tom Baker is suspended. It's deleted for good in 30 days, on 25 Jan 2027, 14:05." with your own date and time, and "Undo".
Step 3, on screen, on the right: "Tom Baker" with the red label "Suspended".

## TC-1644 — "Undo" brings the ticket back and lifts the suspension, and lets through what was held
Type: Playwright
Playwright: an owner marks a ticket as spam, undoes it, and restores one from Deleted tickets

Preconditions: TC-1643 done

Steps:
1. In Window 2, send a request as Tom Baker with Tom's address, Subject Refund please and Message For the kettle.
2. In Window 1, click "Undo"
3. Read the end of the conversation
4. Look at "Customer" on the right, and at the list

Expected: Step 2, on screen: the button says "Restoring" for a moment. "Where is my parcel" is open again.
Step 3, on screen: the last two lines are "Priya Shah marked the ticket as spam" and "Priya Shah restored the ticket", each with its date and time.
Step 4, on screen: "Tom Baker" no longer has the label "Suspended". "Refund please" is a ticket in the list.
Not there: a message about the suspension or the held request.

## TC-1645 — "Deleted tickets" says which ones were marked as spam
Type: Playwright
Playwright: an owner marks a ticket as spam, undoes it, and restores one from Deleted tickets

Preconditions: TC-1644 done

Steps:
1. Click "Mark as spam"
2. Click "Status: All" and choose "Deleted tickets"

Expected: Step 2, on screen: the row "Where is my parcel" says "#2 · Tom Baker · Marked as spam", and under it "Deleted for good on" with the date and time from the bar. "Restore" is at its right.

## TC-1646 — "Restore" brings the ticket back, but doesn't lift the suspension
Type: Playwright
Playwright: an owner marks a ticket as spam, undoes it, and restores one from Deleted tickets

Preconditions: TC-1645 done

Steps:
1. Click "Restore"
2. Look at "Customer" on the right

Expected: Step 1, on screen: "Where is my parcel" is open. Its last line is "Priya Shah restored the ticket".
Step 2, on screen: "Tom Baker" still has the red label "Suspended".

## TC-1647 — For a customer who was suspended already, the message leaves that out, and "Undo" keeps them suspended
Type: Playwright
Playwright: an owner marks a ticket as spam, undoes it, and restores one from Deleted tickets

Preconditions: TC-1646 done. Tom is suspended, and "Where is my parcel" is open

Steps:
1. Click "Mark as spam"
2. Click "Undo"
3. Look at "Customer" on the right

Expected: Step 1, message: "Ticket #2 marked as spam and deleted. It's deleted for good in 30 days, on 25 Jan 2027, 14:05." with your own date and time.
Not there, in the message: "Tom Baker is suspended".
Step 3, on screen: "Tom Baker" still has the red label "Suspended".

## TC-1648 — You can work through Held with the keyboard only
Type: Playwright
Playwright: held messages, suspending and spam work with the keyboard alone

Preconditions: Held has two or more messages: send requests from Window 2 as Zoe Hill, you+zoe, Subject First, then Second. Window 1 is at Held, and you don't touch the mouse. In Safari, first turn on Settings, Advanced, "Press Tab to highlight each item on a webpage"

Steps:
1. Press Tab until the first row has a violet outline
2. Press Tab twice more
3. Press Space
4. Press Tab once

Expected: Step 2, on screen: the outline goes to "Make a ticket", then to "Delete" of the same row. Only one thing has an outline at a time.
Step 3, on screen: the row goes.
Step 4, on screen: the outline is on the row that is first now, not at the top of the page.

## TC-1649 — You can suspend and lift with the keyboard only
Type: Playwright
Playwright: held messages, suspending and spam work with the keyboard alone

Preconditions: Tom Baker's page is open, and Tom isn't suspended (click "Lift suspension" first if they are). You don't touch the mouse

Steps:
1. Press Tab until "Suspend customer" has a violet outline, and press Enter
2. Press Tab once, and press Enter
3. Press Tab until "Suspend customer" has the outline again

Expected: Step 1, on screen: the box "Tom Baker is suspended. …", with "Lift suspension".
Step 2, on screen: one Tab takes the outline to "Lift suspension". After Enter: "Suspension lifted."
Step 3, on screen: the outline is on "Suspend customer".

## TC-1650 — You can mark as spam and undo with the keyboard only
Type: Playwright
Playwright: held messages, suspending and spam work with the keyboard alone

Preconditions: "Where is my parcel" is open, and Tom isn't suspended. You don't touch the mouse

Steps:
1. Press Tab until "Mark as spam" has a violet outline, and press Enter
2. Press Tab once
3. Press Enter

Expected: Step 1, message: "Ticket #2 marked as spam and deleted, and Tom Baker is suspended. It's deleted for good in 30 days, on 25 Jan 2027, 14:05." with your own date and time.
Step 2, on screen: the outline is on "Undo".
Step 3, on screen: the ticket is open again, with the outline on "Mark as spam".

## TC-1651 — Held, a customer's page and the spam message fit a narrow window
Type: Playwright
Playwright: Held, suspending and spam fit a narrow window, and follow dark mode

Preconditions: Chrome on a computer. Held has a message in it

Steps:
1. Make the window as narrow as it goes, and zoom in to 150% (Cmd and +)
2. Open a held message
3. Click "Back to inbox"
4. Open Tom Baker's page, and click "Suspend customer"
5. Click "Customers" at the top, and look at the list
6. Open Tom Baker's page again, and click "Lift suspension"
7. Open "Where is my parcel" and click "Mark as spam"
8. Click "Undo", and zoom back to 100% (Cmd and 0)

Expected: Step 2, on screen, from top to bottom: "Back to inbox" with an arrow, "Held · " and the time, "Make a ticket" and under it "Delete", both as wide as the page, then the message.
Step 3, on screen: the list, with "Make a ticket" and "Delete" whole on each row.
Step 4, on screen: "Suspended" beside or under the name, and "Lift suspension" under the words, inside the box.
Step 5, on screen: "Suspended" is whole, beside "Tom Baker".
Step 7, on screen: the message over several lines, with "Undo" under it, inside the box.
Nothing is cut off, and the page never moves sideways.

## TC-1652 — Held looks right in dark mode
Type: Playwright
Playwright: Held, suspending and spam fit a narrow window, and follow dark mode

Preconditions: TC-1651 done, with the window wide again. Your computer is switched to dark mode

Steps:
1. Open Held and click a message
2. Look at the whole page

Expected: On screen: the background is almost black. The subjects and the message are nearly white, and the smaller text is light grey.
"Delete" is light red with a light red outline, and "Make a ticket" above the message is filled violet with white words.
Not there: any white or light-coloured box.

## TC-1653 — Suspending and spam look right in dark mode
Type: Playwright
Playwright: Held, suspending and spam fit a narrow window, and follow dark mode

Preconditions: TC-1652 done, still in dark mode. Tom isn't suspended

Steps:
1. Open Tom Baker's page, and click "Suspend customer"
2. Look at the top of the page
3. Click "Lift suspension"
4. Open "Where is my parcel", and click "Mark as spam"
5. Click "Undo", and switch back to light mode

Expected: Step 2, on screen: "Suspended" is light red on dark red. The box's words are nearly white, and "Lift suspension" is light violet.
Step 3, on screen: "Suspension lifted." is light green in a light green outline.
Step 4, on screen: the message is nearly white, and "Undo" is light violet.
Not there: any white or light-coloured box.

## TC-1654 — Held messages, suspending and spam are easy to use on a phone
Type: Manual only
By hand because: how it looks and feels on a real phone.

Preconditions: A phone, signed in at https://qa-held.chatnow.help/sign-in with you+h1. Held has a message in it

Steps:
1. Choose "Held" as Status, and tap the message
2. Tap "Make a ticket"
3. Tap "Customer:" and the name, then "Open customer"
4. Tap "Suspend customer", then "Customers" at the top
5. Tap that customer in the list, then "Lift suspension"
6. Go back to the ticket, tap "Mark as spam", then "Undo"

Expected: Step 1, on screen: the message fills the screen. "Make a ticket" is above "Delete", and both are easy to tap.
Step 2, on screen: the ticket fills the screen.
Step 4, on screen: in the list, the label "Suspended" is whole, beside the name.
Step 5, on screen: the label, the box and its button can all be read, and then "Suspension lifted." in green.
Step 6, on screen: "Edit", "Mark as spam" and "Delete" don't touch each other. The whole message can be read, and "Undo" is easy to tap.
Nothing is cut off, and the page never moves sideways.

## TC-1655 — A blind person hears which message each button is for
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: A Mac with VoiceOver on (press Cmd + F5; the same keys turn it off). In Safari, turn on Settings, Advanced, "Press Tab to highlight each item on a webpage", and open Held. If it has fewer than two messages, send a request or two from Window 2 as Zoe Hill

Steps:
1. Press Tab until you hear the first message
2. Press Tab
3. Press Tab again, and press Space on "Delete"
4. Press Tab

Expected: Step 1, you hear: the subject, the time, who sent it, why it is held and how long it stays.
Step 2, you hear: "Make a ticket", that it is a button, and the message's subject (VoiceOver can wait a few seconds before the subject).
Step 3, you hear the same for "Delete". After Space, the message goes.
Step 4, you hear: the message that is first now, not the top of the page.

## TC-1656 — A blind person hears that a customer was suspended, and that it was lifted
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: VoiceOver is on, and Safari set as in TC-1655. In Safari, Tom Baker's page is open, and Tom isn't suspended

Steps:
1. Press Tab until you hear "Suspend customer", and press Space
2. Press Tab, and press Space
3. Suspend Tom again. In Window 2, send one request as Tom Baker, and then lift the suspension

Expected: Step 1, you hear: "Tom Baker is suspended. Anything new they send is held, and they are emailed nothing."
Step 2, you hear: "Lift suspension", and after Space: "Suspension lifted."
Step 3, you hear: "Suspension lifted. 1 held message from Tom Baker is now a ticket."

## TC-1657 — A blind person hears that a ticket was marked as spam, and can undo it
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: VoiceOver is on, and Safari set as in TC-1655. In Safari, "Where is my parcel" is open, and Tom isn't suspended

Steps:
1. Press Tab until you hear "Mark as spam", and press Space
2. Press Tab, and press Space

Expected: Step 1, you hear, by itself: "Ticket #2 marked as spam and deleted, and Tom Baker is suspended. It's deleted for good in 30 days, on 25 Jan 2027, 14:05." with your own date and time.
Step 2, you hear: "Undo", and that it is a button. After Space, the ticket is back, and you hear "Mark as spam", where the cursor now is.

## TC-1658 — An automatic reply is held
Type: Playwright
Playwright: automatic replies, failure notices, staff mail and a loop are held, and one let through joins its ticket

Preconditions: The preview's setup is done (row 7). "Where is my parcel" is #2, and Pending

Steps:
1. In the tab with the test page, click "Start a new email"
2. Fill in From: Tom Baker <tom@example.com> (with the < and >), To: your workspace's address, Subject: Out of office, Message: I am away until Monday., In reply to ticket #: 2
3. Choose "Automatic reply" as "Kind of email", and click "Send"
4. In the other tab, reload the inbox and open "Where is my parcel"
5. Choose "Held" as Status

Expected: Step 3, message: "Held in QA Held 2: Automatic reply. Nothing was sent."
Step 4, on screen: the ticket is still "Pending", and "I am away until Monday." isn't in it.
Step 5, on screen: the row "Out of office" with "Tom Baker · tom@example.com", "Automatic reply" and "Deleted for good in 14 days".

## TC-1659 — The same email twice is held once
Type: Playwright
Playwright: automatic replies, failure notices, staff mail and a loop are held, and one let through joins its ticket

Preconditions: TC-1658 done. The test page still shows the email you sent

Steps:
1. Click "Send" again on the test page
2. Reload Held

Expected: Step 1, message: "Already held in QA Held 2 from this email: Automatic reply. Nothing new was held or sent."
Step 2, on screen: one row "Out of office".

## TC-1660 — A notice that an email couldn't be delivered is held
Type: Playwright
Playwright: automatic replies, failure notices, staff mail and a loop are held, and one let through joins its ticket

Preconditions: TC-1659 done

Steps:
1. On the test page, click "Start a new email"
2. Fill in From: Mail Delivery <mailer-daemon@example.com>, To: your workspace's address, Subject: Undelivered mail
3. Choose "Delivery failure notice" as "Kind of email", and click "Send"
4. Reload Held

Expected: Step 3, message: "Held in QA Held 2: Delivery failure notice. Nothing was sent."
Step 4, on screen: the row "Undelivered mail" with "Mail Delivery · mailer-daemon@example.com", "Delivery failure notice" and "Deleted for good in 14 days".

## TC-1661 — An email from your own sign-in address is held
Type: Playwright
Playwright: automatic replies, failure notices, staff mail and a loop are held, and one let through joins its ticket

Preconditions: TC-1660 done

Steps:
1. On the test page, click "Start a new email"
2. Fill in From: you+h2 (the address you sign in with, and no name), To: your workspace's address, Subject: A note to myself
3. Click "Send"
4. Reload Held

Expected: Step 3, message: "Held in QA Held 2: From a staff member. Nothing was sent."
Step 4, on screen: the row "A note to myself" with your address alone, "From a staff member" and "Deleted for good in 14 days".

## TC-1662 — An email from your helpdesk's own address is held
Type: Playwright
Playwright: automatic replies, failure notices, staff mail and a loop are held, and one let through joins its ticket

Preconditions: TC-1661 done

Steps:
1. On the test page, click "Start a new email"
2. Fill in your workspace's address as both From and To, and Subject: From ourselves
3. Click "Send"
4. Reload Held

Expected: Step 3, message: "Held in QA Held 2: From one of your own addresses. Nothing was sent."
Step 4, on screen: the row "From ourselves" with your workspace's address, "From one of your own addresses" and "Deleted for good in 14 days".

## TC-1663 — An email that may contain a virus is held
Type: Playwright
Playwright: an email that may contain a virus and one that looks like spam are held, and each can be made a ticket

Preconditions: TC-1662 done

Steps:
1. On the test page, click "Start a new email"
2. Fill in To: your workspace's address, and Subject: Your invoice
3. Choose "May contain a virus" as "Kind of email", and click "Send"
4. Reload Held

Expected: Step 3, message: "Held in QA Held 2: May contain a virus. Nothing was sent."
Step 4, on screen: the row "Your invoice" with "May contain a virus" and "Deleted for good in 14 days".

## TC-1664 — An email that looks like spam is held
Type: Playwright
Playwright: an email that may contain a virus and one that looks like spam are held, and each can be made a ticket

Preconditions: TC-1663 done

Steps:
1. On the test page, click "Start a new email"
2. Fill in To: your workspace's address, and Subject: Cheap watches
3. Choose "Looks like spam" as "Kind of email", and click "Send"
4. Reload Held

Expected: Step 3, message: "Held in QA Held 2: Looks like spam. Nothing was sent."
Step 4, on screen: the row "Cheap watches" with "Looks like spam" and "Deleted for good in 14 days".

## TC-1665 — A held answer that you let through joins its ticket, which is open again
Type: Playwright
Playwright: automatic replies, failure notices, staff mail and a loop are held, and one let through joins its ticket

Preconditions: TC-1664 done

Steps:
1. Click "Out of office" in Held, and read the message
2. Click "Make a ticket" above it

Expected: Step 1, on screen: "Automatic reply · Deleted for good in 14 days", and the message "I am away until Monday." with "By email" under it.
Step 2, on screen: the ticket "Where is my parcel" (#2), not a new one. It ends with "I am away until Monday.", with the time the email came in, and "Tom Baker replied, so status changed from Pending to Open", with the time you clicked.
Not there: "made the ticket from a held message".

## TC-1666 — Any other held email that you let through becomes a new ticket, and nobody gets a receipt
Type: Playwright
Playwright: automatic replies, failure notices, staff mail and a loop are held, and one let through joins its ticket

Preconditions: TC-1665 done

Steps:
1. Click "Make a ticket" on the row "A note to myself"
2. Wait a few minutes and look in the inbox of you+h2

Expected: Step 1, on screen: the new ticket "A note to myself", with "by email" at the top. Its message has the time the email came in. Its last line is "Priya Shah made the ticket from a held message", with the time you clicked.
Step 2, email: no "Re: A note to myself".

## TC-1667 — The 21st email from one sender in an hour is held
Type: Playwright
Playwright: automatic replies, failure notices, staff mail and a loop are held, and one let through joins its ticket

Preconditions: TC-1666 done

Steps:
1. On the test page, click "Start a new email"
2. Fill in From: Loop <loop@example.com>, To: your workspace's address, Subject: Loop, and click "Send"
3. Do steps 1 and 2 another 20 times, with "Start a new email" each time

Expected: The first 20 times, message: "Ticket #" with a number, then "made in QA Held 2. Its receipt is being sent."
The 21st time, message: "Held in QA Held 2: Too many emails from this sender. Nothing was sent."
In Held: the row "Loop" with "Too many emails from this sender" and "Deleted for good in 14 days".

## TC-1668 — A real out-of-office reply is held
Type: Manual only
By hand because: a real mail app's automatic reply.

Preconditions: Live site, signed in to qa-held. Tom isn't suspended. In the mail app of Tom's address, you can turn on an automatic (out-of-office) reply

Steps:
1. From Tom's address, send an email to qa-held@mail.chatnow.help with the Subject Opening hours
2. Turn on Tom's automatic reply, for everyone
3. In ChatNow, open the ticket "Opening hours" and send the reply We open at nine.
4. Wait a few minutes, and choose "Held" as Status
5. Turn the automatic reply off

Expected: Step 4, on screen: a row with your automatic reply's subject, "Automatic reply" and "Deleted for good in 14 days".
Stays the same: the ticket "Opening hours" has nothing new after your reply, and is still "Pending".
Email: Tom gets your reply, and nothing in answer to the automatic one.
If the automatic reply is on the ticket instead, write down which mail app it came from.

## TC-1669 — A real email from the address you sign in with is held
Type: Manual only
By hand because: a real mail app.

Preconditions: TC-1668 done. You can send from the address you sign in with. If you can't send from an address with a +, choose Blocked

Steps:
1. From you+h1, send an email to qa-held@mail.chatnow.help with the Subject A note to myself
2. Wait a minute, and reload Held
3. Look in the inbox of you+h1

Expected: Step 2, on screen: the row "A note to myself" with "From a staff member" and "Deleted for good in 14 days".
Step 3, email: no "Re: A note to myself".

## TC-1670 — Our receipts tell other mail systems not to answer them
Type: Manual only
By hand because: a real inbox.

Preconditions: TC-1668 done. Tom's address is in Gmail, or another mail app that shows an email's source

Steps:
1. In Tom's inbox, open the receipt "Re: Opening hours"
2. Open its menu, choose "Show original", and search the page for Auto-Submitted

Expected: Step 2, on screen: "Auto-Submitted: auto-replied".

## TC-1671 — The days count down
Type: Manual only
By hand because: it takes a day's wait. Automated tests check the days with a clock they set themselves.

Preconditions: This row takes two days. Live site: send a request from the web form as Max Reed, you+days, Subject Counting down, and don't open the link in the email. Do step 1 today

Steps:
1. Choose "Held" as Status, and write down the row's time
2. Tomorrow, at least 24 hours after that time, look at the row again

Expected: Step 1, on screen: "Deleted for good in 7 days".
Step 2, on screen: "Deleted for good in 6 days".

## TC-1672 — A suspended customer's reply in the portal is held, and "Make a ticket" adds it to its ticket
Type: Playwright
Playwright: a customer's reply on a solved request opens it again, and waits in Held while they are suspended

Preconditions: Signed in to qa-held in Window 1. In Window 2, Tom is signed in at https://qa-held.chatnow.help/portal, and has a request "Cracked kettle lid". In Window 1, its ticket is "Solved", and Tom is suspended

Steps:
1. In Window 2, open "Cracked kettle lid" from "My requests", type Is anyone there? in "Your reply" and click "Send reply"
2. In Window 1, open the ticket "Cracked kettle lid"
3. Choose "Held" as Status, and click "Cracked kettle lid"
4. Click "Make a ticket"
5. In Window 2, reload the page

Expected: Step 1, on screen: the box is empty, as after any reply. Nothing says that the reply is held.
Step 2, stays the same: the ticket is "Solved", and the reply isn't on it.
Step 3, on screen: the row says "From a suspended customer" and "Deleted for good in 14 days". The open message says "Is anyone there?", and nothing under it about how it came.
Step 4, on screen: the ticket "Cracked kettle lid", with "Is anyone there?" at the time Tom sent it, and "Tom Baker replied, so status changed from Solved to Open". Status says "Open".
Step 5, on screen: "Is anyone there?" is the last message, headed "You", and the request is "Open".

## TC-1673 — A suspended customer's new request in the portal is held, and "Make a ticket" makes it a ticket
Type: Playwright
Playwright: a customer who is signed in sends a new request, and it waits in Held once they are suspended

Preconditions: Signed in to qa-held in Window 1. In Window 2, Tom is signed in at https://qa-held.chatnow.help/portal. In Window 1, Tom is suspended

Steps:
1. In Window 2, click "New request", type Two cups missing as Subject and The box had four. as Message, tick the bot check's box and click "Send request"
2. In Window 1, choose "Held" as Status, and click "Two cups missing"
3. Click "Make a ticket"
4. Look in Tom's inbox
5. In Window 2, reload the page

Expected: Step 1, on screen: "My requests", with "Request sent." and no reference. The request isn't in the list. Nothing says that it is held.
Step 2, on screen: the row says "From a suspended customer" and "Deleted for good in 14 days". The open message says "The box had four.", and nothing under it about how it came.
Step 3, on screen: the ticket "Two cups missing", "New" and "Unassigned", with "Tom Baker created the ticket" and "Priya Shah made the ticket from a held message".
Step 4: no email about "Two cups missing".
Step 5, on screen: "Two cups missing" is first in the list, as "Open".
