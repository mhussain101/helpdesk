# #311 Inbox page
Release: R3 · Requirements: WS-03, TKT-02, baseline §1e

What the inbox shows is decided in one place (`src/features/tickets/inbox-page.ts`), and nothing on screen changes but one thing:
with a held message open, choosing another status now leaves the message and shows that list. Before, the choice did nothing.

The integration tests cover the rest: what is open, "not found" and where a held message's address goes once it is a ticket or
gone, both menus, the five empty messages, every link that keeps the list as it is, and what an open ticket's page is given.

## TC-311-01 — Choosing another status leaves an open held message
Type: Playwright
Playwright: choosing another status while a held message is open leaves it and shows that list

Preconditions: A verified account at qa+r{N}-tc31101@<test mailbox> with workspace name and subdomain qa-r{N}-tc31101. A
second address for the customer, which you needn't read.

Steps:
1. Signed out, or in a private window, send a request from the web form as Tom Baker with the customer's address: Subject
   `Where is my parcel`, Message `It was due on Monday.` Don't open the emailed link.
2. Sign in, choose Held as Status, and click the row Where is my parcel.
3. With the message open, click "Status: Held" and choose New.

Expected: Step 2: the message opens beside the Held list. Step 3: the message closes; the button reads "Status: New", the
list shows the new tickets, the sample ticket among them, and the main pane says "No ticket open."
