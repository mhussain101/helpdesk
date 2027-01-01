# Area 15: Emails in
Release: R3 · Requirements: REQ-1501 to REQ-1508

An email to a workspace's own address becomes a ticket from its sender, who gets one receipt. A customer's answer joins the ticket it belongs to and opens it again. Anyone
else's becomes a ticket of their own, which leads to the first.
The same rows are in the owner's test sheet, in the tab "Run – 15 Emails in", with the setup they start from: the helpdesks QA Emails and QA Second on a preview, where
`/test-email` stands in for the mail service, and QA Mail on the live site.

Integration tests check what nobody can see or make by hand. `src/features/receiving/receiving.test.ts`: the same email twice at the same moment, an email with only a formatted version, the 200 automatic
emails a day (past it the ticket is made with no receipt), the exact limits of 100 and 100,000 characters, a ticket gone for good, and a reply to an earlier email or to the receipt.
`src/features/receiving/quotes.test.ts`: answers as Gmail, Outlook, Apple Mail and the iPhone write them, also in German. `src/features/receiving/routes.test.ts`: calls that the mail service didn't sign
are refused, and the live site has no test page.

Held email is in `area-16-held-suspending-and-spam.md`, and files on an email in `198-files-on-incoming-email.md`.

- REQ-1501 (TC-1501, TC-1502, TC-1503, TC-1504, TC-1505, TC-1506, TC-1507, TC-1508, TC-1509, TC-1510, TC-1511, TC-1512, TC-1521): As a customer, I want to ask for help with an ordinary email so that I don't need a form or a login.
- REQ-1502 (TC-1513, TC-1514, TC-1515, TC-1516, TC-1517, TC-1518, TC-1519, TC-1520): As a support agent, I want an email with something missing, or far too long, to become a ticket all the same so that nobody's request is lost.
- REQ-1503 (TC-1522, TC-1523, TC-1524, TC-1525, TC-1526, TC-1527, TC-1528, TC-1529, TC-1530): As a support agent, I want a customer's answer on the ticket it belongs to, open again, so that I see it and know the whole story.
- REQ-1504 (TC-1531, TC-1532, TC-1533, TC-1534, TC-1535, TC-1536): As a customer, I want my answer to reach the right ticket whatever my email app does with the subject so that I don't have to explain myself again.
- REQ-1505 (TC-1537, TC-1538, TC-1539, TC-1540): As a support agent, I want to see only what is new in an answer so that I don't have to read the same words again.
- REQ-1506 (TC-1541, TC-1542, TC-1543, TC-1544, TC-1545, TC-1546, TC-1547): As a customer, I want my conversation to stay mine so that nobody else can write in it or read it.
- REQ-1507 (TC-1548, TC-1549, TC-1550): As a support agent, I want emails to be easy to read in any window so that I can help from anywhere.
- REQ-1508 (TC-1551, TC-1552, TC-1553, TC-1554, TC-1555, TC-1556, TC-1557, TC-1558, TC-1559, TC-1560, TC-1561): As a customer, I want to write from the email app I already use so that asking for help is as easy as writing to a friend.

## TC-1501 — An email to your helpdesk's address becomes a ticket in the inbox
Type: Playwright
Playwright: an email to the built-in address becomes a ticket, and its sender gets one receipt

Preconditions: Setup done. Window 1 shows the inbox of QA Emails

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Emails
Subject: Where is my parcel
Message: It was due on Monday. (then press Enter, and on the next line) Is it lost?
Then click "Send"
2. In Window 1, reload the inbox

Expected: Step 1, message, at the top of the test page: "Ticket #2 made in QA Emails. Its receipt is being sent."
Step 2, on screen: "Where is my parcel" in bold is the first ticket in the list, with the date and time on its right. Under it: "#2 · Tom Baker · Unassigned", and a rounded violet label with a dot and "New".

## TC-1502 — The ticket says that it came by email, and nobody has it yet
Type: Playwright
Playwright: an email to the built-in address becomes a ticket, and its sender gets one receipt

Preconditions: TC-1501 done

Steps:
1. Click "Where is my parcel" in the list
2. Read the top of the ticket

Expected: On screen, from top to bottom: "#2 · created 31 Dec by email" in small grey letters, with today's date; the subject "Where is my parcel" as the title; then "Status" with New, "Priority" with Normal, and "Assignee" with Unassigned.

## TC-1503 — The ticket shows the customer's words as they typed them
Type: Playwright
Playwright: an email to the built-in address becomes a ticket, and its sender gets one receipt

Preconditions: TC-1502 done, with the ticket open

Steps:
1. Read the conversation

Expected: On screen: a light violet-grey box with "Tom Baker" in bold, and the date and time in grey. Under that, "It was due on Monday." and on the next line "Is it lost?". At the foot of the box, in small grey letters: "By email".
Under the box, in grey, in the middle: "Tom Baker created the ticket by email", with the date and time.
Not there: anything else in the conversation.

## TC-1504 — Someone who writes for the first time becomes a customer
Type: Playwright
Playwright: an email to the built-in address becomes a ticket, and its sender gets one receipt

Preconditions: TC-1503 done

Steps:
1. Look at the pane "Customer", on the right of the ticket
2. Click the two people in the narrow bar on the left, to open Customers

Expected: Step 1, on screen: "Tom Baker", the address you+tom, and "No other tickets".
Step 2, on screen: "Tom Baker" is in the list with that address under it, next to "Sample customer".

## TC-1505 — The customer gets one receipt, with their reference
Type: Playwright
Playwright: an email to the built-in address becomes a ticket, and its sender gets one receipt

Preconditions: TC-1504 done

Steps:
1. Open the mailbox of you+tom. It may take a minute

