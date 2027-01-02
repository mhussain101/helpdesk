# Area 17: CCs
Release: R3 · Requirements: REQ-1701 to REQ-1714

People copied in on a ticket: the line over the reply box that says who a reply goes to, adding someone and taking them off, one email to everyone, keeping
the old customer copied in when a ticket moves, a CC's address that fails, the people an email copies in, and what a CC writes back.
The same rows are in the owner's test sheet, in the tab "Run – 17 CCs", with the setup they start from. "you+tom" there and here is your own address with
"+tom" before the @; you+sam, you+ana and the others are made the same way.

Integration tests (`src/features/tickets/ccs.test.ts`, `src/features/receiving/ccs-by-email.test.ts`, `src/features/staff-mail/staff-mail.test.ts`) check what
nobody can make by hand: two staff members adding the tenth CC at once; the same email arriving twice; a name of over 100 characters in an email; someone left out
past ten who isn't made a customer; a ticket that is deleted, unknown or another helpdesk's; a held email whose sender became a CC in the meantime;
no box to keep an old customer who is a staff member or the helpdesk's own address; and a CC's message that keeps its name and tag when the ticket moves
to another customer. `src/features/portal/requests.test.ts` checks whom a customer can't copy in from the portal, and that CCs never see the request there.

- REQ-1701 (TC-1701, TC-1702, TC-1703, TC-1704): As a staff member, I want to see who a reply goes to so that I never write to the wrong people.
- REQ-1702 (TC-1705, TC-1706, TC-1707, TC-1708, TC-1709, TC-1710, TC-1711, TC-1712, TC-1713): As a staff member, I want to copy people in on a ticket so that everyone who needs to know gets the reply.
- REQ-1703 (TC-1714, TC-1715, TC-1716, TC-1717, TC-1718, TC-1719, TC-1720, TC-1721, TC-1722, TC-1723, TC-1790): As a staff member, I want to be told why someone can't be a CC so that I can put it right.
- REQ-1704 (TC-1724, TC-1725, TC-1726, TC-1727, TC-1728): As a staff member, I want to take someone off a ticket so that they stop getting replies.
- REQ-1705 (TC-1729, TC-1730, TC-1731, TC-1732, TC-1733, TC-1734): As a staff member, I want one reply to reach the customer and the CCs so that everyone reads the same answer.
- REQ-1706 (TC-1735, TC-1736, TC-1737, TC-1738): As a staff member, I want replies to leave out anyone suspended so that they get nothing until I lift it.
- REQ-1707 (TC-1739, TC-1740, TC-1741): As a staff member, I want a customer's page to show the tickets they are copied in on so that I know all they have been told.
- REQ-1708 (TC-1742, TC-1743, TC-1744, TC-1745, TC-1746, TC-1747, TC-1748, TC-1749, TC-1750, TC-1751): As a staff member, I want to keep the old customer copied in when I move a ticket to someone else so that they still hear how it ends.
- REQ-1709 (TC-1752, TC-1753, TC-1754, TC-1755, TC-1756, TC-1757, TC-1791): As a staff member, I want to know when a CC's address fails so that I can put it right.
- REQ-1710 (TC-1758, TC-1759, TC-1760, TC-1761, TC-1762, TC-1763, TC-1764, TC-1765, TC-1766, TC-1767, TC-1768, TC-1769): As a customer, I want the people I copy in on my email to be kept in the loop so that I don't have to forward every answer.
- REQ-1711 (TC-1770, TC-1771, TC-1772, TC-1773, TC-1774, TC-1775, TC-1776, TC-1777, TC-1778): As a CC, I want to answer by email so that what I know reaches the helpdesk.
- REQ-1712 (TC-1779, TC-1780, TC-1781, TC-1782, TC-1783, TC-1784, TC-1785): As a staff member, I want CCs to work on any device so that I can answer wherever I am.
- REQ-1713 (TC-1786, TC-1787, TC-1788, TC-1789): As a staff member, I want to know before I send when a reply needs more emails than are left today so that nobody is left out by surprise.
- REQ-1714 (TC-1792): As a customer, I want to copy someone in from my request's page so that they get the answers too.

## TC-1701 — The reply box says who a reply goes to
Type: Playwright
Playwright: the line over the reply box says who a reply goes to, and the sample ticket and New ticket have no CCs

Preconditions: Setup done.

Steps:
1. In Window 1, open "Where is my parcel".
2. Look at the line under "Reply" and "Internal note".

Expected: On screen: "To" in grey, "Tom Baker" in bold, then "Add CC" in violet with a plus in front.
Must not be there: the word "CC" on its own, as nobody is copied in.

## TC-1702 — An internal note has no line about who it goes to
Type: Playwright
Playwright: the line over the reply box says who a reply goes to, and the sample ticket and New ticket have no CCs

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). It has no CCs.

Steps:
1. Click "Internal note".
2. Click "Reply".

Expected: Step 1: Goes away: "To", "Tom Baker" and "Add CC". The box is "Your internal note".
Step 2: On screen: "To Tom Baker" and "Add CC" are back.

## TC-1703 — New ticket has no field for CCs
Type: Playwright
Playwright: the line over the reply box says who a reply goes to, and the sample ticket and New ticket have no CCs

Preconditions: Window 1 shows the inbox.

Steps:
1. Click "New ticket".
2. Look at every field.
3. Click "Cancel".

Expected: On screen: "Customer email", "Subject", "Customer's message", "Priority" and "Assignee".
Must not be there: a field or a word about CCs. They are added on the ticket, once it is made.

## TC-1704 — The sample ticket can't have CCs, also once it is a real customer's
Type: Playwright
Playwright: the line over the reply box says who a reply goes to, and the sample ticket and New ticket have no CCs

Preconditions: Window 1 shows the inbox, with "SAMPLE: Unable to sign in after a password reset".

Steps:
1. Open the sample ticket and look at the reply box.
2. In the "Customer" panel at the right, click "Change customer".
3. Type you+tom in "Customer email" and wait for "Known customer: Tom Baker".
4. Click "Change customer".

Expected: Step 1: Must not be there: "To" and "Add CC".
Step 3: Must not be there: a box about keeping anyone as a CC.
Step 4: On screen: "Tom Baker" is the customer. The reply box still has no "To" and no "Add CC".

## TC-1705 — "Add CC" opens a field for the person's email
Type: Playwright
Playwright: a customer and someone new are copied in, once each, and nobody is emailed about it

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). It has no CCs. "Nearly ready" is typed in the reply box, not sent.

Steps:
1. Click "Add CC".

Expected: On screen: under "To Tom Baker", the field "CC's email", empty, with the cursor in it; beside it "Add CC", now a filled violet button, and "Cancel".
Stays the same: "Nearly ready" in the reply box.

## TC-1706 — "Cancel" and Escape shut the field and add nobody
Type: Playwright
Playwright: a customer and someone new are copied in, once each, and nobody is emailed about it

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). It has no CCs. "Nearly ready" is typed in the reply box.

Steps:
1. Click "Add CC", type you+sam and click "Cancel".
2. Click "Add CC", type you+sam and press Escape.

Expected: Steps 1 and 2: Goes away: the field and its buttons.
On screen: "To Tom Baker" and "Add CC", which has the focus.
Stays the same: "Nearly ready" in the reply box. Nobody is added, and the history has no new line.

