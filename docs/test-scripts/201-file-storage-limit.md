# #201 Each workspace can store 1 GB of files
Release: R3 · Requirements: TKT-04, baseline §1l

Settings, Workspace shows how much of its 1 GB of files a workspace uses. At the limit staff can't attach files, and files a customer
sends are left out of their message, which still arrives and says why. A file that doesn't fit is refused; those before it are kept.

The integration tests cover the rest: a deleted ticket's files counting until it can't be restored; a held message's counting once when
it becomes a ticket; an upload that never joined a message not counting; two messages at once; and another workspace not being affected.

## TC-201-01 — The line in Settings goes up when a file is attached
Type: Playwright
Playwright: Settings shows how much of its 1 GB of files a workspace uses, and it goes up when a file is attached

Preconditions: A verified account at qa+r{N}-tc20101@<test mailbox> with workspace name and subdomain qa-r{N}-tc20101. A PDF of about 2 MB.

Steps:
1. Open Settings, Workspace.
2. In the inbox click "New ticket", fill it in, attach the PDF and click "Create ticket". Open Settings, Workspace again.

Expected: Step 1: under Timezone, "Files: 0 MB of 1 GB used". Step 2: it says the PDF's size, such as "Files: 2 MB of 1 GB used".

## TC-201-02 — A full workspace
Type: Manual only

Preconditions: The workspace from TC-201-01, on a preview. A video (MP4) of 45 to 50 MB, copied so that you can choose ten at once, and a small
photo. This uploads 1 GB: use a fast connection.

Steps:
1. On a ticket, add internal notes with ten copies of the video each, until one is refused. Then attach fewer and smaller files, until less
   than 1 MB is left or the photo is refused too.
2. Open Settings, Workspace, in light and in dark mode.
3. With /test-email send the workspace an email with the photo. Then send a request with the photo from the web form, and open the link in
   its email.
4. Reply to a ticket without a file.

Expected: Step 1: "Your helpdesk's 1 GB of file storage is full, so files can't be attached." under the box; files that fit are attached.
Step 2: with less than 1 MB left, "Files: 1 GB of 1 GB used. New files can't be attached, and files customers send are left out.", in red, and easy to read. With more left, the MB used.
Step 3: both tickets are made, and say "Left out: <the photo's name> (your file storage is full)" under the message. Step 4: the reply is sent.
