# #185 Suspend a customer and lift the suspension
Release: R3 · Requirements: baseline §1e, §1k, §1l "Suspending"

**Suspend customer**, on a customer's page, stops that customer from being emailed: a reply on their ticket is saved, with
its status, but not emailed. The "Suspended" pill shows beside their name on their page, in the ticket's customer panel
and in the Customers list. **Lift suspension** undoes it, and each reply that wasn't emailed then has **Send again**. Only
whoever may delete tickets (the owner, until Release 4) has the buttons, and the sample customer can't be suspended.
What a suspended customer sends is held from #186: until then it still becomes a ticket, with its receipt.

The integration tests cover the rules: pressed twice; anyone but the owner, another workspace's customer and the sample
customer refused; a reply that failed before the suspension can't be sent again until it is lifted; none of it counts
towards the 100 emails a day.

## TC-185-01 — Suspend a customer, reply to them, and lift the suspension
Type: Playwright
Playwright: the owner suspends a customer, whose replies are then saved but not emailed, and lifts it

Preconditions: A verified account at qa+r{N}-tc18501@<test mailbox> with workspace name and subdomain qa-r{N}-tc18501, on
a preview where emails can be sent. A second address you can read, qa+r{N}-tc18501c@<test mailbox>, for the customer. A
computer browser about 1360 px wide.

Steps:
1. Sign in. Create a ticket for the customer's address (Customer name Tom Baker) with Subject `Where is my parcel` and
   any message.
2. In the customer panel on the right, click "Open customer". Click "Suspend customer", at the top right.
3. In the Customers list, click "Sample customer" and look for "Suspend customer".
4. Click "Inbox" and open "Where is my parcel". Look at the customer panel, the ticket's history and status, and under
   the reply box.
5. Type `It's on its way.`, choose Solved in "Then set status to" and click "Send reply". Check the customer's mailbox.
6. In the customer panel, click "Open customer", then "Lift suspension".
7. In their tickets, click "Where is my parcel". Click "Send again" on the reply. Check the customer's mailbox.

Expected: Step 2: no dialog. A red "Suspended" pill with a circle and bar shows beside the name and on their row in the
list, "Suspend customer" is gone, and a box says "Tom Baker is suspended. Anything new they send is held, and they are
emailed nothing." with "Lift suspension". Step 3: the sample customer has no "Suspend customer". Step 4: the pill is
beside the name in the panel; the ticket is still New, with nothing added to its history; under the reply box, in red
with an alert icon: "Tom Baker is suspended, so this reply won't be emailed." Step 5: the reply is added and the status is
Solved; its last line is a crossed envelope and "Not emailed: the customer was suspended", with no "Send again"; no email
arrives. Step 6: the pill and the box are gone, a green box says "Suspension lifted.", and "Suspend customer" is back.
Step 7: the reply's line says the same as before, now with "Send again"; pressed, it says "Sending", then "Emailed to <the
customer's address>", and the reply arrives once.

## TC-185-02 — Suspending on a phone, in dark mode, by keyboard and with a screen reader
Type: Manual only

Preconditions: The account from TC-185-01. An iPhone with Safari set to dark mode, and a Mac with VoiceOver.

Steps:
1. On the phone, tap "Customers", then "Tom Baker". Tap "Suspend customer". Go back to the Customers list. Open his
   ticket and tap "Customer: Tom Baker".
2. On the Mac, with VoiceOver on, open his page. Tab to "Lift suspension" and press Enter. Then Tab to "Suspend customer"
   and press Enter.

Expected: Step 1: the pill, the box and both buttons are easy to read and to tap, the pill shows in all three places, and
nothing scrolls sideways. Step 2: VoiceOver says "Suspension lifted.", then "Tom Baker is suspended. …"; after suspending,
the next Tab reaches "Lift suspension".
