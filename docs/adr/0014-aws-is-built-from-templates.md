# AWS is built from templates, sent by GitHub

Decided by the owner on 28 Dec 2026 (#249), before customers' email and files depend on the account. Until then half of
it came from a template that the owner uploaded in the console, and half was made by hand, with nothing in the repo to
say what it was or to make it again.

## The decision

- **What we set up in AWS comes from CloudFormation templates in this repo**: one used in both London and Frankfurt, and
  one sent once for what has no region, such as the app's user. What was made by hand is moved in without being rebuilt.
  An access key never goes in a template, nor does an email address, an account number or a webhook URL: the repository
  is public. Two things stay outside: what the app makes itself, such as a business's own domain (#205), and account
  settings that CloudFormation has no resource for, which `docs/agents/aws.md` lists.
- **GitHub sends a changed template to AWS when it reaches `main`**, which only the owner's merge of a batch does. The
  owner chose this over Claude sending it after a yes each time, and over uploading it in the console.
- **A change that would delete or replace something is never sent by itself.** The run stops and opens an issue. When it
  is wanted, Claude shows the owner AWS's list and sends it after their yes. One-off jobs go the same way: a new stack,
  and moving in what was made by hand.
- **GitHub holds no AWS key.** It signs in for each run with a short-lived identity, taken only from `main`, that may
  change ChatNow's own stacks and nothing else.
- **Every resource has the same five tags, and a description where AWS has a field for one.** The list is in
  `docs/agents/aws.md`. The owner chose all five over the three that say something new today.
- **Emails per workspace are counted in ChatNow's own databases**, not with Amazon's tenants or message tags. Tenants
  count what is sent but not what is received, and each is charged for. They can be added later if one sender has to be
  paused alone.
- **Costs**: a budget of $10 a month that emails the owner at $5, at $10 and when more than $10 is forecast; an alert for
  sudden jumps from $5; and the five tags switched on for cost reports. They warn, and stop nothing. Cost per workspace
  isn't tracked.
- **Safety**: stacks are locked against deletion, and public access to files is blocked for the whole account. At go-live
  a lasting record of changes made in AWS is kept.
- **The live site and the previews get an AWS setup each** before the live site moves to Amazon for email.

## Consequences

- Whoever can change `main` can change AWS. So a PR that touches a template or its workflow is always high risk
  ([ADR 0013](0013-risk-levels-and-batches-that-run-themselves.md)), and shows AWS's list of changes before it merges.
- A template change reaches AWS with its batch, not with its PR. A ticket whose preview needs the change first asks the
  owner, and Claude then sends that one early.
- GitHub's identity and role can't make themselves: Claude makes them once, after the owner's yes.
- Moving the repository (#65) changes the identity GitHub sends, so the role must be changed with it.
