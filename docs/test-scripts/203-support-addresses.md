# #203 Support addresses that forward in
Release: R3 · Requirements: EML-01, baseline §1k, §1l

The owner adds up to 5 of the business's own addresses in Settings, Email, and forwards each to the helpdesk's address. "Send test
email" shows whether the forwarding works. With more than one, a ticket's first message says which address was written to.

An address counts as a helpdesk's own once its test has passed. Until then another helpdesk can add it too, and the first to pass the
test gets it. A workspace can send 20 test emails a day.

The integration tests cover the rest: an address another helpdesk uses, in the other data region too; two tests or two addresses at
once; a test that is late, comes twice, comes with another sender or subject, or comes to another helpdesk, where it is an ordinary email; the mail service refusing
one; a support address never made a CC; and that a staff member who isn't the owner can neither see nor change any of it.

On a preview no real email comes in: /test-email, "Forward a test email", does what the business's email provider would.

## TC-203-01 — Add support addresses, test one, and see which one a customer wrote to
Type: Playwright
Playwright: the owner adds support addresses and tests one, whose status changes without a reload, and a ticket says which one it was written to

Preconditions: A verified account at qa+r{N}-tc20301@<test mailbox> with workspace name and subdomain qa-r{N}-tc20301, on a preview.
"The helpdesk's address" is the one at the top of Settings, Email. "Address 1" and "address 2" are two addresses you can read, such as
qa+r{N}-tc20301a@<test mailbox> and qa+r{N}-tc20301b@<test mailbox>.

Steps:
1. Open Settings, Email. Under "Your own support addresses" type `help` and click "Add address". Type one more
   letter, take it out again and click "Add address" again. Then do the same with the helpdesk's address.
2. Add address 1. Then add it again, in capitals.
3. Click "Send test email" beside address 1, and keep this tab open. Look in the mailbox of address 1.
4. In a second tab, open the preview's address with /test-email at the end. Under "Forward a test email" type the helpdesk's address and
   address 1, and click "Forward". Look at the first tab, without reloading it.
5. In the first tab, add address 2.
6. In the second tab, send an email from `Tom Baker <tom@example.com>` whose To is address 2, a comma, then the helpdesk's address. Click
   "Start a new email" and send one whose From is address 1 and whose To is the helpdesk's address.
7. Open the inbox and the ticket "Where is my parcel".
8. In Settings, Email, click "Remove" beside address 2. Open the ticket again.
9. Open Settings, Email and make the window about 320 px wide.

Expected: Step 1 shows "Enter a valid email address", then "That's your helpdesk's own address". Each message and its red edge go with the letter typed, and come
back with the second click. Step 2: the address is listed as "Not
tested yet", with "In your email provider, forward <address 1> to <the helpdesk's address>. Then press Send test email."; the second time
says "You've already added that address". Step 3: "Waiting for the test email. This can take 2 minutes."; the email's subject is "ChatNow
forwarding test". Step 4: within a few seconds the first tab says "Forwarding works · tested" with today's date and the time. Step 6 says
"Ticket #2 made in qa-r{N}-tc20301. Its receipt is being sent.", then "Held in qa-r{N}-tc20301: From one of your own addresses. Nothing was
sent." Step 7: the inbox has no ticket for the test email, and the first message says "By email to <address 2>". Step 8: address 2 is gone
at once, with no question, and the message says just "By email". Step 9: the buttons are under the address, full width, and nothing scrolls
sideways.

## TC-203-02 — A test that doesn't arrive, and one that arrives late
Type: Manual only

Preconditions: The workspace from TC-203-01, with address 1 in the list, and /test-email open in a second tab.

Steps:
1. Click "Send test email" beside address 1. Wait 2 minutes without reloading.
2. In the second tab, forward the test email as in step 4 of TC-203-01. Look at the first tab for up to 20 seconds.

Expected: Step 1: the status turns to "The test email didn't arrive", with "It didn't arrive within 2 minutes. Check the forwarding, then
send it again. If it arrives later, this changes by itself." Step 2: it turns to "Forwarding works" without a reload.

## TC-203-03 — An address that another helpdesk uses
Type: Manual only

Preconditions: The workspace from TC-203-01, whose address 1 says "Forwarding works", in the data region "UK (London)". A second verified
account with a workspace in "EU (Frankfurt)", in a private window.

Steps:
1. In the second workspace, open Settings, Email and add address 1.
2. In the first workspace, click "Remove" beside address 1. In the second, add address 1 again.

Expected: Step 1 says "Another helpdesk already uses that address", and nothing is added. Step 2: it is added, as "Not tested yet".

## TC-203-04 — Real forwarding, in dark mode and with a screen reader
Type: Manual only

Preconditions: A version that receives real email (see "A workspace's own email address" in README.md). A real mailbox, such as Microsoft 365
or a domain's own, that you can set to forward. A Mac with VoiceOver.

Steps:
1. Set the mailbox to forward to the helpdesk's address, add it as a support address, and click "Send test email", with VoiceOver on.
2. From another mailbox, write to the support address.
3. Look at Settings, Email in dark mode.

Expected: Step 1: VoiceOver says "Waiting for the test email", then "Forwarding works" when it changes. The inbox and the Held list have
nothing from the test. Step 2: a ticket is made from the person who wrote. Step 3: every status is easy to read, and has its own icon.
