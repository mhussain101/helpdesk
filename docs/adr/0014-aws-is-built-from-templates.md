# AWS is built from templates, sent by GitHub

Decided by the owner on 28 Dec 2026 (#249), before customers' email and files depend on the account. Until then half of
it came from a template that the owner uploaded in the console, and half was made by hand, with nothing in the repo to
say what it was or to make it again.

## The decision

- **Everything ChatNow has in AWS comes from a CloudFormation template in this repo**, the same one for London and
  Frankfurt. What was made by hand is moved into a template without being rebuilt. An access key never goes in one, nor
  does an address, an account number or a webhook URL: the repository is public.
- **GitHub sends a changed template to AWS when it reaches `main`**, which only the owner's merge of a batch does. The
  owner chose this over Claude sending it after a yes each time, and over uploading it in the console.
- **A change that would delete or replace something is never sent by itself.** The run stops and opens an issue.
- **GitHub holds no AWS key.** It signs in for each run with a short-lived identity, taken only from `main`, that may
  change ChatNow's own stacks and nothing else.
- **Every resource has the same five tags, and a description where AWS has a field for one.** The list is in
  `docs/agents/aws.md`. The owner chose all five over the three that say something new today.
- **Emails per workspace are counted in ChatNow's own databases**, not with Amazon's tenants or message tags. Tenants
  count what is sent but not what is received, and each is charged for. They can be added later if one sender has to be
  paused alone.
- **The live site and the previews get an AWS setup each** before the live site moves to Amazon for email.

## Consequences

- Whoever can change `main` can change AWS. So a PR that touches a template or its workflow is always high risk
  ([ADR 0013](0013-risk-levels-and-batches-that-run-themselves.md)), and shows AWS's list of changes before it merges.
- A template change reaches AWS with its batch, not with its PR. A ticket whose preview needs the change first asks the
  owner, and Claude then sends that one early.
- GitHub's identity and role can't make themselves: Claude makes them once, after the owner's yes.
- A few settings belong to the account and have no resource in CloudFormation. They are listed in `docs/agents/aws.md`
  with how to check them.
- Moving the repository (#65) changes the identity GitHub sends, so the role must be changed with it.
