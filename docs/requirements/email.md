# Email in and out

Current rules only. The tag in square brackets is the section of the old baseline a rule came from; where it came
from and what it replaced: `docs/requirements/archive/`.

## The mail service

- **Amazon SES** is the mail service ChatNow goes live with, for sending and receiving (ADR-0008). Until go-live the
  live site stays on Resend, the free stand-in. The setting `MAIL_SERVICE` picks the service with no change of code:
  previews run on Amazon; the live site leaves it empty, which means Resend and `acme@mail.chatnow.help`. Resend's code
  is removed after the switch, which is go-live. [§1l]
- Resend sends from Ireland but keeps account data, email details and logs in the United States. That is why email moves
  to Amazon. [§1k, §1l]
- **Why**: about $0.10 per 1,000 emails each way with no monthly fee (Resend Pro: $20 a month, 10 domains); 10,000 own
  domains at no charge each; it sends and receives in London and Frankfurt; a bounce names each address that failed;
  every incoming email has a spam and a virus verdict. [§1l]
- **What it costs us**: Amazon must approve the account before it emails strangers (first answer within 96 hours); it
  hands over each email raw, so ChatNow reads emails itself, with one new library; and Amazon gives **no written
  promise** that email is handled only in the chosen region. The stored copy sits where we choose. [§1l]
- **Each workspace's email goes through Amazon in its own data region**: Frankfurt for an EU workspace, London for a UK
  one, for sending, receiving and Amazon's raw copy. An own domain is verified in that region. Amazon approves each
  region separately, so the owner asks twice. A domain's incoming email has one home, so UK and EU workspaces have
  built-in addresses at different mail domains. [§1l]
- **Amazon's raw copy of an incoming email is deleted after 7 days**: long enough to recover email if something of ours
  breaks. [§1l]
- **Vercel stays on the Hobby plan until go-live.** Its scheduled jobs run once a day at most, so nothing may need a job
  that runs more often. [§1k]
