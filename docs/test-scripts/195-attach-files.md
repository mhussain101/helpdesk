# #195 Attach files to an internal note or a new ticket
Release: R3 · Requirements: TKT-04, baseline §1h, §1k, §1l, ADR-0008

"Attach files" is under the box of an internal note and under the message on New ticket. Files can also be dropped on the box, and a
picture pasted into it. Up to 10 a message and 50 MB each: pictures (PNG, JPG, GIF, WebP, HEIC), PDF, TXT, CSV, Word, Excel,
PowerPoint, MP4, MOV and WebM. In the ticket a picture is a thumbnail that opens in a new tab; any other file is its name and size, and
downloads. A HEIC picture is a name and size too. A reply takes no files yet (#197).

Files are kept in Amazon's private store of the workspace's data region. Only signed-in staff of the workspace can open one, by an
address that works for 5 minutes, made afresh at each press.

The integration tests cover the limits and each error, a file that isn't what its name says, the size as stored, the store of each
region, a link after 5 minutes, another workspace, and that a deleted ticket's files go with it when it is erased (#93).

## TC-195-01 — Files on a new ticket and on an internal note
Type: Playwright
Playwright: files go on a new ticket and an internal note, and open for signed-in staff only

Preconditions: A verified account at qa+r{N}-tc19501@<test mailbox> with workspace name and subdomain qa-r{N}-tc19501. On your
computer: a photo, a PDF, a ZIP file, two text files and a video of 20 to 50 MB. A computer browser about 1280 px wide.

Steps:
1. Sign in. Click "New ticket" and fill it in for `tom@example.com` (Customer name Tom Baker), Subject `Where is my lid`. Click
   "Attach files", choose the photo and the PDF, and click "Create ticket".
2. Look at the reply box with "Reply" chosen. Click "Internal note", then "Attach files", and choose the ZIP and both text files.
3. Click "Reply", then "Internal note". Click the X on one text file.
4. Type `See the lid.` Click "Attach files", choose the video, and click "Add note" at once.
5. Click the photo on the first message. Go back to the ticket and click the PDF's name.
6. Right-click the PDF's name and copy the link. Open it in a private window.

Expected: Step 1: the first message has the photo as a thumbnail, and the PDF's name and size. Step 2: there is no "Attach files" on
Reply; on the note, "<name>.zip wasn't attached: that type of file isn't allowed." and both text files. Step 3: the files are out of
sight on Reply and back on the note; the X takes one off. Step 4: "Uploading <name>" and "Adding note", then the note with the other
text file and the video. Step 5: the photo opens in a new tab; the PDF downloads under its own name. Step 6: the sign-in page.

## TC-195-02 — Files in Amazon's stores, in both regions
Type: Manual only

Preconditions: The Vercel preview, with the guide `docs/runbooks/195-amazon-files.md` done. A verified workspace in "UK (London)",
subdomain qa-r{N}-tc19502uk, and one in "EU (Frankfurt)", qa-r{N}-tc19502eu. A photo, a PDF, and a video over 50 MB.

Steps:
1. In the UK workspace, create a ticket. On an internal note, drag the photo and the PDF over the box, and let go. Type `Two files`
   and click "Add note".
2. Take a screenshot to the clipboard, click in the note's box and paste. Type `Pasted` and click "Add note".
3. Click "Attach files" and choose the video.
4. Click the photo on the note. Copy the address of the tab that opens, wait 6 minutes and open that address in a new tab. Then click
   the photo on the ticket again.
5. In Amazon's console, open S3 and the store ending "eu-west-2". Look in the folder `files`.
6. In a private window, do step 1 again with the EU workspace, then look in the store ending "eu-central-1".

Expected: Step 1: the box has a violet ring while the files are over it; both upload and are on the note. Step 2: the screenshot is on
the note as a thumbnail. Step 3: "<name> wasn't attached: it's over 50 MB." Step 4: the photo opens; after 6 minutes that address says
"Request has expired"; from the ticket it opens again. Step 5: there are 3 files, under the workspace's and the ticket's own folders.
Step 6: the EU workspace's 2 files are in the Frankfurt store and not in the London one.

## TC-195-03 — On a phone, in dark mode and with a screen reader
Type: Manual only

Preconditions: The account from TC-195-01, with a ticket. An iPhone or an Android phone, and a Mac with VoiceOver.

Steps:
1. On the phone, in light and in dark mode, open the ticket, tap "Internal note", then "Attach files". Choose a photo from the
   phone and a file with a long name. Type a note and tap "Add note". Tap the photo.
2. On the Mac, with VoiceOver on, attach a file to an internal note, then move to its X with the Tab key and press Space.

Expected: Step 1: nothing scrolls sideways; a long name is cut off in the middle; the X is easy to tap; the photo is on the note and
opens. An iPhone's HEIC photo may be sent as a JPG by the phone itself. Step 2: VoiceOver says "<name> attached", then "Remove
<name>", and the cursor goes to "Attach files".
