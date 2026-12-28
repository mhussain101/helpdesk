# #250 What became of a reply's email: a mark by its time, its details, and toasts
Release: R3 · Requirements: EML-03, baseline §1k (Sending)

A public reply has a mark beside its date and time. A clock: it is being sent. A grey tick in a circle: emailed. The tick
turns green once the customer's mail server took it, which doesn't mean they read it. A red circled exclamation mark: it wasn't sent, or
couldn't be delivered. A crossed envelope: it is never emailed. Hovering over the mark, tapping it or reaching it with Tab
says so in words. A toast at the top says "Emailed to …", "Not sent" or "Couldn't be delivered to …", and goes after 5
seconds. Only a reply that wasn't sent keeps a line under it, with **Send again**. Nothing shows under **Send reply** unless
the reply won't be emailed.

The mail service calls the live site only, and #191's kind of preview. On any other the page /test-email stands in for it,
with its forms "Deliver a reply" and "Bounce a reply".

The integration tests cover the rest: a forged notice refused; the same notice twice, also at once; a notice of an email we
never sent, or of another workspace's; one that comes before the email's ID is saved; a delivery before and after a bounce.

## TC-250-01 — A reply's tick turns green once it is delivered, and red if it then bounces
Type: Playwright
Playwright: a reply's mark goes from emailed to delivered to undelivered without a reload, its details say so, and toasts come and go

Preconditions: A verified account at qa+r{N}-tc25001@<test mailbox> with workspace name and subdomain qa-r{N}-tc25001, on a
preview where replies can be emailed. An address you can read, for the customer. A computer browser about 1280 px wide.

Steps:
1. Sign in. Create a ticket for the customer's address (Customer name Tom Baker) with Subject `Where is my parcel` and any
   message. Look under "Send reply".
2. Send the reply `It's on its way.` Watch the top of the window and the reply for ten seconds.
3. Hover over the mark beside the reply's date and time. Press Escape.
4. In a second window, open the preview's address with /test-email at the end. Go down to "Deliver a reply". Type the
   address in Settings, Email as "Address of the workspace" and 2 as "Deliver the last reply on ticket #". Click "Deliver".
5. Go back to the first window. Wait up to a minute, without reloading, then press Tab until you reach the mark.
6. In the second window, go down to "Bounce a reply". Type the same address and number, and click "Bounce". Go back to the
   first window, wait again, and hover over the mark.

Expected: Step 1: nothing is under the button. Step 2: a toast says "Emailed to <the customer's address>" and goes after 5
seconds; the mark is a grey tick in a circle, and there is no line under the reply. Step 3: a small box says "Emailed to
<the customer's address>"; Escape shuts it. Step 4 says "The last reply on ticket #2 in qa-r{N}-tc25001 was delivered to
<the customer's address>." Step 5: the tick is green, no toast came, and the box says "Delivered to <the customer's
address>". Step 6: a toast says "Couldn't be delivered to <the customer's address>" and goes after 5 seconds; the mark is
a red circled exclamation mark and its box says the same; there is no "Send again", and the status is Open.

## TC-250-02 — Real deliveries from Amazon, in London and in Frankfurt
Type: Manual only

Preconditions: A preview that Amazon calls (docs/runbooks/189-amazon-receiving.md), after part 3 of
docs/runbooks/190-amazon-bounces.md, and the two workspaces from TC-188-02 on it: qa-r{N}-tc18802uk (UK) and
qa-r{N}-tc18802eu (EU).

Steps:
1. In the UK workspace, make a ticket for the customer success@simulator.amazonses.com, Amazon's own test address, and send
   a reply on it. Keep the ticket open for a minute, without reloading.
2. Do the same for an address of your own, and check its mailbox.
3. Do the same for bounce@simulator.amazonses.com.
4. In the EU workspace, do step 1 again.

Expected: Steps 1, 2 and 4: the tick is grey, then green within a minute. Step 2: the email is there. Step 3: the mark turns
into the red exclamation mark, never green.

## TC-250-03 — On a phone, in dark mode and with a screen reader
Type: Manual only

Preconditions: The ticket from TC-250-01. An iPhone or an Android phone, and a Mac with VoiceOver.

Steps:
1. On the phone, in light and in dark mode, open the ticket. Tap the mark, then tap somewhere else. Send a reply.
2. On the Mac, with VoiceOver on, send a reply and wait. Then Tab to its mark.

Expected: Step 1: the mark is easy to tap, its box stays inside the message with the whole address readable, and shuts; the
toast is easy to read, and nothing scrolls sideways. Step 2: VoiceOver says "Emailed to <the customer's address>" by itself,
the cursor stays where it was, and at the mark it says the same words.
