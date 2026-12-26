# #142 Public replies are emailed, with a delivery line
Release: R3 · Requirements: EML-03, baseline §1k

**Send reply** saves a public reply with its status, then emails it to the customer from "<workspace name> Support
<<subdomain>@mail.chatnow.help>". The email holds only the new reply, then the first name of whoever wrote it, the sender
name, and a small "Powered by ChatNow". The last line inside each public reply says what became of it: "Sending", then
"Emailed to tom@example.com"; or "Not sent" with **Send again** when three quick tries failed. Send again sends the same
reply to the address the customer has now. Replies from before this, and replies to the sample customer, say "Not
emailed" and are never sent. An internal note is never emailed.

The integration tests cover the rules: the email's sender, subject, text and sign-off; three tries; a reply left
"Sending" for over a minute shows "Not sent"; two presses of Send again send one email; a reply on a deleted ticket, or
in another workspace, can't be sent again.

## TC-142-01 — A reply is emailed, or can be sent again
Type: Playwright
Playwright: a public reply is emailed to the customer, and its line says so, or offers Send again when it couldn't be sent

Preconditions: A verified account at qa+r{N}-tc14201@<test mailbox> with workspace name and subdomain qa-r{N}-tc14201,
whose first name is shown below as "<you>". A second address you can read, qa+r{N}-tc14201c@<test mailbox>, for the
customer. A computer browser about 1280 px wide. The mail service can't be stopped in a release run, so steps 5 and 6 are
only for a preview made before mail.chatnow.help is set up in Resend, where every reply says "Not sent"; otherwise skip
them.

Steps:
1. Sign in. Create a ticket for the customer's address (Customer name Tom Baker) with Subject `Where is my parcel` and
   any message. Look under the reply box.
2. Type `It's on its way.`, press Enter, type `It should arrive today.` and click "Send reply". Watch the reply, without
   reloading.
3. Open the customer's mailbox and look at the email.
4. Click "Internal note", look under the box, type `The courier lost it once.` and click "Add note". Check the mailbox.
5. (Preview without the mail domain) Look at the line under the reply from step 2.
6. (The same preview, once the domain is set up) Click "Send again" on it.
7. Open the ticket "SAMPLE: Unable to sign in after a password reset". Look under the reply box, then send any reply.

Expected: Step 1 shows an envelope and "Emailed to <the customer's address>". Step 2: the reply is added at once and the
status is Pending; its last line says "Sending", then a green tick in a circle and "Emailed to <the customer's address>" within a few
seconds. Step 3: one email from "qa-r{N}-tc14201 Support" at qa-r{N}-tc14201@mail.chatnow.help, subject "Re: Where is my
parcel [#2]", holding only the two lines, then "<you>" and "qa-r{N}-tc14201 Support" on two lines, then a small "Powered
by ChatNow" whose "ChatNow" opens chatnow.help. Step 4: the "Emailed to" line goes while it is a note, and no email
arrives. Step 5: an alert icon and "Not sent · Send again" in red; the reply and the Pending status are there. Step 6:
the line says "Sending", then "Emailed to …", and the same reply arrives once. Step 7 shows "Replies to the sample
customer aren't emailed." and the reply ends with a crossed envelope and "Not emailed".

## TC-142-02 — The email in real mail apps, and answering it
Type: Manual only

Preconditions: The ticket from TC-142-01, with a customer whose mailbox is Gmail, then another in Outlook or Apple Mail.

Steps:
1. Send two replies on one ticket. Open the emails on a computer and on a phone, in light and dark mode.
2. In the mail app, show the original of the first email ("Show original" in Gmail) and look for its Message-ID.
3. Press Reply in the mail app and look at the To field. Don't send.

Expected: Step 1: both emails are in the inbox, not in spam; they are easy to read, with the line breaks as typed. Step
2: the Message-ID ends "@mail.chatnow.help". If it ends in anything else, note it: a customer's answer is then matched to
its ticket by their own earlier email or by the [#number] in the subject (#149). Step 3: the reply is addressed to <subdomain>@mail.chatnow.help.

## TC-142-03 — The delivery line in dark mode, by keyboard and with a screen reader
Type: Manual only

Preconditions: A ticket with a reply that says "Not sent" (a preview made before the mail domain is set up), and VoiceOver.

Steps:
1. Look at the line in light and dark mode, and in a window about 375 px wide.
2. With VoiceOver on, Tab to "Send again" and press Enter. Wait.

Expected: Step 1: the icon, "Not sent" and "Send again" are easy to read, and nothing scrolls sideways. Step 2: "Send
again" shows the violet focus ring; VoiceOver says "Sending", then the outcome, without the focus moving away from the
reply.
