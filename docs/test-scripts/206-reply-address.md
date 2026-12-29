# #206 Emails to customers come from your reply address
Release: R3 · Requirements: EML-03, baseline §1k, §1l

Once the business's own domain is verified and a support address at it has passed its test, every email to customers comes from that address,
and their answers go there. With several, the owner chooses one with "Use for replies". Staff can then send 1,000 emails a day, not 100.

The integration tests cover the rest: all four kinds of email (reply, receipt, confirm email, "Ask for details"); an address at another domain, or one
above or under it; one tested before the domain was verified; a later test that doesn't arrive; the 101st and the 1,001st email of a day; bounces and
deliveries; answers that join their ticket; emails to staff, which stay from ChatNow; and that only the owner can choose.

On a preview or locally, /test-email stands in for the mail service and for the business's email provider.

## TC-206-01 — A reply address by itself, another one chosen, and both removed
Type: Playwright
Playwright: emails to customers come from a tested address at the verified domain, the owner chooses another, and removing it hands over

Preconditions: A verified account at qa+r{N}-tc20601@<test mailbox> with workspace name and subdomain qa-r{N}-tc20601, with the app running locally
(on a preview use TC-206-02, as emails from a domain that isn't really verified aren't sent there). "The helpdesk's address" is the one at the top of
Settings, Email. A second tab has the app's address with /test-email at the end.

Steps:
1. In Settings, Email, add the domain `acme-tc20601.example`. In the second tab, under "Verify a domain", type it and click "Verified". Reload the first tab.
2. Add the support address `support@acme-tc20601.example` and click "Send test email". In the second tab, under "Forward a test email", type the
   helpdesk's address and this one, and click "Forward". Look at the first tab, without reloading it.
3. Do the same with `billing@acme-tc20601.example`. Then click "Use for replies" beside it.
4. In the second tab, send an email from `Tom Baker <tom-tc20601@example.com>` to the helpdesk's address. Open its ticket in the first tab and send a reply.
5. In the second tab, under "Bounce a reply", type the helpdesk's address and 2, and click "Bounce". Look at the ticket.
6. In Settings, Email, click "Remove" beside `billing@acme-tc20601.example`, then "Cancel". Click "Remove" again, then "Remove address".
7. Remove `support@acme-tc20601.example` too.

Expected: Step 1: a box says "One step left. Add a support address at acme-tc20601.example and send it a test email. Until then your emails to
customers come from <the helpdesk's address>.", and at the bottom "You can email customers 100 times a day." Step 2: within a few seconds the address
has the pill "Reply address", "Your emails to customers now come from support@acme-tc20601.example." shows, the text under the helpdesk's address ends
"Your replies come from support@acme-tc20601.example.", and the box about 100 emails is gone. Step 3: "Use for replies" shows only once the test has
passed; then the pill and the sentence move to `billing@…`. Step 4: the reply says "Emailed to tom-tc20601@example.com". Step 5: the reply says "Couldn't
be delivered to tom-tc20601@example.com" and the ticket is Open. Step 6: the dialog says that emails to customers will come from
`support@acme-tc20601.example` instead, and it takes over. Step 7: the dialog says they will come from the helpdesk's address again, at most 100 a day;
then the boxes of step 1 are back.

## TC-206-02 — Real emails from your own address
Type: Manual only

Preconditions: The right in `docs/runbooks/206-send-from-own-domains.md` given. A preview, with the real domain of TC-205-02 added and verified. A real
mailbox at that domain, which forwards to the helpdesk's address where the preview receives real email; elsewhere use "Forward a test email" in /test-email.
A mailbox of your own at another provider, as the customer.

Steps:
1. In Settings, Email, add the address of the mailbox and send it a test email. Wait for "Forwarding works".
2. Make a ticket for the customer's mailbox and send a reply. Open the email there, and look at its details (in Gmail: "Show original").
3. Make a ticket for `bounce@simulator.amazonses.com` and send a reply. Wait a minute and reload.
4. Switch on "Email me about tickets" in Your details, and have the customer answer the email of step 2.

Expected: Step 1: the address gets the pill "Reply address". Step 2: the email is from "<workspace name> Support" at your own address, with nothing about
ChatNow's address; DKIM passes for your domain; the reply's tick turns green. Step 3: "Couldn't be delivered to bounce@simulator.amazonses.com", and the
ticket is Open. Step 4: the answer goes to your own address; once forwarded it joins the ticket, and the email to you about it comes from ChatNow.

## TC-206-03 — On a phone, in dark mode and with a screen reader
Type: Manual only

Preconditions: The workspace of TC-206-01 after step 3.

Steps:
1. Make the window about 320 px wide. Look at the two addresses. Click "Remove" beside the reply address.
2. In dark mode, look at the pill and the boxes.
3. With VoiceOver on, click "Use for replies" beside the other address.

Expected: Step 1: the pill is beside or under its address, the buttons are full width, and nothing scrolls sideways; the dialog fits. Step 2: everything is
easy to read. Step 3: VoiceOver says that your emails to customers now come from that address.
