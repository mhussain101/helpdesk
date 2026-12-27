# #186 What a suspended customer sends is held
Release: R3 · Requirements: EML-04, baseline §1l "Suspending"

Anything new from a suspended customer waits under **Held** for 14 days as "From a suspended customer", and they are sent
nothing: an email, a reply to their own ticket, or a web form request, whose page looks as it does for anyone. **Make a
ticket** lets that one message through and they stay suspended. **Lift suspension** lets through everything still held for
it, oldest first, and says how many. A request they sent before being suspended is held when they open its link, and the
page still says "Request sent".

The integration tests cover the rest: the order of the reasons; a request let through by lifting gets its receipt, and by
Make a ticket none; the sentence for none, one and several; messages held for another reason, or from someone else, left
alone; the days; a customer whose address was changed meanwhile; and a late confirm email not going to a suspended customer.

## TC-186-01 — A suspended customer's email, reply and form request are held, and lifting lets them through
Type: Playwright
Playwright: a suspended customer's email, reply and form request are held, and lifting the suspension lets them through

Preconditions: A verified account at qa+r{N}-tc18601@<test mailbox> with workspace name and subdomain qa-r{N}-tc18601, on
a preview where emails can be sent. A second address you can read, qa+r{N}-tc18601c@<test mailbox>, for the customer.

Steps:
1. In a private window, open the preview's address with /test-email at the end. As From type `Tom Baker <the customer's
   address>`, with the < and >; as To, qa-r{N}-tc18601@mail.chatnow.help; as Subject `Where is my parcel`. Click "Send".
2. In the private window, open the web form: go to the preview's address, click "Sign in", enter qa-r{N}-tc18601 and click
   "Continue", then open the preview's address with /contact at the end. Send a request as Tom Baker with the customer's
   address, Subject `Before` and any message. Don't open the emailed link yet.
3. In the first window, sign in, open "Where is my parcel" and click "Open customer" in the customer panel. Click "Suspend
   customer".
4. In the private window, open the link in the confirm email about Before.
5. Open /test-email there again. From the same address to the same To, send Subject `Cheap watches`. Then click "Start a
   new email" and send Subject `Any news`, Message `Any news on my parcel?`, with 2 as "In reply to ticket #".
6. In the private window, send another request from the web form: the same name and address, Subject `Refund`. Check the
   customer's mailbox.
7. In the first window, click "Inbox", then "Status: All", and choose Held.
8. Click "Make a ticket" on the row Cheap watches.
9. In the customer panel, click "Open customer", then "Lift suspension". Check the customer's mailbox.
10. Click "Inbox", set Status to All, and open "Where is my parcel".

Expected: Step 4: "Request sent" and "We'll reply by email to <the customer's address>.", with no reference and no "One more
thing". Step 5: each says "Held in qa-r{N}-tc18601: From a suspended customer. Nothing was sent." Step 6: "Check your email to
send your request", but no email arrives. Step 7: four rows, Refund first, then Any news, Cheap watches
and Before, each "From a suspended customer" and "Deleted for good in 14 days". Step 8: ticket #3, Cheap
watches, opens; the panel still says "Suspended", and no email arrives. Step 9: a green box says "Suspension lifted. 3 held
messages from Tom Baker are now tickets."; two receipts arrive, for Before and Refund, and none for Any news. Step 10: the
inbox has Before and Refund, Held is empty, and "Where is my parcel" ends with "Any news on my parcel?".

## TC-186-02 — One held message, and the box on a phone and with a screen reader
Type: Manual only

Preconditions: The account from TC-186-01. An iPhone with Safari, and a Mac with VoiceOver.

Steps:
1. Suspend Tom Baker again. From /test-email, send one email from his address.
2. On the phone, choose Held as Status and open the message. Then open his page and tap "Lift suspension".
3. On the Mac, suspend him, send another email from /test-email, and with VoiceOver on press "Lift suspension".

Expected: Step 2: the message says "From a suspended customer"; the green box says "Suspension lifted. 1 held message from Tom
Baker is now a ticket.", is easy to read, and nothing scrolls sideways. Step 3: VoiceOver reads that sentence.
