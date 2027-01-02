# #518 A customer sees "My requests" and opens one of their own, and nobody else's
Release: R3 · Requirements: baseline §1g and §1k, portal "My requests", "A request page" and "Wording", DESIGN "The portal"

A signed-in customer finds every request sent from their own email address under "My requests", in the menu at the top right, and opens
one to read its messages. A request that isn't theirs, was deleted or never was gets one page: "We can't find that request".

Its search and status menu are #520's, the files on a request #519's, the reply box #521's, "New request" #522's and "Mark as solved"
#525's. Until a later ticket, a request's page has no "Add someone". Times are in the time zone of the customer's browser, or the one chosen in Profile (#528). "Sign in" on the business's page is still for agents.

The integration tests cover the rest: 20 requests at a time with "Show more"; which changes move a request up the list; every status as
the customer reads it; the CC'd people and their messages; a reply whose email didn't go; a deleted and a restored request; a suspended
customer; and every way of asking for a request that isn't theirs, in this workspace and another.

## TC-518-01 — Find a request in My requests and read it
Type: Playwright
Playwright: a customer finds their request in My requests and reads it

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc51801, on a preview, signed in as the owner. An address
you can read, for the customer. A phone, or a second browser with a window about 390 px wide.

Steps:
1. In the second browser, open the preview's address with /portal at the end, then with /portal/1.
2. Sign up at /portal/sign-up as `Tom` `Baker` with the customer's address and `customers-horse-1`, and open the emailed link there.
   Click the round button at the top right, then "My requests".
3. As the owner, click "New ticket" and create one for the customer's address with subject `Where is my parcel`. Then one with subject
   `Wrong size`.
4. Open "Where is my parcel", reply `What is your postcode?` with the status it sets left at "Pending", and add the internal note
   `Tom rang twice.`
5. As the customer, reload "My requests". Open the round button's menu, then close it.
6. Click "Where is my parcel". Then click "My requests" above the title.

Expected: Step 1: the customers' sign-in page both times. Step 2: "You haven't sent a request yet." Step 5: "Where is my parcel" first,
with #2 and a blue "Awaiting your reply"; then "Wrong size" with #3 and a green "Open"; "My requests" is marked in the menu, above "Sign
out". Step 6: the subject, #2 and "Awaiting your reply", then two messages, oldest first: one headed "You", and the reply headed with the
owner's first name and "qa-r{N}-tc51801 Support". The note is nowhere. The link leads back to the list. Nothing sticks out at the side.

## TC-518-02 — Another customer's request can't be found
Type: Playwright
Playwright: a customer who opens another customer's request by its address can't find it

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc51802, on a preview, signed in as the owner. Two more
browsers, each signed in as a customer there (steps 1 to 4 of TC-479-01): `Ann` `Other` and `Tom` `Baker`.

Steps:
1. As the owner, create a ticket for Ann's address with subject `My invoice is wrong`.
2. As Ann, open the address with /portal/2 at the end.
3. As Tom, open the same address. Then open it with /portal/999.
4. Click "My requests".
5. As Tom, open the address with /inbox at the end.

Expected: Step 2: Ann's request. Step 3: "We can't find that request" both times, with the same words and button, and nothing of Ann's,
in the tab's title too. Step 4: "You haven't sent a request yet." Step 5: the staff sign-in page.
