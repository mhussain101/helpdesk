# #151 A reply that couldn't be delivered reopens the ticket
Release: R3 · Requirements: EML-03, baseline §1k

When a reply's email bounces (the address doesn't exist, or the mailbox refuses it), its mark turns into a red
exclamation mark that says "Couldn't be delivered to <address>" (#250), with no "Send again". A Pending, On-hold or Solved ticket goes back to Open with one history line; New and
Open stay. Either way the ticket moves up the inbox. All of it shows on an open ticket without a reload.

The mail service only reports bounces to the live site. On a preview the page /test-email stands in for it, with its form
"Bounce a reply".

The integration tests cover the rest: each status; the same bounce twice, also at once; a bounce for an email we never
sent, or for another workspace's; a bounced confirm email or receipt, which shows nowhere; a reply the mail service refused
to send because the address bounced before; and a bounce that arrives before the email's ID is saved.

## TC-151-01 — A reply that bounces says so, and its ticket comes back
Type: Playwright
Playwright: a reply that couldn't be delivered says so and reopens the ticket, without a reload

Preconditions: A verified account at qa+r{N}-tc15101@<test mailbox> with workspace name and subdomain qa-r{N}-tc15101, on a
preview. An address you can read,
qa+r{N}-tc15101c@<test mailbox>, for the customer.

Steps:
1. In a second window, open the preview's address with /test-email at the end. As From type
   `Tom Baker <the customer's address>`, with the < and >; as To, qa-r{N}-tc15101@mail.chatnow.help; as Subject
   `Where is my parcel`. Click "Send".
2. Go down to "Bounce a reply". Type qa-r{N}-tc15101@mail.chatnow.help as "Workspace's address" and 2 as "Bounce the last
   reply on ticket #", and click "Bounce".
3. In the first window, reload the inbox and open "Where is my parcel". Send the reply `Is this the right address?`, then
   the reply `Are you there?`, leaving Pending as the status. Wait until both have a tick by their time.
4. Type `One more thing` in the reply box, but don't send it. Leave this window in view, beside the other one.
5. In the second window, do step 2 again. Watch the first window for up to a minute, without reloading or clicking.
6. In the second window, click "Bounce" again. Then reload the first window.

Expected: Step 2 says "Nothing bounced: that workspace has no such ticket, or no reply on it was emailed." Step 5 says "The
last reply on ticket #2 in qa-r{N}-tc15101 couldn't be delivered to <the customer's address>." In the first window, by
itself: a toast says "Couldn't be delivered to <the customer's address>"; "Are you there?" has a red exclamation mark by its
time, which says the same when you hover over it, with no "Send again"; the first reply still has its tick; the status is Open, on the ticket and in the list; the last history
line says "A reply couldn't be delivered, so status changed from Pending to Open"; and "One more thing" is still in the box.
Step 6 says "The last reply on ticket #2 in qa-r{N}-tc15101 had already bounced. Nothing changed.", and after the reload
there is still only one such history line.

## TC-151-02 — A bounce on a deleted ticket
Type: Manual only

Preconditions: The workspace from TC-151-01, and /test-email open on the preview.

Steps:
1. Set ticket #2 to Solved and send another reply on it, choosing Solved as its status. Wait for its tick.
2. Delete the ticket. On /test-email, bounce the last reply on ticket 2.
3. Restore the ticket with Undo.

Expected: Step 2 says the reply couldn't be delivered. Step 3: the reply has the red mark, which says "Couldn't be delivered to
<the customer's address>"; the ticket is still Solved, and its history has only the deleted and restored lines after the reply.

## TC-151-03 — With a screen reader, and in dark mode
Type: Manual only

Preconditions: As TC-151-01 up to step 3, with a new ticket, and VoiceOver on.

Steps:
1. Put the cursor in the reply box of the open ticket. In the second window, bounce its last reply, and go back to the
   first window. Wait without pressing anything.
2. Hover over the reply's mark, in light and dark mode, and in a window about 375 px wide.

Expected: Step 1: VoiceOver says "Couldn't be delivered to <the customer's address>" and "A reply couldn't be delivered, so
status changed from Pending to Open", and the cursor stays in the reply box. Step 2: the icon and words are easy to read,
and a long address wraps.

## TC-151-04 — A real bounce on the live site
Type: Manual only

Preconditions: The live site, after the webhook in Resend has "email.bounced" and "email.suppressed" switched on. A verified
workspace there. An address that doesn't exist, on a domain that does: qa-nobody-{N} at Gmail, say.

Steps:
1. Create a ticket for that address, send a reply, and leave the ticket open.
2. Once it has bounced, send a second reply on it.

Expected: Step 1: within a few minutes the reply's tick turns into the red exclamation mark, and the ticket
from Pending to Open. Step 2: the same happens to the second reply, though Resend no longer sends to that address.
