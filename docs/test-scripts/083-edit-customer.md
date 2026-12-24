# #83 Edit a customer
Release: R2 · Requirements: WS-08, baseline §1e, §1f

A customer's page now has a **Details** form: Name, Email and Phone (optional), with **Save changes**,
and the customer's **Created** and **Updated** times under it. The rules are New customer's. Saving updates the
page's title and the Customers list, and moves Updated; "Changes saved" shows by the button. Another customer's
email, in any case, is refused with "Another customer has that email." and an "Open customer" link. The email under
the name opens a small menu: **Send email** (opens your own mail app) and **Copy email address**. It is only on the
customer's page. Customers can't be deleted or merged yet.

The integration tests cover the rules: another customer's email is refused ignoring case, the customer's own email
in another case is kept; a cleared phone is removed and a cleared name refused; bad fields are refused under each one; a saved phone
opens with its own country; and another workspace's customer ID is refused as a bad request.

## TC-83-01 — An owner edits a customer, then emails or copies their address
Type: Playwright
Playwright: an owner edits a customer, then emails or copies their address

Preconditions: A verified account at qa+r{N}-tc8301@<test mailbox> with workspace name and subdomain qa-r{N}-tc8301,
and no customers but the sample ticket's "Sample customer" (#90). A computer browser about 1440 px wide, in the United Kingdom, with a mail app set up.

Steps:
1. Sign in and open Customers. Add `sam@example.com` with Name Sam Lee, then `priya@example.com` with Name Priya Shah
   and the number `020 7946 0000`.
2. On Priya Shah's page, look at the Details form and the times under it.
3. Change Email to `SAM@example.com` and click "Save changes".
4. Change Email to `Priya@EXAMPLE.com`, Name to Priya Patel, Country to Germany and the number to `030 1234567`.
   Click "Save changes".
5. Reload the page.
6. Clear Name and the number, and click "Save changes". Type Priya Patel as Name, click "Save changes", and reload.
7. Click the email address under the title, then "Send email".
8. Click the email address again, then "Copy email address", and paste into any text box.

Expected: Step 2 shows Name "Priya Shah", Email "priya@example.com", Phone with the British flag, "+44" and "020 7946
0000", and Created and Updated as today's date and time, e.g. "23 Dec 2026, 09:05". Step 3 shows "Another customer has
that email." under Email with an "Open customer" link, and the cursor in Email. Step 4 shows "Changes saved", the
title "Priya Patel" and Email "priya@example.com" in lower case; in the list Priya Patel is highlighted; Updated shows
the time of the save. Step 5 shows the German flag, "+49" and "030 1234567". Step 6 shows "Enter a name" under Name,
with the cursor there and the title still "Priya Patel"; then "Changes saved", and after the reload the number is
empty and the list shows Priya Patel above Sam Lee (then Sample customer). Step 7 opens a small menu with "Send email" and "Copy email
address"; Send email opens your mail app with a new message to priya@example.com. Step 8 shows "Email address copied"
under the address, and the paste gives priya@example.com.

## TC-83-02 — The email menu with a keyboard and a screen reader
Type: Manual only

Preconditions: The account from TC-83-01, on Priya's page. A Mac with VoiceOver (Cmd+F5) in Safari.

Steps:
1. Press Tab until the email address under the title is focused, and press Enter.
2. Press the down arrow, then Escape.
3. Press the up arrow, then Enter.

Expected: Step 1 opens the menu with "Send email" focused; VoiceOver reads it as a menu. Step 2 moves to "Copy email
address", and Escape closes the menu with focus back on the address. Step 3 opens the menu on "Copy email address",
and Enter copies it: VoiceOver says "Email address copied".

## TC-83-03 — Editing on a phone
Type: Manual only

Preconditions: The account from TC-83-01. An iPhone with Safari and an Android phone with Chrome.

Steps:
1. On each phone, sign in, tap "Customers" in the bottom bar and open Priya's customer.
2. Change the name and tap "Save changes".
3. Tap the email address under the title, then "Send email".

Expected: Step 1 shows the page filling the screen with the Details form full width, nothing cut off or scrolling
sideways; Email brings up the email keyboard and the number the phone keypad. Step 2 shows "Changes saved" and the
new name as the title. Step 3 opens the phone's mail app with a new message to the customer.
