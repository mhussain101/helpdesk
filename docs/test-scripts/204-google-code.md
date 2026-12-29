# #204 Google's code to confirm forwarding
Release: R3 · Requirements: EML-01, baseline §1l

When Gmail or Google Workspace is told to forward a support address, Google first emails a code to the helpdesk's address. The code and
Google's link show under that address in Settings, Email, until the address's test passes. The email is never a ticket and never held.

The integration tests cover the rest: a real email from Google, its older sender, another language, an email that only pretends to be
Google's (an ordinary email), and a link that doesn't lead to Gmail, which is never shown.

On a preview no real email comes in: /test-email, "Send Google's code", does what Google would.

## TC-204-01 — The code shows under its address, and goes once the test passes
Type: Playwright
Playwright: Google's code to confirm forwarding shows under its support address, and goes once that address's test passes

Preconditions: A verified account at qa+r{N}-tc20401@<test mailbox> with workspace name and subdomain qa-r{N}-tc20401, on a preview.
"The helpdesk's address" is the one at the top of Settings, Email. "Address 1" and "address 2" are two addresses you make up, such as
help@example.com and billing@example.com, both added under "Your own support addresses".

Steps:
1. In a second tab, open the preview's address with /test-email at the end. Under "Send Google's code" type the helpdesk's address and
   address 2, and click "Send the code". Note the code. Go back to Settings, Email in the first tab.
2. In the second tab, send a code for address 2 again, then one for someone@example.com. Go back to the first tab.
3. Make the window about 320 px wide.
4. In the first tab click "Send test email" beside address 2. In the second tab, under "Forward a test email", type the helpdesk's address
   and address 2, and click "Forward". Look at the first tab.
5. Open the inbox, then Held.

Expected: Step 1: under address 2, and not address 1, a box says "Google sent a code to confirm forwarding from <address 2>:" and the
code in threes, then "Enter it in Gmail's forwarding settings, or open Google's confirmation link. Then send a test email." Step 2: the
box has the second code, and there is only one box. Step 3: nothing scrolls sideways. Step 4: within a few seconds it says "Forwarding
works" and the box is gone. Step 5: neither has an email from Google.

## TC-204-02 — Real forwarding from Gmail
Type: Manual only

Preconditions: A version that receives real email (see "A workspace's own email address" in README.md). A Gmail account of yours, added as a
support address.

Steps:
1. In Gmail, open Settings, "Forwarding and POP/IMAP", click "Add a forwarding address" and type the helpdesk's address.
2. Go back to ChatNow's Settings, Email. Copy the code from the box and paste it into Gmail, or open Google's link.
3. In Gmail switch forwarding on. In ChatNow click "Send test email".

Expected: Step 2: the box shows Google's code within a minute, the copied code has no gaps in it, and Gmail accepts it. The link opens a
page of Google's. Step 3: "Forwarding works", and the box is gone. The inbox and the Held list have nothing from Google.
