# #525 A customer marks a request as solved
Release: R3 · Requirements: baseline §1i and §1k, portal "Mark as solved", "Only what a suspended customer sends is held" and "Wording", DESIGN "The portal"

A request that isn't solved has "Mark as solved" under the reply card. It asks nothing first, staff see "Solved by customer" in the ticket's
history, and nobody is emailed.

The integration tests cover the rest: each status the ticket can have; a request that was solved in the meantime; who solved it last, also after
staff moved it to another customer; its place in My requests; a suspended customer, whose "Mark as solved" is real; no email to staff or a CC; and a
request that isn't theirs, was deleted, never was or only copies them in.

## TC-525-01 — Mark a request as solved, then reply to open it again
Type: Playwright
Playwright: a customer marks a request as solved, and their reply opens it again

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc52501, on a preview, signed in as the owner. A phone, or a
second browser with a window about 390 px wide, signed in as a customer there (steps 1 to 4 of TC-479-01): `Tom` `Baker`.

Steps:
1. As the owner, click "New ticket" and create one for Tom's address with subject `Cracked kettle lid`, then another with subject `Wrong size`.
2. As Tom, open "My requests", then "Cracked kettle lid", and click "Mark as solved".
3. Click "My requests" above the title.
4. As the owner, open the ticket "Cracked kettle lid" and reload it. Look in the inbox of Tom's address.
5. As Tom, open "Cracked kettle lid", type `It broke again.` in "Your reply" and click "Send reply".
6. As the owner, reload the ticket, then change its status to "Solved".
7. As Tom, reload the page.

Expected: Step 2: nothing asks whether he is sure. The page shows "Solved" and "You marked this request as solved. Reply to open it again." above the
messages, in view, and the button is gone. Nothing sticks out at the side. Step 3: "Cracked kettle lid" is first, "Solved", with the time of
step 2. Step 4: the ticket is "Solved" and its history ends with "Solved by customer". No email about it. Step 5: the status is "Open", the line is gone
and "Mark as solved" is back. Step 6: before the change the ticket is "Open", and its history ends with "Tom Baker replied, so status changed
from Solved to Open". Step 7: "This request is solved. Reply to open it again.", with no "Mark as solved".
