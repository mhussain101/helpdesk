# #85 A customer's tickets on their page
Release: R2 · Requirements: WS-08, baseline §1d

A customer's page lists **Tickets** under their details, or beside them on a wide screen (about 1650 px and up): all of
that customer's tickets, Solved ones too, the newest first, in a table (#, Subject, Status, Updated), or as a list on a
phone. Choosing one opens it. **New ticket** there opens the New ticket form with their email filled in and "Known
customer: …" already showing; the new ticket opens once it is created, and is on their page when you go back. With
none, it says "No tickets yet".

The integration tests cover the rules: only that customer's tickets, whatever their status; newest first by number,
even when an older one changed later; a ticket moved to another customer leaves the page; and another workspace has none
of them.

## TC-85-01 — An owner sees a customer's tickets and creates one from their page
Type: Playwright
Playwright: an owner sees a customer's tickets on their page and creates one for them there

Preconditions: A verified account at qa+r{N}-tc8501@<test mailbox> with workspace name and subdomain qa-r{N}-tc8501.
A computer browser about 1280 px wide.

Steps:
1. Sign in. In the inbox create a ticket for `alex@example.com` (Customer name Alex Kim) with Subject
   `Alex's question` and any message.
2. Click Customers in the rail, click "New customer", type `sam@example.com` as Email and Sam Lee as Name, and click
   "Add customer". Look at Tickets, under Details.
3. Click "New ticket" there. Type `Where is my order?` as Subject and any message, and click "Create ticket". Then
   press the browser's Back button.
4. Do step 3 again with the Subject `Change my address`, then again with `Refund for order 1042`.
5. Make the window as wide as you can (1760 px or more), then about 1280 px again.
6. Click "Where is my order?" in the table. Set its Status to Solved. Click "Open customer" on the right.
7. Make the window about 375 px wide (a phone). Click "New ticket" under Tickets, then "Close". Click
   "Change my address".

Expected: Step 2 shows "Tickets" with a New ticket button beside it and "No tickets yet". Step 3 opens the New ticket
form with `sam@example.com` filled in, "Known customer: **Sam Lee**" in green straight away and no Customer name field;
the new ticket then opens, and Back shows it in a table on Sam's page. After step 4 the table reads #5 Refund for order
1042, #4 Change my address, #3 Where is my order? (the sample ticket is #1 and Alex's is #2), each with a New badge and a date and time like "23 Dec 2026, 09:31";
Alex's question isn't there. Step 5 puts Tickets beside Details on the wide window, and under it again at 1280 px.
Step 6 opens the ticket; back on Sam's page it is still last, now with a Solved badge. Step 7 shows the tickets as a
list in the same order, each with its number, time and badge; the form fills the screen with Sam already recognised;
the last click opens "Change my address".

## TC-85-02 — Long subjects, dark mode and a real phone
Type: Manual only

Preconditions: The account from TC-85-01. A computer browser in light mode, then in dark, and a phone.

Steps:
1. On Sam Lee's page, click "New ticket" and create one with a Subject of about 200 characters. Go back to Sam's page.
2. Switch the computer to dark mode and look again.
3. On the phone, open Customers, then Sam Lee, and scroll to Tickets. Tap a ticket.

Expected: Step 1 cuts the long subject off with "…" and the table stays inside its pane. Step 2 is easy to read, badges
included. Step 3 shows the list with nothing cut off at the sides, each ticket easy to tap, and the tap opens it.
