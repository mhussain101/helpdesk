# #506 Files sent through an upload link arrive on the ticket
Release: R3 · Requirements: baseline §1l, portal "An upload link" and "Wording", TKT-04, DESIGN "The upload link"

Whoever has an upload link chooses up to 10 files of 50 MB each on its page and presses "Send files". They arrive on the ticket as one
message from its customer, "Sent 2 files", which reopens it. Nothing is uploaded until the button is pressed, and the link works once.

The integration tests cover the rest: the email to staff; a file over 50 MB; a HEIC photo; the 2 hours an upload has; two sendings at
once; a full file store, before and after the upload; a link that ended during the upload; a deleted ticket and a suspended customer; and
that an upload never shows whose the address is.

## TC-506-01 — Send two files through the link
Type: Playwright
Playwright: files sent through an upload link arrive on the ticket as one message, and the link works once

Preconditions: A verified account at qa+r{N}-tc50601@<test mailbox> with workspace name and subdomain qa-r{N}-tc50601, on a preview where
replies can be emailed. An address you can read, for the customer. A phone with two photos on it.

Steps:
1. Sign in and create a ticket for the customer's address (Customer name Tom Baker) with Subject `Cracked kettle lid`.
2. Tick "Include an upload link", type `Send us a picture of it.`, set "Then set status to" to Pending and click "Send reply".
3. On the phone, open "Send files" in the email. Tap "Choose files" and choose both photos.
4. Tap "Send files", and watch the button.
5. Open "Send files" in the email again.
6. On the computer, reload the ticket. Click "Files (2)".

Expected: Step 3: both photos are listed, each with an X. Step 4: the button says "Sending files", then the page says "Files sent" and
"Thanks. qa-r{N}-tc50601 Support has your 2 files and will reply by email." Step 5: "This link no longer works". Step 6: a message from
Tom Baker, "Sent 2 files", has both photos as thumbnails. The history says "Tom Baker sent 2 files by the upload link" and "Tom Baker
replied, so status changed from Pending to Open". The Files sheet lists both, from Tom Baker.

## TC-506-02 — Files that are refused
Type: Playwright
Playwright: an upload link's page names each file it refuses, and the link still works

Preconditions: As TC-506-01, with a new ticket and a reply with an upload link. Eleven small photos and a ZIP file, and a copy of the ZIP
renamed `order.png`. Do the customer's steps on a computer, in a private window about 390 px wide.

Steps:
1. Open the link and click "Send files".
2. Click "Choose files" and choose one photo and the ZIP. Click "Send files", then the X on the ZIP.
3. Choose the other ten photos, then click the X on those ten.
4. Choose `order.png` and click "Send files". Click the X on it.
5. In the browser's developer tools, block requests to "amazonaws.com" and click "Send files". Unblock it.
6. Look at the ticket. Then click "Send files", and look at the ticket again.

Expected: Step 1: "Choose at least one file", with the cursor on "Choose files". Step 2: "<name>.zip can't be sent: that type of file
isn't allowed", until the X takes the file away. Step 3: "You can send at most 10 files", until ten or fewer are left. Step 4: "order.png
can't be sent: that type of file isn't allowed", with both files still listed. Step 5: "We couldn't upload your files. Try again." Step 6:
at first nothing new is on the ticket. Then the page says "Thanks. qa-r{N}-tc50601 Support has your file and will reply by email.", and
the ticket has "Sent 1 file" with the one photo.

## TC-506-03 — A file of about 45 MB, on Amazon's store
Type: Manual only

Preconditions: As TC-506-01, on this ticket's own preview. A video (MP4 or MOV) of about 45 MB, on a phone.

Steps:
1. Send a reply with an upload link, and open the link on the phone, over its mobile connection.
2. Choose the video and tap "Send files". Keep the page open until it changes.
3. Sign in on a computer, open the ticket, and click the video's name.
4. Open Settings, Workspace, and look at "Files".

Expected: Step 2: the button says "Sending files" for as long as the upload takes, then the page says "Files sent". Step 3: "Sent 1 file"
has the video with its size, and the downloaded file plays to its end. Step 4: what is used has gone up by about 45 MB.
