# #82 Customers list and New customer
Release: R2 · Requirements: WS-08, baseline §1d, §1e, §1j

**Customers** joins the rail and the phone's bottom bar. The list pane lists the workspace's customers by name (the
email stands in for one saved without a name), 50 to a page with "1–50 of 64" and Previous / Next where they go somewhere.
**New customer** in its header (and on the empty list) opens a 480 px side sheet, full screen on a phone: Email,
Name and Phone (optional), with **Add customer** and Cancel. After adding, the sheet shuts, the customer is
selected in the list and their page opens: "Customer since …", their name (or email) as the title, their email, their
phone in the Details form (#83), and "No tickets yet". There's no search box until search ships.

The integration tests cover the rules: an email used by another customer, ignoring case, is refused, also by the
database when two requests race; the same email in two workspaces is two customers; the 100-character name and the
phone's country check; 50 a page (page 2 of 51 customers shows one row and no Next); and that another workspace's
customer ID isn't found.

## TC-82-01 — An owner adds a customer, finds them in the list and opens their page
Type: Playwright
Playwright: an owner adds a customer, finds them in the list and opens their page

Preconditions: A verified account at qa+r{N}-tc8201@<test mailbox> with workspace name and subdomain qa-r{N}-tc8201,
and no customers but the sample ticket's "Sample customer" (#90). A computer browser about 1280 px wide, in the United Kingdom (else the country in step 2 is
yours).

Steps:
1. Sign in, and click the Customers icon in the rail (under Inbox).
2. Click "New customer". Type anything as Email, click "Cancel". Click "New customer" again, type anything as Email,
   and press Escape.
3. Click "New customer", then "Add customer". Leave Email empty, type 101 letters as Name and `030 1234567` as the number, and click
   "Add customer".
4. Type `priya-at-example.com` as Email, Priya Shah as Name and `020 7946 0000` as the number. Click "Add customer".
5. Type `Priya@Example.com` as Email and click "Add customer".
6. Click "New customer", type `zed@example.com` as Email and Aaron Cole as Name, and click "Add customer".
7. Click "New customer", type `PRIYA@example.com` as Email and any Name, click "Add customer", then click "Open customer" under
   the field.
8. Make the window about 375 px wide (a phone). Click "Customers" at the top of Priya's page, then Priya Shah in the
   list, then "Customers" again, then "New customer". Click "Close".

Expected: Step 1 opens Customers, its icon highlighted, with the title "Customers", a New customer button beside it
and one customer in the list, "Sample customer" with sample.customer@example.com under the name; the main pane says
"No customer open.";
there's no search box. Step 2 opens a 480 px sheet from the right titled "New customer", over a dimmed page, with the
cursor in Email, Name, and Phone (Optional) with the British flag and "+44"; Cancel and Escape each shut it and the
list still has only Sample customer. Step 3 shows "Enter a valid email address" under Email and "Enter a name" under Name; then "Enter
a valid email address" again, "Use 100 characters or fewer" under Name and "Enter a valid phone number" under the
number, keeps what you typed, and puts the cursor in Email. Step 4 shows only "Enter a valid email address", under
Email. Step 5 shuts the sheet and opens Priya Shah's page: "Customer since" and today's date, "Priya Shah" as the
title, priya@example.com under it, Phone with the British flag, "+44" and "020 7946 0000" as the number, and "No
tickets yet"; in the list, Priya Shah is highlighted and the footer says "1–2 of 2", with no Previous or Next. Step 6
opens Aaron Cole's page, and the list shows Aaron Cole above Priya Shah, then Sample customer, "1–3 of 3". Step 7 shows "Another customer
has that email." with an "Open customer" link, keeping what you typed; the link shuts the sheet and opens Priya Shah's
page. Step 8: at 375 px the bottom bar shows Inbox, Customers (highlighted) and More, and Priya's page fills the
screen with a "Customers" link at its top; that link shows the list filling the screen; Priya Shah opens her page
again; New customer opens the sheet full screen, and Close shuts it.

## TC-82-02 — Pages of 50, and another workspace's customer
Type: Manual only

Preconditions: The account from TC-82-01, with its 2 customers. A second verified account with workspace name and
subdomain qa-r{N}-tc8202, in a private window.

Steps:
1. In the first workspace, add customers until there are 51 (any emails, e.g. `c01@example.com` to `c49@example.com`).
2. Open Customers and look at the footer. Click "Next".
3. Open one of the customers, and copy the address from the browser's address bar.
4. In the private window, signed in to qa-r{N}-tc8202, open Customers, then go to the copied address with
   qa-r{N}-tc8202 in place of qa-r{N}-tc8201.

Expected: Step 2 shows "1–50 of 51" with Next and no Previous; Next shows one row, "51–51 of 51", with Previous and
no Next. Step 4 shows "This page could not be found." and nothing of the first workspace's customer.

## TC-82-03 — New customer on a real phone
Type: Manual only

Preconditions: The account from TC-82-01. An iPhone with Safari and an Android phone with Chrome.

Steps:
1. On each phone, sign in and tap "Customers" in the bottom bar.
2. Tap "New customer". Tap Email, then the number field.
3. Type a new email and tap "Add customer".
4. Tap "Customers" at the top of the page.

Expected: Step 1 shows the list filling the screen above the bottom bar, nothing cut off or scrolling sideways.
Step 2 opens the sheet full screen with Close at the top right, and Add customer full width at the bottom with
Cancel under it; Email brings up the email keyboard and the number the phone keypad. Step 3 shuts the sheet and opens
the new customer's page, filling the screen, with a "Customers" link at its top. Step 4 shows the list with the new
customer highlighted.
