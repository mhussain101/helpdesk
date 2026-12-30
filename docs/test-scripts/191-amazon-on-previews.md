# #191 Amazon works end to end on previews
Release: R3 · Requirements: baseline §1l (Amazon for email and files), ADR-0008

ChatNow goes live with Amazon for email, both ways. Until go-live the live site stays on Resend, free, and Amazon is tried out
on previews. The setting `MAIL_SERVICE` picks the service, with no change of code. On a preview every workspace's address names
its data region, <subdomain>@uk.mail.chatnow.help or <subdomain>@eu.mail.chatnow.help, everywhere it is shown or used. On the live
site it is <subdomain>@mail.chatnow.help, as before.

The real emails are in TC-188-02 (sending), TC-189-02 (receiving) and TC-190-02 (bounces). Do those first.

The integration tests cover the rest: the address in Settings, on every email to customers and in the "subdomain changed"
email; an old regional address for its 90 days, to the moment; and, under each service, the other's addresses reaching nobody.

## TC-191-01 — On Resend, each workspace receives and answers at its one address
Type: Playwright
Playwright: while Resend is in use, a UK and an EU workspace each receive and answer at their one address, and not at Amazon's regional one

Preconditions: The live site. A verified workspace in "UK (London)" and one in "EU (Frankfurt)", with subdomains qa-r{N}-tc19101uk and
qa-r{N}-tc19101eu. A customer's mailbox that you don't sign in with. The test uses /test-email, which the live site doesn't have.

Steps:
1. From the customer's mailbox, email qa-r{N}-tc19101uk@uk.mail.chatnow.help with Subject `Where is my parcel`.
2. From the same mailbox, email qa-r{N}-tc19101uk@mail.chatnow.help with the same Subject.
3. In the UK workspace, open the ticket "Where is my parcel" and reply `It's on its way.`
4. In the customer's mailbox, press Reply on that reply, write `Thank you, it came.` and send. Reload the ticket.
5. Do steps 1 to 4 again with the EU workspace: qa-r{N}-tc19101eu@eu.mail.chatnow.help in step 1 and
   qa-r{N}-tc19101eu@mail.chatnow.help in step 2.

Expected: Step 1 makes no ticket. Step 2 makes one, and its receipt comes from qa-r{N}-tc19101uk@mail.chatnow.help. Step 3: the reply
comes from the same address. Step 4: "Thank you, it came." is on the same ticket. Step 5 is the same, from
qa-r{N}-tc19101eu@mail.chatnow.help.

## TC-191-02 — On Amazon, the regional address follows a change of subdomain
Type: Manual only

Preconditions: A preview that Amazon calls (docs/runbooks/189-amazon-receiving.md), with TC-188-02, TC-189-02 and TC-190-02 done, and their two workspaces on it:
qa-r{N}-tc18802uk (UK) and qa-r{N}-tc18802eu (EU). A mailbox on Gmail that you don't sign in with.

Steps:
1. In the UK workspace, open Settings, Email. Click "Copy" beside the address and paste it somewhere.
2. In a private window, open the preview's address with /test-email at the end. As To type qa-r{N}-tc18802uk@mail.chatnow.help,
   with no "uk" after the @, and click "Send".
3. In the UK workspace, open Settings, Workspace. Click "Change subdomain", type `qa-r{N}-tc18802ukb` and your password, and click
   "Change subdomain". Open the email about it in your own mailbox. Sign in again.
4. Open Settings, Email.
5. From Gmail, email the old address, qa-r{N}-tc18802uk@uk.mail.chatnow.help, with Subject `To the old address`. Wait a minute, then
   reload the inbox.
6. In a second private window, do steps 1 to 5 again with the EU workspace, with `qa-r{N}-tc18802eub` and "eu" in place of "uk" in each address.

Expected: Step 1 pastes qa-r{N}-tc18802uk@uk.mail.chatnow.help. Step 2 says "Dropped: no workspace has that
address, or From has no email address. Nothing was made or sent." Step 3: the email says "Your helpdesk's email
address is now qa-r{N}-tc18802ukb@uk.mail.chatnow.help. The old one keeps receiving for 90 days." Step 4 shows that new address. Step 5
makes a ticket, and its receipt in Gmail comes from the new address. Step 6 is the same, with addresses ending
"@eu.mail.chatnow.help".
