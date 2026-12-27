# #190 A bounce from Amazon names the address that failed
Release: R3 · Requirements: EML-03, baseline §1l (Amazon for email and files), §1k (Sending)

When an email sent through Amazon bounces for good, the reply's mark says "Couldn't be delivered to <address>" and its ticket goes
back to Open, as with Resend (#151). That includes an email Amazon didn't send because the address had bounced before. A
full mailbox, an out-of-office answer or a failure Amazon can't explain changes nothing. ChatNow now also records each
address that failed, which shows nowhere until replies can have CCs.

The live site stays on Resend, so nothing changes there yet.

The integration tests cover the rest: a forged notice refused; a notice naming two addresses, and one notice for each; the
same notice twice; a temporary failure; and a notice of an email we never sent.

## TC-190-01 — A reply on a solved ticket bounces, and only that ticket comes back
Type: Playwright
Playwright: a reply on a solved ticket that bounces brings that ticket back to Open and names the address, and no other ticket changes

Preconditions: A verified account at qa+r{N}-tc19001@<test mailbox> with workspace name and subdomain qa-r{N}-tc19001, in "UK
(London)", on a preview where replies can be emailed. Two addresses you can read, for two customers.

Steps:
1. In a second tab, open the preview's address with /test-email at the end. As From type the first customer's address; as To,
   qa-r{N}-tc19001@mail.chatnow.help; as Subject `Where is my parcel`. Click "Send".
2. Click "Start a new email". Send the same from the second customer's address, with Subject `Wrong size`.
3. In the first tab, reload the inbox and open "Where is my parcel". Reply `It's sorted.` with "Then set status to" on Solved.
   Wait until it has a tick by its time. Do the same on "Wrong size".
4. In the second tab, go down to "Bounce a reply". Type qa-r{N}-tc19001@mail.chatnow.help as "Workspace's address" and 2 as
   "Bounce the last reply on ticket #", and click "Bounce".
5. In the first tab, open the inbox and reload it. Open "Where is my parcel".

Expected: Step 4 says "The last reply on ticket #2 in qa-r{N}-tc19001 couldn't be delivered to <the first customer's
address>." Step 5: the inbox lists "Where is my parcel" and not "Wrong size". On the ticket, the status is Open, the reply's mark says
"Couldn't be delivered to <the first customer's address>", and the last history line says "A reply couldn't be delivered, so
status changed from Solved to Open".

## TC-190-02 — Real bounces from Amazon, in London and in Frankfurt
Type: Manual only

Preconditions: The Vercel preview of #191's PR, after docs/runbooks/190-amazon-bounces.md, and the two workspaces from
TC-188-02 on it: qa-r{N}-tc18802uk (UK) and qa-r{N}-tc18802eu (EU), with "Email me about new tickets and customer replies" on.
The customers below are Amazon's own test addresses, which don't harm our sending.

Steps:
1. In the UK workspace, click "New ticket". Make one for the customer bounce@simulator.amazonses.com, assigned to you, and
   send a reply on it, leaving Pending as the status. Keep the ticket open for a minute, without reloading.
2. Do the same for suppressionlist@simulator.amazonses.com, which stands for an address that bounced before.
3. Do the same for ooto@simulator.amazonses.com, which answers "out of office".
4. In the EU workspace, do step 1 again.

Expected: Steps 1, 2 and 4: within a minute the reply's tick turns into the red exclamation mark, which names the address,
the ticket goes from Pending to Open with one history line, and you are emailed "Your reply on #… couldn't be delivered".
Step 3: the reply still has its tick and the ticket is still Pending.
