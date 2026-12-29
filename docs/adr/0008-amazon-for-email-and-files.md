# Amazon for email and files

*27 Dec 2026: the decision stands, and the owner settled when it takes effect. Amazon is built and tested on previews now, and the live site moves to it at go-live. Until then the live site stays on Resend, which is free for the few emails it sends; the setting `MAIL_SERVICE` picks the service (#191, baseline §1l, "Built and tested now, live at go-live").*

Email moves from Resend to Amazon SES, and attachments are stored in Amazon S3, not Vercel Blob. The owner chose it at the Release 3b grilling (26 Dec 2026), two days after part 3a was built on Resend, because of what a check of each service's own documentation showed that day (baseline §1l).

What the check found:

- **Resend keeps its data in the United States**, whatever sending region is chosen. Baseline §1k had said a UK workspace's email was kept in Ireland.
- **Resend's paid plan is $20 a month and allows 10 own domains.** Amazon SES charges about $0.10 per 1,000 emails each way when paying per email (a new account starts on a plan at $0.16 per 1,000 sent, which #285 leaves), has no monthly fee, and allows 10,000 domains at no charge each.
- **Vercel's free plan holds 1 GB of files in all**, across every workspace, and locks file storage for 30 days when that is passed. Amazon S3 charges about $0.024 per GB a month, with no monthly fee and nothing that locks.
- **Cloudflare's storage can't keep files in the UK only**, so it fails the promise to UK workspaces (baseline §1d).

## The decision

- Each workspace's email, both ways, goes through Amazon SES **in its own data region**: Frankfurt for an EU workspace, London for a UK one. One region for everyone, Frankfurt, was considered and turned down by the owner: a UK business's email would have passed through the EU.
- A domain's incoming email has one home, so the built-in address names its region: `acme@eu.mail.chatnow.help` and `acme@uk.mail.chatnow.help`. ChatNow's own emails keep coming from `chatnow.help`, with no region.
- Files are in two private S3 stores, London and Frankfurt, picked by the workspace's data region ([ADR 0002](0002-a-database-per-workspace.md)).
- Email moves **before** the rest of 3b's email work (CCs, incoming files, support addresses, the own domain), so each is built once and no business ever redoes its DNS records.
- The mail service stays behind one adapter, as before.

## Consequences

- Amazon hands over each incoming email raw, so ChatNow reads emails itself, with one new library. Resend did that for us.
- Amazon must approve the account before it can email strangers, in each region separately, and it can ask questions first. Everything for email is set up twice.
- Amazon gives **no written promise** that email is handled only in the chosen region. The privacy page says where email is stored, not where it passes through.
- Amazon tells us nothing when a business's domain stops being verified. ChatNow has to check.
- Every incoming email arrives with a spam and a virus verdict, which 3b uses to hold email. The go-live question about a spam filter is answered.
- The Amazon account must be on the paid plan: a free-plan account closes by itself after 6 months or when its credits run out.
- The app itself runs in one region for every workspace, so one region's email is always read in the other on its way from Amazon to its database. An app region near each data region waits for Release 12.
