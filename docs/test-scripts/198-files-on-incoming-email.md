# #198 Files on a customer's email are attached to their message
Release: R3 · Requirements: TKT-04, EML-01, EML-02, baseline §1k, §1l

Every file of an allowed type on a customer's email is kept on their message, however many there are, and shown as any message's
files. One of another type is left out, with a line under the message that names it. A picture pasted into the email is kept; one
under 5 KB, such as a signature's logo, is dropped with no line, and so is a digital signature. A held email keeps its files: the open
held message names them, and "Make a ticket" brings them along. Emails to staff list the files and carry none.

The integration tests cover the rest: 15 files on one email; an empty file and one that isn't what its name says; pasted pictures and
logos; files with no name; the same email twice; the file store failing half way; and a held message's files going from the store when
it is deleted, or its 14 days are over.

## TC-198-01 — Files on an email, on a reply by email and on a held email
Type: Playwright
Playwright: files on a customer's email are on their message, one of another type is left out, and a held email keeps its files

Preconditions: A verified account at qa+r{N}-tc19801@<test mailbox> with workspace name and subdomain qa-r{N}-tc19801, on a preview.
On your computer: a photo (JPG or PNG) and a PDF, under 4 MB together, and a ZIP file. The customer's address below is made up.

Steps:
1. Sign in, and copy the address in Settings, Email. In a second tab, open the preview's address with /test-email at the end. As From
   type `Tom Baker <tom.tc19801@example.com>`, with the < and >; as To, the address you copied; as Subject `Broken lid`. Under
   Files choose the photo and the ZIP. Click "Send".
2. In the first tab, open the inbox and the ticket "Broken lid". Click the photo.
3. In the second tab, click "Start a new email". Fill in the same From and To, Subject `Re: Broken lid`, "In reply to ticket #" `2` and
   the PDF under Files. Click "Send". Reload the ticket.
4. Click "Start a new email". Fill in the same From and To, Subject `Your invoice`, the photo, the PDF and the ZIP under Files, and
   "May contain a virus" as "Kind of email". Click "Send".
5. In the first tab, open the inbox, click "Status: All" and choose Held. Open "Your invoice".
6. Click "Make a ticket".

Expected: Step 2: the message has the photo as a thumbnail, and under it "Left out: <name>.zip (that type of file isn't allowed)"; the
photo opens in a new tab. Step 3: the PDF is on the second message, not the first, and the ticket's header says "Files (2)". Step 5:
under the text is "2 files: <photo> (<size>), <name>.pdf (<size>). Make a ticket to open them." and the "Left out" line, and nothing
there can be opened. Step 6: the ticket "Your invoice" opens, with the photo, the PDF and the "Left out" line on its message.

## TC-198-02 — Real emails with files, and the email to staff
Type: Manual only

Preconditions: The Vercel preview, with the guide `docs/runbooks/195-amazon-files.md` done. A verified workspace on it, with "Email me
about tickets" on in "Your details", in a mailbox you can read. Gmail, Outlook and an iPhone or a Mac's Mail app, none of them with
an address you sign in with. The address in Settings, Email.

Steps:
1. From each mail app, email the address with some text, a screenshot pasted into the text, a PDF and a photo attached.
2. From Gmail or Outlook, send one whose signature has a small logo (under 5 KB) and with no files.
3. From Gmail, forward an email "as attachment" to the address.
4. In your own mailbox, open the emails about the new tickets.
5. Reply on one of the tickets, and answer that reply from the same mail app with another photo.

Expected: Step 1: each ticket's message has the screenshot, the PDF and the photo, and each opens. Step 2: no file and no line about
the logo. Step 3: "Left out: <the forwarded email's subject>.eml (that type of file isn't allowed)". Step 4: each email ends its
message with "3 files: …" with each name and size, "Open the ticket to see them.", and carries no files. Step 5: the photo is on the
new message of the same ticket.

## TC-198-03 — On a phone, in dark mode and with a screen reader
Type: Manual only

Preconditions: The account from TC-198-01, with its tickets, and a held email as in its step 4 not made a ticket yet. A phone, and a Mac
with VoiceOver.

Steps:
1. On the phone, in light and in dark mode, open the ticket "Broken lid" and the held message.
2. On the Mac, with VoiceOver on, read the held message from its subject to its end.

Expected: Step 1: nothing scrolls sideways, long names wrap, and the "Left out" line is easy to read. Step 2: VoiceOver reads the text,
the files' names and sizes, then the "Left out" line.
