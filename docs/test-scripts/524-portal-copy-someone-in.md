# #524 A customer copies someone in
Release: R3 · Requirements: baseline §1k, portal "CCs from the portal", "Only what a suspended customer sends is held" and "Wording", `ccs.md`, DESIGN "The portal"

A request's page has "Add someone" beside "Copied in". Whoever is added is there at once, is emailed nothing then, and gets the agent's later replies.
New request has an optional "CC" field for several addresses. A customer adds and never removes.

The integration tests cover the rest: each address that is refused, and its words; ten people, and an eleventh; someone staff took off the request;
the sample ticket; a request that isn't theirs, was deleted, never was or only copies them in; the CC field, with one refused address, by name; and a
suspended customer, whose "Add someone" is real and whose held new request keeps its CCs until it is let through.

## TC-524-01 — Copy someone in on a request, then try an address that can't be
Type: Playwright
Playwright: a customer copies someone in on a request, and an address that can't be copied in is refused

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc52401, on a preview, signed in as the owner. A phone, or a
second browser with a window about 390 px wide, signed in as a customer there (steps 1 to 4 of TC-479-01): `Tom` `Baker`. A second address of
yours, for `Sam Lee`.

Steps:
1. As the owner, click "New ticket" and create one for Sam's address, with the name `Sam Lee` and the subject `Wrong size`, then one for Tom's address
   with the subject `Cracked kettle lid`.
2. As Tom, open "My requests", then "Cracked kettle lid", and press "Add someone". Press Escape.
3. Press "Add someone", type Sam's address and press "Add".
4. Press "Add someone", type the owner's address and press Enter. Then press "Cancel".
5. Look in the inbox of Sam's address.
6. As the owner, open the ticket "Cracked kettle lid" and reload it. Type `A new lid is on its way.` in "Your reply" and click "Send reply".
7. Look in the inboxes of Tom's and Sam's addresses.

Expected: Step 2: "Email address", with the cursor in it and "They'll get … Support's replies by email. They won't see this page." under it, takes the
place of "Add someone". Nothing sticks out at the side. After Escape "Add someone" is back. Step 3: "Copied in:" with Sam's address, and "Add someone" after
it. Step 4: "That address can't be copied in" under the field, which keeps what was typed. After "Cancel", "Copied in:" has Sam's address only, and
nothing there takes it off. Step 5: no email. Step 6: the line over the reply box has "Sam Lee" as a CC, and the history ends with "Tom Baker copied in
Sam Lee". Step 7: one email with the reply, to Tom, with Sam copied.
