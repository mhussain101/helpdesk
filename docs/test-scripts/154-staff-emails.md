# #154 Emails to staff about a new ticket, a customer reply and a bounce
Release: R3 · Requirements: baseline §1k

A switch in "Your details", off until a staff member turns it on, emails them about a new ticket, a customer's reply, and a
reply that couldn't be delivered. The email goes to the ticket's assignee, or to every staff member when it is unassigned,
and never to the person who did it. It comes from ChatNow itself and has an "Open ticket" button. Someone signed out is
asked to sign in first, and then lands on that ticket.

A workspace has one staff member until Release 4, so the integration tests cover what needs several: an assigned ticket
emails only its assignee; typing a ticket in, or letting a held message through, emails everyone else. They also cover the
web form, a deleted ticket, a customer with no name, a changed subdomain, and that these emails use up none of the
workspace's daily emails.

## TC-154-01 — The owner switches the emails on, and gets one for each of the three
Type: Playwright
Playwright: a staff member switches on emails about tickets, and Open ticket leads to the ticket even when signed out

Preconditions: A verified account at qa+r{N}-tc15401@<test mailbox> with workspace name and subdomain qa-r{N}-tc15401, on a
preview where emails can be sent. An address you can read, qa+r{N}-tc15401c@<test mailbox>, for the customer. A computer
browser about 1280 px wide.

Steps:
1. In a private window, open the preview's address with /test-email at the end. As From type
   `Tom Baker <the customer's address>`, with the < and >; as To, qa-r{N}-tc15401@mail.chatnow.help; as Subject
   `Before the switch`. Click "Send". Check your own mailbox.
2. In the first window, sign in, open the avatar menu and click "Your details". Press Tab until the switch has the focus
   ring, then press Space. Click "Cancel", and open "Your details" again.
3. Turn the switch on and click "Save changes". Reload the page and open "Your details".
4. In the private window, click "Start a new email". Fill in From and To as in step 1, `Where is my parcel` as Subject and
   `It was due on Monday.` as Message. Click "Send". Check your own mailbox.
5. In the private window, click "Start a new email". Fill in From and To as in step 1, `Any news?` as Message and 3 as "In
   reply to ticket #". Click "Send". Check your own mailbox.
6. In the first window, close "Your details", reload the inbox, open "Where is my parcel" and send the reply
   `It's on its way.`. Wait for the tick by its time. Check your own mailbox.
7. In the private window, go down to "Bounce a reply". Type qa-r{N}-tc15401@mail.chatnow.help as "Workspace's address" and
   3 as "Bounce the last reply on ticket #", and click "Bounce". Check your own mailbox.
8. In the last email, right-click "Open ticket", copy the link, and open it in the private window. If it asks for a
   subdomain, type qa-r{N}-tc15401. Sign in.
9. Click "Open ticket" in the browser where you are signed in.

Expected: Step 1: no email about the ticket. Step 2: the switch, "Email me about new tickets and customer replies", is the
last thing above Save changes and says "· Off", then "· On" after Space; after Cancel it is "· Off" again. Step 3: after the
reload it says "· On". Step 4: one email from ChatNow, "New ticket #3: Where is my parcel": "Tom Baker (<the customer's
address>) wrote:", the message, an "Open ticket" button, and "You can't answer by replying to this email. To stop these
emails, open Your details." Step 5: one email, "Tom Baker replied on #3: Where is my parcel", with "Any news?" and not the
earlier message. Step 6: no email to you about your own reply. Step 7: one email, "Your reply on #3 couldn't be delivered":
`Your reply on #3, "Where is my parcel", couldn't be delivered to <the customer's address>. Check the address is right. The
ticket is Open again.` Step 8 shows the sign-in page, then the ticket "Where is my parcel", not only the inbox. Step 9 opens
the ticket at once.

## TC-154-02 — The switch and the emails on a real phone, and in dark mode
Type: Manual only

Preconditions: The account from TC-154-01, with the switch on. An iPhone with Safari and its mail app, set to dark mode.

Steps:
1. Sign in, tap "More", then "Your details". Tap the switch twice, then "Save changes".
2. Send a new ticket in, as in step 4 of TC-154-01, with a message of several paragraphs. Open the email on the phone.
3. Tap "Open ticket".

Expected: Step 1: the switch and its words fit without scrolling sideways, are easy to tap and read, and it is on when you
save. Step 2: the message keeps its paragraphs; the button and the last line are easy to read. Step 3 opens the ticket.

## TC-154-03 — The switch with a screen reader
Type: Manual only

Preconditions: The account from TC-154-01. A Mac with VoiceOver on.

Steps:
1. Open "Your details" and go to the switch. Press Space.

Expected: VoiceOver says "Email me about new tickets and customer replies", that it is a switch, and whether it is on or off,
before and after Space.
