# Send email through Amazon (#188)

For the owner, once. About an hour of clicking, then up to a few days of waiting for Amazon's answer. Why Amazon:
[ADR 0008](../adr/0008-amazon-for-email-and-files.md).

**The live site keeps sending through Resend.** Don't set `MAIL_SERVICE` for Production: addresses at Amazon can't receive
email until the guide for receiving is done too, so a customer's answer would be lost. The live site moves later (#191).

**Not done yet.** The owner moved this setup, and TC-188-02, to #191, as its first step (27 Dec 2026). Until then nothing is sent
through Amazon. The second half is [receiving](189-amazon-receiving.md).

Amazon keeps its two regions apart, so parts 2 and 3 are done twice. The region is picked at the top right of Amazon's console:

| Data region | In Amazon's menu | Domains to verify there |
| --- | --- | --- |
| UK | Europe (London), `eu-west-2` | `uk.mail.chatnow.help` and `chatnow.help` |
| EU | Europe (Frankfurt), `eu-central-1` | `eu.mail.chatnow.help` and `chatnow.help` |

## 1. The account

1. Create an account at <https://aws.amazon.com>. Choose the **paid plan**: a free-plan account closes by itself after 6
   months, or when its credits run out.
2. Turn on two-step sign-in for the account's own login (your name at the top right → Security credentials → MFA).

## 2. The domains (in London, then in Frankfurt)

1. Open <https://console.aws.amazon.com/ses/> and pick the region at the top right.
2. Configuration → Identities → Create identity → **Domain**. Type the first domain from the table. Leave "Use a custom MAIL
   FROM domain" off (the DKIM records prove the email is ours without it), and leave Easy DKIM as it is. Create identity.
3. The page lists 3 CNAME records. Add each one where the DNS of `chatnow.help` is managed. If that place adds
   `chatnow.help` to the name by itself, leave that ending off.
4. Do the same for `chatnow.help`. Its 3 records are different in each region: in the end it has 6. Resend's records
   stay as they are.
5. Wait until both domains say **Verified** in that region. It usually takes minutes, and can take up to 72 hours.

In the end there are four verified domains and 12 new records.

## 3. Approval to email anyone (in London, then in Frankfurt)

Until Amazon approves a region, it only sends to addresses and domains that are verified there. It answers within 96 hours, and may ask
questions first.

1. In the same console: Account dashboard → View Get set up page → **Request production access**.
2. Mail type **Transactional**. Website URL `https://chatnow.help`. Tick the acknowledgement and submit.
3. If Amazon asks what is sent: replies to people who wrote to a business's help desk, receipts for their requests, and sign-in
   emails to staff. No marketing and no lists. An address that bounces is marked on its ticket.

To try TC-188-02 before the approval, add the addresses you'll use as identities of the kind **Email address** in that region,
and click the link Amazon sends to each.

## 4. The access key

The key can send email from our own addresses, and do nothing else.

1. Open <https://console.aws.amazon.com/iam/> → Policies → Create policy → JSON. Paste this, and name it `chatnow-send-email`:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": "ses:SendEmail",
         "Resource": "*",
         "Condition": {
           "StringLike": {
             "ses:FromAddress": ["accounts@chatnow.help", "*@uk.mail.chatnow.help", "*@eu.mail.chatnow.help"]
           }
         }
       }
     ]
   }
   ```

2. Users → Create user `chatnow-app`, without access to the console. Attach the policy `chatnow-send-email` directly.
3. Open the user → Security credentials → Create access key → "Application running outside AWS". Keep the page open for part 5:
   the secret is shown only once. Don't paste it into a chat.

## 5. Vercel, for the preview of #191's PR only

1. The `helpdesk` project → Settings → Environment Variables. Add these three for **Preview**, and pick the branch
   of #191's PR, so other previews stay as they are:

   | Name | Value |
   | --- | --- |
   | `MAIL_SERVICE` | `amazon` |
   | `AMAZON_ACCESS_KEY_ID` | the access key |
   | `AMAZON_SECRET_ACCESS_KEY` | its secret |

2. Check that `EMAIL_FROM` exists for Preview, and that its address is `accounts@chatnow.help`.
3. Redeploy the PR's preview, then follow TC-188-02.

## 6. Before merging #191

1. Add `AMAZON_ACCESS_KEY_ID` and `AMAZON_SECRET_ACCESS_KEY` for **Production** and for all of **Preview**. They do nothing
   until `MAIL_SERVICE` is `amazon`.
2. Leave `MAIL_SERVICE` out of Production.

If an email isn't sent, its reply says "Not sent" and Vercel's log has Amazon's reason: "Email address is not verified" means part
2 or 3 isn't finished in the region it names.
