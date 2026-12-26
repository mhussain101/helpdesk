# #148 An email to the built-in address becomes a ticket
Release: R3 · Requirements: EML-01, baseline §1k

Every workspace has its own address, <subdomain>@mail.chatnow.help. An email sent there becomes a ticket (New, Normal,
Unassigned) from its sender, who gets one receipt. One to an address no workspace has is dropped, with no answer.

The mail service only hands emails to the live site. On a preview the page /test-email stands in for it: what it sends is
handled exactly as a real email. The live site answers "not found" there.

The integration tests cover the rest: a known customer joined, whatever the case of the address, with their saved name
kept; an unfinished sign-up's address; the same email twice at once; emails cut at 100,000 characters; an email with only
a formatted version; the 200 automatic emails a day, past which the ticket is made with no receipt; and calls that aren't
signed by the mail service, or were signed more than 5 minutes ago, refused.

A customer's answer to a receipt or a reply joins its ticket (#149). An out-of-office message, or an email from the owner's own
address, is held instead (#150).

## TC-148-01 — An email becomes a ticket, and its sender gets one receipt
Type: Playwright
Playwright: an email to the built-in address becomes a ticket, and its sender gets one receipt

Preconditions: A verified account at qa+r{N}-tc14801@<test mailbox> with workspace name and subdomain qa-r{N}-tc14801, on a
preview. An address you can read, qa+r{N}-tc14801c@<test mailbox>, for the customer. The receipt arrives only if
mail.chatnow.help is set up in Resend for the preview; without it, skip what is said about receipts.

Steps:
1. In a second tab, open the preview's address with /test-email at the end. As From type `Tom Baker <the customer's
   address>`, with the < and >; as To, qa-r{N}-tc14801@mail.chatnow.help; as Subject `Where is my parcel`; as Message two
   lines of your own. Click "Send".
2. In the first tab, reload the inbox and open the ticket "Where is my parcel". Check the customer's mailbox.
3. In the second tab, click "Send" again without changing anything.
4. Click "Start a new email", type an address nobody has as To, such as qa-nobody-here@mail.chatnow.help, and click "Send".
5. Reload the inbox, and check the customer's mailbox again.

Expected: Step 1 says "Ticket #2 made in qa-r{N}-tc14801. Its receipt is being sent." Step 2: the ticket is New, Normal and
Unassigned, from Tom Baker; above its subject "#2 · created <today> by email"; the message has both lines and ends "By
email"; the line under it says "Tom Baker created the ticket by email". One email arrives from "qa-r{N}-tc14801 Support",
"Re: Where is my parcel [#2]", saying "We've got your request and we'll reply by email." Step 3 says the ticket was already
made from this email. Step 4 says "Dropped". Step 5: no new ticket, and no more emails.

## TC-148-02 — Gaps are filled, and what is too long is cut
Type: Manual only

Preconditions: The workspace from TC-148-01, and /test-email open on the preview.

Steps:
1. Send an email with only an address as From, such as `sam.lee@example.com`, and with Subject and Message empty.
2. Send one from `Sam Lee <sam.lee2@example.com>` whose Subject is longer than 250 characters and whose Message is `hello`.
3. Open both tickets.

Expected: The first is from "sam.lee", with the subject "(No subject)" and the message "(No message)". The second one's
subject ends "…"; its message starts with the whole subject, then an empty line, then "hello".

## TC-148-03 — A real email to the live site
Type: Manual only

Preconditions: The live site, after the owner has switched on receiving for mail.chatnow.help in Resend, made the webhook
and added its signing secret in Vercel. A verified workspace there, and a mailbox on Gmail, Outlook or an iPhone whose
sender name has an accent or an emoji, if you can. Not the address you sign in with: that one is held (#150).

Steps:
1. From that mailbox, send an email with a picture in its signature to <subdomain>@mail.chatnow.help. Note the time.
2. Reload the inbox every few seconds until the ticket is there, and open it.
3. Look at the receipt in the mailbox.
4. Open https://chatnow.help/test-email.

Expected: The ticket is there within about 10 seconds of the email arriving at the mail service, with your name and words
as you wrote them, and "By email" on the message. The picture isn't shown. The receipt sits in the same conversation as
your email, comes from "<workspace name> Support" and isn't in spam. Step 4 says "Not found".
