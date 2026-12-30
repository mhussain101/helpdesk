# AWS is built from templates, sent by Claude after the owner's yes

Decided by the owner on 28 Dec 2026 (#249), before customers' email and files depend on the account. Until then half of
it came from a template that the owner uploaded in the console, and half was made by hand, with nothing in the repo to
say what it was or to make it again.

Two sessions planned #249 with the owner on the same day, and two answers differed: who sends a template, and how many
tags. This page first carried the other answers (GitHub on every merge, five tags). On 29 Dec 2026 the owner chose the
ones below, before anything was built.

## The decision

- **What we set up in AWS comes from CloudFormation templates in this repo**: one used in both London and Frankfurt, and
  others sent once for what has no region, such as the app's user. What was made by hand is moved in without being rebuilt.
  An access key never goes in a template, nor does an email address (except ChatNow's own), an account number or a webhook URL: the repository
  is public. Three things stay outside: that key, what the app makes itself, such as a business's own domain (#205), and
  account settings that CloudFormation has no resource for. `docs/agents/aws.md` lists those settings.
- **Claude sends a template, after the owner's yes to that change.** Claude has AWS list what would change, shows the list
  in plain words, and sends it only after the yes. Turned down: GitHub sending it on every merge, as a public repository
  would then hold the way into the account, and the owner uploading it in the console.
- **Everything says what it is for**: in AWS's description field where there is one, else in the `Purpose` tag.
- **Three tags: `Project`, `Environment` and `Purpose`.** The values are in `docs/agents/aws.md`. No tag for the region,
  which AWS records itself, nor for who manages a thing, which is always a template.
- **Emails and files per workspace are counted in ChatNow's own databases**, not with Amazon's tenants or message tags.
  Tenants count what is sent but not what is received, and each is charged for; message tags cost $0.30 a month for each
  number kept. Whether to add tenants, so that one sender can be paused alone, is decided at go-live.
- **Costs**: a budget of $10 a month that emails the owner at $5, at $10 and when more than $10 is forecast; an alert for
  sudden jumps from $5; and `Project` and `Environment` switched on for cost reports. They warn, and stop nothing. Cost
  per workspace isn't tracked.
- **Safety**: Claude looks around AWS with a role that can only look, and uses more only for a change the owner has said
  yes to. Stacks are locked against deletion, public access to files is blocked for the whole account, the file stores
  take encrypted connections only, and AWS's access checker watches both regions. At go-live a lasting record of changes
  made in AWS is kept.
- **The live site and the previews get an AWS setup each** before the live site moves to Amazon for email.

## Consequences

- Each change to AWS waits for the owner once, and a merge alone never changes AWS.
- AWS can be ahead of `main` while a PR waits, or behind it if a template merges unsent. So a template's PR says whether
  it has been sent, and a change must work with the version of the app that is live. If the PR is dropped after sending,
  the template on `main` is sent again, after a yes.
- A policy's description can't be changed after it is made, so changing one means replacing the policy.
