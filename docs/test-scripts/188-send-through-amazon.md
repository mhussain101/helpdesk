# #188 Emails go out through Amazon, in the workspace's own region
Release: R3 · Requirements: EML-03, baseline §1l (Amazon for email and files), §1m (Sign-in emails), ADR-0008, ADR-0010

ChatNow can now send through Amazon as well as through Resend. The setting `MAIL_SERVICE` picks one. With Amazon, every
email goes from the data region of the workspace it is about: London for a UK workspace, Frankfurt for an EU one. That is
the confirm email, the receipt, replies, emails to staff about tickets, and ChatNow's own emails (verification, password
reset, account locked, the subdomain reminder, "subdomain changed"). The workspace's address then names its region,
<subdomain>@uk.mail.chatnow.help or <subdomain>@eu.mail.chatnow.help. ChatNow's own emails still come from
accounts@chatnow.help.

The live site stays on Resend, with <subdomain>@mail.chatnow.help, until the switch-over (#191), so nothing changes there.

The integration tests cover the rest: what is handed to Amazon and in which region, from recorded samples; a refusal, which
is tried three times and then says "Not sent" with "Send again"; and every address under each service.

## TC-188-01 — A UK and an EU workspace's emails, with Resend as now
Type: Playwright
Playwright: a UK and an EU workspace's emails are each sent from their own data region, and nothing else about them changes

Preconditions: The live site, or a preview without `MAIL_SERVICE`. Two fresh addresses you can read, one for each workspace, and
an address you can read as the customer. The test also reads which region each email is for, which only the saved emails show.

Steps:
1. Sign up with the first address, subdomain qa-r{N}-tc18801uk and "UK (London)". Open the email, click its link and go
   through "Set up your helpdesk".
2. Click the cog at the bottom of the rail, then "Email".
3. Open the web form, your subdomain's address with /contact at the end, in a private window. Send a request with Subject
   `Where is my parcel` from the customer's address, open the email that arrives and click "Send my request".
4. In the inbox, open the ticket and reply `It's on its way.`
5. Do steps 1 to 4 again with the second address, subdomain qa-r{N}-tc18801eu and "EU (Frankfurt)".

Expected: Step 1: the email is from accounts@chatnow.help. Step 2 shows qa-r{N}-tc18801uk@mail.chatnow.help. Steps 3 and 4:
the confirm email, the receipt and the reply arrive, each from "<workspace name> Support" at that address, and the reply's line says
"Emailed to <the customer's address>". Step 5 is the same, with qa-r{N}-tc18801eu@mail.chatnow.help.

## TC-188-02 — Real emails through Amazon, from London and from Frankfurt
Type: Manual only

Preconditions: The Vercel preview of #189's PR, after parts 1 to 5 of docs/runbooks/188-amazon-email.md. Two fresh addresses, one for each
workspace, and a customer's address, all in Gmail. While Amazon hasn't approved a region yet, all of them must be verified there as
"Email address" identities.

Steps:
1. On the preview, sign up with the first address, subdomain qa-r{N}-tc18802uk and "UK (London)". In Gmail, open the email,
   then ⋮ → "Show original". Then click its link and go through "Set up your helpdesk".
2. Click the cog at the bottom of the rail, then "Email".
3. Click your initials, then "Your details". Turn on "Email me about new tickets and customer replies" and click "Save
   changes".
4. In a private window, open the preview's address with /test-email at the end. Type `Tom Baker <the customer's address>` as
   From, with the < and >; qa-r{N}-tc18802uk@uk.mail.chatnow.help as To; and `Where is my parcel` as Subject. Click "Send".
5. In the inbox, open the ticket and reply `It's on its way.` Wait for the line under it.
6. In the customer's mailbox, open the receipt and the reply, and "Show original" on each. In the workspace's own mailbox, open the
   email about the new ticket and do the same.
7. In a second private window, do steps 1 to 6 again with the second address, subdomain qa-r{N}-tc18802eu, "EU
   (Frankfurt)", and qa-r{N}-tc18802eu@eu.mail.chatnow.help as To.

Expected: Every email arrives, not in spam, and "Show original" says DKIM: PASS. Its Message ID ends
"eu-west-2.amazonses.com" (London) for the UK workspace, and "eu-central-1.amazonses.com" (Frankfurt) for the EU one. Step 1's
email and the one about the new ticket are from accounts@chatnow.help. Step 2 shows qa-r{N}-tc18802uk@uk.mail.chatnow.help. The receipt
and the reply are from "<workspace name> Support" at that address, and the reply's line says "Emailed to <the customer's
address>". In step 7 the address ends "@eu.mail.chatnow.help".
