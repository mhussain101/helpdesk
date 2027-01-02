# #520 A customer searches their requests and chooses a status
Release: R3 · Requirements: baseline §1k, portal "My requests" and "Wording", tickets "Search", DESIGN "The portal"

"My requests" has a search box and a status menu. A customer finds a request by its reference, its subject or the messages they can see,
and lists those that are open, awaiting their reply or solved. The two work together, and are in the page's address.

Until a later ticket: a suspended customer's held requests aren't among the results.

The integration tests cover the rest: the rules for words; an exact reference first, then the last updated; 20 at a time with "Show more";
every status; the words for each empty list; and that nothing is found by an internal note, or in a request that is another customer's,
deleted, or one they are only copied in on.

## TC-520-01 — Search My requests, choose a status and clear the search
Type: Playwright
Playwright: a customer searches their requests, chooses a status and clears the search

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc52001, on a preview, signed in as the owner. A phone, or a
second browser with a window about 390 px wide, signed in as a customer there (steps 1 to 4 of TC-479-01): `Tom` `Baker`.

Steps:
1. As the owner, click "New ticket" and create one for Tom's address with subject `Cracked kettle lid`. Reply `A new lid is on its way.`
   with the status it sets changed to "Solved". Then create one for Tom's address with subject `Kettle too loud`.
2. As Tom, open "My requests". Type `kett lid` in the search box and wait. Then type `on its way` in its place, then `#2`.
3. Type `kettle lid` in its place and, without waiting, choose "Solved" in the status menu. Choose "All" and, without waiting, type `kettle`
   in the box. Wait, then choose "Solved".
4. Reload the page. Open the request, then go back with the browser's back button.
5. Type `kettel` in the box's place. Click "Clear search" under the message.
6. Choose "Awaiting your reply" in the status menu, then "All".

Expected: Step 2: both requests at first; then only "Cracked kettle lid", three times, each a moment after you stop typing. Step 3: the
search and the status are both kept each time: "Cracked kettle lid", then both requests, then "Cracked kettle lid" again. Step 4: the search, "Status: Solved" and the one request are still there, both times.
Step 5: "No requests match "kettel"."; then the box is empty and the one solved request shows. Step 6: "No requests awaiting your reply.",
then both requests. Nothing sticks out at the side.
