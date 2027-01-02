# #505 An agent sends an upload link with a reply
Release: R3 · Requirements: baseline §1l, portal "An upload link" and "Wording", DESIGN "The upload link"

"Include an upload link" beside Attach files puts a "Send files" button in the reply's email. It opens a page, with no sign-in, that names
the request it is for. Choosing and sending the files: `506-send-files-by-upload-link.md`.

The integration tests cover the rest: 4 days and one moment less, a link at another workspace, two made at once, the CCs' copy, "Send
again", the last day in the workspace's time zone, and the refusal for a note, a suspended customer and the sample customer.

## TC-505-01 — Send an upload link, open it, then send another
Type: Playwright
Playwright: a reply with an upload link emails a page that names its request, and the next one ends it

Preconditions: A verified account at qa+r{N}-tc50501@<test mailbox> with workspace name and subdomain qa-r{N}-tc50501, on a preview where
replies can be emailed. An address you can read, for the customer. A phone, or a private window about 390 px wide.

Steps:
1. Sign in and create a ticket for the customer's address (Customer name Tom Baker) with Subject `Cracked kettle lid`.
2. Tick "Include an upload link" beside "Attach files". Type `Send us a video of it.` Click "Internal note", then "Reply".
3. Click "Send reply". Hover over the mark beside the reply's time, and read the end of the conversation.
4. Open the email and look under the sign-off. On the phone, open "Send files" twice.
5. Tick the box again, type `A photo is fine too.` and click "Send reply". Open the first email's button again, then the second's.
6. On the phone, change the end of the link's address to `token=made-up` and open that.
7. Open the sample ticket, #1, and look beside "Attach files".

Expected: Step 2: while it is ticked, "Tom Baker gets a button to send up to 10 files of 50 MB each. It works for 4 days, until they send
files or you reply again." On Internal note there is no box; back on Reply it is still ticked. Step 3: the box is empty again. The mark
says "Emailed to <the customer's address>, with an upload link" (or "Delivered to"), and the history "Priya Shah sent an upload link", with
your own name. Step 4: the button "Send files", then "Up to 10 files, 50 MB each. The link works for 4 days, until <the date 4 days from
now>, or until you've sent your files." The page opens both times with no sign-in: "Send files to qa-r{N}-tc50501 Support" and
"qa-r{N}-tc50501 Support asked you for files about your request Cracked kettle lid (#2)." Nothing else of the request is there; under it are
"Files", "Choose files" and "Send files". Step 5: the first
says "This link no longer works", "Your files were sent already, or the link has expired. To send more, reply to qa-r{N}-tc50501 Support's
email." and "Contact us"; the second works. Step 6: the same page as the first. Step 7: no box.

## TC-505-02 — The first real email with the button, in Gmail and iCloud
Type: Manual only

Preconditions: The account from TC-505-01. A Gmail address and an iCloud address you can read, on a computer and on a phone.

Steps:
1. Create a ticket for the Gmail address (Customer name Tom Baker). Click "Add CC" and add the iCloud address.
2. Tick "Include an upload link", type `Send us a video of it.` and click "Send reply".
3. Open the email in Gmail and in iCloud Mail, on the computer and on the phone, in light and in dark mode.
4. Click "Send files" in each.

Expected: Step 3: the email is in both inboxes, not in spam. Under the sign-off it has a violet "Send files" button whose words can be
read, then the small grey line with the limits and the last day, then "Powered by ChatNow". Step 4: each opens "Send files to
qa-r{N}-tc50501 Support", with no warning from the mail app and no sign-in.
