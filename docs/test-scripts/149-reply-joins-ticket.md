# #149 A reply by email joins its ticket and reopens it
Release: R3 · Requirements: EML-02, baseline §1e, §1k

A customer's emailed reply lands on the ticket it answers, without the earlier messages it quotes. A Pending, On-hold or
Solved ticket becomes Open and keeps its assignee; New and Open stay. No receipt is sent. A reply from anyone else, or to a
deleted ticket, becomes a new ticket whose history names the first, and its sender gets a receipt.

On a preview the page /test-email stands in for the mail service. Its field "In reply to ticket #" does what an email
app's Reply does: the email names that ticket's last email in its headers.

The integration tests cover the rest: replies as Gmail, Apple Mail and Outlook write them, also in German and with only a
formatted version; each status; the same reply twice; a reply to an earlier email or to the receipt; a ticket moved to
another customer; a ticket deleted for good; and another workspace's ticket, which is never matched.

## TC-149-01 — A customer's reply joins and reopens the ticket, and someone else's becomes their own
Type: Playwright
Playwright: a reply by email joins its ticket and reopens it, and someone else's makes their own

Preconditions: A verified account at qa+r{N}-tc14901@<test mailbox> with workspace name and subdomain qa-r{N}-tc14901, on a
preview. The addresses below are made up, so emails to them reach nobody; if the reply in step 2 says "Not sent", go on: the
ticket still has the customer's email to answer.

Steps:
1. In a second tab, open the preview's address with /test-email at the end. As From type
   `Tom Baker <tom.tc14901@example.com>`, with the < and >; as To, qa-r{N}-tc14901@mail.chatnow.help; as Subject
   `Where is my parcel`; as Message `It was due on Monday.` Click "Send".
2. In the first tab, reload the inbox, open "Where is my parcel" and send the reply `Is this the right address?`, leaving
   Pending as its status.
3. In the second tab, click "Start a new email". Fill in the same From and To, `Hello again` as Subject and 2 as "In reply
   to ticket #". As Message type `Yes, it is.`, then an empty line, then
   `On Thu, 24 Dec 2026 at 10:02, Acme Support <acme@mail.chatnow.help> wrote:`, then on the next line
   `> Is this the right address?` Click "Send".
4. In the first tab, reload the page.
5. In the second tab, click "Start a new email". Send one from `Sam Lee <sam.tc14901@example.com>` to the same To, with
   Subject `Re: Where is my parcel [#2]`, Message `I can answer that.` and 2 as "In reply to ticket #".
6. In the first tab, reload the page, look at ticket #2, then open ticket #3. Click "#2" in its history.

Expected: Step 3 says "Reply added to ticket #2 in qa-r{N}-tc14901. A reply gets no receipt." Step 4: ticket #2 is first in
the list and Open; its thread ends with Tom Baker's message "Yes, it is.", without the quoted lines and ending "By email",
then "Tom Baker replied, so status changed from Pending to Open". Step 5 says "Ticket #3 made in qa-r{N}-tc14901." and
that its receipt is being sent. Step 6: ticket #2 has nothing new. Ticket #3 is also called "Where is my parcel", is New and
from Sam Lee, and its history says "Sam Lee sent this in reply to ticket #2"; the number opens ticket #2.

## TC-149-02 — A reply by its subject alone, and a reply to a deleted ticket
Type: Manual only

Preconditions: The workspace and tickets from TC-149-01, and /test-email open on the preview.

Steps:
1. Set ticket #2 to Solved and assign it to yourself. From `Tom Baker <tom.tc14901@example.com>`, send an email in with
   Subject `Re: Where is my parcel [#2]`, Message `Any news?` and "In reply to ticket #" empty. Reload the ticket.
2. Delete ticket #2. Send the same email in again from "Start a new email", with the Message `Hello?`.
3. Open the new ticket and click "#2" in its history.

Expected: Step 1: "Any news?" is on ticket #2, which is Open and still assigned to you, with one new history line, "Tom
Baker replied, so status changed from Solved to Open". Step 2 says "Ticket #4 made". Step 3: the new ticket is called
"Where is my parcel", and its history says "Tom Baker sent this in reply to ticket #2"; the number shows the bar "Ticket
#2 deleted", with Undo.

## TC-149-03 — Real replies to the live site
Type: Manual only

Preconditions: The live site, with receiving set up as in TC-148-03. A verified workspace there, and as many as you can of
Gmail, Outlook and Apple Mail (a Mac or an iPhone). None is the address you sign in with: that one is held (#150).

Steps:
1. From each, email <subdomain>@mail.chatnow.help. Answer each ticket from ChatNow.
2. In each mailbox, press Reply on ChatNow's answer, write two lines above the quoted text, and send. Reload the ticket.
3. In one mailbox, reply again, but change the whole subject first.
4. Forward one of ChatNow's answers to a second address of yours, and reply to it from there, sending to
   <subdomain>@mail.chatnow.help.

Expected: Step 2: each reply is on its own ticket within about 10 seconds, showing only the two lines (and a signature, if
the app adds one), and the ticket is Open. In the mailbox, the answers and replies sit in one conversation. Step 3: it
still joins its ticket. If it makes a new one, note the app: its reply headers weren't recognised. Step 4 makes a new ticket
from the second address.
