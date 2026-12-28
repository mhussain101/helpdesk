# #199 Files on the web form
Release: R3 · Requirements: WEB-01, TKT-04, baseline §1l

A customer can add up to 5 files, 20 MB in total, to a web form request. What is wrong with them shows as they are chosen. Nothing is
uploaded until "Send request" is pressed and the bot check has passed. The files wait with the held request, and are on the ticket's
first message once it is confirmed or let through.

The integration tests cover the rest: the server checking what was really stored, and removing it when it breaks a limit; the store
failing; one bot check being good for one request only; a suspended customer's files; "Make a ticket"; and the files going from the
store when the held request is deleted or its 7 days are over.

## TC-199-01 — Files on a request, from the form to the ticket
Type: Playwright
Playwright: a customer adds files to a web form request, which reach the store only once the bot check has passed, and then the ticket

Preconditions: A verified account at qa+r{N}-tc19901@<test mailbox> with workspace name and subdomain qa-r{N}-tc19901, on a preview.
An address you can read, qa+r{N}-tc19901c@<test mailbox>, for the customer. Six small photos, a ZIP file, and two videos (MP4) of 11 to
19 MB. Do the customer's steps signed out, in the same browser.

Steps:
1. Open the web form and fill in everything but the files, with the subject `Broken lid`. Click "Choose files" and choose one photo and the ZIP.
2. Tick "I'm not a robot" and click "Send request". Then click the X on the ZIP.
3. Click "Choose files" and choose the other five photos. Click the X on four of them.
4. Click "Choose files" and choose both videos. Click the X on both.
5. In the browser's developer tools, block requests to "amazonaws.com". Tick the box if
   it isn't, and click "Send request".
6. Unblock it, tick the box and click "Send request". Watch the button.
7. Go back in the browser, and look at the form.
8. Open the link in the customer's email. Sign in and open the ticket "Broken lid".

Expected: Step 1: both files are listed one under another, and under the button "<name>.zip can't be sent: that type of file isn't
allowed". Step 2: nothing is sent, and the cursor goes to "Choose files"; the X takes the file and the error away. Step 3: "You can
attach at most 5 files", until five or fewer are left. Step 4: "Your files are over 20 MB in total. Remove one or more.", until they
are gone. Step 5: "We couldn't upload your files. Try again.", with the files still listed and the box to tick again. Step 6: the button
says "Sending request" until "Check your email to send your request" opens. Step 7: the form is empty, with no files. Step 8: the
ticket's first message has both photos as thumbnails.

## TC-199-02 — On a real phone, and by keyboard
Type: Manual only

Preconditions: The workspace from TC-199-01, on the Vercel preview. A phone with photos on it, and a computer.

Steps:
1. On the phone, in light and in dark mode, open the web form, tap "Choose files" and choose two photos taken with it. Fill in the
   rest and tap "Send request". Open the link in the email.
2. On the computer, open the web form and use the keyboard alone: Tab from Message to "Choose files", press Space, choose a file with
   a long name, press Shift+Tab to its X and press Space.
3. With VoiceOver or another screen reader on, choose a ZIP file.

Expected: Step 1: "Choose files" and each X are easy to tap, nothing scrolls sideways, and both photos are on the ticket. An iPhone's
HEIC photo may be sent as a JPG by the phone itself. Step 2: each stop has a violet ring; a long name is cut off in the middle; after
the X the cursor is on "Choose files". Step 3: the error is read out.

## TC-199-03 — What is held, and the email to staff
Type: Manual only

Preconditions: The workspace from TC-199-01, whose owner has "Email me about tickets" on in "Your details", in a mailbox you can read.

Steps:
1. Send a request with a photo and a PDF from the web form, and don't open its link. Sign in, choose Held in the inbox's Status menu,
   and open it.
2. Click "Make a ticket".
3. Send another request with a photo, and open its link. Look in the owner's mailbox.
4. Send a third with a photo, and delete it from Held. Open its link.

Expected: Step 1: under the text, "2 files: <photo> (<size>), <name>.pdf (<size>). Make a ticket to open them." Step 2: the ticket opens
with both files on its message, and each opens. Step 3: the email about the new ticket ends its message with "1 file: <photo> (<size>).
Open the ticket to see it." and carries no file. Step 4: "This link no longer works".
