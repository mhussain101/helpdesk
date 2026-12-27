# #189 Emails come in through Amazon, and spam and viruses are held
Release: R3 · Requirements: EML-01, EML-02, EML-04, baseline §1l (Amazon for email and files), ADR-0008

ChatNow can now receive through Amazon as well as through Resend; the setting `MAIL_SERVICE` picks one for both ways. With
Amazon, a UK workspace receives at <subdomain>@uk.mail.chatnow.help only and an EU one at <subdomain>@eu.mail.chatnow.help only.
An email that Amazon judges to carry a virus waits under **Held** for 14 days as "May contain a virus", and one it judges spam
as "Looks like spam". These come before every other reason, the virus first. **Make a ticket** recovers a mistake.

The live site stays on Resend, which gives no such verdicts, so nothing changes there yet.

The integration tests cover the rest: emails in the formats of Gmail, Apple Mail and Outlook; a forged, old or foreign notice
refused; an address at the other region's domain reaching no workspace; a reply joining its ticket; the same email twice; and
both verdicts on one email.

## TC-189-01 — An email with a virus and one that looks like spam are held, and each can be made a ticket
Type: Playwright
Playwright: an email that may contain a virus and one that looks like spam are held, and each can be made a ticket

Preconditions: A verified account at qa+r{N}-tc18901@<test mailbox> with workspace name and subdomain qa-r{N}-tc18901, on a
preview. The customer's address below is made up.

Steps:
1. In a second tab, open the preview's address with /test-email at the end. As From type `Tom Baker <tom.tc18901@example.com>`,
   with the < and >; as To, qa-r{N}-tc18901@mail.chatnow.help; as Subject `Your invoice`; as Message `Please have a look.`
   Choose "May contain a virus" as "Kind of email" and click "Send".
2. Click "Start a new email". Send the same with Subject `Cheap watches` and "Looks like spam" as "Kind of email".
3. In the first tab, reload the inbox, click "Status: All" and choose Held.
4. Click "Make a ticket" on the row Your invoice, then on the row Cheap watches.

Expected: Step 1 says "Held in qa-r{N}-tc18901: May contain a virus. Nothing was sent." and step 2 the same with "Looks like
spam". Step 3 shows two rows, Cheap watches first, each with its reason and "Deleted for good in 14 days". Step 4 opens ticket
#2, "Your invoice", then ticket #3, "Cheap watches", each "by email", and Held is empty.

## TC-189-02 — Real emails in through Amazon, to London and to Frankfurt
Type: Manual only

Preconditions: The Vercel preview of #191's PR, after docs/runbooks/189-amazon-receiving.md, and the two workspaces from
TC-188-02 on it: qa-r{N}-tc18802uk (UK) and qa-r{N}-tc18802eu (EU). Mailboxes on Gmail, Outlook and an iPhone or Mac's Mail
app, none of them an address you sign in with. While Amazon hasn't approved a region yet, all of them must be verified there.

Steps:
1. From each mailbox, email qa-r{N}-tc18802uk@uk.mail.chatnow.help with a subject and a few lines of text.
2. In the UK workspace, open each ticket and reply `Got it.` Then answer that reply from each mailbox.
3. From one mailbox, email qa-r{N}-tc18802eu@eu.mail.chatnow.help.
4. From the same mailbox, email qa-r{N}-tc18802uk@eu.mail.chatnow.help, the UK workspace at the EU domain.
5. In Amazon's console, open S3 in London, the store whose name starts "chatnow-store" and its folder "incoming-email". Then
   its Management tab.

Expected: Step 1: each email is a ticket within a minute, with its sender's name, subject and text, and its sender gets the
receipt. Step 2: each answer joins its own ticket. Step 3: a ticket in the EU
workspace. Step 4: no ticket in either workspace, and no answer. Step 5: one file for each email to London, and the rule
"delete-raw-emails-after-7-days" is enabled.