## TC-1707 — A customer you have is recognised as you type, whatever the capitals
Type: Playwright
Playwright: a customer and someone new are copied in, once each, and nobody is emailed about it

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). It has no CCs.

Steps:
1. Click "Add CC".
2. Type you+sam in CAPITALS.
3. Wait a second.

Expected: Message: "Known customer: Sam Lee"
Where: under the field, in green, with the name in bold.

## TC-1708 — Enter adds the CC, and doesn't send the reply
Type: Playwright
Playwright: a customer and someone new are copied in, once each, and nobody is emailed about it

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). It has no CCs. "Nearly ready" is typed in the reply box. "CC's email" is open with you+sam in it.

Steps:
1. Press Enter in the field.
2. Look at the end of the conversation.

Expected: Step 1: On screen: "To Tom Baker CC", then "Sam Lee" in a rounded box with an X, then "Add CC", which has the focus.
Step 2: On screen: "Priya Shah added Sam Lee as a CC", with the date and time.
Stays the same: "Nearly ready" is still in the reply box, not sent.

## TC-1709 — Someone new needs only an email address, and becomes a customer
Type: Playwright
Playwright: a customer and someone new are copied in, once each, and nobody is emailed about it

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee is a CC.

Steps:
1. Click "Add CC".
2. Type you+ana, which no customer has, and wait a second.
3. Click "Add CC" beside the field.
4. Click "Customers" at the left.

Expected: Step 2: Message: "New customer: they're added when you add the CC." Where: under the field, in grey.
Step 3: On screen: a second rounded box with the address of you+ana, after "Sam Lee". History: "Priya Shah added [the address] as a CC".
Step 4: On screen: the address is in the list of customers.

## TC-1710 — "Add CC" pressed twice adds the person once
Type: Playwright
Playwright: a customer and someone new are copied in, once each, and nobody is emailed about it

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee is a CC. you+ana isn't one: click their X first if they are.

Steps:
1. Click "Add CC" and type you+ana.
2. Double-click "Add CC" beside the field, and watch the button.
3. Look at the history.

Expected: Step 2: On screen: the button turns grey and says "Adding CC" for a moment. Then you+ana is there once.
Step 3: On screen: one new line "Priya Shah added [the address] as a CC", not two.

## TC-1711 — Adding a CC emails nobody, and leaves the ticket's status as it was
Type: Playwright
Playwright: a customer and someone new are copied in, once each, and nobody is emailed about it

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee and you+ana are CCs, and nobody is suspended.

Steps:
1. Look at the Status of the ticket.
2. Look at the list of tickets at the left.
3. In your mailbox, look for emails to you+tom, you+sam and you+ana.

Expected: Step 1: "New", as before.
Step 2: "Where is my parcel" is at the top, as adding a CC counts as an update.
Step 3: Email: none. The CCs hear of the ticket with your next reply.

## TC-1712 — CCs are saved without a reply
Type: Playwright
Playwright: a customer and someone new are copied in, once each, and nobody is emailed about it

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee and you+ana are CCs, and nobody is suspended.

Steps:
1. Reload the page.

Expected: On screen: "To Tom Baker CC", with Sam Lee and you+ana, in the order they were added.

## TC-1713 — The name given on a customer's page is the one shown as a CC
Type: Playwright
Playwright: a customer and someone new are copied in, once each, and nobody is emailed about it

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee and you+ana are CCs, and nobody is suspended. you+ana has no name yet.

Steps:
1. Click "Customers" and open you+ana.
2. Type "Ana Diaz" in "Name" and click "Save changes".
3. Under "Tickets", click "Where is my parcel".

Expected: On screen: the second CC is "Ana Diaz", no longer the address.

## TC-1714 — An empty field is refused
Type: Playwright
Playwright: someone who can't be a CC is refused with the reason, which goes as soon as the field is changed

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee is a CC.

Steps:
1. Click "Add CC".
2. Leave the field empty.
3. Click "Add CC".

Expected: Message: "Enter a valid email address"
Where: under "CC's email", in red, with a red alert icon in front. The field has a thick red edge and the cursor is in it.
Stays the same: the field is empty, and nobody is added.

## TC-1715 — Something that isn't an email address is refused
Type: Playwright
Playwright: someone who can't be a CC is refused with the reason, which goes as soon as the field is changed

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee is a CC.

Steps:
1. Click "Add CC".
2. Type "sam@".
3. Click "Add CC".

Expected: Message: "Enter a valid email address"
Where: under "CC's email", in red, with a red alert icon in front. The field has a thick red edge and the cursor is in it.
Stays the same: what you typed is still in the field, and nobody is added.

## TC-1716 — The message goes as soon as the field is changed
Type: Playwright
Playwright: someone who can't be a CC is refused with the reason, which goes as soon as the field is changed

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee is a CC. "Enter a valid email address" shows under "CC's email".

Steps:
1. Type one letter in the field.

Expected: Goes away: the message and the red edge, at once, before you press anything.

## TC-1717 — The ticket's own customer is refused
Type: Playwright
Playwright: someone who can't be a CC is refused with the reason, which goes as soon as the field is changed

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee is a CC.

Steps:
1. Click "Add CC".
2. Type you+tom.
3. Click "Add CC".

Expected: Message: "Tom Baker is this ticket's customer"
Where: under "CC's email", in red, with a red alert icon in front. The field has a thick red edge and the cursor is in it.
Stays the same: what you typed is still in the field, and nobody is added.

## TC-1718 — Someone who is a CC already is refused
Type: Playwright
Playwright: someone who can't be a CC is refused with the reason, which goes as soon as the field is changed

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee is a CC.

Steps:
1. Click "Add CC".
2. Type you+sam.
3. Click "Add CC".

Expected: Message: "Sam Lee is already a CC"
Where: under "CC's email", in red, with a red alert icon in front. The field has a thick red edge and the cursor is in it.
Stays the same: what you typed is still in the field, and nobody is added.

## TC-1719 — A staff member is refused
Type: Playwright
Playwright: someone who can't be a CC is refused with the reason, which goes as soon as the field is changed

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee is a CC.

Steps:
1. Click "Add CC".
2. Type you+cc1, the address you signed up with.
3. Click "Add CC".

Expected: Message: "A staff member can't be a CC"
Where: under "CC's email", in red, with a red alert icon in front. The field has a thick red edge and the cursor is in it.
Stays the same: what you typed is still in the field, and nobody is added.

## TC-1720 — The helpdesk's own address is refused
Type: Playwright
Playwright: someone who can't be a CC is refused with the reason, which goes as soon as the field is changed

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee is a CC.

Steps:
1. Click "Add CC".
2. Type the helpdesk's own address, which Settings, Email shows, such as qa-ccs@mail.chatnow.help.
3. Click "Add CC".

Expected: Message: "That's one of your helpdesk's own addresses"
Where: under "CC's email", in red, with a red alert icon in front. The field has a thick red edge and the cursor is in it.
Stays the same: what you typed is still in the field, and nobody is added.

## TC-1721 — The sample customer is refused
Type: Playwright
Playwright: someone who can't be a CC is refused with the reason, which goes as soon as the field is changed

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee is a CC.

Steps:
1. Click "Add CC".
2. Type "sample.customer@example.com".
3. Click "Add CC".

