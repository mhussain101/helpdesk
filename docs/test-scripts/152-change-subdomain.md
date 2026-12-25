# #152 Change the subdomain
Release: R3 · Requirements: baseline §1g, §1k

The owner changes the workspace's subdomain in Settings, Workspace, with their password. It takes effect at once: everyone
is signed out and signs in at the new address, and every staff member is emailed. For 90 days the old subdomain leads to the
same page at the new one, its email address still makes tickets, and nobody else can take it. At most 2 changes in 30 days;
switching back counts.

On a preview every workspace is at the preview's own address, which remembers a subdomain for each browser (see README, "Signing
in"). So there the web address doesn't change: the new subdomain shows in Settings and in the avatar menu.

The integration tests cover the rest: sign-up's rules for the new subdomain; two changes at once; the 90 and the 30 days, to
the moment; an old subdomain given up after 90 days; several staff members, each signed out and emailed; a staff member who
isn't the owner refused; 5 wrong passwords locking the account; and bounces and emails to both addresses at once.

## TC-152-01 — The owner changes the subdomain, the old one keeps leading there, and a third change is refused
Type: Playwright
Playwright: the owner changes the subdomain: everyone signs in at the new one, and the old one keeps leading there

Preconditions: A verified account at qa+r{N}-tc15201@<test mailbox>, with workspace name and subdomain qa-r{N}-tc15201, open in
two browsers (or a normal and a private window), signed in to both. On a preview, a third tab in the second browser for
/test-email.

Steps:
1. In the first browser, open Settings, Workspace. Click "Change subdomain", type `qa-r{N}-tc15201b` and press Escape. Click
   "Change subdomain" again and click "Cancel".
2. Click "Change subdomain". Type your current subdomain, qa-r{N}-tc15201, and wait a second.
3. Replace it with `qa-r{N}-tc15201b` and wait a second. Click "Change subdomain" with no password, then with a wrong one.
4. Type your password and click "Change subdomain". Check your mailbox.
5. In the second browser, reload the page.
6. In a private window, open ChatNow's sign-up page and type qa-r{N}-tc15201 as Subdomain.
7. On a preview, open /test-email. From `Tom Baker <tom.tc15201@example.com>`, send an email to
   qa-r{N}-tc15201@mail.chatnow.help with the Subject `Where is my parcel`.
8. In the first browser, sign in. Open "Your recent sign-ins". Then open the ticket "Where is my parcel" in the inbox.
9. Open Settings, Workspace, and change the subdomain back to qa-r{N}-tc15201. Sign in.
10. Open Settings, Workspace, and click "Change subdomain". Click "Close".

Expected: Step 1: both times the dialog shuts, the subdomain is the same, and the "Change subdomain" button has the focus
ring. Step 2 shows "That's already your subdomain", with no "Available" or "Taken". Step 3 shows "Available" and
"qa-r{N}-tc15201b.chatnow.help is available"; then "Enter your password"; then "That password is wrong", with the subdomain
still filled in. Step 4 opens the sign-in page with "Your subdomain is now qa-r{N}-tc15201b. Sign in to carry on.", on the live
site at qa-r{N}-tc15201b.chatnow.help. The email "qa-r{N}-tc15201's helpdesk has a new address" names you, both subdomains
and the new address qa-r{N}-tc15201b@mail.chatnow.help. Step 5 shows the sign-in page, on the live site at the new address.
Step 6 shows "That subdomain is taken". Step 7 says "Ticket #2 made in qa-r{N}-tc15201." Step 8: the list has "Signed out:
subdomain changed" and, above it, your new sign-in; the ticket is there. Step 9 works as in step 4, the other way round. Step 10
shows only "You've changed the subdomain twice in 30 days. You can change it again on …", with the date 30 days from today, and
"Close".

## TC-152-02 — The old address on a preview, in a browser that remembers it
Type: Manual only

Preconditions: A preview. A verified account at qa+r{N}-tc15202@<test mailbox>, with workspace name and subdomain
qa-r{N}-tc15202. A second browser signed in to it.

Steps:
1. In the first browser, change the subdomain to qa-r{N}-tc15202b.
2. In the second browser, open the preview's address with /contact at the end.
3. In the second browser, open the preview's address with /sign-in at the end, and sign in. Open the avatar menu.

Expected: Step 1 opens the sign-in page with "Your subdomain is now qa-r{N}-tc15202b. Sign in to carry on.", without first asking
for a subdomain. Step 2 shows "Contact qa-r{N}-tc15202". Step 3 opens the inbox, and the menu shows the new subdomain.

## TC-152-03 — The dialog on a phone, in dark mode and with a screen reader
Type: Manual only

Preconditions: A verified account that hasn't changed its subdomain. An iPhone with Safari, and a Mac with VoiceOver.

Steps:
1. On the iPhone, open Settings, Workspace, and tap "Change subdomain". Tap each field. Tap "Cancel".
2. Do the same with the phone in dark mode.
3. On the Mac with VoiceOver on, open the dialog. Type a free subdomain, then `admin`. Press Tab until you have gone round.

Expected: Step 1: the button is under the Subdomain box. The dialog fits the screen with a gap at each side, tapping a field
doesn't zoom the page in, and "Change subdomain" can be reached with the keyboard open. The saved password is offered for "Your
password", never for "New subdomain". Step 2: all text is easy to read and the dialog has a thin edge. Step 3: VoiceOver says
"Change subdomain, dialog", then that the subdomain is available, then the error; Tab never reaches the page behind.

## TC-152-04 — Old links, wrong passwords and a real email on the live site
Type: Manual only

Preconditions: The live site. A verified account at qa+r{N}-tc15204@<test mailbox>, with workspace name and subdomain
qa-r{N}-tc15204. A ticket with a reply emailed to another mailbox you can read, the customer's.

Steps:
1. Change the subdomain to qa-r{N}-tc15204b.
2. Open qa-r{N}-tc15204.chatnow.help/contact.
3. From the customer's mailbox, answer the email that came before the change.
4. Sign in, open the ticket and reply to it. Look at the email that arrives.
5. Open Settings, Workspace, click "Change subdomain", type a free subdomain, and try 5 wrong passwords.
6. Click "Cancel" and open "Your recent sign-ins". Check your mailbox.

Expected: Step 2 opens qa-r{N}-tc15204b.chatnow.help/contact. Step 3: the answer joins the ticket and reopens it. Step 4: the
email comes from qa-r{N}-tc15204b@mail.chatnow.help. Step 5: the fifth try shows "This account is locked for 15 minutes after too
many wrong passwords." Step 6: you are still signed in, the list has five "Wrong password" lines, and the "Your account was
locked" email has arrived.
