# #144 Web form: send a request, confirm it by email, get a receipt
Release: R3 · Requirements: WEB-01, baseline §1g, §1k

A customer asks for help on the business's own page, /contact. The request waits until they open the link emailed to
them; that makes the ticket (New, Normal, Unassigned), shows its reference and sends a receipt. What is typed survives an
error or a reload, in that browser tab only. Nothing says whether an email address is already a customer's.

The integration tests cover the rest: every field's errors and limits; one ticket and one receipt however often the link
is opened, or twice at once; the link stopping after 7 days, for a made-up token and at another workspace; a known
customer's saved name kept and an empty one filled; names of 101 characters accepted and 102 refused; neither email
counting towards the 100 replies a day; and the daily job sending a link that couldn't go.

## TC-144-01 — A request is sent, confirmed, and arrives as a ticket
Type: Playwright
Playwright: a customer sends a request on the web form, confirms it by email, and it arrives as a ticket with a receipt

Preconditions: A verified account at qa+r{N}-tc14401@<test mailbox> with workspace name and subdomain qa-r{N}-tc14401. An
address you can read, qa+r{N}-tc14401c@<test mailbox>, for the customer. On a preview, do the customer's steps in the
same browser, since only it knows which workspace is meant: sign out first and open the emailed link in that browser.
Emails arrive only if mail.chatnow.help is set up in Resend for the preview. Without it, step 5 shows the "Our email isn't
working right now" text of TC-144-04 instead, and the case can't be finished there.

Steps:
1. Signed out, open the workspace's page and click "Contact us". Look at the browser tab.
2. Click "Send request" with every field empty.
3. Type Tom, Baker, the customer's address, `Where is my parcel` and a message of two lines. Reload the page.
4. Open the same page in a new tab by typing its address, look at the fields, and close that tab.
5. Tick "I'm not a robot" and click "Send request". Look at the page, then check the customer's mailbox.
6. Go back in the browser.
7. Click "Send my request" in the email. Check the mailbox again.
8. Open the same link again.
9. Change the last few letters of the link in the address bar and open that.
10. Sign in and open the ticket "Where is my parcel".

Expected: Step 1 opens "Contact qa-r{N}-tc14401", and the tab says the same. Step 2 shows "Enter your first name", "Enter
your surname", "Enter a valid email address", "Enter a subject", "Enter a message" and "Tick the box to show you're not a
robot", each under its field, with the cursor in First name. Step 3: everything typed is still there after the reload. Step 4: the new tab's fields are empty.
Step 5 shows "Check your email to send your request" and "We sent a link to <the customer's address>. Your request is
sent when you open it. The link works for 7 days."; one email arrives, "Confirm your request to qa-r{N}-tc14401 Support",
from the business. Step 6: the form is empty. Step 7 shows "Request sent" and "Your reference is #2. We'll reply by email
to <the customer's address>."; a second email arrives, "Where is my parcel [#2]", saying "We've got your request and we'll
reply by email." Step 8 shows "Request sent" and "This request was already sent. Its reference is #2.", and no more
emails arrive. Step 9 shows "This link no longer works" with "Contact us". Step 10: the ticket is New, Normal and
Unassigned; above its subject "#2 · created <today> from the web form"; the message ends "From the web form"; the line
under it says "Tom Baker created the ticket from the web form".

## TC-144-02 — A known customer's name is kept
Type: Manual only

Preconditions: The workspace and customer from TC-144-01.

Steps:
1. Sign in, open Customers, open Tom Baker, change the name to `Thomas B.` and save.
2. Sign out. Send another request from the web form with the same email address, as Tom Baker, and open the emailed link.
3. Sign in and open Customers.

Expected: In step 2 the pages look exactly as they did for a new customer. In step 3 there is one customer with that
address, still called "Thomas B.", with both tickets.

## TC-144-03 — The two emails in a real inbox, and the pages on a phone
Type: Manual only

Preconditions: A verified workspace, and an address you read on a phone.

Steps:
1. On the phone, open the workspace's page, tap "Contact us" and send a request. Try it in light and in dark mode.
2. Open the confirm email on the phone and tap "Send my request".
3. Open the receipt and tap Reply. Don't send it.
4. On a computer, open the form and press Tab from the top of the page to the end.

Expected: The phone offers your name and email to fill in, the email keyboard opens for Email, and nothing is cut off or
scrolls sideways. Both emails come from "<workspace name> Support" at the workspace's address, end with a small "Powered
by ChatNow", and don't land in spam; "Send my request" is a violet button that is easy to tap. In step 3 the reply is
addressed to <subdomain>@mail.chatnow.help. Step 4 visits every field and button in order, each with a violet ring.

## TC-144-04 — When email is down, the request is kept
Type: Playwright
Playwright: a web form request made while email is down is kept, and its sender is told the link comes later

Preconditions: A verified workspace on a preview where Resend refuses emails from its address (mail.chatnow.help not set
up there). Where email works this can't be brought about by hand.

Steps:
1. Signed out, open the web form, fill it in, tick "I'm not a robot" and click "Send request".

Expected: After a few seconds, "Check your email to send your request" with "Our email isn't working right now, so your
link to <the address> may take a day or so to arrive. We've kept your request: you don't need to send it again."
