# #523 A customer attaches files to a reply and to a new request
Release: R3 · Requirements: TKT-04, portal "Files in the portal", "New request" and "Wording", files "Rules", DESIGN "The portal"

"Attach files" under "Your reply" uploads each file as it is chosen, as the staff's reply box does. "Choose files" on New request uploads nothing until
"Send request" is pressed and the bot check has passed. Both take 10 files of 50 MB each, of the types allowed everywhere. A file that
can't go is named with the reason, and the others and the text stay.

The integration tests cover the rest: 50 MB and one byte more; a file that isn't what its name says; the 1 GB that all files share, with "Files can't be
attached right now." and the message going without them; the 30 minutes that a passed bot check is good for; a request that isn't theirs; and a suspended
customer's files, which are held with their message and are on the ticket once it is let through.

## TC-523-01 — Send files with a reply and with a new request
Type: Playwright
Playwright: a customer sends files with a reply and with a new request, and staff find them on the tickets

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc52301, on a preview, signed in as the owner. A phone, or a
second browser with a window about 390 px wide, signed in as a customer there (steps 1 to 4 of TC-479-01): `Tom` `Baker`. A photo, a ZIP file and
11 PDFs.

Steps:
1. As the owner, click "New ticket" and create one for Tom's address with subject `Cracked kettle lid`.
2. As Tom, open "My requests", then "Cracked kettle lid". Type `Here is the lid.` in "Your reply".
3. Click "Attach files" and choose the photo, the ZIP file and two of the PDFs.
4. Remove one PDF with its cross, then click "Send reply".
5. As the owner, reload the ticket.
6. As Tom, click "My requests", then "New request". Type `Two cups missing` as Subject and `The box had four.` as Message.
7. Click "Choose files" and choose all 11 PDFs. Then remove all but the first.
8. Click "Send request". Then tick "I'm not a robot" and click "Send request" again.
9. As the owner, open the ticket "Two cups missing" from the inbox.

Expected: Step 3: the photo and the PDFs are there as chips, each with its name and size once it is uploaded. Under them: "order.zip wasn't attached: that
type of file isn't allowed.", with the ZIP's own name. What was typed is still there, and nothing sticks out at the side. Step 4: the reply is the last
message, with the photo, small, and the PDF under it; the box is empty and has no files. Step 5: both are under Tom's message, the photo as a picture.
Step 7: the first 10 are in the list, with "You can attach at most 10 files to one message." under the button. Step 8: first "Tick the box to show you're
not a robot", with the file still in the list; then the request's page, with "Request sent. Your reference is #3." and the PDF under the message.
Step 9: the PDF is under Tom's message.

## TC-523-02 — A photo from an iPhone arrives as a picture
Type: Manual only

Preconditions: As for TC-523-01, with Tom signed in on an iPhone whose camera is set to "High Efficiency" (Settings, Camera, Formats), and a request of his.

Steps:
1. On the iPhone, open the request, tap "Attach files" and take a photo or choose one from the photo library.
2. Type `The lid.` and tap "Send reply".
3. As the owner, open the ticket.

Expected: Step 1: a chip with the photo's name, which ends in ".jpg" or ".jpeg" once it is uploaded. Step 2: the photo shows as a small picture under the
message, the right way up, and opens when it is tapped. Step 3: it shows as a picture there too.
