# #91 Search tickets and customers
Release: R2 · Requirements: TKT-08, baseline §1d

One box, "Search tickets and customers", sits under the title of both the Inbox and the Customers list, 40 px (44 px on
a phone). It shows "Ctrl K" ("⌘K" on a Mac), and that shortcut goes to it. Results show as you type, in place of the
list and its Status and Sort menus: "Tickets · 3", then "Customers · 1", each its first 50, a group with none left out.
A ticket is found by its number (`12` or `#12`), or when every word is somewhere in its subject or messages, internal
notes included: any order, any case, and the start of a word is enough. Found by a message, it shows the matching words
in semibold after its number. A customer is found by any part of their name or email. A customer opened from the inbox
shows beside the results with the rail still on Inbox. The search is in the address, so a reload or a copied link shows
the same results. "Clear search", in the box or under 'No tickets or customers match "refund".', brings the list back
with its status, sort and page.

The integration tests cover the rules: numbers with and without #, words in subjects, messages, replies and notes,
every word needed, starts of words, accents and curly quotes, symbols as plain text, Solved tickets, the first 50 with
the true count, which message the matching words come from, and nothing from another workspace. Deleting tickets comes
with #92, which tests that a deleted ticket is never found.

## TC-91-01 — An owner finds tickets and customers from the search box, and gets the list back as it was
Type: Playwright
Playwright: an owner finds tickets and customers from the search box, and gets the list back as it was

Preconditions: A verified account at qa+r{N}-tc9101@<test mailbox> with workspace name and subdomain qa-r{N}-tc9101,
with no tickets but the sample ticket (#90). A computer browser about 1280 px wide.

Steps:
1. Sign in. Create two tickets: for `sam@example.com` (Customer name Sam Lee), Subject `Broken lamp`, message `It
   arrived in pieces and I would like a refund.`; then for `ana@refunds.example` (Customer name Ana Diaz), Subject
   `Where is my parcel`, message `It never came.` On the second, add the internal note `Check the lighthouse depot`.
2. Click the Inbox icon in the rail. Choose New as Status and "Number, newest first" as Sort. Look at the search box.
3. Press Ctrl K (⌘K on a Mac) and type `refund`, without pressing Enter.
4. Click "Broken lamp" in the results, then click "Ana Diaz". Reload the page.
5. Search in turn for `light depot`, `2`, `#2`, `lee` and `100% "off" _'\`.
6. Click "Clear search" in the search box.
7. Click the browser's Back button. Then click "Clear search" under the message in the list.
8. Click the Customers icon in the rail. In its search box type `LAMP`, then replace it with `sam@example`. Click "Sam Lee".
9. Replace the search with `lamp` and click "Broken lamp".
10. Make the window about 375 px wide (a phone) and click "Back to inbox".

Expected: Step 2: the box says "Search tickets and customers" with "Ctrl K" or "⌘K" at its right. Step 3: the cursor
is in the box; soon after you stop typing the list and both menus give way to "Tickets · 1", with Broken lamp and "#2 ·
…would like a **refund**.", and "Customers · 1", with Ana Diaz. The cursor stays in the box, and the address ends
`?status=new&sort=number&q=refund`. Step 4: the ticket opens beside the results and is highlighted; then Ana Diaz's page
opens with her ticket, the Inbox icon still highlighted; after the reload the box, the results and her page are the
same. Step 5: `light depot` finds Where is my parcel, with "#3 · Check the **lighthouse** **depot**"; `2` and `#2` each
find Broken lamp, with "#2 · Sam Lee · <you>"; `lee` finds only the customer Sam Lee; the last one says 'No tickets or
customers match' with what you typed in quotes, and "Clear search" under it. Step 6: the list is back with "Status: New"
and "Sort: Number", the box is empty and has the cursor. Step 7: Back shows the last search again, in the box too;
"Clear search" brings the list back again. Step 8: `LAMP` finds the ticket Broken lamp and `sam@example` the customer
Sam Lee, whose page opens with the Customers icon highlighted. Step 9 opens the ticket in the inbox, with "lamp" still
in the box. Step 10 goes back to the results for "lamp", and the box is 44 px high.

## TC-91-02 — More than 50 results
Type: Manual only

Preconditions: The account from TC-89-02, which has 51 or more tickets, signed in on a computer browser. Note a word
that is in more than 50 of them (for example in every message).

Steps:
1. In the inbox, search for that word and scroll to the end of the Tickets group.
2. Add a second word that only one of those tickets has.

Expected: Step 1: the heading shows the true count, such as "Tickets · 51", with 50 tickets under it, the most recently
updated first, then "Showing the first 50. Add a word to narrow it down." Step 2 leaves that one ticket and no such line.

## TC-91-03 — Search with a screen reader, on a real phone, and in dark mode
Type: Manual only

Preconditions: The account from TC-91-01. A Mac with Safari and VoiceOver (Cmd F5), and a real phone.

Steps:
1. On the Mac, turn on VoiceOver, sign in, press ⌘K and type `refund`. Wait. Then press Tab until you reach a result
   and press Return.
2. Press ⌘K, delete the text and type `zzzz`. Wait.
3. Turn off VoiceOver, switch the Mac to dark mode and search for `refund` again.
4. On the phone, sign in, tap the search box, type `refund` and tap the keyboard's search key. Tap a ticket, then
   "Back to inbox". Tap "Clear search".

Expected: Step 1: VoiceOver says "Search tickets and customers" at the box, then "1 ticket and 1 customer found" without
the cursor moving; each result shows a focus ring when reached, and Return opens it. Step 2: it says "No tickets or
customers found". Step 3: the box, headings, matching words and highlighted row are easy to read. Step 4: the page
doesn't zoom in when the box is tapped, no "Ctrl K" or "⌘K" is shown, "Back to inbox" returns to the results, and Clear
search brings back the list.