Expected: Message: "The sample customer can't be a CC"
Where: under "CC's email", in red, with a red alert icon in front. The field has a thick red edge and the cursor is in it.
Stays the same: what you typed is still in the field, and nobody is added.

## TC-1722 — A suspended customer is refused
Type: Playwright
Playwright: someone who can't be a CC is refused with the reason, which goes as soon as the field is changed

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee is a CC. you+kim is a customer called Kim Park who is suspended: "Customers", "New customer", then "Suspend customer" on their page.

Steps:
1. Click "Add CC".
2. Type you+kim.
3. Click "Add CC".

Expected: Message: "Kim Park is suspended, so they can't be a CC"
Where: under "CC's email", in red, with a red alert icon in front. The field has a thick red edge and the cursor is in it.
Stays the same: what you typed is still in the field, and nobody is added.

## TC-1723 — An eleventh CC is refused
Type: Playwright
Playwright: someone who can't be a CC is refused with the reason, which goes as soon as the field is changed

Preconditions: Window 1 shows "Broken lid" (#3), with ten CCs: add you+1 to you+10 one by one with "Add CC" and Enter.

Steps:
1. Click "Add CC".
2. Type any other address.
3. Click "Add CC".

Expected: Message: "A ticket can have at most 10 CCs"
Where: under "CC's email", in red, with a red alert icon in front. The field has a thick red edge and the cursor is in it.
Stays the same: what you typed is still in the field, and nobody is added.

## TC-1724 — The X takes a CC off at once
Type: Playwright
Playwright: a CC is taken off at once, and stays a customer, also when another window was first

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee and you+ana are CCs, and nobody is suspended. "Nearly ready" is typed in the reply box.

Steps:
1. Click the X beside "Sam Lee".
2. Look at the end of the conversation.

Expected: Step 1: Goes away: "Sam Lee". you+ana stays. No question is asked, and "Add CC" has the focus.
Step 2: On screen: "Priya Shah removed Sam Lee from the CCs", with the date and time.
Stays the same: "Nearly ready" in the reply box.

## TC-1725 — With the last CC gone, the word "CC" goes too
Type: Playwright
Playwright: a CC is taken off at once, and stays a customer, also when another window was first

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). It has one CC.

Steps:
1. Click the CC's X.
2. Reload the page.

Expected: Steps 1 and 2: On screen: "To Tom Baker", then "Add CC". The word "CC" isn't there on its own.

## TC-1726 — Someone taken off the CCs is still a customer, and can be added again
Type: Playwright
Playwright: a CC is taken off at once, and stays a customer, also when another window was first

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). It has no CCs. Sam Lee was a CC and was taken off.

Steps:
1. Click "Customers" and look for Sam Lee.
2. Open "Where is my parcel" again.
3. Click "Add CC", type you+sam and press Enter.

Expected: Step 1: On screen: "Sam Lee" is in the list.
Step 3: On screen: "Sam Lee" is a CC again. History: a new line "Priya Shah added Sam Lee as a CC".

## TC-1727 — A CC that another window took off first goes without a second line
Type: Playwright
Playwright: a CC is taken off at once, and stays a customer, also when another window was first

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee is a CC. The same ticket is open in a second tab.

Steps:
1. In the second tab, click the X beside Sam Lee.
2. In the first tab, which still shows Sam Lee, click the X.
3. Look at the history in the first tab.

Expected: Step 2: Goes away: "Sam Lee". No error shows.
Step 3: On screen: one new line "Priya Shah removed Sam Lee from the CCs", not two.

## TC-1728 — Adding a CC to a ticket deleted in another window says that it is deleted
Type: Playwright
Playwright: a CC is taken off at once, and stays a customer, also when another window was first

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). It has no CCs. The same ticket is open in a second tab.

Steps:
1. In the second tab, click "Delete".
2. In the first tab, click "Add CC", type you+sam and click "Add CC".
3. Click "Undo".

Expected: Step 2: Message: "Ticket #2 deleted. It's deleted for good in 30 days, on [date and time]." with "Undo". Where: in a bar in place of the ticket.
Step 3: On screen: the ticket is back, with nobody added.

## TC-1729 — A reply goes to the customer and every CC
Type: Playwright
Playwright: a reply is one email to the customer and the CCs, and its mark has a line for each of them

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee and you+ana are CCs, and nobody is suspended.

Steps:
1. Type "It's on its way." and click "Send reply".

Expected: Message: "Emailed to [the address of you+tom] and 2 CCs"
Where: at the top of the window, in a white box with a tick, for 5 seconds.

## TC-1730 — The CCs are copied in on the customer's own email
Type: Playwright
Playwright: a reply is one email to the customer and the CCs, and its mark has a line for each of them

Preconditions: The reply "It's on its way." has just gone to you+tom, with Sam Lee and you+ana as CCs.

Steps:
1. In your mailbox, open the email "It's on its way.".
2. Look at who it is to.

Expected: Email: To: the address of you+tom. Cc: the addresses of you+sam and you+ana, so everyone sees who else got it. Subject: "Re: Where is my parcel [#2]". Your mailbox may show one copy for the three addresses.
Must not be there: an email to you+sam or you+ana alone.

## TC-1731 — The reply's mark has a line for each person
Type: Playwright
Playwright: a reply is one email to the customer and the CCs, and its mark has a line for each of them

Preconditions: The reply has just gone to three people.

Steps:
1. Point at the small tick beside the reply's date and time.

Expected: On screen: a small box with three lines, each with its own icon: "Emailed to" and the address of you+tom, of you+sam and of you+ana. On the live site a line can say "Delivered to" by then.

## TC-1732 — An internal note reaches no CC
Type: Playwright
Playwright: a reply is one email to the customer and the CCs, and its mark has a line for each of them

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee and you+ana are CCs, and nobody is suspended.

Steps:
1. Click "Internal note", type "Ask the depot." and click "Add note".
2. In your mailbox, look for a new email.

Expected: Step 1: On screen: the note is in the conversation. No box at the top says "Emailed to".
Step 2: Email: none.

## TC-1733 — Someone taken off gets no more replies
Type: Playwright
Playwright: a reply is one email to the customer and the CCs, and its mark has a line for each of them

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee and you+ana are CCs, and nobody is suspended.

Steps:
1. Click the X beside you+ana.
2. Type "It arrives today." and click "Send reply".
3. In your mailbox, open the email "It arrives today.".

Expected: Step 2: Message: "Emailed to [the address of you+tom] and 1 CC". Where: at the top of the window.
Step 3: Email: To: you+tom. Cc: you+sam only.

## TC-1734 — "Reply all" in a real mailbox reaches the helpdesk and the others
Type: Manual only
By hand because: it needs a real mailbox and its "Reply all" button.

Preconditions: The email of a reply with two CCs is in your mailbox.

Steps:
1. Click "Reply all", and look at who the answer goes to.
2. Type "Thank you all." and send it.
3. In Window 1, open the ticket after a minute. Look at the message, at the CCs and at the history.

Expected: Step 1: On screen: the helpdesk's address, and the other people on the email.
Step 3: On screen: "Thank you all." in the conversation, with "By email" under it, without the email it answers. The CCs are the same as before.
Must not be there: anyone copied in twice.

## TC-1735 — A CC who is suspended stays on the ticket, marked
Type: Playwright
Playwright: a suspended CC is left out of replies until their suspension is lifted, and a suspended customer's reply reaches nobody

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee and you+ana are CCs, and nobody is suspended.