- **Amazon sends each email only from the workspace's own region**: its default, which may use its servers in other
  regions, is switched off (from #285). We pay per email, with no plan. [#249]

## Addresses

- Every workspace has a **built-in address** from the moment it is verified, and email sent to it becomes a ticket. On
  Amazon it names the region: `acme@eu.mail.chatnow.help` or `acme@uk.mail.chatnow.help`. On the live site until go-live
  it is `acme@mail.chatnow.help`. It follows a change of subdomain, and the old one keeps receiving for the same 90
  days. [§1k, §1l]
- **`mail.chatnow.help` stops receiving for everyone at the switch**, EU workspaces included, with no 90 days. [§1l]
- **ChatNow's own emails come from `chatnow.help`**, as now (`accounts@chatnow.help`), with no region in the address.
  Emails to staff about tickets carry the customer's message, so they go through the workspace's own region; sign-in
  emails go through *the login's own region, where the logins now are (§1m)*. [§1l]

## How many emails

- A new workspace's emails to customers go from its built-in address at once: "Acme Support <acme@mail.chatnow.help>".
  Until the business verifies its own domain, a workspace can send at most **100 customer emails a day**. [§1k]
- The 100 counts only emails an agent causes: public replies and "ask for details". Automatic ones, the confirm email
  and the receipt, have their own limit of **200 a day** per workspace. Past the 200, a form request is held with no
  confirm email, and an emailed ticket is still made but gets no receipt. Both counts start again at midnight UTC,
  whatever the workspace's timezone. "37 used today" in Settings counts the replies. [§1k]

## Counting each workspace's emails

- Each workspace's database keeps daily totals (UTC) of its emails: sent (to customers, to staff about tickets, and
  account emails), received, and bounced. Numbers only, never an address, a name or a subject. They stay when tickets
  are deleted. [#249]
- **Each address counts as one**, Cc's included, as in the daily limit and Amazon's bill. Emails sent before a workspace
  exists, and "Forgot your subdomain?", are in no workspace's totals. [#249]
- **Sent** includes the forwarding tests of support addresses, which have a count of their own. [#287]
- **Received** counts an email once for each workspace that takes it in, held ones included, however often it is delivered. A
  forwarding test that comes back, and Google's confirmation code, count when they change something in Settings.
  **Bounced** counts each address once, whether the email was to a customer, to staff or a forwarding test. [#287]
- Emails to staff and forwarding tests all come from ChatNow's one address, so to tell whose one was that bounced, the region
  database keeps the mail service's ID for each with its workspace, and no address, until it bounces or for 30 days. [#287]
- **Only the operator sees them**, by month, on the operator dashboard at go-live
  ([`later/releases.md`](later/releases.md)). Until then a script prints them, beside the size of each
  workspace's files ([the guide](../runbooks/287-email-totals.md)). [#249, #292]
- Files are counted from the workspace's own records too: [`files.md`](files.md). Cost per workspace isn't tracked. [#249]

## What goes out

- **Plain text**: agents write plain text, sent as a simple, tidy email. An incoming email is shown as its text, with
  inline pictures kept as attachments. Formatting waits for Release 5. [§1k]
- **No editable signatures**: a reply ends with the agent's first name and the sender name (§1g). Company and personal
  signatures arrive with editable email wording in Release 7. [§1k]
- To customers: a **receipt** ("we've got your request", with `[#101]`) for a ticket that came from the web form, by
  email or, from 3c, as a new request in the portal (`later/portal.md`), and **every public reply**. No receipt for a
  ticket a staff member types in, and no separate "solved" email. [§1k; owner, 1 Jan 2027, #500]
- To staff: a new ticket and each customer reply email the assignee, or every staff member when the ticket is
  unassigned, but only those who switched it on in "Your details". **The switch is off by default**: ChatNow itself is
  where staff learn about tickets. One switch covers all three emails (new ticket, customer reply, bounce). Until the
  bell exists, the owner can switch the emails on. [§1k]
- **A reply email** holds only the new reply: no earlier messages, since the customer's mail app threads them. Subject
  "Re: <ticket subject> [#101]". It ends with the agent's first name and the sender name. From 3c it also links to the
  request in the portal, unless the portal is switched off (`later/portal.md`). [§1k]
- **When an email can't be handed to Resend**, we try three times within a few seconds. If all three fail, the reply
  shows that it wasn't sent, with a "Send again" button. Retries on a schedule (1, 5, 15, 30 minutes) come back at
  go-live, with Vercel Pro. "Send again" goes to the address the ticket's customer has now, so a corrected address works
  and a ticket moved off the wrong person never emails them. [§1k]
- **ChatNow's own emails** (to staff about a ticket, about an account, and a support address's forwarding test) get the same
  three tries within a few seconds when the mail service doesn't take them. Each carries the standard "automatic" mark, so that
  other mail systems don't answer it and a helpdesk it is forwarded to holds it. The forwarding test alone has no mark, as it
  has to be forwarded. [#457]
- **A bounce** (the address doesn't exist, or the mailbox refuses it): the reply shows that it couldn't be delivered,
  the ticket goes back to Open, and the assignee is emailed as for a customer reply. *(After an address has bounced,
  Resend refuses to send to it and says "suppressed": to us that is a bounce too. On a deleted ticket only the reply's
  line changes: its status, history and updated time stay.)* [§1k]
- **Emails to staff** carry the customer's message in full and an "Open ticket" button, and come from ChatNow itself.
  Replying to one does nothing in Release 3, and the email says so. Nobody is emailed about something they did
  themselves. [§1k]
- An unverified workspace sends no invitation or reply email (D18, D30). [§3 Slice 3]

## Receiving

- **Which ticket an email joins**: first by the email's own reply headers, then by `[#101]` in the subject, and only
  when the sender is that ticket's customer (or, from 3b, one of its CCs). A reply from anyone else, such as a colleague
  the customer forwarded it to, becomes a new ticket from that person, with a history line naming the ticket it
  answered. A reply to a deleted ticket becomes a new ticket. *(A reply to a deleted ticket gets the same history line;
  its number is a link until that ticket is gone for good, then plain text. A new ticket made from a reply loses the
  "Re:" and the other ticket's "[#101]" from its subject, and its sender gets the usual receipt; only a reply that joins
  its ticket gets none. Quoted earlier messages are removed only from an email that answers one of the workspace's
  tickets: any other email, and every forward, is kept whole. Every message a customer sent by email says "By email",
  not only a ticket's first, so that other ways to write in, such as WhatsApp and iMessage, can say theirs later.)*
  [§1k]
- An email never joins a ticket in another workspace (EML-02). [§3 Slice 4]
- **An email to an address no workspace owns** (a mistyped built-in address, or an old one after its 90 days) is dropped
  with no answer: answering strangers would let spammers use ChatNow to send mail to forged senders. [§1k]
- **An email with gaps still becomes a ticket** (every field stays required on the web form, where we can ask): a
  missing sender name becomes the part of the address before the @, a missing subject "(No subject)", an empty message
  "(No message)". The customer's name is otherwise the sender's display name. An email longer than 100,000 characters is
  cut there, with a note saying so. *(The note is "This email was cut at 100,000 characters." An email that has only a
  formatted (HTML) version shows its words as plain text, and "(No message)" is only for one with no words in either. A
  subject past 250 characters is cut to 250, ending "…", and a sender's name past 100 to 100, ending "…"; what was cut
  is written whole at the top of the message, the subject, then the name on the next line, then an empty line.)* [§1k]
- A ticket exists within 10 s of the provider's webhook. [§3 Slice 4]

## Wording: emails to customers

- Examples use the workspace Acme, the sender name "Acme Support", the customer Tom Baker (`tom@example.com`), the agent
  Aisha and ticket #101, "Where is my parcel". [§1k]
- **Receipt**: subject "Where is my parcel [#101]", with "Re: " in front when the ticket came by email. Body: "We've got
  your request and we'll reply by email." then "Your reference is #101. To add anything, reply to this email." Signed
  "Acme Support". [§1k]
- **Reply email**: subject "Re: Where is my parcel [#101]". Body: the reply, then "Aisha" and "Acme Support" on two
  lines. [§1k]
- **"Powered by ChatNow" on emails**: a small last line on the confirm, receipt and reply emails, linking to
  `chatnow.help`: only the word "ChatNow" is the link, and an email's plain-text version writes it on one line, "Powered
  by ChatNow: https://chatnow.help". A switch in Settings, Email turns it off: `Show "Powered by ChatNow" on emails`, on
  by default. The subdomain's page and the web form always show it. Whether switching it off needs the Pro plan is a
  Go-live question, as for the chat widget (§1h). [§1k]

## Wording: what became of a reply's email

- **On the ticket**, beside each public reply's date and time, a mark whose details say one of: "Sending"; "Emailed to
  tom@example.com" (a grey tick); "Delivered to tom@example.com" (the tick turned green: their mail server took it);
  "Not sent"; "Not sent: today's limit of 100 emails is used up"; "Couldn't be delivered to tom@example.com"; "Not
  emailed" (replies from before Release 3, and the sample customer). Only a reply that wasn't sent also has a line under
  it, in the same words, with "Send again". Toasts, gone after 5 seconds, say "Emailed to tom@example.com", "Not sent"
  with its reason, and "Couldn't be delivered to tom@example.com" (several: "… to tom@example.com and sam@example.com");
  none when the tick turns green. Nothing stands under the reply box unless the reply won't be emailed. The first
  message is labelled "By email" or "From the web form". History lines: "Tom Baker replied, so status changed from
  Pending to Open" and "A reply couldn't be delivered, so status changed from Pending to Open". [§1k]
- Under the reply box there is nothing as a rule. When today's 100 are used up: "Today's limit of 100 emails is used up.
  Your reply is saved, and you can send it again tomorrow." On the sample ticket: "Replies to the sample customer aren't
  emailed." [§1k]

## Wording: emails to staff

- **Emails to staff about tickets**. New ticket: subject "New ticket #101: Where is my parcel"; body "Tom Baker
  (tom@example.com) wrote:" then the message. Customer reply: subject "Tom Baker replied on #101: Where is my parcel";
  the same body. Bounce: subject "Your reply on #101 couldn't be delivered"; body `Your reply on #101, "Where is my
  parcel", couldn't be delivered to tom@example.com. Check the address is right. The ticket is Open again.` Each has an
  "Open ticket" button and ends "You can't answer by replying to this email. To stop these emails, open Your details."
  *("The ticket is Open again." is left out when the bounce didn't reopen the ticket, as it was New or already Open. A
  customer with no name is their address, once: "tom@example.com wrote:". "Your details" is plain words, not a link. A
  signed-out staff member who opens a ticket's link, from an email or anywhere else, lands on that ticket once they have
  signed in, not on the inbox.)* [§1k]
- **Emails to staff carry no files**. They list each by name and size: "2 files: photo.jpg (2 MB), invoice.pdf (300 KB).
  Open the ticket to see them." [§1l]
- **Emails to staff** about a message with files end the message with "2 files: lid.jpg (2 MB), invoice.pdf (300 KB).
  Open the ticket to see them." One file: "1 file: lid.jpg (2 MB). Open the ticket to see it." [§1l]
