# #197 Files on a reply: the customer gets attachments, or links over 20 MB
Release: R3 · Requirements: TKT-04, EML-03, baseline §1l "Attachments"

"Attach files" is on a reply too, with the rules of a note's (#195). Files of up to 20 MB together are attached to the email, which
says nothing more. Over 20 MB the email lists them under the sign-off as links, and a line under the reply box says so first. A link
opens its file for anyone who has it, for 30 days, and not while its ticket is deleted. CCs get the same.

The integration tests cover 20 MB exactly and one byte more, a link after 30 days, one that was changed or is for another workspace,
"Send again" with files and with links, a suspended customer, and a file the store doesn't give.

## TC-197-01 — A small file attached, big ones as links, and what a link does
Type: Playwright
Playwright: a reply's files reach the customer attached, or as links when they are over 20 MB together

Preconditions: A verified account at qa+r{N}-tc19701@<test mailbox> with workspace name and subdomain qa-r{N}-tc19701, on a preview
where replies can be emailed and files stored. An address you can read, for the customer. On your computer: a small PDF, and two
files that are over 20 MB together, such as two videos (each under 50 MB). A computer browser about 1280 px wide.

Steps:
1. Sign in and create a ticket for the customer's address (Customer name Tom Baker) with Subject `How do I fit the lid`.
2. On "Reply", click "Attach files" and choose the PDF. Type `Your invoice.` and click "Send reply". Open the email.
3. Click "Attach files" and choose the two big files. Look under them. Click "Internal note", then "Reply".
4. Type `Follow these.` and click "Send reply". Watch the top of the window, then hover over the mark beside the reply's time.
5. Open the email and click a file's name. Copy that link's address. On the live site, open it in a private window too.
6. On the ticket, click "Delete". Open the copied link in another tab, and look at the tab's title.
7. Click "Undo" on the ticket and open the link again.
8. Add an `x` to the end of the link's address and open that. Click "Contact us".

Expected: Step 2: the reply has the PDF's name and size, and the email has it attached, with nothing about it in the text. Step 3:
"These files are over 20 MB together, so Tom Baker gets links to them, not attachments. The links work for 30 days." on Reply; not
on Internal note, where the files stay. Step 4: the toast and the mark say "Emailed to <the customer's address>, with its files as
links" (the mark may say "Delivered to" by then). Step 5: the email has no attachments; under the sign-off, "Files", each name as a
link with its size, then "The links work for 30 days, until <the date 30 days from now>."; the link gives the file with no sign-in.
Step 6: "This link no longer works", "Ask qa-r{N}-tc19701 Support to send the file again." and "Contact us"; the tab says "This link
no longer works · qa-r{N}-tc19701". Step 7: the file again. Step 8: the same page as in step 6, then the web form.

## TC-197-02 — Real attachments in real mailboxes, with a CC
Type: Manual only

Preconditions: The account from TC-197-01, on a preview. Two addresses you can read in different apps, such as Gmail and Apple Mail.
Files: a photo, a PDF named `Größe – Zoë.pdf`, and files that make just under 20 MB together with them.

Steps:
1. Create a ticket for the first address (Customer name Tom Baker). Click "Add CC" and add the second address.
2. Attach the photo and the PDF to a reply and send it. Open the email in both mailboxes, and open both files there.
3. Attach files of just under 20 MB together to another reply and send it. Wait up to a minute.
4. Attach files over 20 MB together. Read the line under them, then send the reply. Open the email in both mailboxes, and on a phone.

Expected: Step 2: both people get both files under their own names, letters like ö and ë included, and they open. Step 3: the email
arrives with its files, and the reply isn't marked "Not sent". Step 4: the line says "so Tom Baker and 1 CC get links to them"; the
toast says "Emailed to <the first address> and 1 CC, with its files as links"; both people get the links, which open the files.