Expected: Email, from: "QA Emails Support", with the address of QA Emails.
Email, subject: "Re: Where is my parcel [#2]".
Email, text: "We've got your request and we'll reply by email."
"Your reference is #2. To add anything, reply to this email."
"QA Emails Support"
"Powered by ChatNow: https://chatnow.help"
Not there: a second receipt.

## TC-1506 — A second email from the same person is a new ticket of the same customer
Type: Playwright
Playwright: a customer's next email is another ticket of theirs, under the name you saved, and shows as it was typed

Preconditions: TC-1505 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Emails
Subject: Opening hours
Message: Do you open on Sunday?
Then click "Send"
2. In Window 1, reload the inbox and open "Opening hours"
3. Look at the pane "Customer"

Expected: Step 1, message: "Ticket #3 made in QA Emails. Its receipt is being sent."
Step 2, on screen: the list has two tickets of Tom Baker: "Opening hours" (#3), then "Where is my parcel" (#2).
Step 3, on screen: "Tom Baker", and under "Other tickets", "Where is my parcel".

## TC-1507 — Another name in an email doesn't change the name you have saved
Type: Playwright
Playwright: a customer's next email is another ticket of theirs, under the name you saved, and shows as it was typed

Preconditions: TC-1506 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Thomas B <you+tom>
To: the address of QA Emails
Subject: New name
Message: Do you still know me?
Then click "Send"
2. In Window 1, reload the inbox and open "New name"
3. Open Customers

Expected: Step 1, message: "Ticket #4 made in QA Emails. Its receipt is being sent."
Step 2, on screen: "Tom Baker" is in the list, over the message, in "Tom Baker created the ticket by email" and in the pane "Customer".
Step 3, on screen: "Tom Baker" once.
Not there, anywhere: "Thomas B".

## TC-1508 — Capital letters in an address make no difference
Type: Playwright
Playwright: a customer's next email is another ticket of theirs, under the name you saved, and shows as it was typed

Preconditions: TC-1507 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <YOU+TOM>, with your whole address in capitals
To: the address of QA Emails, in capitals
Subject: Capital letters
Message: Hello
Then click "Send"
2. In Window 1, reload the inbox
3. Open Customers

Expected: Step 1, message: "Ticket #5 made in QA Emails. Its receipt is being sent."
Step 2, on screen: "Capital letters", with "#5 · Tom Baker · Unassigned" under it.
Step 3, on screen: "Tom Baker" once, with the address in small letters.

## TC-1509 — A web address in an email is a link, and code in it does nothing
Type: Playwright
Playwright: a customer's next email is another ticket of theirs, under the name you saved, and shows as it was typed

Preconditions: TC-1508 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Emails
Subject: Link and code
Message: Is it <b>open</b>? See https://example.com/hours. <script>alert(1)</script>
Then click "Send"
2. In Window 1, reload the inbox and open "Link and code"
3. Click the web address

Expected: Step 1, message: "Ticket #6 made in QA Emails. Its receipt is being sent."
Step 2, on screen: every character of the message as you typed it, with <b> and <script>. Only https://example.com/hours is violet and underlined, without the full stop after it.
Step 2, not there: bold letters in the message, or a pop-up window.
Step 3: the address opens in a new tab. (That page may say it doesn't exist.)

## TC-1510 — One email to two helpdesks is a ticket in each
Type: Playwright
Playwright: an email to two helpdesks is a ticket in each, and a reply never joins the other one's

Preconditions: TC-1509 done. Window 3 shows the inbox of QA Second

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Emails, then a comma, a space and the address of QA Second
Subject: For both of you
Message: Who can help me?
Then click "Send"
2. Reload the inbox in Window 1 and in Window 3

Expected: Step 1, message, on two lines: "Ticket #7 made in QA Emails. Its receipt is being sent." and "Ticket #2 made in QA Second. Its receipt is being sent."
Step 2, on screen, in both windows: "For both of you" is the first ticket, from Tom Baker. Its last line is "Tom Baker copied in", the address of the other helpdesk, and the date and time.
Step 2, not there, in Window 3: any other ticket of Tom Baker.

## TC-1511 — An email to an address that no helpdesk has is dropped
Type: Playwright
Playwright: an email to the built-in address becomes a ticket, and its sender gets one receipt

Preconditions: TC-1510 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Emails, with -x before the @, such as qa-emails-x@uk.mail.chatnow.help
Subject: Is anybody there
Message: Hello?
Then click "Send"
2. In Window 1, reload the inbox
3. Look at the mailbox of you+tom after a minute

Expected: Step 1, message: "Dropped: no workspace has that address, or From has no email address. Nothing was made or sent."
Step 2, not there: "Is anybody there" in the list.
Step 3, not there: any answer to this email.

## TC-1512 — An email from no address is dropped
Type: Playwright
Playwright: an email to the built-in address becomes a ticket, and its sender gets one receipt

Preconditions: TC-1511 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Tom Baker, with no address after it
To: the address of QA Emails
Subject: No address
Message: Hello?
Then click "Send"
2. In Window 1, reload the inbox

Expected: Step 1, message: "Dropped: no workspace has that address, or From has no email address. Nothing was made or sent."
Step 2, not there: "No address" in the list.

## TC-1521 — The same email delivered twice makes one ticket and one receipt
Type: Playwright
Playwright: an email to the built-in address becomes a ticket, and its sender gets one receipt

Preconditions: TC-1512 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Emails
Subject: Sent twice
Message: Only once, please.
Then click "Send"
2. Change nothing, and click "Send" again
3. In Window 1, reload the inbox
4. Look at the mailbox of you+tom after a minute

Expected: Step 1, message: "Ticket #8 made in QA Emails. Its receipt is being sent."
Step 2, message: "Ticket #8 in QA Emails was already made from this email. Nothing new was made or sent."
Step 3, on screen: "Sent twice" is in the list once.
Step 4: one receipt, "Re: Sent twice [#8]".

## TC-1513 — A sender with no name is called by the first part of their address
Type: Playwright
Playwright: an email with gaps still becomes a ticket, and what is too long is cut

Preconditions: TC-1521 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: you+ana, only the address, with no name and no < >
To: the address of QA Emails
Subject: No name
Message: Hello there
Then click "Send"
2. In Window 1, reload the inbox

Expected: Step 1, message: "Ticket #9 made in QA Emails. Its receipt is being sent."
Step 2, on screen: under "No name" it says "#9 · ", then the part of the address before the @, such as you+ana, then " · Unassigned".

## TC-1514 — An email with no subject is called "(No subject)"
Type: Playwright
Playwright: an email with gaps still becomes a ticket, and what is too long is cut

Preconditions: TC-1513 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Zoe Adams <you+zoe>
To: the address of QA Emails
Subject: (empty: clear the field)
Message: Hello there
Then click "Send"
2. In Window 1, reload the inbox and open the first ticket
3. Open the mailbox of you+zoe

Expected: Step 1, message: "Ticket #10 made in QA Emails. Its receipt is being sent."
Step 2, on screen: "(No subject)" is the ticket's name in the list and its title. The message is "Hello there".
Step 3, email: the receipt's subject is "Re: (No subject) [#10]".

## TC-1515 — An email with no words says "(No message)"
Type: Playwright
Playwright: an email with gaps still becomes a ticket, and what is too long is cut

Preconditions: TC-1514 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Zoe Adams <you+zoe>
To: the address of QA Emails
Subject: No message
Message: (empty: clear the field)
Then click "Send"
2. In Window 1, reload the inbox and open "No message"

Expected: Step 1, message: "Ticket #11 made in QA Emails. Its receipt is being sent."
Step 2, on screen: the customer's message is "(No message)", with "By email" under it.

## TC-1516 — A subject of 250 characters is kept whole
Type: Playwright
Playwright: an email with gaps still becomes a ticket, and what is too long is cut

Preconditions: TC-1515 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Zoe Adams <you+zoe>
To: the address of QA Emails
Subject: copy this, which is 250 characters: Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 10!
Message: Hello there
Then click "Send"
2. In Window 1, reload the inbox and open the first ticket

Expected: Step 1, message: "Ticket #12 made in QA Emails. Its receipt is being sent."
Step 2, on screen: the title is the whole subject and ends "Parcel 10!". The message is only "Hello there".
Step 2, not there: … at the end of the title.

## TC-1517 — A subject of 251 characters is cut, and starts the message
Type: Playwright
Playwright: an email with gaps still becomes a ticket, and what is too long is cut

Preconditions: TC-1516 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Zoe Adams <you+zoe>
To: the address of QA Emails
Subject: copy this, which is 251 characters: Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 104!
Message: Hello there
Then click "Send"
2. In Window 1, reload the inbox and open the first ticket

Expected: Step 1, message: "Ticket #13 made in QA Emails. Its receipt is being sent."
Step 2, on screen: the title ends "Parcel 10…". The message starts with the whole subject, which ends "Parcel 104!", then an empty line, then "Hello there".

## TC-1518 — A sender's name of more than 100 characters is cut, and starts the message
Type: Playwright
Playwright: an email with gaps still becomes a ticket, and what is too long is cut

Preconditions: TC-1517 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: copy this name, which is 102 characters: Maximilian Alexander Bartholomew Christopher Edward Montgomery Fitzgerald Wellington-Smythe of Hartley and put <you+max> after it
To: the address of QA Emails
Subject: Long name
Message: Hello there
Then click "Send"
2. In Window 1, reload the inbox and open "Long name"

Expected: Step 1, message: "Ticket #14 made in QA Emails. Its receipt is being sent."
Step 2, on screen: the name over the message ends "Wellington-Smythe of Hart…". The message starts with the whole name, which ends "of Hartley", then an empty line, then "Hello there".

## TC-1519 — When both are too long, the message starts with the subject and then the name
Type: Playwright
Playwright: an email with gaps still becomes a ticket, and what is too long is cut

Preconditions: TC-1518 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Maximilian Alexander Bartholomew Christopher Edward Montgomery Fitzgerald Wellington-Smythe of Hartley <you+max2>
To: the address of QA Emails
Subject: copy this: Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 1042 is late Parcel 104!
Message: Hello there
Then click "Send"
2. In Window 1, reload the inbox and open the first ticket

Expected: Step 1, message: "Ticket #15 made in QA Emails. Its receipt is being sent."
Step 2, on screen: the title and the name over the message both end with …. The message starts with the whole subject, which ends "Parcel 104!". The whole name is on the next line. Then come an empty line and "Hello there".

## TC-1520 — A message of more than 100,000 characters is cut, and says so
Type: Playwright
Playwright: an email with gaps still becomes a ticket, and what is too long is cut

Preconditions: TC-1519 done. Open https://www.gutenberg.org/cache/epub/1342/pg1342.txt (a whole book), and select and copy all of it

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Zoe Adams <you+zoe>
To: the address of QA Emails
Subject: Long message
Message: paste the book
Then click "Send"
2. In Window 1, reload the inbox and open "Long message"
3. Go to the end of the customer's message

Expected: Step 1, message: "Ticket #16 made in QA Emails. Its receipt is being sent."
Step 3, on screen: the text stops in the middle of the book. Then come an empty line and "This email was cut at 100,000 characters."

## TC-1522 — An answer to the receipt joins the ticket, which stays New
Type: Playwright
Playwright: a reply by email joins its ticket and reopens it

Preconditions: TC-1520 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Emails
Subject: Re: Where is my parcel [#2]
Message: I'm in on Friday.
In reply to ticket #: 2
Then click "Send"
2. In Window 1, reload the inbox and open "Where is my parcel"
3. Look at the mailbox of you+tom after a minute

Expected: Step 1, message: "Reply added to ticket #2 in QA Emails. A reply gets no receipt."
Step 2, on screen: the conversation ends with a light violet-grey box: "Tom Baker", the date and time, "I'm in on Friday.", and "By email" in small grey letters. "Status" is still New.
Step 2, not there: a line that the status changed, or a new ticket.
Step 3, not there: a receipt for this email.

## TC-1523 — An answer moves its ticket to the top of the list
Type: Playwright
Playwright: a reply by email joins its ticket and reopens it

Preconditions: TC-1522 done, sorted by "Updated"

Steps:
1. In Window 1, look at the list

Expected: On screen: "Where is my parcel" (#2) is the first ticket, over "Long message" (#16), which came later.

## TC-1524 — An answer opens a Pending ticket again
Type: Playwright
Playwright: a reply by email joins its ticket and reopens it

Preconditions: TC-1523 done, with "Where is my parcel" open

Steps:
1. Choose Priya Shah as "Assignee", and High as "Priority"
2. Type Is 12 Mill Lane the right address? in the reply box, leave "Then set status to" on Pending, and click "Send reply"
3. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Emails
Subject: Re: Where is my parcel [#2]
Message: Yes, it is.
In reply to ticket #: 2
Then click "Send"
4. In Window 1, reload the page

Expected: Step 2, on screen: "Status" is Pending.
Step 3, message: "Reply added to ticket #2 in QA Emails. A reply gets no receipt."
Step 4, on screen: the conversation ends with Tom Baker's "Yes, it is." and then, in grey, in the middle: "Tom Baker replied, so status changed from Pending to Open", with the date and time. "Status" is Open.
Step 4, on screen, in the list: the ticket has a green label "Open".

## TC-1525 — An answer shows on the open ticket without a reload
Type: Playwright
Playwright: a reply by email joins its ticket and reopens it

Preconditions: TC-1524 done, with "Where is my parcel" open in Window 1

Steps:
1. Type Which colour is the door? and click "Send reply"
2. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Emails
Subject: Re: Where is my parcel [#2]
Message: The blue door.
In reply to ticket #: 2
Then click "Send"
3. Go back to Window 1, touch nothing, and wait up to a minute

Expected: Step 3, on screen: "The blue door." appears in the conversation by itself, with "Tom Baker replied, so status changed from Pending to Open" under it. "Status" changes from Pending to Open.

## TC-1526 — The same answer delivered twice is added once
Type: Playwright
Playwright: a reply by email joins its ticket and reopens it

Preconditions: TC-1525 done. The test page still shows the email of that row

Steps:
1. In Window 2, change nothing, and click "Send" again
2. In Window 1, reload the page

Expected: Step 1, message: "Ticket #2 in QA Emails was already made from this email. Nothing new was made or sent."
Step 2, on screen: "The blue door." is in the conversation once.

## TC-1527 — An answer to an Open ticket leaves it Open
Type: Playwright
Playwright: a reply by email joins its ticket and reopens it

Preconditions: TC-1526 done. "Status" is Open

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Emails
Subject: Re: Where is my parcel [#2]
Message: It has a brass bell.
In reply to ticket #: 2
Then click "Send"
2. In Window 1, reload the page

Expected: Step 2, on screen: the conversation ends with "It has a brass bell.", from Tom Baker. "Status" is still Open.
Step 2, not there: a line under it that the status changed.

## TC-1528 — An answer opens an On-hold ticket again
Type: Playwright
Playwright: a reply by email joins its ticket and reopens it

Preconditions: TC-1527 done

Steps:
1. Choose On-hold as "Status"
2. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Emails
Subject: Re: Where is my parcel [#2]
Message: Any news?
In reply to ticket #: 2
Then click "Send"
3. In Window 1, reload the page

Expected: Step 3, on screen: the conversation ends with "Any news?" and then "Tom Baker replied, so status changed from On-hold to Open", with the date and time. "Status" is Open.

## TC-1529 — An answer brings a Solved ticket back
Type: Playwright
Playwright: a reply by email joins its ticket and reopens it

Preconditions: TC-1528 done

Steps:
1. Choose Solved as "Status", and reload the inbox
2. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Emails
Subject: Re: Where is my parcel [#2]
Message: Still nothing.
In reply to ticket #: 2
Then click "Send"
3. In Window 1, reload the inbox and open "Where is my parcel"

Expected: Step 1, not there: the ticket in the list.
Step 3, on screen: it is the first ticket in the list again, with a green label "Open". Its conversation ends with "Still nothing." and then "Tom Baker replied, so status changed from Solved to Open", with the date and time.

## TC-1530 — The ticket keeps who has it and its priority
Type: Playwright
Playwright: a reply by email joins its ticket and reopens it

Preconditions: TC-1529 done, with "Where is my parcel" open

Steps:
1. Read the top of the ticket

Expected: On screen: "Assignee" is still Priya Shah, and "Priority" is still High.

## TC-1531 — An answer joins its ticket under another subject
Type: Playwright
Playwright: a reply finds its ticket by the email it answers, then by the number in its subject

Preconditions: TC-1530 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Emails
Subject: Hello again
Message: With a new subject.
In reply to ticket #: 2
Then click "Send"
2. In Window 1, reload the inbox and open "Where is my parcel"

Expected: Step 1, message: "Reply added to ticket #2 in QA Emails. A reply gets no receipt."
Step 2, on screen: the conversation ends with "With a new subject.", and the title is still "Where is my parcel".
Step 2, not there: a ticket called "Hello again".

## TC-1532 — The number in the subject is enough
Type: Playwright
Playwright: a reply finds its ticket by the email it answers, then by the number in its subject

Preconditions: TC-1531 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Emails
Subject: Re: Opening hours [#3]
Message: And on Saturday?
Then click "Send"
Leave "In reply to ticket #" empty.
2. In Window 1, reload the inbox and open "Opening hours"

Expected: Step 1, message: "Reply added to ticket #3 in QA Emails. A reply gets no receipt."
Step 2, on screen: the conversation of #3 ends with "And on Saturday?".

## TC-1533 — The email it answers counts for more than the number in the subject
Type: Playwright
Playwright: a reply finds its ticket by the email it answers, then by the number in its subject

Preconditions: TC-1532 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Emails
Subject: Re: Opening hours [#3]
Message: Look for the purple van.
In reply to ticket #: 2
Then click "Send"
2. In Window 1, reload the inbox, open "Where is my parcel", then "Opening hours"

Expected: Step 1, message: "Reply added to ticket #2 in QA Emails. A reply gets no receipt."
Step 2, on screen: "Look for the purple van." is on "Where is my parcel" (#2).
Step 2, not there: the same words on "Opening hours" (#3).

## TC-1534 — The number of a ticket that doesn't exist changes nothing in the email
Type: Playwright
Playwright: a reply finds its ticket by the email it answers, then by the number in its subject

Preconditions: TC-1533 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Emails
Subject: Re: Old order [#99]
Message: Any news? (then an empty line, and copy these two lines)
On Thu, 24 Dec 2026 at 10:02, QA Emails Support wrote:
> Is 12 Mill Lane the right address?
Then click "Send"
2. In Window 1, reload the inbox and open the first ticket

Expected: Step 1, message: "Ticket #17 made in QA Emails. Its receipt is being sent."
Step 2, on screen: the title is "Re: Old order [#99]". The message has all three lines, also the one that starts with >.
Step 2, not there: a line that it was sent in reply to a ticket.

## TC-1535 — An answer joins a ticket that you typed in yourself
Type: Playwright
Playwright: a reply finds its ticket by the email it answers, then by the number in its subject

Preconditions: TC-1534 done

Steps:
1. In Window 1, click "New ticket". Type you+tom as Customer email, Phone call as Subject and Tom rang about an invoice. as Customer's message, and click "Create ticket"
2. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Emails
Subject: Re: Phone call [#18]
Message: Here is the invoice number.
Then click "Send"
3. In Window 1, reload the page

Expected: Step 2, message: "Reply added to ticket #18 in QA Emails. A reply gets no receipt."
Step 3, on screen: under "Tom rang about an invoice." it says "Added by Priya Shah". The conversation ends with "Here is the invoice number.", with "By email" under it.

## TC-1536 — You can search for the words of an answer
Type: Playwright
Playwright: a reply finds its ticket by the email it answers, then by the number in its subject

Preconditions: TC-1535 done

Steps:
1. In Window 1, type purple van in "Search tickets and customers" and press Enter

Expected: On screen: one ticket, "Where is my parcel".

## TC-1537 — The earlier email under an answer is left out
Type: Playwright
Playwright: a reply shows only what is new in it, and a forwarded email is whole

Preconditions: TC-1536 done, with the search cleared

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Ben Ode <you+ben>
To: the address of QA Emails
Subject: Broken lamp
Message: It arrived broken.
Then click "Send"
2. In Window 2, click "Start a new email" and fill in:
From: Ben Ode <you+ben>
To: the address of QA Emails
Subject: Re: Broken lamp [#19]
Message: Yes, it is. (then an empty line, and copy these two lines)
On Thu, 24 Dec 2026 at 10:02, QA Emails Support wrote:
> Is 12 Mill Lane the right address?
In reply to ticket #: 19
Then click "Send"
3. In Window 1, reload the inbox and open "Broken lamp"

Expected: Step 1, message: "Ticket #19 made in QA Emails. Its receipt is being sent."
Step 2, message: "Reply added to ticket #19 in QA Emails. A reply gets no receipt."
Step 3, on screen: Ben Ode's second message is only "Yes, it is.", with "By email" under it.
Step 3, not there: "wrote:" or "> Is 12 Mill Lane the right address?".

## TC-1538 — Answers between the lines of the earlier email are all there
Type: Playwright
Playwright: a reply shows only what is new in it, and a forwarded email is whole

Preconditions: TC-1537 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Ben Ode <you+ben>
To: the address of QA Emails
Subject: Re: Broken lamp [#19]
Message: See below.
> Is 12 Mill Lane the right address?
No, 14.
> Is Monday fine?
Yes.
In reply to ticket #: 19
Then click "Send"
2. In Window 1, reload the page

Expected: Step 2, on screen: the last message is "See below.", "No, 14." and "Yes.", with an empty line between them.
Step 2, not there: the two lines that start with >.

## TC-1539 — An answer with nothing new in it says "(No message)"
Type: Playwright
Playwright: a reply shows only what is new in it, and a forwarded email is whole

Preconditions: TC-1538 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Ben Ode <you+ben>
To: the address of QA Emails
Subject: Re: Broken lamp [#19]
Message: copy only these two lines
On Thu, 24 Dec 2026 at 10:02, QA Emails Support wrote:
> Is 12 Mill Lane the right address?
In reply to ticket #: 19
Then click "Send"
2. In Window 1, reload the page

Expected: Step 2, on screen: the last message is "(No message)", from Ben Ode, with "By email" under it.

## TC-1540 — An email that the customer forwards is kept whole
Type: Playwright
Playwright: a reply shows only what is new in it, and a forwarded email is whole

Preconditions: TC-1539 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Ben Ode <you+ben>
To: the address of QA Emails
Subject: Fwd: Broken lamp [#19]
Message: For you
---------- Forwarded message ---------
From: Post <post@example.com>
Subject: Late
Your parcel is late.
In reply to ticket #: 19
Then click "Send"
2. In Window 1, reload the page

Expected: Step 1, message: "Reply added to ticket #19 in QA Emails. A reply gets no receipt."
Step 2, on screen: the last message has all five lines, from "For you" to "Your parcel is late."

## TC-1541 — An answer from someone else becomes a ticket of their own
Type: Playwright
Playwright: a reply that can't join its ticket is a new one, which leads to the first

Preconditions: TC-1540 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Sam Lee <you+sam>
To: the address of QA Emails
Subject: Re: Where is my parcel [#2]
Message: I can answer that. (then an empty line, and copy these two lines)
On Thu, 24 Dec 2026 at 10:02, QA Emails Support wrote:
> Is 12 Mill Lane the right address?
In reply to ticket #: 2
Then click "Send"
2. In Window 1, reload the inbox and open the ticket of Sam Lee
3. Open the mailbox of you+sam
4. Open "Where is my parcel" of Tom Baker (#2)

Expected: Step 1, message: "Ticket #20 made in QA Emails. Its receipt is being sent."
Step 2, on screen: the title is "Where is my parcel", without "Re:" and without a number. "Status" is New. The message is only "I can answer that.". Under it are two grey lines: "Sam Lee created the ticket by email" and "Sam Lee sent this in reply to ticket #2", each with the date and time.
Step 3, email: a receipt, "Re: Where is my parcel [#20]".
Step 4, not there: "I can answer that.", or Sam Lee's name.

## TC-1542 — The number in that line opens the first ticket
Type: Playwright
Playwright: a reply that can't join its ticket is a new one, which leads to the first

Preconditions: TC-1541 done

Steps:
1. In Window 1, open Sam Lee's ticket (#20)
2. In "Sam Lee sent this in reply to ticket #2", click #2
3. Press the browser's Back button

Expected: Step 1, on screen: #2 is violet and underlined.
Step 2, on screen: Tom Baker's ticket, with "#2 · created" at the top.
Step 3, on screen: Sam Lee's ticket again.

## TC-1543 — That number works with the keyboard
Type: Playwright
Playwright: a reply that can't join its ticket is a new one, which leads to the first

Preconditions: TC-1542 done, with Sam Lee's ticket open. In Safari, first turn on "Press Tab to highlight each item on a webpage" (Safari, Settings, Advanced)

Steps:
1. Press Tab until #2 has the focus
2. Press Enter

Expected: Step 1, on screen: a violet outline around #2, and around nothing else.
Step 2, on screen: Tom Baker's ticket, #2.

## TC-1544 — A subject with nothing but "Re:" and a number becomes "(No subject)"
Type: Playwright
Playwright: a reply that can't join its ticket is a new one, which leads to the first

Preconditions: TC-1543 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Sam Lee <you+sam>
To: the address of QA Emails
Subject: Re: [#2]
Message: Hello?
Then click "Send"
2. In Window 1, reload the inbox and open the first ticket

Expected: Step 1, message: "Ticket #21 made in QA Emails. Its receipt is being sent."
Step 2, on screen: the title is "(No subject)". The last line is "Sam Lee sent this in reply to ticket #2", with the date and time.

## TC-1545 — An answer to a deleted ticket is a new ticket, and the old one stays deleted
Type: Playwright
Playwright: a reply that can't join its ticket is a new one, which leads to the first

Preconditions: TC-1544 done

Steps:
1. In Window 1, open "Broken lamp" (#19) and click "Delete"
2. In Window 2, click "Start a new email" and fill in:
From: Ben Ode <you+ben>
To: the address of QA Emails
Subject: Re: Broken lamp [#19]
Message: Any news?
In reply to ticket #: 19
Then click "Send"
3. In Window 1, reload the inbox and open the first ticket
4. Click #19 in its last line

Expected: Step 2, message: "Ticket #22 made in QA Emails. Its receipt is being sent."
Step 3, on screen: a New ticket called "Broken lamp", from Ben Ode, with the message "Any news?". Its last line is "Ben Ode sent this in reply to ticket #19", with the date and time. The list has no other ticket called "Broken lamp".
Step 4, on screen: a box at the top says "Ticket #19 deleted. It's deleted for good in 30 days, on" and the date and time, with the button "Undo". Under it: "No ticket open."

## TC-1546 — A customer whose ticket was moved to someone else gets a ticket of their own
Type: Playwright
Playwright: a reply that can't join its ticket is a new one, which leads to the first

Preconditions: TC-1545 done

Steps:
1. In Window 1, open "Broken lamp" (#22). In the pane "Customer", click "Change customer"
2. Type you+alex as Customer email and Alex Kim as Customer name, untick "Keep Ben Ode copied in as a CC", and click the violet "Change customer"
3. In Window 2, click "Start a new email" and fill in:
From: Ben Ode <you+ben>
To: the address of QA Emails
Subject: Re: Broken lamp [#22]
Message: Is it mended?
In reply to ticket #: 22
Then click "Send"
4. In Window 1, reload the inbox and open the ticket of Ben Ode
5. Open the ticket of Alex Kim (#22)

Expected: Step 3, message: "Ticket #23 made in QA Emails. Its receipt is being sent."
Step 4, on screen: a New ticket "Broken lamp" with the message "Is it mended?". Its last line is "Ben Ode sent this in reply to ticket #22", with the date and time.
Step 5, not there: "Is it mended?".

## TC-1547 — An answer never lands in another helpdesk
Type: Playwright
Playwright: an email to two helpdesks is a ticket in each, and a reply never joins the other one's

Preconditions: TC-1546 done. Window 3 shows the inbox of QA Second, which has no ticket #5

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Tom Baker <you+tom>
To: the address of QA Second
Subject: Re: Capital letters [#5]
Message: Any answer yet?
Then click "Send"
2. In Window 3, reload the inbox and open the first ticket
3. In Window 1, open "Capital letters" (#5)

Expected: Step 1, message: "Ticket #3 made in QA Second. Its receipt is being sent."
Step 2, on screen: a ticket with the title "Re: Capital letters [#5]" and the message "Any answer yet?". Its only grey line is "Tom Baker created the ticket by email".
Step 3, not there: "Any answer yet?".

## TC-1548 — Very long words fit a narrow window
Type: Playwright
Playwright: a ticket made from an email fits a narrow window, and follows dark mode

Preconditions: TC-1547 done

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: Sam Lee <you+sam>
To: the address of QA Emails
Subject: copy this: RindfleischetikettierungRindfleischetikettierungRindfleischetikettierungRindfleischetikettierungRindfleischetikettierungRindfleischetikettierungRindfleischetikettierungRindfleischetikettierung
Message: copy this: RindfleischetikettierungRindfleischetikettierungRindfleischetikettierungRindfleischetikettierungRindfleischetikettierungRindfleischetikettierungRindfleischetikettierungRindfleischetikettierung (then, on the next line) https://example.com/RindfleischetikettierungRindfleischetikettierungRindfleischetikettierungRindfleischetikettierungRindfleischetikettierungRindfleischetikettierungRindfleischetikettierungRindfleischetikettierung
Then click "Send"
2. Make Window 1 as narrow as it goes, or zoom in until it is about 320 px wide
3. Reload the inbox, and open the first ticket

Expected: Step 1, message: "Ticket #24 made in QA Emails. Its receipt is being sent."
Step 3, on screen: all text and buttons are inside the window, in the list and on the ticket. The long words go on to more lines on the ticket, and are cut with … in the list.
Step 3, not there: a bar to scroll sideways.

## TC-1549 — A ticket from an email is easy to read in dark mode
Type: Playwright
Playwright: a ticket made from an email fits a narrow window, and follows dark mode

Preconditions: TC-1548 done. Make Window 1 wide again, and set your computer to dark mode

Steps:
1. Open Sam Lee's ticket "Where is my parcel" (#20)
2. Set your computer back to light mode

Expected: Step 1, on screen: a dark page with light letters. The customer's message is on a slightly lighter violet-grey, and #2 in the last line is light violet.
Step 1, not there: a white box, or letters you can hardly read.

## TC-1550 — A long name with no spaces fits
Type: Playwright
Playwright: a customer's name of 100 letters with no space fits the window, and so do the ticket's buttons

Preconditions: TC-1549 done. Window 1 is about 1024 px wide

Steps:
1. In Window 2, click "Start a new email" and fill in:
From: copy this: NNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNN <you+long>
To: the address of QA Emails
Subject: Long word as a name
Message: Hello there
Then click "Send"
2. In Window 1, reload the inbox and open "Long word as a name"
3. Do step 2 again on a phone, or in a window about 320 px wide

Expected: Step 1, message: "Ticket #25 made in QA Emails. Its receipt is being sent."
Step 2, on screen: the name over the message goes on to more lines, with all its letters. "Edit", "Mark as spam", "Delete", "Customer", "Add CC" and "Send reply" are all inside the window.
Step 3, on screen: the name over the message goes on to more lines, with all its letters. "Edit", "Mark as spam", "Delete", "Add CC", "Send reply" and the button "Customer: NNN…", whose name is cut with …, are all inside the window.
Step 3, not there: a bar to scroll the conversation sideways.

## TC-1551 — A real email is a ticket within seconds
Type: Manual only
By hand because: only a real mailbox and the live site's real mail service show it.

Preconditions: The live part of the setup done, and signed in to QA Mail. A Gmail or Outlook mailbox that isn't the address you sign in with. If you can, give it a sender name with an accent and an emoji, such as José 🌻

Steps:
1. From that mailbox, email qa-mail@mail.chatnow.help: the Subject My order, and a few lines with an accent and an emoji, such as Où est mon colis ? 📦
2. Note the time, then reload the inbox every few seconds until the ticket is there
3. Open it

Expected: Step 2: the ticket is there within about 10 seconds after your app has sent it. Some mailboxes take longer to send.
Step 3, on screen: your sender name and your words exactly as you wrote them, accents and emoji too, with "By email" under them.

## TC-1552 — The receipt sits in the same conversation, and not in spam
Type: Manual only
By hand because: only a real mailbox and the live site's real mail service show it.

Preconditions: TC-1551 done

Steps:
1. Open the mailbox you wrote from

Expected: Email: from "QA Mail Support", with the subject "Re: My order [#2]", in the same conversation as your own email.
Email, text: "We've got your request and we'll reply by email.", then "Your reference is #2. To add anything, reply to this email."
Not there: the receipt in the spam folder.

## TC-1553 — An email with formatting shows as plain text
Type: Manual only
By hand because: the test page can only send plain text. html-text.test.ts checks emails that have only a formatted version.

Preconditions: TC-1552 done

Steps:
1. From the same mailbox, send another email with the Subject Formatted: some bold words, a list with three points, and a link behind the word here
2. Reload the inbox and open "Formatted"

Expected: Step 2, on screen: all your words, in the right order, with each point on its own line.
Step 2, not there: bold letters, or code such as <b> or &nbsp;.

## TC-1554 — An answer from Gmail joins its ticket, without the earlier email
Type: Manual only
By hand because: only the real app writes its answers its own way. quotes.test.ts checks examples of each.

Preconditions: TC-1553 done. Gmail in a browser, not with the address you sign in with

Steps:
1. From Gmail, email qa-mail@mail.chatnow.help with the Subject Hello from Gmail. Skip this if that app already has a ticket here
2. In ChatNow, open that ticket, type Does this reach you? and click "Send reply"
3. In Gmail, open the answer and press Reply. Type two lines over the earlier email, and send
4. Reload the ticket

Expected: Step 3, on screen: ChatNow's answer is in the same conversation as your first email.
Step 4, on screen, within about 10 seconds: your two lines, and your signature if the app adds one, with "By email" under them. "Status" is Open.
Step 4, not there: "Does this reach you?" a second time, a line such as "On … wrote:", or a new ticket.

## TC-1555 — An answer from Outlook joins its ticket, without the earlier email
Type: Manual only
By hand because: only the real app writes its answers its own way. quotes.test.ts checks examples of each.

Preconditions: TC-1554 done. Outlook in a browser or its app, not with the address you sign in with. If you have none, mark this row Blocked

Steps:
1. From Outlook, email qa-mail@mail.chatnow.help with the Subject Hello from Outlook. Skip this if that app already has a ticket here
2. In ChatNow, open that ticket, type Does this reach you? and click "Send reply"
3. In Outlook, open the answer and press Reply. Type two lines over the earlier email, and send
4. Reload the ticket

Expected: Step 3, on screen: ChatNow's answer is in the same conversation as your first email.
Step 4, on screen, within about 10 seconds: your two lines, and your signature if the app adds one, with "By email" under them. "Status" is Open.
Step 4, not there: "Does this reach you?" a second time, a line such as "On … wrote:", or a new ticket.

## TC-1556 — An answer from Apple Mail on a Mac joins its ticket, without the earlier email
Type: Manual only
By hand because: only the real app writes its answers its own way. quotes.test.ts checks examples of each.

Preconditions: TC-1555 done. Mail on a Mac, with a mailbox that isn't the address you sign in with

Steps:
1. From Apple Mail on a Mac, email qa-mail@mail.chatnow.help with the Subject Hello from Apple Mail on a Mac. Skip this if that app already has a ticket here
2. In ChatNow, open that ticket, type Does this reach you? and click "Send reply"
3. In Apple Mail on a Mac, open the answer and press Reply. Type two lines over the earlier email, and send
4. Reload the ticket

Expected: Step 3, on screen: ChatNow's answer is in the same conversation as your first email.
Step 4, on screen, within about 10 seconds: your two lines, and your signature if the app adds one, with "By email" under them. "Status" is Open.
Step 4, not there: "Does this reach you?" a second time, a line such as "On … wrote:", or a new ticket.

## TC-1557 — An answer from Mail on an iPhone joins its ticket, without the earlier email
Type: Manual only
By hand because: only the real app writes its answers its own way. quotes.test.ts checks examples of each.

Preconditions: TC-1556 done. Mail on an iPhone, with a mailbox that isn't the address you sign in with

Steps:
1. From Mail on an iPhone, email qa-mail@mail.chatnow.help with the Subject Hello from Mail on an iPhone. Skip this if that app already has a ticket here
2. In ChatNow, open that ticket, type Does this reach you? and click "Send reply"
3. In Mail on an iPhone, open the answer and press Reply. Type two lines over the earlier email, and send
4. Reload the ticket

Expected: Step 3, on screen: ChatNow's answer is in the same conversation as your first email.
Step 4, on screen, within about 10 seconds: your two lines, and your signature if the app adds one, with "By email" under them. "Status" is Open.
Step 4, not there: "Does this reach you?" a second time, a line such as "On … wrote:", or a new ticket.

## TC-1558 — A real answer with another subject still joins its ticket
Type: Manual only
By hand because: only a real mail service shows whether the email's hidden reply headers arrive.

Preconditions: TC-1554 done

Steps:
1. In Gmail, open ChatNow's answer and press Reply. Click the arrow beside the address, choose "Edit subject", and type something else
2. Type New subject, same ticket. and send
3. Reload the inbox

Expected: Step 3, on screen: "New subject, same ticket." is on the ticket from TC-1554, whose title hasn't changed.
Step 3, not there: a new ticket.

## TC-1559 — Someone the customer forwards your answer to gets a ticket of their own
Type: Manual only
By hand because: only a real mailbox and the live site's real mail service show it.

Preconditions: TC-1558 done. A second mailbox, which hasn't written to QA Mail

Steps:
1. In Gmail, forward ChatNow's answer to the second mailbox
2. From the second mailbox, press Reply, change the address in To to qa-mail@mail.chatnow.help, type I have it here. and send
3. Reload the inbox

Expected: Step 3, on screen: a new ticket from the second mailbox, with "I have it here.". The ticket from TC-1554 has nothing new.

## TC-1560 — The test page isn't on the live site
Type: Manual only
By hand because: only the live site turns the page off. routes.test.ts checks the rule.

Preconditions: None

Steps:
1. Open https://chatnow.help/test-email

Expected: On screen: only the words "Not found".

## TC-1561 — A ticket from an email reads well on a phone
Type: Manual only
By hand because: how it looks and taps on a real phone.

Preconditions: TC-1557 done. A phone, signed in to QA Mail

Steps:
1. Open the ticket "Formatted"
2. Tap the link in it, then come back
3. Tap the reply box, type a few words, and close the keyboard

Expected: Step 1, on screen: the ticket fills the screen, all text can be read without zooming, and nothing is cut off.
Step 2: the link is easy to tap, and opens.
Step 3: the page doesn't zoom in, and "Send reply" can be reached.
