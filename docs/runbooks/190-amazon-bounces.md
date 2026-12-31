# Hear about bounces and deliveries from Amazon (#190, #250)

Amazon tells the app when an email it sent is delivered or bounces.

**The live site stays on Resend**, and nothing here changes that.

**All of it is set up**, by the same template as [receiving](189-amazon-receiving.md), [`aws/email-and-files.yaml`](../../aws/email-and-files.yaml). Every email
from the region's mail domain or from `chatnow.help` uses the configuration set `chatnow`, which tells the topic `chatnow-bounces`, which calls the app.
Emails to staff that bounce are only counted (#287), but the "Check your email" page says when the one that confirms an address did (#274).

**Never delete the configuration set `chatnow`**: Amazon then refuses every email from those domains.

It calls the same one preview as for incoming email: [how to change which](189-amazon-receiving.md#have-amazon-call-another-preview). Then follow TC-190-02,
TC-1465 and TC-1466.

On Resend, which the live site uses, deliveries are one tick: Webhooks → the app's webhook → add the event `email.delivered`.

## If a bounce doesn't show

- **No call in Vercel's log**: Amazon calls another preview, or one that is gone, or the subscription isn't confirmed (SNS → Subscriptions, in that region).
- **The log has a call that was refused**: `AMAZON_ACCOUNT_ID` in Vercel isn't this account's ([sending guide](188-amazon-email.md), part 1).
- A full mailbox or an out-of-office answer isn't a bounce for good, so nothing shows.
