# Let the app send from businesses' own domains (#206)

For the owner, once, **before merging #206**, and after [#205's guide](205-own-domains.md). About two minutes. Why Amazon:
[ADR 0008](../adr/0008-amazon-for-email-and-files.md).

Emails to a business's customers now come from its own address, such as `support@acme.com`, once its domain is verified. The access key may only send
from our own mail domains so far. Without this, every email from a business's own address says "Not sent".

**The live site keeps sending through Resend** until go-live, and nothing here changes that.

## 1. The access key's right to send

IAM isn't in a region: this is done once, for London and Frankfurt together.

1. Open <https://console.aws.amazon.com/iam/> → Policies → Create policy → **JSON**.
2. Paste this, with your 12 digits in place of each `ACCOUNT` (four times). Next.

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Sid": "SendFromOwnDomains",
         "Effect": "Allow",
         "Action": "ses:SendEmail",
         "Resource": ["arn:aws:ses:eu-west-2:ACCOUNT:identity/*", "arn:aws:ses:eu-central-1:ACCOUNT:identity/*"],
         "Condition": { "StringEquals": { "aws:ResourceTag/Purpose": "An own domain that a business added in ChatNow" } }
       },
       {
         "Sid": "HearWhatBecameOfThem",
         "Effect": "Allow",
         "Action": "ses:SendEmail",
         "Resource": ["arn:aws:ses:eu-west-2:ACCOUNT:configuration-set/chatnow", "arn:aws:ses:eu-central-1:ACCOUNT:configuration-set/chatnow"]
       }
     ]
   }
   ```

3. Fill in the last page, then Create policy:
   - Policy name: `chatnow-send-from-own-domains`
   - Description, which can't be changed later: `Lets the app send email from the domains that businesses add`
   - Tags: `Project` is `ChatNow`, `Environment` is `shared`, `Purpose` is `Lets the app send email from the domains that businesses add`
4. Users → `chatnow-app` → Add permissions → Add permissions → **Attach policies directly** → tick `chatnow-send-from-own-domains` → Next → Add permissions.

It is a policy of its own, not an inline one: Amazon allows a user [2,048 characters of inline policies in all](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_iam-quotas.html),
which the app's would pass. If you added it as an inline policy before, do the steps above first, then remove the inline one.

It lets the app send only from domains that the app added for a business, never from any other. What it may send from our own mail domains stays as it is
(`chatnow-send-email`). The template for the app's access (#284) is to take this policy in, with the one from #205.

Nothing has to be set for each domain: every email from one names the configuration set `chatnow`, so that Amazon tells the app when it is
delivered or bounces ([the guide for that](190-amazon-bounces.md)).

Then follow TC-206-02 on the preview.

## If an email from a business's own address isn't sent

The reply says "Not sent", and Vercel's log has a line that starts "Email to a customer not sent", with Amazon's reason.

- **AccessDenied**: part 1. Check the 12 digits, and that the Purpose is copied exactly. The tag is on each domain: SES → Identities → the domain → Tags.
- **The configuration set doesn't exist**: it is missing in that region. [`aws/email-and-files.yaml`](../../aws/email-and-files.yaml) makes it.
- **The domain isn't verified**: its DNS records are gone. The email still goes, from the helpdesk's own address, and the owner is told (#207).
- **The domain isn't in SES → Identities at all**, as someone deleted it there: Amazon may say AccessDenied for that too. "Check now" in Settings, Email
  adds it again.
