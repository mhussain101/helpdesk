# A business's own support addresses and domain (3b)

Current rules only. The tag in square brackets is the section of the old baseline a rule came from; where it came
from and what it replaced: `docs/requirements/archive/`.

## Names

- **Support address**: one of the business's own addresses that forwards in (`support@acme.com`), up to 5. **Reply
  address**: the one support address replies come from. **Own domain**: never "custom domain" or "sending domain". [§1l]

## Support addresses

- In Settings, Email, the owner or an admin adds a support address and is told to forward its mail to the built-in
  address. "Send test email" reports whether the forward arrived. [§1k]
- **Which one a customer wrote to** is always recorded, and shown on the ticket's first message ("By email to
  billing@acme.com") only when the workspace has more than one support address. [§1l]
- **When an address is taken**: an address belongs to a helpdesk once its forwarding test has passed there. Until then
  another helpdesk may add it too, and the first to pass gets it: nobody can block an address that isn't theirs. The other
  is told "Another helpdesk already uses that address" when it adds it or sends a test. [owner, 28 Dec 2026, #203]
- **Forwarding isn't tested again by itself** after it passed. "Send test email" stays available, up to **20 test emails a
  day per workspace** (UTC's day), apart from the limits on emails to customers; nothing more is sent to an address while
  its test is being watched for, also if it is removed and added again. A record of each test is kept for 30 days. [§1l; owner, 28 Dec 2026, #203]
- **What counts as a test**: an email with the code of a test that this helpdesk sent, while its record is kept. It makes no
  ticket and isn't held, whoever it is from. Any other email with a code, such as a customer asking about another helpdesk's
  test, is handled like any email. [owner, 29 Dec 2026, #203]
- Mail sent from a support address is held as "From one of your own addresses". A support address can be at any
  provider, `gmail.com` included; only the reply address needs the own domain. [§1l]
- "Send test email" watches for 2 minutes. A test that arrives later still passes. [§1l]
- When a business sets Gmail or Google Workspace to forward its support address, Google first sends a confirmation email
  with a code to the built-in address. It is **caught and shown in Settings, Email, beside the address**, never made a
  ticket or held. Microsoft 365 sends none. [§1l]
- **What counts as Google's email** (#204): one from Google's own address for these, with a code and a link that leads to Gmail. A
  second one for an address replaces the first. One for an address that isn't listed is dropped. Any other email is handled like
  any email, so nobody can put a link of their own in Settings.
- The one address replies come from must be on the verified domain **and** have passed the forwarding test, or
  customers' answers would vanish into the old mailbox. [§1k]
- **The reply address is chosen by itself**: the first support address at the verified domain that passes its test
  becomes the reply address at once. With several, the owner switches with "Use for replies". [§1l]
- **A dialog asks first** before the own domain is removed, and before the support address that is the reply address is
  removed. Removing any other support address asks nothing. [§1l]

## The own domain

- A section of Settings, Email, where the owner or an admin enters the domain, sees the DNS records to add, and presses
  "Check now". One domain per workspace. Whether a paying business must do this is a Go-live question. [§1k]
- **Three states**: (1) no own domain: emails go from the built-in address, 100 a day. (2) The domain is verified but no
  tested reply address is on it: still the built-in address and 100 a day, and Settings says what is missing. (3) Both:
  every email to customers (confirm, receipt, reply, "ask for details") goes from the reply address. Emails to staff
  stay from ChatNow. [§1l]
- **In place of the 100 a day**: a safety ceiling of **1,000 agent emails a day**, since every workspace shares one mail
  account. Settings mentions it only when a business nears it. The 200 a day for confirm emails and receipts stay,
  whatever the domain. [§1l]
- **A half-finished setup**: a domain not verified after 7 days is removed, and its owner is emailed. Amazon has room
  for 10,000 domains, so there is no "no room" case. [§1l] The daily job looks once more first: it waits a day when it can't, and gives one
  day more when all 3 records are there. Once verified, a domain is never removed by itself. [owner, 29 Dec 2026, #205]
- **Whose a domain is**: one helpdesk's from the moment it is added, as Amazon's 3 records can't show which of two helpdesks proved
  it. So that nobody can keep a business from its own domain by adding it again and again, the helpdesk that didn't prove it within the 7
  days waits **7 days** to add it again; any other can at once. Removing it by hand and adding it again goes on with the same 7 days.
  [owner, 29 Dec 2026, #205]
- **Which domains**: a domain or a subdomain is accepted (`acme.com` or `help.acme.com`); the reply address must be at
  exactly the domain that was verified; free mail domains such as `gmail.com` are refused, and so is a domain another
  workspace has. The business's own mail stays where it is: the records only say that ChatNow's mail service may send
  for the domain. [§1l]
- **Checking**: "Check now" shows each record as found or not found, and the page updates by itself while the check
  runs. When a verified domain stops being verified, sending falls back to the built-in address at once, and comes back
  by itself when the records return. The owner gets one email when it breaks and one when it works again. The daily job
  checks too. [§1l]
- **DNS records**: the business adds the 3 that prove the domain, and no more. If the domain has no DMARC record,
  Settings says so as advice and never blocks. [§1l]
- **When a verified domain breaks** (its DNS records are removed), sending falls back to the built-in address with its
  daily limit, the owner is emailed, and Settings shows which record is missing. An email that Amazon refuses because of it, or that was
  already on its way, still goes that day when 100 have gone; the next is held to 100 [owner, 29 Dec 2026, #207]. The owner or an admin can also remove
  the domain on purpose, with the same result. [§1k]

## Wording: support addresses

- Examples use the UK workspace Acme (`acme@uk.mail.chatnow.help`, sender name "Acme Support", own domain `acme.com`,
  support addresses `support@acme.com` and `billing@acme.com`), the owner Priya Shah, the customer Tom Baker
  (`tom@example.com`), the CCs Sam Lee and Ana Diaz, and ticket #101, "Where is my parcel". A file's size is written
  "300 KB", "2.4 MB", "18 MB". [§1l]
- **Which address a customer wrote to**, on the first message when the helpdesk has more than one support address: "By
  email to billing@acme.com". [§1l]
- **Settings, Email: support addresses**: the heading "Your own support addresses"; "Forward your own addresses, like
  support@acme.com, to **acme@uk.mail.chatnow.help** and email sent to them becomes a ticket. Up to 5."; the field
  "Support address" with "Add address". Each address has "Send test email" and "Remove", and one of: "Not tested yet";
  "Waiting for the test email. This can take 2 minutes."; "Forwarding works · tested 26 Dec 2026, 14:02"; "The test
  email didn't arrive", with "It didn't arrive within 2 minutes. Check the forwarding, then send it again. If it arrives
  later, this changes by itself." Under one just added: "In your email provider, forward support@acme.com to
  acme@uk.mail.chatnow.help. Then press Send test email." Errors: "Enter a valid email address", "You've already added
  that address", "That's your helpdesk's own address", "Another helpdesk already uses that address", "You can add at
  most 5 support addresses. Remove one first." [§1l]
- **The test email**, from ChatNow: subject "ChatNow forwarding test"; body "This is a test email from ChatNow to check that
  support@acme.com forwards to your helpdesk. You don't need to do anything." then "Test code:" and the code. Past the day's
  20: "You've sent 20 test emails today. You can send more tomorrow." [owner, 28 Dec 2026, #203]
- **Google's code**, under its address: "Google sent a code to confirm forwarding from billing@acme.com: **482 913
  075**", then "Enter it in Gmail's forwarding settings, or open Google's confirmation link. Then send a test email.",
  "open Google's confirmation link" being the link. [§1l]
- **The reply address**: the pill "Reply address" on the one in use; "Use for replies" on each other tested address at
  the verified domain. After pressing it: "Your emails to customers now come from **billing@acme.com**." [§1l]
- **Remove, on the reply address**, a dialog: "Remove support@acme.com?" / "It's your reply address. Your emails to
  customers will come from billing@acme.com instead, and email sent to support@acme.com will no longer become a ticket."
  / "Remove address" / "Cancel". When no other tested address is at the domain: "It's your reply address. Your emails to
  customers will come from acme@uk.mail.chatnow.help again, at most 100 a day, and email sent to support@acme.com will
  no longer become a ticket." [§1l]

## Wording: the own domain

- **Settings, Email: the own domain**: the heading "Send from your own domain"; "Your emails to customers come from
  **acme@uk.mail.chatnow.help**. To send them from your own address, like support@acme.com, show that the domain is
  yours."; the field "Your domain" with the help "For example acme.com or help.acme.com." and "Add domain". Errors:
  "Enter a domain, like acme.com", "That isn't a domain. Enter it like acme.com", "Free email domains like gmail.com
  can't be used. Enter a domain your business owns.", "Another helpdesk already uses that domain". [§1l]
  While it waits: "acme.com wasn't verified within 7 days. You can add it again in 3 days." ("in 1 day") [#205]
- **A domain being set up**: the pill "Not verified yet", and "Remove domain". "Add these 3 records where you manage
  acme.com's DNS, then press Check now. They only say that ChatNow's mail service may send for acme.com: your own email
  stays where it is." The table's columns are "Type", "Name" and "Value", with "Copy name" and "Copy value" ("Copied"
  for 2 seconds) and each record "Found" or "Not found". "Check now", "Checking" while it runs, with "This page updates
  by itself." Then "Last checked 26 Dec 2026, 14:05. New records can take up to an hour to show." No DMARC record:
  "acme.com has no DMARC record. Your emails are still sent, but mail providers trust a domain more when it has one.
  Whoever manages your DNS can add it." Last: "A domain that isn't verified within 7 days is removed. 5 days left." ("1
  day left.") [§1l]
- **A verified domain**: the pill "Verified"; when Check now finds all three, "acme.com is verified." With no tested
  address at it yet: "**One step left.** Add a support address at acme.com and send it a test email. Until then your
  emails to customers come from acme@uk.mail.chatnow.help." With a reply address: "Your emails to customers come from
  **support@acme.com**." and "Last checked 26 Dec 2026, 03:00. All 3 records found." [§1l]
- **A verified domain that breaks**: the pill "Not verified", and "acme.com is no longer verified, so your emails to
  customers come from acme@uk.mail.chatnow.help, at most 100 a day. Put back the records marked Not found and it works
  again by itself." [§1l]
- **Remove domain**, a dialog: "Remove acme.com?" / "Your emails to customers will come from acme@uk.mail.chatnow.help
  again, at most 100 a day. Your support addresses stay, and customers can still write to them." / "Remove domain" /
  "Cancel". While either Remove dialog runs, its button reads "Removing". [§1l]
- **The daily limit with a reply address in use**: nothing is shown until 800 of the day's 1,000 are used; from then,
  "You can email customers 1,000 times a day. **850 used today.**" The reply box and a reply's line say "1,000" where
  they said "100". [§1l]
- **Emails to the owner about the domain**, from ChatNow. It broke: subject "acme.com is no longer verified for Acme's
  helpdesk"; "ChatNow can no longer send email as acme.com, because its DNS records have changed." then "Until they are
  back, Acme's emails to customers come from acme@uk.mail.chatnow.help, at most 100 a day. Settings shows which record
  is missing."; the button "Open email settings". It works again: subject "acme.com is verified again"; "Acme's emails
  to customers come from support@acme.com again."; or, with no reply address, "To send Acme's emails to customers from it, add a
  support address at acme.com and send it a test email." and the button "Open email settings" [owner, 29 Dec 2026, #207]. Removed after 7 days: subject "acme.com was removed from Acme's
  helpdesk"; "acme.com wasn't verified within 7 days, so we removed it. Acme's emails to customers still come from
  acme@uk.mail.chatnow.help." then "You can add it again after 7 days."; the button "Open email settings". [§1l; owner, 29 Dec 2026, #205]
- Browser tab titles for customers' pages: "Your details · Acme", "Details saved · Acme", "This link no longer works ·
  Acme". [§1l]
