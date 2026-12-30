# How the app adds businesses' own domains in Amazon (#205)

Why Amazon: [ADR 0008](../adr/0008-amazon-for-email-and-files.md).

A business adds its own domain in Settings, Email. The app registers it with Amazon, which gives the 3 DNS records that prove it, and
later asks Amazon whether it is verified.

**The live site doesn't have this part of Settings** until go-live, when `MAIL_SERVICE` becomes `amazon` there.

**The rights are set up**, by the policy `chatnow-app-own-domains` in [`aws/access.yaml`](../../aws/access.yaml). It lets the app add domains with our Purpose
tag, and change or delete only those. It can never touch `chatnow.help` or our two mail domains. The right to send from them is [another policy](206-send-from-own-domains.md).

## If a domain can't be added, checked or removed

Settings says "We couldn't add the domain. Try again in a moment.", or the same with "check" or "remove". Vercel's log has a line that starts "Own domain not", with
Amazon's reason.

- **AccessDenied**: the policy isn't on the user `chatnow-app`, or its Purpose isn't the one that `src/lib/amazon-domains.ts` gives a domain.
- **"Amazon has that domain already, and not as a business's own."**: someone added that domain in Amazon's console by hand. Delete it
  there, in the workspace's region, if it is a business's.
- **Every record is "Found" but the domain stays "Not verified yet"**: Amazon looks by itself, and can take an hour or more. It stops after 72 hours;
  Check now then has it start again.
