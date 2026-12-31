# #405 A file still uploading carries on when another ticket is opened
Release: R3 · Requirements: TKT-04, baseline §1l

Opening another ticket while a file uploads doesn't stop it: on coming back the file is in the box, as the unsent words are. It used
to say "Uploading" for ever, and the reply went without the file. Closing New ticket does stop its uploads.

## TC-405-01 — Opening another ticket during an upload
Type: Playwright
Playwright: a file still uploading carries on while another ticket is open, and goes with the reply

Preconditions: A verified account at qa+r{N}-tc40501@<test mailbox> with workspace name and subdomain qa-r{N}-tc40501, and two tickets
for `tom@example.com`: `Where is my parcel` and `Broken lamp`. Two videos (MP4) of 20 to 50 MB. If they upload too fast to do the
steps, set "Slow 4G" in the browser's developer tools, under Network.

Steps:
1. On "Broken lamp", type the reply `A new lamp is on its way.`, click "Attach files" and choose the first video. While it says
   "Uploading", open "Where is my parcel", then go back to "Broken lamp". Wait.
2. Attach the second video. While it uploads, click "Delete", then open "Where is my parcel". Wait a minute, press the browser's Back
   button and click "Undo".
3. Click "Send reply".

Expected: Step 1: "Where is my parcel" shows no file. Back on "Broken lamp" the words are there, and the video goes from "Uploading" to
its name and size. Step 2: the words and both videos are back, neither still "Uploading". Step 3: the reply has both videos. The
browser test also has an upload fail while the other ticket is open: "<name> couldn't be uploaded. Try again." is there on coming back.

## TC-405-02 — Closing New ticket during an upload
Type: Playwright
Playwright: closing New ticket stops its upload, and makes no ticket though Create ticket was waiting for it

Preconditions: The account from TC-405-01, and a video (MP4) of 20 to 50 MB.

Steps:
1. Click "New ticket" and fill it in for `tom@example.com` with Subject `Never made`. Attach the video, click "Create ticket" at once,
   and then Close while it says "Creating ticket".
2. Wait a minute and reload the page.

Expected: Step 1: the sheet closes. Step 2: "Never made" isn't in the inbox.
