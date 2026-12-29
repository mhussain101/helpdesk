# Receive email through Amazon (#189)

Why Amazon: [ADR 0008](../adr/0008-amazon-for-email-and-files.md). Sending has [a guide of its own](188-amazon-email.md).

**The live site stays on Resend** until go-live. Nothing here touches `mail.chatnow.help`.

In each region Amazon keeps every incoming email in a private store for 7 days, checks it for spam and viruses, and calls the
app, which fetches it:

| Data region | In Amazon's menu | Mail domain |
| --- | --- | --- |
| UK | Europe (London), `eu-west-2` | `uk.mail.chatnow.help` |
| EU | Europe (Frankfurt), `eu-central-1` | `eu.mail.chatnow.help` |

**All of it is set up** (27 Dec 2026). The stack `chatnow-receiving` in each region makes it, from
[`aws/email-and-files.yaml`](../../aws/email-and-files.yaml). To change something, change that file: Claude sends it, after your yes to AWS's list of
changes ([how](../agents/aws.md)). Never upload it yourself. Outside the template are:

- the MX records of both mail domains, in the DNS
- the rule set `chatnow` being the active one: SES → Email receiving → "Set as active", in each region. Until then Amazon takes no email
- the access key's right to read the stores: the policy `chatnow-read-incoming-email` allows `s3:GetObject` on `incoming-email/*` in both, and nothing
  else

## Have Amazon call another preview

Amazon calls one address only: one PR's preview, which is removed some time after its PR is merged. On every other preview `/test-email` stands in for a
customer's email. To test real emails on a PR's preview, point Amazon at it. **You run the first step, not Claude**: the address ends with Vercel's
secret for getting past the previews' sign-in, which the command copies from the address there is now without showing it.

1. In Terminal, in the folder with the PR's version of the project, run this for London, with the preview's branch address (it ends `.vercel.app`) in place of
   `PREVIEW`. Then run it again with `eu-central-1` in place of `eu-west-2`. It only has AWS list the changes.

   ```bash
   PREVIEW=PREVIEW REGION=eu-west-2 bash scripts/aws/call-preview.sh
   ```

2. Claude shows you the list, and sends it after your yes. In each region the two subscriptions, `Webhook` and `BounceWebhook`, are replaced.
3. The app says yes to Amazon's first call by itself. Claude checks that neither subscription still says "PendingConfirmation".

Then follow TC-189-02, and [the bounces guide](190-amazon-bounces.md)'s TC-190-02.

## If an email doesn't arrive

- **Its sender gets it back**: the rule set isn't active, or the domain isn't verified in that region (Amazon's SES page → Identities).
- **It is in the store but not in ChatNow**: Vercel's log for the preview says why. "The access key must be allowed to read it"
  means the policy `chatnow-read-incoming-email` isn't on the user `chatnow-app`. No call in the log at all: Amazon calls another preview, or one that is gone (above).
- Amazon calls again for about an hour after an error. The raw email stays in the store, in the folder `incoming-email`, for 7
  days.
