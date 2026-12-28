# #88 Customer panel and Change customer
Release: R2 · Requirements: WS-08, TKT-02, baseline §1d

Beside an open ticket, the customer panel shows who is asking: their name, email and phone (read-only; no phone, no
line; saved without a name, the email is the title), then **Other tickets**: that customer's tickets except the open one, Solved
ones too, most recently updated first, each with its number, time and status, or "No other tickets". From 1280 px it is
a 300 px pane; narrower, a "Customer" button in the ticket's header opens it as a side sheet; on a phone a full-width
"Customer: Sam Lee" button opens it full screen. **Open customer** goes to their page. **Change customer** opens a form
in place of their details: a known email shows "Known customer: …", a new one "New customer: they're added when you
change the customer." with their name, which is required. The box "Keep Sam Lee copied in as a CC" is #194's. With it unticked,
the ticket and the customer's messages on it move to the new customer, with one history line, like "**Priya Shah** changed customer from **Sam Lee** to **Alex Kim** · 23 Dec 2026, 09:31". The
email has no Send email menu here.

The integration tests cover the rules: a known or a new customer, by email ignoring case, gets the ticket and exactly
one line with both names; the customer it already has changes nothing; a bad email or name is refused and saves
nothing; another workspace's customer is refused as a bad request (400), and another workspace's ticket isn't found.

## TC-88-01 — An owner sees who is asking and moves a ticket to another customer
Type: Playwright
Playwright: an owner sees who is asking and their other tickets, and moves a ticket to another customer

Preconditions: A verified account at qa+r{N}-tc8801@<test mailbox> with workspace name and subdomain qa-r{N}-tc8801,
whose name (from "Set up your helpdesk") is shown below as "you". A computer browser at least 1280 px wide.

Steps:
1. Sign in. Create a ticket for `sam@example.com` (Customer name Sam Lee) with Subject `Refund for order 1042` and any
   message. Then create another for `sam@example.com` with Subject `Can't sign in` and any message. Look to the right
   of the open ticket.
2. Click "Change customer" there. With the email empty, click "Change customer" under the form.
3. Type `SAM@example.com`, wait a moment and click "Change customer".
4. Click "Change customer", type `alex@example.com`, wait a moment and click "Change customer". Then type Alex Kim as
   Customer name, untick "Keep Sam Lee copied in as a CC" and click "Change customer".
5. Make the window about 1024 px wide and click "Customer" in the ticket's header. In the sheet click "Change
   customer", press Escape, then press Escape again. Do the same at about 768 px.
6. Make the window about 375 px wide (a phone). Click "Customer: Alex Kim", then "Change customer", type
   `sam@example.com`, wait a moment and click "Change customer".
7. Click "Refund for order 1042" under Other tickets.
8. Click "Customer: Sam Lee", then "Open customer".

Expected: Step 1 shows a pane titled "Customer" with Sam Lee, sam@example.com, "Open customer" and "Change customer",
then under "Other tickets" only "Refund for order 1042" with "#2 · <date and time>" and a New badge. Step 2 puts the
form in place of Sam's details with the cursor in Customer email, then shows "Enter a valid email address" under it.
Step 3 shows "Known customer: **Sam Lee**" in green, then shuts the form; nothing else changes and the thread has no
new line. Step 4 shows "New customer: they're added when you change the customer." and a Customer name field, then
"Enter the customer's name" under it; after the name, the pane shows Alex Kim, alex@example.com and "No other
tickets", the customer's message is under Alex Kim's name, the thread ends with "<you> changed customer from Sam Lee
to Alex Kim · <date and time>", and the list row says "#3 · Alex Kim · <you>". Step 5: the pane is gone; "Customer"
opens the same panel in a sheet from the right; the first Escape shuts only the form, the second shuts the sheet, with
the focus back on "Customer". Step 6: the button is full width; the panel fills the screen and, after the change,
shows Sam Lee with the Refund ticket under Other tickets. Step 7 opens the Refund ticket with the panel shut. Step 8
opens Sam Lee's customer page.

## TC-88-02 — The customer's phone, and a new customer without one
Type: Manual only

Preconditions: The account from TC-88-01. A computer browser at least 1280 px wide, first in light mode, then in dark.

Steps:
1. On Sam Lee's customer page, set Phone to United Kingdom, `020 7946 0000`, and click "Save changes". Open one of
   Sam's tickets from the inbox.
2. Click "Change customer", type `nora@example.com`, wait a moment, type Nora Quinn as Customer name, untick
   "Keep Sam Lee copied in as a CC" and click "Change customer".

Expected: Step 1 shows "+44 20 7946 0000" under the email in the panel. The email is plain text: clicking it opens no
menu. Step 2 shows Nora Quinn and nora@example.com, with no phone line, and the history line ends "to Nora Quinn ·
<date and time>". Everything is easy to read in both light and dark.

## TC-88-03 — The customer panel on a real phone
Type: Manual only

Preconditions: The account from TC-88-01. An iPhone with Safari and an Android phone with Chrome.

Steps:
1. On each phone, sign in and open a ticket. Tap "Customer: …" under the Assignee menu.
2. Tap "Change customer" and type a new email address. Wait a moment, type a name and tap "Change customer".
3. Tap "Close". Tap "Customer: …" again, then "Open customer".

Expected: Step 1 opens the panel over the whole screen, nothing cut off or scrolling sideways, every button easy to
tap. Step 2 brings up the email keyboard, the page doesn't zoom in, and the button can be reached with the keyboard
up; the panel then shows the new customer. Step 3: the ticket's button has the new name and the thread ends with the
"changed customer" line; Open customer opens their page.
