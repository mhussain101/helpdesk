# #202 Ask for details: email a customer a link to add their phone number
Release: R3 · Requirements: baseline §1k "Asking a customer for their details", §1l "Ask for details", §1j

**Ask for details**, on a customer's page and in the ticket's customer panel, emails the customer a link to a form for their
phone number, and for their name when it is missing or just the start of their address. It is there only when no number is
saved and the address is known to be theirs: they opened a web form link, or an email came from it. The link works for 7 days,
until their details are saved, and a customer is asked at most once every 7 days.

The integration tests cover the rest: a customer typed in or only copied in, a suspended one, the sample customer and a changed
address; the day's limit of 100; the link after 7 days, and at another workspace; a number a staff member saved meanwhile, which
is kept; and a reply to the email, which makes a new ticket.

## TC-202-01 — Ask for a name and phone number, and fill in the form
Type: Playwright
Playwright: staff ask a customer who wrote by email for their details, and the emailed form saves them once

Preconditions: A verified account at qa+r{N}-tc20201@<test mailbox> with workspace name and subdomain qa-r{N}-tc20201, on a
preview where emails can be sent. An address you can read, for the customer. A computer browser about 1360 px wide. On a preview,
do the customer's steps in that same browser. (The automated test also checks the error while email is down.)

Steps:
1. Sign in. In a second tab, open the preview's address with /test-email at the end. As From, type only the customer's address,
   with no name. As To, type the address in Settings, Email. Click "Send".
2. Go back to the inbox, reload it and open the ticket "Where is my parcel". Look at the "Customer" pane on the right.
3. Click "Ask for details" there. Then click "Open customer" and look under the Phone field.
4. In the Customers list, click "Sample customer".
5. In the customer's mailbox, open the email "… would like your details" and click "Add my details". Open the same link once more.
6. Click "Save details" with both fields empty.
7. Type `Tom Baker` as Your name, choose Germany (+49), type `123` as the number and click "Save details".
8. Type `020 7946 0000` instead, choose United Kingdom (+44) and click "Save details".
9. Open the same link again.
10. Open the ticket again and look at the "Customer" pane.

Expected: Step 2: under the customer's address is "Ask for details", with "Emails <the customer's address> a link to add their name
and phone number." under it. Step 3: "Asked for details on <today's date>" takes the button's place, in the pane and on the
customer's page. Step 4: no button and no line. Step 5: one email, from "qa-r{N}-tc20201 Support", asks for the name and phone
number and says "The link works for 7 days. If you'd rather not, ignore this email."; both times the link opens "Your details".
Step 6: "Enter your name" and "Enter a phone number". Step 7: the first goes, with its red outline, when the name is typed,
and the second when Germany is chosen. Then "Enter a valid phone number", and the name, the German flag, "+49" and `123` are
still there. Step 8: that message goes when the number is typed. Then "Details saved" and "Thanks. qa-r{N}-tc20201 Support has your details." Step 9: "This link no longer works" and "Your
details were saved already, or the link is more than 7 days old.", with none of the details. Step 10: "Tom Baker" and "+44 20 7946
0000", with no button and no line.

## TC-202-02 — A customer whose name is known, and one who has never written
Type: Manual only

Preconditions: The account from TC-202-01, and another address you can read.

Steps:
1. Click "New ticket" and make a ticket for the other address (Customer name Ana Diaz), with any subject and message. Look at the
   "Customer" pane.
2. On /test-email, type `Ana Diaz <the other address>` as From and the address in Settings, Email as To. Click "Send". Reload the
   ticket from step 1.
3. Click "Open customer" and look under the Phone field. Click "Ask for details".
4. In the mailbox, open the email "… would like your phone number" and click "Add my details".
5. On the customer's page, type a phone number, click "Save changes", then open the emailed link again.

Expected: Step 1: no "Ask for details". Step 2: it is there, with "Emails Ana a link to add their phone number." Step 3: the button
is under Phone with its help to its right; then "Asked for details on <today's date>". Step 4: the form asks only for the phone
number. Step 5: the line on the customer's page goes away, and the link says "This link no longer works".

## TC-202-03 — On a phone, in dark mode and with a screen reader
Type: Manual only

Preconditions: The account from TC-202-01, with a customer who has written by email and hasn't been asked. An iPhone or an Android
phone that can read that customer's address, and a Mac with VoiceOver.

Steps:
1. On the phone, in light and in dark mode, open the ticket, tap "Customer: …" and look at the button and its help.
2. On the Mac, with VoiceOver on, go to "Ask for details" with the Tab key and press Space.
3. On the phone, open the emailed link. Tap the number field, then the country. Save a real number.

Expected: Step 1: nothing is cut off or scrolls sideways. Step 2: VoiceOver reads the button with its help, then "Sending email", then
"Asked for details on <today's date>". Step 3: the country is the one you are in; the number field opens the phone keypad and offers
your own number; "Save details" is as wide as the card. "Details saved" shows.