Steps:
1. Click "Customers", open Sam Lee and click "Suspend customer".
2. Under "Tickets", click "Where is my parcel".

Expected: On screen: "Sam Lee" is still a CC, with "Suspended" in red and a no-entry sign after the name, then the X.

## TC-1736 — A reply leaves out a suspended CC
Type: Playwright
Playwright: a suspended CC is left out of replies until their suspension is lifted, and a suspended customer's reply reaches nobody

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee, suspended, and you+ana are CCs.

Steps:
1. Type "It's on its way." and click "Send reply".
2. Point at the tick beside the reply's date and time.

Expected: Step 1: Message: "Emailed to [the address of you+tom] and 1 CC". Where: at the top of the window.
Step 2: On screen: two lines, for you+tom and you+ana.
Must not be there: anything about Sam Lee.
Email: Cc: you+ana only.

## TC-1737 — Once the suspension is lifted, the CC gets replies again
Type: Playwright
Playwright: a suspended CC is left out of replies until their suspension is lifted, and a suspended customer's reply reaches nobody

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee, suspended, and you+ana are CCs.

Steps:
1. Open Sam Lee under "Customers" and click "Lift suspension".
2. Click "Where is my parcel", type "It arrives today." and click "Send reply".

Expected: Step 2: On screen: "Sam Lee" without "Suspended". Message: "Emailed to [the address of you+tom] and 2 CCs".

## TC-1738 — When the ticket's customer is suspended, a reply reaches no CC either
Type: Playwright
Playwright: a suspended CC is left out of replies until their suspension is lifted, and a suspended customer's reply reaches nobody

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee and you+ana are CCs, and nobody is suspended.

Steps:
1. Click "Open customer" and then "Suspend customer".
2. Click "Where is my parcel" and look under the reply box.
3. Type "Did it come?" and click "Send reply".
4. In your mailbox, look for a new email.
5. Lift Tom Baker's suspension again.

Expected: Step 2: Message: "Tom Baker is suspended, so this reply won't be emailed." Where: under the reply box.
Step 3: On screen: the reply is in the conversation, with "Not emailed: the customer was suspended" under it.
Step 4: Email: none, to anyone.

## TC-1739 — A customer's page lists the tickets they are copied in on, with a tag
Type: Playwright
Playwright: a suspended CC is left out of replies until their suspension is lifted, and a suspended customer's reply reaches nobody

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee is a CC. Sam Lee's own ticket is "Broken lid".

Steps:
1. Click "Customers" and open Sam Lee.
2. Look at "Tickets".

Expected: On screen: both tickets. "Where is my parcel" has a small tag "CC" after its subject; "Broken lid", their own, has none.

## TC-1740 — "Other tickets" lists only a customer's own
Type: Playwright
Playwright: a suspended CC is left out of replies until their suspension is lifted, and a suspended customer's reply reaches nobody

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee is a CC. Sam Lee's own ticket is "Broken lid".

Steps:
1. Open "Broken lid".
2. In the "Customer" panel at the right, look at "Other tickets".

Expected: On screen: "No other tickets".
Must not be there: "Where is my parcel", on which Sam Lee is only copied in.

## TC-1741 — A ticket goes from the customer's page when they are taken off it
Type: Playwright
Playwright: a suspended CC is left out of replies until their suspension is lifted, and a suspended customer's reply reaches nobody

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee is a CC.

Steps:
1. Click the X beside "Sam Lee".
2. Click "Customers" and open Sam Lee.

Expected: On screen: "Broken lid" only.
Goes away: "Where is my parcel".

## TC-1742 — "Change customer" offers to keep the old customer as a CC
Type: Playwright
Playwright: a ticket moves to another customer, and the old one stays as a CC only while the box is ticked

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). It has no CCs.

Steps:
1. In the "Customer" panel at the right, click "Change customer".

Expected: On screen: "Customer email", then a ticked box "Keep Tom Baker copied in as a CC", then "Change customer" and "Cancel".

## TC-1743 — A refused change leaves the box as you put it
Type: Playwright
Playwright: a ticket moves to another customer, and the old one stays as a CC only while the box is ticked

