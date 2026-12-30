# How the app sends from businesses' own domains (#206)

Why Amazon: [ADR 0008](../adr/0008-amazon-for-email-and-files.md).

Emails to a business's customers come from its own address, such as `support@acme.com`, once [its domain](205-own-domains.md) is verified.

**The live site keeps sending through Resend** until go-live, and nothing here changes that.

**The right is set up**, by the policy `chatnow-app-send-from-own-domains` in [`aws/access.yaml`](../../aws/access.yaml). It lets the app send only from domains
that the app added for a business, never from any other. What it may send from our own mail domains is the policy `chatnow-app-send-email`.

Nothing has to be set for each domain: every email from one names the configuration set `chatnow`, so that Amazon tells the app when it is
delivered or bounces ([the guide for that](190-amazon-bounces.md)).

## If an email from a business's own address isn't sent

The reply says "Not sent", and Vercel's log has a line that starts "Email to a customer not sent", with Amazon's reason.

- **AccessDenied**: the policy isn't on the user `chatnow-app`, or the domain has another Purpose tag. The tag is on each domain: SES → Identities → the domain → Tags.
- **The configuration set doesn't exist**: it is missing in that region. [`aws/email-and-files.yaml`](../../aws/email-and-files.yaml) makes it.
- **The domain isn't verified**: its DNS records are gone. The email still goes, from the helpdesk's own address, and the owner is told (#207).
- **The domain isn't in SES → Identities at all**, as someone deleted it there: Amazon may say AccessDenied for that too. "Check now" in Settings, Email
  adds it again.
