# Hear about bounces and deliveries from Amazon (#190, #250)

For the owner, once, as part of #191. About five minutes, after [the receiving guide](189-amazon-receiving.md): its template
already makes everything Amazon needs to tell the app about a bounce. What is left is to say which emails it is about.

**The live site stays on Resend**, and nothing here changes that.

## 1. Check the app is told (in London, then in Frankfurt)

1. Open <https://console.aws.amazon.com/sns/> and pick the region at the top right → Subscriptions.
2. There are two to your address, one for the topic `chatnow-incoming-email` and one for `chatnow-bounces`. Both must say
   **Confirmed**. If one says "Pending confirmation", select it and click "Request confirmation".

If `chatnow-bounces` isn't there, the stack was made before #190. Open CloudFormation in that region → `chatnow-receiving` →
Update → replace the template with [`189-amazon-receiving.yaml`](189-amazon-receiving.yaml), and keep the WebhookUrl.

## 2. Switch it on for our emails (in London, then in Frankfurt)

1. Open <https://console.aws.amazon.com/ses/> in the same region → Configuration → Identities.
2. Click the mail domain: `uk.mail.chatnow.help` in London, `eu.mail.chatnow.help` in Frankfurt.
3. Configuration set tab → Default configuration set → Edit. Choose `chatnow`, and save.

`chatnow.help` has it too, in both regions, since 28 Dec 2026 (#274): sign-in emails come from it, and the "Check your email" page says when the
one that confirms an address bounced. ChatNow does nothing with news of the others from it.

**Don't delete the configuration set `chatnow` afterwards**: Amazon then refuses every email from that domain.

Then follow TC-190-02.

## 3. Deliveries too (#250; in London, then in Frankfurt)

A stack made before #250 tells the app of bounces only, so a reply's tick stays grey. To turn it green once delivered:

1. Open <https://console.aws.amazon.com/cloudformation/> and pick the region at the top right → `chatnow-receiving` → Update.
2. Replace the existing template → Upload a template file: [`189-amazon-receiving.yaml`](189-amazon-receiving.yaml), as it is
   in #250's PR. Next.
3. Keep the WebhookUrl as it is. Next, Next.
4. The list of changes must have one line, `Bounces`, "Modify", with Replacement "False". If it has more, stop and ask. Submit,
   and wait for `UPDATE_COMPLETE`.

Nothing stops while it updates, and until it is done everything else works as before. Then follow TC-250-02.

On Resend, which the live site uses, the same is one tick: Webhooks → the app's webhook → add the event `email.delivered`.

## If a bounce doesn't show

- **No call in Vercel's log**: part 2 isn't done in that region, or the subscription isn't confirmed.
- **The log has a call that was refused**: `AMAZON_ACCOUNT_ID` in Vercel isn't this account's ([sending guide](188-amazon-email.md), part 1).
- A full mailbox or an out-of-office answer isn't a bounce for good, so nothing shows.