Preconditions: Window 1 shows "Where is my parcel" (#2) with "Change customer" open.

Steps:
1. Untick the box.
2. Type "ana@" in "Customer email" and click "Change customer".

Expected: Message: "Enter a valid email address". Where: under the field, in red.
Stays the same: the box is still unticked, and Tom Baker is still the customer.

## TC-1744 — "Cancel" changes nothing, and the box is ticked again next time
Type: Playwright
Playwright: a ticket moves to another customer, and the old one stays as a CC only while the box is ticked

Preconditions: Window 1 shows "Where is my parcel" (#2) with "Change customer" open and the box unticked.

Steps:
1. Click "Cancel".
2. Click "Change customer".

Expected: Step 1: On screen: Tom Baker is the customer, and nobody was added to the reply box.
Step 2: On screen: the box is ticked.

## TC-1745 — With the box ticked, the old customer becomes a CC
Type: Playwright
Playwright: a ticket moves to another customer, and the old one stays as a CC only while the box is ticked

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). It has no CCs.

Steps:
1. Click "Change customer" and type you+ana.
2. If "Customer name" shows, type "Ana Diaz".
3. Leave the box ticked and click "Change customer".
4. Look at the history, and at the first message.

Expected: Step 3: On screen: "Ana Diaz" is the customer. The reply box says "To Ana Diaz CC" and "Tom Baker".
Step 4: On screen: "Priya Shah changed customer from Tom Baker to Ana Diaz and kept Tom Baker as a CC". The first message is still Tom Baker's, now with the tag "CC" beside the name.

## TC-1746 — The next reply goes to the new customer, with the old one copied in
Type: Playwright
Playwright: a ticket moves to another customer, and the old one stays as a CC only while the box is ticked

Preconditions: Window 1 shows "Where is my parcel" (#2): Ana Diaz is the customer and Tom Baker the only CC.

Steps:
1. Type "It's on its way." and click "Send reply".
2. In your mailbox, open the email.

Expected: Step 1: Message: "Emailed to [the address of you+ana] and 1 CC". Where: at the top of the window.
Step 2: Email: To: you+ana. Cc: you+tom.

## TC-1747 — With the box unticked, the old customer is off the ticket, and a new customer who was a CC no longer is one
Type: Playwright
Playwright: a ticket moves to another customer, and the old one stays as a CC only while the box is ticked

Preconditions: Window 1 shows "Where is my parcel" (#2): Ana Diaz is the customer and Tom Baker the only CC.

Steps:
1. Click "Change customer" and type you+tom.
2. Untick "Keep Ana Diaz copied in as a CC" and click "Change customer".
3. Type "It arrives today." and click "Send reply".

Expected: Step 2: On screen: Tom Baker is the customer. The reply box says "To Tom Baker", with no CCs. History: "Priya Shah changed customer from Ana Diaz to Tom Baker". The first message has no "CC" tag any more.
Step 3: Message: "Emailed to [the address of you+tom]". Ana Diaz gets no email.

## TC-1748 — There is no box when the old customer is suspended
Type: Playwright
Playwright: Change customer has no box when the old customer can't become a CC

Preconditions: Window 1 shows "Broken lid" (#3), whose customer is suspended.

Steps:
1. Click "Change customer".

Expected: On screen: "Customer email", "Change customer" and "Cancel".
Must not be there: a box about a CC, as someone suspended can't become one.

## TC-1749 — The box goes while the sample customer's address is typed
Type: Playwright
Playwright: Change customer has no box when the old customer can't become a CC

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). It has no CCs. "Change customer" is open.

Steps:
1. Type "sample.customer@example.com".
2. Type you+ana instead.
3. Click "Cancel".

Expected: Step 1: Goes away: the box, as the sample customer's tickets have no CCs.
Step 2: On screen: the box is back, ticked.

## TC-1750 — With ten CCs there is no box, as there is no room
Type: Playwright
Playwright: Change customer has no box when the old customer can't become a CC

Preconditions: Window 1 shows a ticket with ten CCs, such as "Broken lid" after "an eleventh CC is refused", whose customer isn't suspended.

Steps:
1. Click "Change customer".
2. Type an address that is none of the ten.

Expected: Steps 1 and 2: Must not be there: a box about a CC.

## TC-1751 — With ten CCs the box is there when the new customer is one of them
Type: Playwright
Playwright: Change customer has no box when the old customer can't become a CC

Preconditions: The ticket with ten CCs, with "Change customer" open.

Steps:
1. Type the address of one of the ten.
2. Leave the box ticked and click "Change customer".

Expected: Step 1: On screen: "Known customer: …" and the box, ticked, as that CC makes room.
Step 2: On screen: the CC is the customer now, and the old customer is the last of the ten CCs.

## TC-1752 — A CC's address that fails is named
Type: Playwright
Playwright: a CC's address that fails is named in the mark, a toast and an email, and reopens the ticket once

Preconditions: Sitting on the preview. Window 1 is in "QA CCs P"; Window 2 shows /test-email. A ticket of Tom Baker's has you+sam and you+ana as CCs, and is open in Window 1.

Steps:
1. Type "It's on its way." and click "Send reply".
2. In Window 2, under "Bounce a reply", type the helpdesk's address, the ticket's number and the address of you+sam. Click "Bounce".
3. In Window 1, wait up to a minute without reloading.
4. Point at the mark beside the reply's date and time.

Expected: Step 3: Message: "Couldn't be delivered to [the address of you+sam]". Where: at the top of the window, with a red alert icon. The reply's mark is a red alert icon too.
Step 4: On screen: "Emailed to" you+tom, "Couldn't be delivered to" you+sam in its own line with the red icon, and "Emailed to" you+ana.

## TC-1753 — A CC's address that fails opens the ticket again
Type: Playwright
Playwright: a CC's address that fails is named in the mark, a toast and an email, and reopens the ticket once

Preconditions: you+sam's address has just failed on a ticket that was Pending.

Steps:
1. Look at the ticket's Status.
2. Look at the end of the conversation.

Expected: Step 1: "Open".
Step 2: On screen: "A reply couldn't be delivered, so status changed from Pending to Open", with the date and time.

## TC-1754 — The staff email about it names the CC's address
Type: Playwright
Playwright: a CC's address that fails is named in the mark, a toast and an email, and reopens the ticket once

Preconditions: Sitting on the preview. Window 1 is in "QA CCs P"; Window 2 shows /test-email. Before the reply was sent, "Email me about new tickets and customer replies" was turned on in "Your details", and the ticket is assigned to Priya Shah.

Steps:
1. Open the email "Your reply on #[number] couldn't be delivered".

Expected: Email: it says that your reply "couldn't be delivered to [the address of you+sam]. Check the address is right. The ticket is Open again."
Must not be there: the address of you+tom.

## TC-1755 — A second address that fails later doesn't open the ticket again
Type: Playwright
Playwright: a CC's address that fails is named in the mark, a toast and an email, and reopens the ticket once

Preconditions: you+sam's address failed on the last reply, and the ticket's Status was set back to Pending.

Steps:
1. In Window 2, under "Bounce a reply", fill in the same ticket and the address of you+ana. Click "Bounce".
2. In Window 1, reload the page.
3. Point at the reply's mark, and look at the Status and the history.
4. Look in your mailbox.

Expected: Step 3: On screen: the mark says "Couldn't be delivered to" for you+sam and for you+ana. The Status is still "Pending", and the history has no second line about it.
Step 4: Email: no second one.

## TC-1756 — A second address that fails shows by itself on the open ticket
Type: Playwright
Playwright: a CC's address that fails is named in the mark, a toast and an email, and reopens the ticket once

Preconditions: you+sam's address has just failed on the last reply, the only reply on the ticket. Window 1 still shows the ticket.

Steps:
1. In Window 2, under "Bounce a reply", fill in the same ticket and the address of you+ana. Click "Bounce".
2. In Window 1, wait up to a minute without reloading or clicking anything.

Expected: Message: "Couldn't be delivered to [the address of you+ana]". Where: at the top of the window, for 5 seconds, with a red alert icon.
On screen: the reply's mark has a line for each address that failed.

## TC-1757 — The mark is green once the reply was delivered to everyone
Type: Playwright
Playwright: a CC's address that fails is named in the mark, a toast and an email, and reopens the ticket once

Preconditions: Sitting on the preview. Window 1 is in "QA CCs P"; Window 2 shows /test-email. A ticket of Tom Baker's has you+sam and you+ana as CCs.

Steps:
1. Type "It arrives today." and click "Send reply".
2. In Window 2, under "Deliver a reply", type the helpdesk's address and the ticket's number. Click "Deliver".
3. In Window 1, reload the page and point at the reply's mark.

Expected: On screen: the tick is green, and there are three lines: "Delivered to" you+tom, you+sam and you+ana.

## TC-1791 — After one address failed, the others turn to "Delivered to" by themselves
Type: Playwright
Playwright: a CC's address that fails is named in the mark, a toast and an email, and reopens the ticket once

Preconditions: Sitting on the preview. Window 1 is in "QA CCs P"; Window 2 shows /test-email. you+sam's address has just failed on the last reply, the only reply on a ticket of Tom Baker's with you+sam and you+ana as CCs. Window 1 still shows the ticket.

Steps:
1. In Window 2, under "Deliver a reply", type the helpdesk's address and the ticket's number. Click "Deliver".
2. In Window 1, wait up to a minute without reloading or clicking anything.
3. Point at the reply's mark.

Expected: Step 3: On screen: "Delivered to" you+tom, "Couldn't be delivered to" you+sam, and "Delivered to" you+ana. The mark is still a red alert icon.
Must not be there: a message at the top of the window, as none comes when a reply is delivered.

## TC-1758 — The people on an email's To and Cc lines become CCs
Type: Playwright
Playwright: people copied in on an email become CCs, but not the helpdesk, staff or anyone suspended, and an email takes nobody off

Preconditions: Sitting on the preview. Window 1 is in "QA CCs P"; Window 2 shows /test-email.

Steps:
1. In Window 2, open /test-email afresh and, under the first heading, fill in: From "Tom Baker <you+tom>", To the helpdesk's address, a comma and Ana Diaz <you+ana>, Cc "you+sam", Subject "Where is my parcel", Message "It was due on Monday.". Click "Send".
2. In Window 1, reload the inbox and open the ticket.

Expected: On screen: "To Tom Baker CC", then "Ana Diaz" and the address of you+sam, which came without a name. History: "Tom Baker copied in Ana Diaz and [the address of you+sam]".
Must not be there: a "CC" tag on Tom Baker's own message.

## TC-1759 — The helpdesk's address, staff, the sample customer and anyone suspended aren't copied in
Type: Playwright
Playwright: people copied in on an email become CCs, but not the helpdesk, staff or anyone suspended, and an email takes nobody off

Preconditions: Sitting on the preview. Window 1 is in "QA CCs P"; Window 2 shows /test-email. Kim Park (you+kim) is a suspended customer.

Steps:
1. In Window 2, open /test-email afresh and, under the first heading, fill in: From "Tom Baker <you+tom>", To the helpdesk's address, Cc "Sam Lee <you+sam>, Priya Shah <the address you signed up with>, Kim Park <you+kim>, sample.customer@example.com, the helpdesk's address", Subject "Where is my parcel", Message "It was due on Monday.". Click "Send".
2. In Window 1, open the new ticket.

Expected: On screen: "Sam Lee" is the only CC. History: "Tom Baker copied in Sam Lee".
Must not be there: anything about the others.

## TC-1760 — Only the sender gets a receipt
Type: Playwright
Playwright: people copied in on an email become CCs, but not the helpdesk, staff or anyone suspended, and an email takes nobody off

Preconditions: An email that copied in two people has just made a ticket.

Steps:
1. In your mailbox, open the receipt.
2. Look at who it is to.

Expected: Email: To: the address of you+tom. No Cc.
Must not be there: a receipt to a CC.

## TC-1761 — A later email adds someone new, and takes nobody off
Type: Playwright
Playwright: people copied in on an email become CCs, but not the helpdesk, staff or anyone suspended, and an email takes nobody off

Preconditions: Sitting on the preview. Window 1 is in "QA CCs P"; Window 2 shows /test-email. A ticket of Tom Baker's has Ana Diaz and you+sam as CCs.

Steps:
1. In Window 2, open /test-email afresh and, under the first heading, fill in: From "Tom Baker <you+tom>", To the helpdesk's address, Cc "Lee Wong <you+lee>", Subject "Where is my parcel", Message "Lee knows more.", In reply to ticket # the ticket's number. Click "Send".
2. In Window 1, reload the ticket.

Expected: On screen: Ana Diaz and you+sam are still CCs, though the email left them out, and "Lee Wong" is the last one. History: "Tom Baker copied in Lee Wong".

## TC-1762 — A name in a later email fills an empty one, and never replaces one
Type: Playwright
Playwright: people copied in on an email become CCs, but not the helpdesk, staff or anyone suspended, and an email takes nobody off

Preconditions: Sitting on the preview. Window 1 is in "QA CCs P"; Window 2 shows /test-email. A ticket of Tom Baker's has Ana Diaz (you+ana) and you+sam, who has no name, as CCs. Neither was ever taken off it.

Steps:
1. In Window 2, open /test-email afresh and, under the first heading, fill in: From "Tom Baker <you+tom>", To the helpdesk's address, Cc "Sam Lee <you+sam>, "A. Diaz" <you+ana>", Subject "Where is my parcel", Message "Both of you, please look.", In reply to ticket # the ticket's number. Click "Send".
2. In Window 1, reload the ticket.

Expected: On screen: the address of you+sam is now "Sam Lee". "Ana Diaz" is still "Ana Diaz", not "A. Diaz".

## TC-1763 — A later email also names a CC who was taken off and added again
Type: Playwright
Playwright: people copied in on an email become CCs, but not the helpdesk, staff or anyone suspended, and an email takes nobody off

Preconditions: Sitting on the preview. Window 1 is in "QA CCs P"; Window 2 shows /test-email. A ticket of Tom Baker's has you+lee, who has no name, as a CC.

Steps:
1. In Window 1, click the X beside you+lee.
2. Click "Add CC", type you+lee and press Enter.
3. In Window 2, open /test-email afresh and, under the first heading, fill in: From "Tom Baker <you+tom>", To the helpdesk's address, Cc "Lee Wong <you+lee>", Subject "Where is my parcel", Message "Lee, please look.", In reply to ticket # the ticket's number. Click "Send".
4. In Window 1, reload the ticket.

Expected: On screen: the CC is "Lee Wong", no longer the address.

## TC-1764 — Someone you took off isn't brought back by an email
Type: Playwright
Playwright: people copied in on an email become CCs, but not the helpdesk, staff or anyone suspended, and an email takes nobody off

Preconditions: Sitting on the preview. Window 1 is in "QA CCs P"; Window 2 shows /test-email. Lee Wong was a CC on Tom Baker's ticket.

Steps:
1. In Window 1, click the X beside Lee Wong.
2. In Window 2, open /test-email afresh and, under the first heading, fill in: From "Tom Baker <you+tom>", To the helpdesk's address, Cc "Lee Wong <you+lee>", Subject "Where is my parcel", Message "Lee again.", In reply to ticket # the ticket's number. Click "Send".
3. In Window 1, reload the ticket.

Expected: On screen: "Lee again." is in the conversation. Lee Wong isn't a CC, and the history has no line about it. Only a staff member can add them again.

## TC-1765 — An old customer you didn't keep isn't brought back by an email
Type: Playwright
Playwright: a ticket moves to another customer, and the old one stays as a CC only while the box is ticked

Preconditions: Sitting on the preview. Window 1 is in "QA CCs P"; Window 2 shows /test-email. Tom Baker's ticket was moved to him from Ana Diaz with "Keep Ana Diaz copied in as a CC" unticked.

Steps:
1. In Window 2, open /test-email afresh and, under the first heading, fill in: From "Tom Baker <you+tom>", To the helpdesk's address, Cc "Ana Diaz <you+ana>", Subject "Where is my parcel", Message "Ana should know too.", In reply to ticket # the ticket's number. Click "Send".
2. In Window 1, reload the ticket.

Expected: On screen: "Ana should know too." is in the conversation. The reply box says "To Tom Baker", with no CCs.

## TC-1766 — A held email brings its CCs once it is a ticket
Type: Playwright
Playwright: people copied in on an email become CCs, but not the helpdesk, staff or anyone suspended, and an email takes nobody off

Preconditions: Sitting on the preview. Window 1 is in "QA CCs P"; Window 2 shows /test-email.

Steps:
1. In Window 2, open /test-email afresh and, under the first heading, fill in: From "Tom Baker <you+tom>", To the helpdesk's address, Cc "Sam Lee <you+sam>", Subject "Broken lid", Message "The lid is broken.". Choose "Looks like spam" in "Kind of email", then click "Send".
2. In Window 1, in the inbox, choose "Held" under "Status".
3. Click "Make a ticket" on "Broken lid".

Expected: Step 2: On screen: "Broken lid" is held, with "Looks like spam".
Step 3: On screen: the ticket opens, with "Sam Lee" as a CC. History: "Tom Baker copied in Sam Lee".

## TC-1767 — An email copies in ten people at most, and names the rest
Type: Playwright
Playwright: an email copies in ten people at most, and each one left out is named once and added when there is room

Preconditions: Sitting on the preview. Window 1 is in "QA CCs P"; Window 2 shows /test-email.

Steps:
1. In Window 2, open /test-email afresh and, under the first heading, fill in: From "Tom Baker <you+tom>", To the helpdesk's address, Cc "Person 1 <you+1>, Person 2 <you+2>, and so on to Person 12 <you+12>", Subject "Where is my parcel", Message "Everyone.". Click "Send".
2. In Window 1, open the new ticket.

Expected: On screen: "Person 1" to "Person 10" are CCs, in that order. History: "Person 11 wasn't added as a CC: a ticket can have at most 10", and the same line for Person 12.

## TC-1768 — Someone left out is named once, however many emails list them
Type: Playwright
Playwright: an email copies in ten people at most, and each one left out is named once and added when there is room

Preconditions: Person 11 and Person 12 were left out of a ticket with ten CCs.

Steps:
1. In Window 2, send the same email again, with In reply to ticket # the ticket's number.
2. In Window 1, reload the ticket.

Expected: On screen: the new message, and still one line each about Person 11 and Person 12.

## TC-1769 — Someone left out is added by a later email once there is room
Type: Playwright
Playwright: an email copies in ten people at most, and each one left out is named once and added when there is room

Preconditions: Person 11 and Person 12 were left out of a ticket with ten CCs.

Steps:
1. In Window 1, click the X beside Person 1.
2. In Window 2, send the same email again, with In reply to ticket # the ticket's number.
3. In Window 1, reload the ticket.

Expected: On screen: ten CCs again: "Person 2" to "Person 10", then "Person 11". History: "Tom Baker copied in Person 11". Person 1, whom you took off, isn't back.

## TC-1770 — A CC's email joins the ticket, with a tag
Type: Playwright
Playwright: a CC's reply joins the ticket with their tag and reopens it, and once they are taken off it makes a new ticket

Preconditions: Sitting on the preview. Window 1 is in "QA CCs P"; Window 2 shows /test-email. A ticket of Tom Baker's has you+sam as its CC, and is Pending after a reply.

Steps:
1. In Window 2, open /test-email afresh and, under the first heading, fill in: From "Sam Lee <you+sam>", To the helpdesk's address, Cc "Lee Wong <you+lee>", Subject "Where is my parcel", Message "I can answer that.", In reply to ticket # the ticket's number. Click "Send".
2. In Window 1, reload the ticket.

Expected: On screen: a message from "Sam Lee" with the tag "CC" beside the name, "I can answer that.", and "By email" under it.

## TC-1771 — A CC's email opens the ticket again
Type: Playwright
Playwright: a CC's reply joins the ticket with their tag and reopens it, and once they are taken off it makes a new ticket

Preconditions: Sam Lee, a CC, has just answered on a Pending ticket.

Steps:
1. Look at the ticket's Status and at its history.

Expected: On screen: the Status is "Open". History: "Sam Lee replied, so status changed from Pending to Open".

## TC-1772 — A CC can copy in someone else
Type: Playwright
Playwright: a CC's reply joins the ticket with their tag and reopens it, and once they are taken off it makes a new ticket

Preconditions: Sam Lee, a CC, has just answered, with Lee Wong on the Cc line.

Steps:
1. Look at the reply box and at the history.

Expected: On screen: "Lee Wong" is a CC after Sam Lee. History: "Sam Lee copied in Lee Wong".

## TC-1773 — What a CC writes isn't emailed on to the customer or the other CCs
Type: Playwright
Playwright: a CC's reply joins the ticket with their tag and reopens it, and once they are taken off it makes a new ticket

Preconditions: Sam Lee, a CC, has just answered.

Steps:
1. In your mailbox, look for a new email to you+tom or you+lee.

Expected: Email: none. ChatNow never passes one customer's words to another.

## TC-1774 — A CC's email is announced to staff as a customer's is
Type: Playwright
Playwright: a CC's reply joins the ticket with their tag and reopens it, and once they are taken off it makes a new ticket

Preconditions: Sitting on the preview. Window 1 is in "QA CCs P"; Window 2 shows /test-email. "Email me about new tickets and customer replies" is on in "Your details", and Sam Lee, a CC, has just answered on a ticket assigned to Priya Shah.

Steps:
1. In your mailbox, open the email about it.

Expected: Email: Subject: "Sam Lee replied on #[number]: Where is my parcel". It has "I can answer that." in it.

## TC-1775 — Your next reply goes to the customer and every CC
Type: Playwright
Playwright: a CC's reply joins the ticket with their tag and reopens it, and once they are taken off it makes a new ticket

Preconditions: Sam Lee has answered and copied in Lee Wong.

Steps:
1. Type "Thank you, Sam." and click "Send reply".

Expected: Message: "Emailed to [the address of you+tom] and 2 CCs". Where: at the top of the window.

## TC-1776 — A CC's message keeps its tag after they are taken off
Type: Playwright
Playwright: a CC's reply joins the ticket with their tag and reopens it, and once they are taken off it makes a new ticket

Preconditions: Sam Lee, a CC, has a message on the ticket.

Steps:
1. Click the X beside Sam Lee.
2. Look at Sam Lee's message.

Expected: On screen: the message still says "Sam Lee" with the tag "CC".

## TC-1777 — An email from someone who was taken off makes a new ticket
Type: Playwright
Playwright: a CC's reply joins the ticket with their tag and reopens it, and once they are taken off it makes a new ticket

Preconditions: Sam Lee was a CC and was taken off.

Steps:
1. In Window 2, open /test-email afresh and, under the first heading, fill in: From "Sam Lee <you+sam>", To the helpdesk's address, Subject "Where is my parcel", Message "One more thing.", In reply to ticket # the ticket's number. Click "Send".
2. In Window 1, open the new ticket in the inbox.

Expected: On screen: a ticket of Sam Lee's own, with "To Sam Lee" in the reply box. History: "Sam Lee sent this in reply to ticket #[number]", with the number as a link.
Stays the same: the old ticket has no new message.

## TC-1778 — A CC's real answer joins the ticket, and both mailboxes keep one conversation
Type: Manual only
By hand because: it needs two real mailboxes, to see that each keeps the emails together.

Preconditions: On the live site, a ticket has a customer and a CC who use two different mailboxes, such as Gmail and Outlook, and a reply went to both.

Steps:
1. In the CC's mailbox, answer with "Reply", to the helpdesk only.
2. In Window 1, open the ticket after a minute, and reply again.
3. Look at both mailboxes.

Expected: Step 2: On screen: the answer is on the ticket, with the tag "CC" and "By email".
Step 3: Email: in each mailbox your two replies are in one conversation. The customer didn't get the CC's answer.

## TC-1779 — Ten CCs, one with a long name, fit on a phone
Type: Playwright
Playwright: ten CCs and the field fit on a phone, and are dark in dark mode

Preconditions: Window 1 is made 375 px wide, then 320 px (the browser's phone view), and shows a ticket with ten CCs. One is a customer whose name has 100 characters.

Steps:
1. Look at the reply box at both widths.

Expected: On screen: the CCs wrap onto more lines. The long name is cut short with "…", and its X can still be pressed.
Must not be there: anything cut off at the right, or a page that moves sideways.

## TC-1780 — The buttons are under the field on a phone
Type: Playwright
Playwright: ten CCs and the field fit on a phone, and are dark in dark mode

Preconditions: The same ticket, at 375 px and 320 px wide.

Steps:
1. Tap "Add CC".
2. Type an address nobody has.

Expected: On screen: "CC's email" over the whole width, "New customer: they're added when you add the CC." under it, and "Add CC" and "Cancel" under that. Nothing is cut off.

## TC-1781 — The CCs are readable in dark mode
Type: Playwright
Playwright: ten CCs and the field fit on a phone, and are dark in dark mode

Preconditions: Window 1 is wide again, with the computer or the browser in dark mode, and shows a ticket with CCs.

Steps:
1. Click "Add CC" and type a CC's address.
2. Look at the line and the field.

Expected: On screen: light text on a dark page; the CCs have a thin grey edge; "Known customer: …" is light green.
Must not be there: a white or light box.

## TC-1782 — A CC can be added and taken off with the keyboard only
Type: Playwright
Playwright: CCs are added, taken off and kept with the keyboard only

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). It has no CCs. Don't use the mouse.

Steps:
1. Press Tab until "Add CC" has a violet outline, and press Enter.
2. Type you+sam, press Tab, and press Enter on "Add CC".
3. Press Shift and Tab once, and press Enter on the X.

Expected: Step 1: The cursor is in "CC's email".
Step 2: Sam Lee is a CC, and "Add CC" has the focus.
Step 3: Sam Lee is gone, and "Add CC" has the focus.
In every step one violet outline shows where you are.

## TC-1783 — The box in "Change customer" works with the Space bar
Type: Playwright
Playwright: CCs are added, taken off and kept with the keyboard only

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). It has no CCs. Don't use the mouse.

Steps:
1. Press Tab until "Change customer" has the outline, and press Enter.
2. Press Tab until the box has the outline, and press Space twice.
3. Press Escape.

Expected: Step 1: The cursor is in "Customer email".
Step 2: The box is unticked, then ticked again.
Step 3: Goes away: the form. "Change customer" has the focus, and nothing has changed.

## TC-1784 — A CC can be added on a real phone
Type: Manual only
By hand because: it needs a real phone and its keyboard.

Preconditions: You are signed in on your phone, with a ticket open that has a message from a CC, as after TC-1778. Do it in light mode, then in dark mode.

Steps:
1. Tap "Add CC".
2. Type an address, and press the keyboard's return key.
3. Tap the X beside the CC.
4. Look at the CC's message.
5. Tap "Customer: …", then "Change customer", and tap the words "Keep … copied in as a CC" twice. Tap "Cancel".

Expected: Step 1: On screen: the keyboard has an @ key, the page doesn't zoom in, and you can reach the field, both its buttons and "Send reply".
Step 2: On screen: the CC is added, and the reply isn't sent.
Step 3: Goes away: the CC. The X is easy to hit.
Step 4: On screen: the tag "CC" is after the name and easy to read. Nothing moves sideways.
Step 5: On screen: the words untick the box and tick it again. You can reach the box and both buttons.

## TC-1785 — A screen reader says who is copied in, and what each X does
Type: Manual only
By hand because: it needs a screen reader (VoiceOver).

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). Sam Lee and you+ana are CCs, and nobody is suspended. Sam Lee has a message on it. VoiceOver is on (Command and F5 on a Mac).

Steps:
1. Move through the reply box.
2. Open "Add CC", type "sam@" and press Enter.
3. Move through the conversation to Sam Lee's message.
4. Open "Change customer", press Tab until the box, and press Space.

Expected: Step 1: You hear a list called "CCs" with two items, and the buttons "Remove Sam Lee from the CCs" and "Remove Ana Diaz from the CCs".
Step 2: You hear "Enter a valid email address".
Step 3: You hear "Sam Lee", "CC", then the date and time.
Step 4: You hear "Keep Tom Baker copied in as a CC", that it is a tick box, and whether it is ticked.

## TC-1786 — A reply that needs more emails than are left says so before it is sent
Type: Playwright
Playwright: a reply that needs more of the day's emails than are left isn't sent, until enough CCs are taken off

Preconditions: Last sitting, as it uses up the helpdesk's 100 emails of the day. "Broken lid" has ten CCs. Eight replies to all of them (11 emails each), one CC taken off, and one more reply (10 emails) make 98.

Steps:
1. Take off CCs until two are left.
2. Look under the reply box.

Expected: Message: "This reply needs 3 emails and only 2 of today's 100 are left. Your reply is saved, and you can send it again tomorrow."
Where: under the reply box, in red, with a red alert icon.

## TC-1787 — That reply is sent to nobody
Type: Playwright
Playwright: a reply that needs more of the day's emails than are left isn't sent, until enough CCs are taken off

Preconditions: 2 of the day's 100 emails are left, and the ticket has two CCs.

Steps:
1. Type "It's on its way." and click "Send reply".
2. In your mailbox, look for a new email.

Expected: Step 1: Message: "Not sent: it needs 3 emails and only 2 of today's 100 are left". Where: at the top of the window, and under the reply in the conversation, with "Send again". The reply's mark is a red alert icon.
Step 2: Email: none, not even to the customer.

## TC-1788 — "Send again" goes to the people the ticket has now
Type: Playwright
Playwright: a reply that needs more of the day's emails than are left isn't sent, until enough CCs are taken off

Preconditions: The reply "It's on its way." wasn't sent. The ticket has two CCs, and 2 emails are left.

Steps:
1. Click the X beside both CCs.
2. Under the reply, click "Send again".

Expected: Step 1: Goes away: the red message under the reply box.
Step 2: Message: "Emailed to [the customer's address]". Where: at the top of the window. Goes away: "Not sent" and "Send again" under the reply.

## TC-1789 — With one email left, the message says so
Type: Playwright
Playwright: a reply that needs more of the day's emails than are left isn't sent, until enough CCs are taken off

Preconditions: 1 of the day's 100 emails is left, and the ticket has no CCs.

Steps:
1. Add one CC.
2. Look under the reply box.

Expected: Message: "This reply needs 2 emails and only 1 of today's 100 is left. Your reply is saved, and you can send it again tomorrow."
Where: under the reply box, in red, with a red alert icon.

## TC-1790 — With a refused CC open, a refused reply puts the cursor in the reply
Type: Playwright
Playwright: someone who can't be a CC is refused with the reason, which goes as soon as the field is changed

Preconditions: The ticket "Where is my parcel" is open, with nothing typed in "Your reply".

Steps:
1. Click "Add CC", type sam@ and click "Add CC".
2. Click "Send reply".
3. Click "Add CC".

Expected: Step 1: "Enter a valid email address" is in red under "CC's email", and the cursor is in that field.
Step 2: "Enter a reply" is in red under "Your reply", and the cursor is in the reply. "CC's email" still has sam@ and its message.
Step 3: the cursor is in "CC's email" again.

## TC-1792 — A customer copies someone in from the portal
Type: Playwright
Playwright: a customer copies someone in on a request, and an address that can't be copied in is refused

Preconditions: Window 1 shows "Where is my parcel" (#2, Tom Baker). It has no CCs. Window 2 is signed in to the customer portal as Tom Baker, with the same request open.

Steps:
1. In Window 2, press "Add someone", type you+sam's address and press "Add".
2. Press "Add someone", type the address you sign in with as the owner and press "Add".
3. In Window 1, reload the page.
4. In your mailbox, look for a new email.

Expected: Step 1: On screen: "Copied in:" with that address, then "Add someone".
Step 2: Message: "That address can't be copied in". Where: under "Email address", in red.
Step 3: On screen: that person's name over the reply box as a CC, or the address if no name is saved. The conversation ends with "Tom Baker copied in" and the same name or address.
Step 4: Email: none.
