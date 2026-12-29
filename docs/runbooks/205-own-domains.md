# Let the app add businesses' own domains in Amazon (#205)

For the owner, once, **before merging #205**. About three minutes. Why Amazon:
[ADR 0008](../adr/0008-amazon-for-email-and-files.md).

A business adds its own domain in Settings, Email. The app registers it with Amazon, which gives the 3 DNS records that prove it, and
later asks Amazon whether it is verified. For that the access key needs four more rights. Without them, "Add domain" says "We couldn't add
the domain. Try again in a moment."

**The live site doesn't have this part of Settings** until go-live, when `MAIL_SERVICE` becomes `amazon` there.

## 1. The access key's rights

IAM isn't in a region: this is done once, for London and Frankfurt together.

1. Open <https://console.aws.amazon.com/iam/> → Policies → Create policy → **JSON**.
2. Paste this, with your 12 digits in place of each `ACCOUNT` (eight times). Next.

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Sid": "AddOwnDomains",
         "Effect": "Allow",
         "Action": ["ses:CreateEmailIdentity", "ses:TagResource"],
         "Resource": ["arn:aws:ses:eu-west-2:ACCOUNT:identity/*", "arn:aws:ses:eu-central-1:ACCOUNT:identity/*"],
         "Condition": { "StringEquals": { "aws:RequestTag/Purpose": "An own domain that a business added in ChatNow" } }
       },
       {
         "Sid": "ReadDomains",
         "Effect": "Allow",
         "Action": "ses:GetEmailIdentity",
         "Resource": ["arn:aws:ses:eu-west-2:ACCOUNT:identity/*", "arn:aws:ses:eu-central-1:ACCOUNT:identity/*"]
       },
       {
         "Sid": "ChangeOwnDomains",
         "Effect": "Allow",
         "Action": ["ses:DeleteEmailIdentity", "ses:PutEmailIdentityDkimSigningAttributes"],
         "Resource": ["arn:aws:ses:eu-west-2:ACCOUNT:identity/*", "arn:aws:ses:eu-central-1:ACCOUNT:identity/*"],
         "Condition": { "StringEquals": { "aws:ResourceTag/Purpose": "An own domain that a business added in ChatNow" } }
       },
       {
         "Sid": "NeverOurOwnDomains",
         "Effect": "Deny",
         "Action": ["ses:CreateEmailIdentity", "ses:TagResource", "ses:DeleteEmailIdentity", "ses:PutEmailIdentityDkimSigningAttributes"],
         "Resource": ["arn:aws:ses:eu-west-2:ACCOUNT:identity/*chatnow.help", "arn:aws:ses:eu-central-1:ACCOUNT:identity/*chatnow.help"]
       }
     ]
   }
   ```

3. Fill in the last page, then Create policy:
   - Policy name: `chatnow-own-domains`
   - Description, which can't be changed later: `Lets the app add, read and remove the domains that businesses add`
   - Tags: `Project` is `ChatNow`, `Environment` is `shared`, `Purpose` is `Lets the app add, read and remove the domains that businesses add`
4. Users → `chatnow-app` → Add permissions → Add permissions → **Attach policies directly** → tick `chatnow-own-domains` → Next → Add permissions.

It is a policy of its own, not an inline one: Amazon allows a user [2,048 characters of inline policies in all](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_iam-quotas.html),
which the app's would pass. If you added it as an inline policy before, do the steps above first, then remove the inline one.

It lets the app add domains with our Purpose tag, and change or delete only those. It can never touch `chatnow.help` or our two mail
domains. It gives no right to send from a business's domain: that comes with #206.

Then follow TC-205-02 on the preview.

## If a domain can't be added, checked or removed

Vercel's log has a line that starts "Own domain not", with Amazon's reason.

- **AccessDenied**: part 1. Check the 12 digits, and that the Purpose is copied exactly, in both places.
- **"Amazon has that domain already, and not as a business's own."**: someone added that domain in Amazon's console by hand. Delete it
  there, in the workspace's region, if it is a business's.
- **Every record is "Found" but the domain stays "Not verified yet"**: Amazon looks by itself, and can take an hour or more. It stops after 72 hours;
  Check now then has it start again.
