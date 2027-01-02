# Files (attachments)

Current rules only. The tag in square brackets is the section of the old baseline a rule came from; where it came
from and what it replaced: `docs/requirements/archive/`.

## Rules

- Files are kept in **Amazon S3**: two private stores, London and Frankfurt, picked by the workspace's data region
  (ADR-0008). [§1l]
- On agent replies, internal notes, New ticket, incoming emails, the web form and, in the portal, a customer's reply and new
  request (`later/portal.md`, "Files in the portal"). Allowed types, checked by file
  signature: PNG, JPEG, GIF, WebP, HEIC, PDF, text, CSV, DOCX, XLSX, PPTX, MP4, MOV, WebM. **50 MB** a file, 10 per
  message for staff, private links valid 5 minutes, one upload per file (TKT-04, D31). [§1k, §3 Slice 2]
- **File types**: video is added, MP4, MOV and WebM, shown as a name and size. ZIP, old Word and Excel files, SVG and
  HTML stay out until the virus scanner. [§1l]
- **New ticket**: a staff member can attach files when typing in a ticket for a customer, with the limits of a reply.
  [§1l]
- **A customer's email keeps every allowed file, however many**: what counts is size, and Amazon takes no email over 40
  MB in all (its quotas page, checked 26 Dec 2026), so nothing is left out for being the 11th file. A reply, an internal
  note and New ticket keep their 10. [§1l]
- **Incoming**: the ticket is always made. A file that is too big or of a type we don't allow is left out, and the
  message lists what was left out and why. Pasted pictures are kept as attachments; inline images under 5 KB (signature
  logos) are dropped. [§1g, §1k]
- Pictures show as thumbnails, other files as a name and size. An attachment can't be deleted until Release 10. [§1k]
- **HEIC pictures are converted to JPEG**, since only Safari can show them: when they arrive, from staff, the web form
  or email. Only the JPEG is kept, shown and sent, so "photo.heic" becomes "photo.jpg". One that can't be converted is
  kept as a file, with its name and size. It needs one new library. [§1l]
