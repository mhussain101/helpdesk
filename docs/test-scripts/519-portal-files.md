# #519 Files on a request show under their message and open only for its customer
Release: R3 · Requirements: baseline §1k, portal "Files in the portal" and "Wording", files "How a customer gets files", DESIGN "The portal"

On a request's page, each message has its files under it. The customer of that request opens them while signed in, however old they are.
For anyone else the same address opens nothing.

Until a later ticket: a customer can't attach files in the portal.

The integration tests cover the rest: files on a reply and on a CC's message; a file older than 30 days; a file on an internal note, on a
deleted request or on one they are only copied in on; a request that was moved to another customer; and the words for files that were left
out. The links in emails (#197) and the staff's own file address (#195) are as they were.

## TC-519-01 — Open a file on a request, and not on someone else's
Type: Playwright
Playwright: a customer opens a file on their request, and another customer can't at the same address

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc51901, on a preview, signed in as the owner. Two more
browsers, each signed in as a customer there (steps 1 to 4 of TC-479-01): `Tom` `Baker`, on a phone or in a window about 390 px wide, and
`Ann` `Other`. A photo and a PDF.

Steps:
1. As the owner, click "New ticket" and create one for Tom's address with subject `Cracked kettle lid`, with the photo and the PDF attached.
2. As Tom, open the address with /portal/2 at the end.
3. Click the photo's name. Go back to the request and click the PDF's name.
4. Copy the address of the PDF's link (hold it, or right-click it). As Ann, open that address.
5. As the owner, open the same address.

Expected: Step 2: under the message, the two files one under another, each with its name and size; the photo's has the photo, small, in
front. Nothing sticks out at the side. Step 3: the photo opens in a new tab; the PDF downloads under its own name. Step 4: "We can't find
that request". Step 5: the customers' sign-in page, although the owner is signed in as staff.
