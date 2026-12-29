# #207 A domain that stops being verified falls back, and comes back by itself
Release: R3 · Requirements: EML-03, baseline §1k, §1l

When a business's DNS records are lost, its emails to customers go on, from the built-in address and at most 100 a day. Settings says which records are
missing, and the owner gets one email. Once the records are back it all works as before by itself, and the owner gets one more.

The integration tests cover the rest: a break found by "Check now", by the daily job, and by an email that Amazon refuses, which goes out from the
built-in address in the same try; that it goes though 100 went that day already; two checks or two refusals at once; the exact words of the emails;
a recovery without a reply address; answers to emails sent meanwhile; and a mail service that can't say or can't be reached, which changes nothing.

On a preview or locally, /test-email stands in for the mail service and for the business's email provider.

## TC-207-01 — It breaks, and works again
Type: Playwright
Playwright: a domain that stops being verified falls back to the built-in address, and is back as it was when its records are, with one email to the owner each time

Preconditions: A verified account at qa+r{N}-tc20701@<test mailbox> with workspace name and subdomain qa-r{N}-tc20701, with the app running locally
(on a preview use TC-207-02, as emails from a domain that isn't really verified aren't sent there). "The helpdesk's address" is the one at the top of
Settings, Email. A second tab has the app's address with /test-email at the end.

Steps:
1. In Settings, Email, add the domain `acme-tc20701.example`. In the second tab, under "Verify a domain", type it and click "Verified". Reload the first
   tab, add the support address `support@acme-tc20701.example`, click "Send test email" and, in the second tab, forward it under "Forward a test email".
2. In the second tab, under "Verify a domain", type the domain and click "Not verified". Reload the first tab. Look at the owner's emails.
3. In the second tab, send an email from `Tom Baker <tom-tc20701@example.com>` to the helpdesk's address. Look at the receipt he is sent.
4. In the second tab, click "Not verified" for the domain once more, then "Verified" twice. Reload the first tab. Look at the owner's emails.

Expected: Step 1: "Your emails to customers come from support@acme-tc20701.example." Step 2: the domain has the pill "Not verified" and a red box:
"acme-tc20701.example is no longer verified, so your emails to customers come from <the helpdesk's address>, at most 100 a day. Put back the records
marked Not found and it works again by itself."; its 3 records are back, each "Not found"; "You can email customers 100 times a day." is back; and nothing
says that the domain will be removed. The owner has one email, "acme-tc20701.example is no longer verified for <workspace name>'s helpdesk". Step 3: the
receipt is from the helpdesk's address. Step 4: the pill is "Verified" and the box says that emails come from `support@acme-tc20701.example`, without
choosing it again; the box about 100 emails is gone. The owner has one more email, "acme-tc20701.example is verified again", and no others about it.

## TC-207-02 — A real domain loses its records
Type: Manual only

Preconditions: A preview after TC-206-02: a real domain, verified, whose support address is the reply address. The preview uses Amazon.

Steps:
1. Where the domain's DNS is managed, take out one of the 3 records. Amazon can take up to 72 hours to notice. Until it does, "Check now" says
   "Verified".
2. Before you press "Check now" again, send a reply to a customer's mailbox of your own once a day, until one comes from the helpdesk's address.
3. Look at Settings, Email, and at the owner's mailbox.
4. Put the record back. After an hour or so click "Check now".
5. Send another reply.

Expected: Step 2: every reply arrives, and the one that Amazon refused comes from the helpdesk's address, with nothing for staff to do. Step 3: the pill is
"Not verified", and only the record you took out is "Not found". The owner has one email about it, with the button "Open email settings". Step 4: the
pill is "Verified" (Amazon can need longer than an hour: "Check now" again later), and the owner has one email that it is verified again. Step 5:
it comes from your support address.

## TC-207-03 — On a phone, in dark mode and with a screen reader
Type: Manual only

Preconditions: The workspace of TC-207-01 after step 2.

Steps:
1. Make the window about 320 px wide. Look at "Send from your own domain".
2. In dark mode, look at the pill, the red box and the records.
3. With VoiceOver on, move through the part.

Expected: Step 1: only the table of records scrolls sideways, not the page. Step 2: everything is easy to read. Step 3: VoiceOver reads the pill's word, the
box and each record's "Not found".