- **Which HEIC pictures are converted** (owner, 29 Dec 2026, #200): those of up to **50 megapixels**; an iPhone's largest has
  48. A bigger or broken one is kept as a file, and never stops the message it came with; so is one that takes over 20
  seconds to read, or can't be done within 2 minutes. The JPEG has as many pixels, the right way up, the same colours, and
  **none of the HEIC's hidden details** (where and when it was taken, and on what). A HEIC that is kept as
  a file, and a picture that comes as a JPEG, keep theirs. The size shown and counted is the JPEG's, but the web form's 20 MB
  counts the files as they were sent.
- **A held email that may contain a virus, made a ticket**: its files come along, like any held email's. [§1l]
- **Each workspace may store 1 GB of files until go-live** sets the plans' limits, so no test workspace runs up a bill.
  The guard is ours: Amazon has no limit and charges for each GB. At 1 GB staff can't attach more, and the box says why;
  files on incoming email and the web form are left out, and the message lists them as left out because storage is full;
  Settings, Workspace shows a line, "Files: 310 MB of 1 GB used"; nobody is emailed. [§1l] In the portal (from 3c) a
  customer is told "Files can't be attached right now.": `later/portal.md`, "Files in the portal". [#500, decision 173]
- **What counts towards the 1 GB** (1 GB is 1,024 MB): the sizes in the workspace's own database, not what Amazon reports.
  Files on tickets count, those of a deleted ticket too until it can no longer be restored. Files on held messages count
  until the message expires or is deleted, and once, not twice, when it becomes a ticket. Amazon's raw copy of an email
  and an upload that never joined a message don't count. The operator sees each workspace's total beside its emails
  ([`email.md`](email.md)), counted and worded as in Settings, and as it is now whichever month is asked for. [#249, #292]

## How a customer gets files

- **How a customer gets files**: real attachments up to 20 MB in total. Over that, the reply's files go as **links**,
  and the agent is told so but never stopped or asked to remove any. [§1l]
- **A file link** works for anyone who has it, for 30 days, also once the portal exists: a reply's CCs get the same
  links and never see the request in the portal (owner, 1 Jan 2027, #168). A customer with a login also finds the file
  on the request in the portal, with no 30-day limit. No Dropbox or Google Drive: files stay in ChatNow's own store, in
  the workspace's data region. [§1l]
- **A file link stops working when its ticket is deleted**, and works again if the ticket is restored. [§1l]
- **A file link opens the file directly.** Only a link that has stopped working shows a page. [§1l]

## The web form's files

- **The web form**: files upload only when "Send request" is pressed, after the bot check passes. It allows **5 files
  and 20 MB in total**, because a stranger can send the form before confirming anything. A held request's files are
  deleted with it. A held email keeps its files, so "Make a ticket" brings them along. [§1l]
- **Time to upload**: a passed bot check is good for uploading one request's files for 30 minutes. After that: "We
  couldn't upload your files. Try again.", and the bot check starts again. (owner, 28 Dec 2026, #199)
- **The web form's files**: the field "Files (optional)", the button "Choose files", the help "Up to 5 files, 20 MB in
  total. Photos, videos, PDFs and documents." Each chosen file has a remove button. Errors: "You can attach at most 5
  files", "Your files are over 20 MB in total. Remove one or more.", "order.zip can't be sent: that type of file isn't
  allowed", "We couldn't upload your files. Try again." [§1l]

## A ticket's files in one place

- **A ticket's files are also in one place**: the ticket's header has "Files (4)", with a paperclip, before Edit, when
  the ticket has files. It opens a side sheet listing every file on the ticket, newest first; pressing one shows it
  there. In the store, a ticket's files sit together in that ticket's own folder. [§1l]
- **The Files sheet**: the button "Files (4)"; the sheet's title "Files", with "Close". Each file's second line: "2.4 MB
  · Tom Baker · 26 Dec 2026, 09:14". A file opened: "All files" to go back, the same two lines, the file shown, and
  "Download". One that can't be shown: "This file can't be shown here. Download it to open it." [§1l]

## Wording

- **Attaching files** (reply, internal note, New ticket): the button "Attach files"; while one uploads, "Uploading
  lid-photo.jpg"; each file has a remove button ("Remove lid-photo.jpg"). Errors: "order.zip wasn't attached: that type
  of file isn't allowed.", "unboxing.mov wasn't attached: it's over 50 MB.", "You can attach at most 10 files to one
  message.", "lid-photo.jpg couldn't be uploaded. Try again.", "Your helpdesk's 1 GB of file storage is full, so files
  can't be attached." [§1l]
- **Attaching files, decided before building**: a message with files still needs its text. "Add note" or "Create ticket"
  pressed during an upload waits for it, with the button's usual busy words; if that upload fails nothing is added and
  the text stays. Switching between Reply and Internal note keeps the files, as it keeps the text (#197). Choosing 12
  files attaches the first 10 and shows the error about 10. A file that is empty, or isn't what its name says, gets "…
  that type of file isn't allowed." Each refused file has its own line. A file whose upload fails goes from the row;
  trying again means choosing it again. Sizes read "1 KB" (the least), "300 KB", "2.4 MB", "2 MB", "18 MB". Screen
  readers hear a list named "Files", and "lid-photo.jpg attached" when an upload finishes. [§1l]
- **Opening another ticket during an upload** (#405): the upload carries on (owner, 31 Dec 2026), and the file is in the box on
  coming back; if it failed meanwhile, its error is there instead. A message is never sent without a file that its box still
  shows. Closing New ticket stops its uploads, and then no ticket is made, even when "Create ticket" was waiting for one
  (decision 116). Today the browser keeps an unsent message, words and files, only until three other pages of the inbox have been
  opened (tickets, customers, held messages, or the list on a phone): then both are gone, and the upload stops.
- **A reply whose files are over 20 MB together**. Under the reply box: "These files are over 20 MB together, so Tom
  Baker gets links to them, not attachments. The links work for 30 days." The reply's toast and details (#250): "Emailed
  to tom@example.com, with its files as links". In the email, under the sign-off: the heading "Files", each file's name
  as a link with its size, "fitting-the-lid.mp4 (18 MB)", then "The links work for 30 days, until 25 Jan 2027." An email
  whose files travel as real attachments says nothing more. [§1l]
- **A reply's files** (#197): with CCs the notice says "so Tom Baker and 2 CCs get links to them" ("and 1 CC get"); it
  isn't shown when the customer is emailed nothing (the sample customer, or a suspended one). With CCs the toast says
  "Emailed to tom@example.com and 2 CCs, with its files as links"; the mark's details say it on each line that went:
  "Emailed to sam@example.com, with its files as links", then "Delivered to sam@example.com, with its files as links".
  In the email's plain-text version each file is "fitting-the-lid.mp4 (18 MB)" with its link on the next line. "Send
  again" sends new links, which work for 30 days from then. [§1l]
- **A file link that has stopped working** (after 30 days, or its ticket was deleted): title "This link no longer
  works"; "Ask Acme Support to send the file again."; a "Contact us" button. [§1l]
- **Files that were left out** of a customer's message, as a line under it: "Left out: unboxing.mov (over 50 MB),
  order.zip (that type of file isn't allowed)"; when storage is full, "Left out: lid.jpg (your file storage is full)".
  In the portal a customer reads other words for that last one: `later/portal.md`, "Wording". [#519, decision 519.1]
  While Amazon takes no email over 40 MB, "over 50 MB" can't arise from an email; the reason stays for the day it can.
  [§1l]
- **Files on a customer's email** (#198): an open held message names its files under its text and opens none, "2 files:
  lid.jpg (2 MB), invoice.pdf (300 KB). Make a ticket to open them." (one: "1 file: lid.jpg (2 MB). Make a ticket to
  open it."), then the "Left out" line. A file with no name is "image.png" (or .jpg and so on) when it is a picture,
  else "file.pdf"; an attached email is its subject, "Where is my parcel.eml", or "email.eml"; one of a type we can't
  name is "file". Digital signatures ("smime.p7s", "signature.asc") are dropped with no line, as signature logos are.
  [§1l]
