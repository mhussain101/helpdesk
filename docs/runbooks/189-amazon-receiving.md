# Receive email through Amazon (#189)

For the owner, once, as part of #191. About twenty minutes, after [the sending guide](188-amazon-email.md)'s part 1. Why Amazon:
[ADR 0008](../adr/0008-amazon-for-email-and-files.md).

**The live site stays on Resend** until go-live. Nothing here touches `mail.chatnow.help`.

**Already done (27 Dec 2026)**: the MX records of both mail domains, and the access key's right to read the stores: the
policy `chatnow-read-incoming-email` allows `s3:GetObject` on `incoming-email/*` in both stores, and nothing else.

In each region Amazon keeps every incoming email in a private store for 7 days, checks it for spam and viruses, and calls the
app, which fetches it. Part 2 is done twice, once in each region (the menu at the top right of Amazon's console):

| Data region | In Amazon's menu | Mail domain |
| --- | --- | --- |
| UK | Europe (London), `eu-west-2` | `uk.mail.chatnow.help` |
| EU | Europe (Frankfurt), `eu-central-1` | `eu.mail.chatnow.help` |

## 1. The app, on the preview

Do this first: the app says yes to Amazon's first call by itself, and can only do so once it has these settings.

1. Check the sending guide's part 1 is done: `MAIL_SERVICE` and `AMAZON_ACCOUNT_ID` are set for the branch of #191's PR.
2. Redeploy the preview, if you haven't since.
3. Find the address Amazon will call: the preview's branch address (it ends `.vercel.app` and stays the same after each push),
   then `/api/email/webhook`.
4. Open Settings → Deployment Protection. If previews ask visitors to sign in to Vercel, Amazon can't reach them either. Under
   "Protection Bypass for Automation", make a secret, redeploy, and add `?x-vercel-protection-bypass=<the secret>` to the end of
   the address. Don't paste the secret into a chat.

## 2. The store and the rule (in London, then in Frankfurt)

1. Open <https://console.aws.amazon.com/cloudformation/> and pick the region at the top right.
2. Create stack → With new resources → Upload a template file: [`189-amazon-receiving.yaml`](189-amazon-receiving.yaml), from
   this folder. Next.
3. Stack name `chatnow-receiving`. As WebhookUrl, the address from part 1. Next, Next, Submit. Wait for `CREATE_COMPLETE`.
4. Open <https://console.aws.amazon.com/sns/> in the same region → Subscriptions. The two to your address, for incoming
   email and for bounces (#190), must say **Confirmed**. If one says "Pending confirmation", check part 1, then select it and
   click "Request confirmation".
5. Open <https://console.aws.amazon.com/ses/> in the same region → Email receiving. Select the rule set `chatnow` and click
   **Set as active**. Until then Amazon takes no email.

Then follow TC-189-02, and go on to [bounces](190-amazon-bounces.md).

## If an email doesn't arrive

- **Its sender gets it back**: the rule set isn't active, or the domain isn't verified in that region (Amazon's SES page → Identities).
- **It is in the store but not in ChatNow**: Vercel's log for the preview says why. "The access key must be allowed to read it"
  means the policy `chatnow-read-incoming-email` isn't on the user `chatnow-app`. No call in the log at all is step 4 of part 2, or part 1's protection.
- Amazon calls again for about an hour after an error. The raw email stays in the store, in the folder `incoming-email`, for 7
  days.
