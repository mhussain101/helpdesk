# #196 The Files sheet: every file on a ticket in one place
Release: R3 · Requirements: TKT-04, baseline §1l

A ticket with files has "Files (4)", with a paperclip, in its header before Edit. It opens a side sheet with every file on the
ticket, from every message and note, newest first: the picture or a file icon, the name, then its size, who sent it and when.
Pressing one shows it in the list's place, with "All files" to go back and "Download": a picture, a PDF in the browser's own viewer,
a video with the browser's controls. Any other file, a HEIC picture that couldn't be made a JPEG (#200) too, says "This file can't be shown here. Download it to open
it.", and so does a video or PDF that this browser can't show.

The integration tests cover the order, the sender's name (a CC's too), which types are shown and which only downloaded, and that each
address works for 5 minutes.

## TC-196-01 — Open a ticket's files from one place
Type: Playwright
Playwright: a ticket's files are in one sheet, where each is shown or downloaded

Preconditions: A verified account at qa+r{N}-tc19601@<test mailbox> with workspace name and subdomain qa-r{N}-tc19601. On your
computer: a photo (JPG or PNG), a PDF, an MP4 video under 50 MB and a spreadsheet. A computer browser about 1280 px wide.

Steps:
1. Sign in and open the sample ticket. Look at the buttons at the top right of the ticket.
2. Click "New ticket" and fill it in for `tom@example.com` (Customer name Tom Baker), Subject `Where is my lid`. Attach the photo and
   the PDF, and click "Create ticket". Look at the same place.
3. Click "Internal note", attach the video and the spreadsheet, type `See the lid.` and click "Add note". Don't reload.
4. Click "Files (4)".
5. Click the photo, then "All files".
6. Click the PDF, then "All files". Click the video, play it, then click "All files".
7. Click the spreadsheet, then "Download".
8. Press Escape twice.
9. Click "Files (4)", then "Close" (the X).

Expected: Step 1: there is no Files button. Step 2: "Files (2)" with a paperclip, before Edit. Step 3: it becomes "Files (4)". Step 4:
a sheet titled "Files" opens from the right, with the video and the spreadsheet first, then the photo and the PDF; each has its size,
who sent it (you, or Tom Baker) and when. Step 5: the photo fills the sheet's width, with its name, the same line and "Download";
"All files" goes back to the list. Step 6: the PDF shows in the browser's own viewer; the video plays. Step 7: "This file can't be
shown here. Download it to open it."; the spreadsheet downloads under its own name. Step 8: the first Escape goes back to the list, the
second shuts the sheet, and "Files (4)" has the violet ring. Step 9: the sheet shuts.

## TC-196-02 — On the preview with Amazon's store, in Safari, on a phone and in dark mode
Type: Manual only

Preconditions: The Vercel preview, with the guide `docs/runbooks/195-amazon-files.md` done. An account as in TC-196-01, with its
ticket of 4 files, one of them with a long name. Safari on a Mac, and an iPhone or an Android phone.

Steps:
1. In Safari, open the ticket and click "Files (4)". Open the photo, the PDF and the video, and click "Download" on each.
2. Open the PDF, right-click it and open it in a new tab or window, if the browser offers it. Copy that address, wait 6 minutes and
   open it again.
3. On the phone, open the ticket and look at its header. Tap "Files (4)", then open each file.
4. Do step 3 again in dark mode.

Expected: Step 1: the photo and the PDF show and the video plays; "Download" saves each under its own name and the sheet stays open.
Step 2: after 6 minutes the address says "Request has expired". Step 3: the header's buttons wrap and nothing scrolls sideways; the
sheet fills the screen; a long name is cut off in the middle in the list and shown whole once open. A phone whose browser has no PDF
viewer, such as Chrome on Android, says "This file can't be shown here. Download it to open it." Step 4: everything is as easy to read.
