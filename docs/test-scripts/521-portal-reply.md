# #521 A customer replies on a request
Release: R3 · Requirements: baseline §1k, portal "A reply in the portal", "A suspended customer" and "Wording", DESIGN "The portal"

A request's page has "Your reply" and "Send reply" under its messages. The reply is on the page at once, and staff get it as they get a
reply by email: the ticket is open again, and nothing on it says that it came from the portal. A suspended customer's reply is held: TC-1672 in
area 16.

Until later tickets: the reply card has no "Attach files", and a suspended customer doesn't see their held reply on the request's page.

The integration tests cover the rest: each status the ticket can have; the emails to staff, and none to the customer; 20,000 characters and
one more; a reply on a request that isn't theirs, was deleted, never was or only copies them in; and what becomes of a held reply by
"Make a ticket", by lifting the suspension, by "Delete", after 14 days, and when its ticket was deleted or moved meanwhile.

## TC-521-01 — Reply on a solved request, which opens it again
Type: Playwright
Playwright: a customer's reply on a solved request opens it again, and waits in Held while they are suspended

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc52101, on a preview, signed in as the owner. A phone, or a
second browser with a window about 390 px wide, signed in as a customer there (steps 1 to 4 of TC-479-01): `Tom` `Baker`.

Steps:
1. As the owner, click "New ticket" and create one for Tom's address with subject `Cracked kettle lid`. Reply `A new lid is on its way.`
   with the status it sets changed to "Solved".
2. As Tom, open "My requests", then "Cracked kettle lid".
3. Click "Send reply" with nothing typed.
4. Type `It never came.` in "Your reply" and click "Send reply".
5. As the owner, reload the ticket.
6. Look in the inbox of Tom's address.

Expected: Step 2: "Solved", then "This request is solved. Reply to open it again." above the messages. Step 3: "Enter a reply" under the box, with the
cursor in it. Step 4: the reply is the last message, headed "You"; the box is empty, the status is "Open" and the line about the solved
request is gone. Nothing sticks out at the side. Step 5: the ticket is "Open". Its conversation ends with Tom's message, with nothing under
it about how it came, and "Tom Baker replied, so status changed from Solved to Open". Step 6: no email about Tom's own reply.
