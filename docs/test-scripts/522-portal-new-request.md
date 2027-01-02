# #522 A signed-in customer sends a new request
Release: R3 · Requirements: baseline §1k, portal "New request", "A bot check on sign-up", "Letting a held portal message through" and "Wording", DESIGN "The portal"

"New request" on My requests opens a form with a subject, a message and the bot check, and no email to confirm. The request is a ticket at once,
its page opens with the reference, and the usual receipt goes. Staff find a New ticket with nothing on it that says how it came. "Contact us" and the
web form's address lead here for a signed-in customer: TC-1379 in area 13. A suspended customer's request is held: TC-1673 in area 16.

The CC field came with #524. Until later tickets: the form has no files, and a suspended customer doesn't see their held request in My requests.

The integration tests cover the rest: 250 and 20,000 characters, and one more; a bot check that refuses or can't be reached; the 200 automatic
emails a day; an emailed reply to the receipt; the email to staff; and what becomes of a held request by "Make a ticket", by lifting the
suspension and after 14 days.

## TC-522-01 — Send a new request from My requests
Type: Playwright
Playwright: a customer who is signed in sends a new request, and it waits in Held once they are suspended

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc52201, on a preview, signed in as the owner. A phone, or a
second browser with a window about 390 px wide, signed in as a customer there (steps 1 to 4 of TC-479-01): `Tom` `Baker`.

Steps:
1. As Tom, open "My requests" and click "New request".
2. Click "Send request" with nothing filled in.
3. Type `Cracked kettle lid` as Subject and `It broke on Monday.` as Message, and click "Send request".
4. Tick "I'm not a robot" and click "Send request".
5. Click "My requests" above the title, then "New request".
6. Look in the inbox of Tom's address.
7. As the owner, open the inbox and the ticket "Cracked kettle lid".

Expected: Step 1: "From" has Tom's name and email as words. Nothing sticks out at the side. Step 2: "Enter a subject", "Enter a message" and "Tick the
box to show you're not a robot", each under its own field, with the cursor in Subject. Step 3: only the last of these, and what was typed is still
there. Step 4: the request's page, "Cracked kettle lid", "Open", with "Request sent. Your reference is #2." above the message, which is headed "You".
Step 5: the request is first, as "Open"; the form is empty. Step 6: one email about it, the receipt from the business with "[#2]" in its subject,
and none that asks to confirm. Step 7: the ticket is "New" and "Unassigned", with Tom as its customer. Its header reads "#2 · created", then the day,
and its history "Tom Baker created the ticket". Nothing says how it came.
