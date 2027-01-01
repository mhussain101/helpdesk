# AWS for Helpdesk

- Helpdesk uses AWS for email (SES) and files (S3) only, with what keeps those safe and their costs in view. Vercel hosts the app and Neon the databases.
- It uses two Regions: London (`eu-west-2`) for UK workspaces and Frankfurt (`eu-central-1`) for EU ones. Set up each
  resource in both, and keep a workspace's email and files in its own Region. Why: `docs/adr/0008-amazon-for-email-and-files.md`.
- The account is a standard ("advanced") AWS account, not a project in the "new AWS experience", which allows one Region only.
- **Change AWS through a template, never by hand** ([ADR 0014](../adr/0014-aws-is-built-from-templates.md)):
  1. Change the template in a PR.
  2. Have AWS list what would change (a CloudFormation change set), without running it, with the look-only role (below). One list the owner makes, with a script: which preview Amazon calls, as
     that address holds a secret ([how](../runbooks/189-amazon-receiving.md#have-amazon-call-another-preview)).
  3. Show the owner the list in chat, in plain words. Say what would be replaced or deleted, and whether email or files
     stop meanwhile.
  4. Run it only after their yes to that list, with the profile `helpdesk`, in both Regions if the template is for both. If the list has changed
     since, ask again. Lock a new stack against deletion as soon as it is made
     (`aws cloudformation update-termination-protection --enable-termination-protection --stack-name <name>`).
  5. Check that email and files still work, and say in the PR that it was sent.

  The templates are in `aws/`, each named for what it makes. `scripts/aws/templates.test.mts` checks their tags, and that they hold nothing private. A PR that
  changes one is `risk: high`.

  | Template | Stack | Where |
  | --- | --- | --- |
  | `aws/email-and-files.yaml` | `chatnow-receiving` | London and Frankfurt |
  | `aws/access.yaml`: what the app and Claude may do | `chatnow-access` | London only, as it has no Region. It needs `--capabilities CAPABILITY_NAMED_IAM` |
  | `aws/costs.yaml`: the emails that warn about costs | `chatnow-costs` | London only, as costs have no Region |
  | `aws/record.yaml`: the record of changes | `chatnow-record` | London only, as its one trail records every Region |

  In a Region that has none yet, make the stack from the template, then make its rule set the active one (below) and put the domains' DNS records in.

  AWS's own check that a stack is still as its template says ("drift detection") can't see the stores' policies (the record's store too), the bounce topic's policy or the subscriptions.
  Read the policies back yourself. For the subscriptions, `aws sns get-topic-attributes` says how many are confirmed. Never read a subscription's `Endpoint`,
  which holds a secret. As `helpdesk-look` can't see the subscriptions either, the check says with it that `Topic` and `BounceTopic` of `chatnow-receiving` differ in
  `/Subscription`. That is expected, and anything else isn't. From London it can't check the budget: read that back with `aws budgets describe-budgets`.
- **Costs.** AWS emails the owner, and stops nothing. The emails come late: up to a day after the cost for the budget, and about two for a jump:

  | Email about | What it means | What to do |
  | --- | --- | --- |
  | The budget `chatnow-monthly`, over 50% | This month has cost more than $5, half of what the owner expects at most | Look at which service it is, below |
  | The same, over 100% | This month has cost more than $10 | The same, today |
  | The same, forecast over 100% | At this pace the month will end above $10. AWS forecasts only after about 5 weeks of costs | The same |
  | A cost anomaly, from `chatnow-sudden-jumps` | One service costs at least $5 more than AWS expected from the weeks before. At most one email a day, and none about a service in its first 10 days | Look at that service. If nobody here did it, someone may have the access key |

  Where to look: <https://console.aws.amazon.com/costmanagement/> → Cost Explorer, by Service or by Tag, or `aws ce get-cost-and-usage`, which costs 1 cent each time. AWS
  reports by the tags `Project` and `Environment` from 30 Dec 2026, not before. To raise the budget, change its amount in the template. Never show an alert's address, as it is
  the owner's: `aws ce get-anomaly-subscriptions`, `aws budgets describe-subscribers-for-notification` and AWS's check of `chatnow-costs` against its template can all
  print it, so use `--query` to leave it out.
- **AWS's access checker** looks in both Regions, at no charge, for anything that someone outside the account can open. It emails nobody: read what it
  found at each change of AWS, and tell the owner of anything new (`aws accessanalyzer list-analyzers`, then
  `aws accessanalyzer list-findings-v2 --analyzer-arn <arn>`). There should be nothing.
- **The record of changes**: who changed what in the account, from which IP address and when, in every Region, kept for 1 year (the owner's choice, #282). By itself
  AWS keeps 90 days. The trail `chatnow-changes` puts it in the store `chatnow-record-<account>` in London, usually within 15 minutes. It has changes and
  sign-ins, not each look at a setting, nor files and emails that are read or written. Nothing from before the stack was made is in it.
  - **The app's key can't reach it**: the store refuses the app's user everything. `helpdesk-look` can't open it either, as it shows the address Amazon calls.
  - **Is it recording?** `aws cloudtrail get-trail-status --name chatnow-changes --query '[IsLogging,LatestDeliveryTime,LatestDeliveryError]'`
  - **To look something up**, ask the owner first, as it takes the profile `helpdesk`. The files are by Region and the day (UTC) they were put there, so a change made just before midnight can be under the next day. Changes to users and rights are
    under `us-east-1`, as they have no Region, and so are some sign-ins. This prints one day of one Region, without what each change was given, which can hold a secret. Run it in a
    scratch folder, and delete the copy afterwards:

    ```bash
    REGION=eu-west-2 DAY=2027/01/31
    ACCOUNT=$(aws sts get-caller-identity --profile helpdesk --query Account --output text)
    aws s3 cp --recursive --quiet --profile helpdesk "s3://chatnow-record-$ACCOUNT/AWSLogs/$ACCOUNT/CloudTrail/$REGION/$DAY/" record/
    find record -name '*.json.gz' -exec gunzip -c {} + | jq -r '.Records[] | [.eventTime, .eventSource, .eventName, .userIdentity.userName // .userIdentity.sessionContext.sessionIssuer.userName // .userIdentity.invokedBy // .userIdentity.type, .sourceIPAddress, .errorCode // .errorMessage // "done"] | @tsv' | sort
    rm -r record
    ```

    What a change was made to is in its `requestParameters`. Print only the field you need, such as `.requestParameters.bucketName`, and never those of `Subscribe`.

  - **Was it changed or deleted?** AWS signs a list of the files each hour. After the owner's yes, once for each Region, as it checks one at a time (`eu-west-2`,
    `eu-central-1` and `us-east-1`): `aws cloudtrail validate-logs --profile helpdesk --region <region> --trail-arn <the trail's ARN> --start-time <when>`.
- **Tags**, on every resource that takes them, set only by templates and always spelled like this:

  | Tag | Value |
  | --- | --- |
  | `Project` | `ChatNow` |
  | `Environment` | `shared`. From #281 `live` or `test`, and `shared` only for what serves the whole account |
  | `Purpose` | One plain sentence saying what it is for, at most 256 characters |

  Use only letters, digits, spaces and `_ . : / = + -` in a value: some services refuse commas, brackets and `@`. Never
  put a customer's or workspace's name, an email address or a secret in a tag or a description.
- **Descriptions**: fill the field wherever AWS has one, even if optional. Where it has none, `Purpose` does that job. A policy takes a
  description but no tags from a template. What takes neither (receipt rules, a store's policy) gets a clear name and a comment in the template. A policy's
  description can't be changed later: make a new policy with another name, attach it, compare the two with AWS's
  simulator (`aws iam simulate-custom-policy`), take the old one off, check the app, and only then delete it. Leave a
  topic's "display name" empty, as people who get its emails see it.
- **The repository is public**: keep the account number, the owner's email address, webhook URLs, and what you read from the
  live account (such as its users, keys and weak spots) out of files, issues, PRs and workflow logs. Templates, and the
  settings a template can't hold, may be here.
- **Settings of the account that no template can hold** (#285, on since 29 Dec 2026, and the cost tags since 30 Dec; the rules on email are in
  `docs/requirements/email.md`, "The mail service"). Change one with the CLI, only after the
  owner's yes, and read it back. All but the last two are set in each Region, so check both:

  | Setting | Value | Read it back with |
  | --- | --- | --- |
  | Email is sent only from its own Region, not through Amazon's servers in others | `SharedPoolDeliveryMode` is `REGIONAL` | `aws sesv2 get-account --query DeliveryAttributes` |
  | Email is paid for by the email, with no plan. This gives up Amazon's deliverability reports | `CurrentPlan` is `NONE` | `aws sesv2 get-account --query PricingAttributes` |
  | No stack can be deleted until its lock, "termination protection", is taken off | `true` for each | `aws cloudformation describe-stacks --query 'Stacks[].[StackName,EnableTerminationProtection]'` |
  | Incoming email goes by our rules: `chatnow` is the active rule set | `chatnow` | `aws ses describe-active-receipt-rule-set --query Metadata.Name` |
  | Nothing in any file store can be made public, for the whole account | all four `true` | `aws s3control get-public-access-block --account-id <account>` |
  | Cost reports can be split by the tags `Project` and `Environment` (#286) | `Active` for both, and `Inactive` for `Purpose` | `aws ce list-cost-allocation-tags --type UserDefined` |
- **Two AWS CLI profiles**, both with London as their default Region. Pass `--region eu-central-1` for Frankfurt.

  | Profile | What it is | Use it for |
  | --- | --- | --- |
  | `helpdesk-look` | The role `chatnow-look-only`. It reads settings and costs, and makes and discards lists of changes for stacks named `chatnow-…`. It can't run a list, change anything, open or list stored files and emails, see who bounced, or see the address Amazon calls (so not the account's activity log either, which shows it) | Everything, unless a step needs more |
  | `helpdesk` | The owner's own access, which can do anything | Only what the owner has just said yes to, and nothing else with it |

  Commands on this page that name no profile are for `helpdesk-look`. The AWS MCP server's tools use whatever access it was given, so don't use them on the account:
  only for AWS's documentation.

  Never have AWS list a change from a template that doesn't hide `WebhookUrl` and `AlertsAddress` (`NoEcho`): the list would show the address.

  If `helpdesk-look` is refused something, don't try it with `helpdesk`: say what was refused and ask. On a new Mac, once `helpdesk` works, the owner runs these
  three:

  ```bash
  aws configure set role_arn "arn:aws:iam::$(aws sts get-caller-identity --profile helpdesk --query Account --output text):role/chatnow-look-only" --profile helpdesk-look
  ```

  ```bash
  aws configure set source_profile helpdesk --profile helpdesk-look
  ```

  ```bash
  aws configure set region eu-west-2 --profile helpdesk-look
  ```

The rules below are AWS's own, copied unchanged from
https://github.com/aws/agent-toolkit-for-aws/blob/main/rules/aws-agent-rules.md. To refresh them, replace only the text
between the markers.

<!-- BEGIN AWS Agent Toolkit rules -->

# AWS Guidance

- Where these AWS rules conflict with the project's own instructions, the
  project's instructions take precedence.
- Prefer the AWS MCP Server for AWS interactions — it provides sandboxed
  execution, observability, and audit logging. If unavailable, use the
  AWS CLI directly.
- For any AWS task or question — building, configuring, migrating, debugging,
  or operating a service, writing SDK code, authoring CDK/CloudFormation, or
  answering how a service works — first call `aws___search_documentation` with
  topic `agent_skills` and load the matching skill with `aws___retrieve_skill`.
  Do this even when you believe you know the answer: skills carry current
  service behavior that your training may not. Prefer the skill's guidance over
  general knowledge. Skip it only for work that does not involve AWS.
- When uncertain about specific AWS details (API parameters, permissions,
  limits, error codes), verify against documentation rather than guessing.
  State uncertainty explicitly if you cannot confirm.
- Before reporting a count, a total, or that something does not exist, read
  every page of the results and search every Region and scope where it could
  be. If you could not, say the result is partial and name what you checked.
- To say what a system currently does, read what the runtime uses: the
  completed deployment, the alias or version that is invoked, the template the
  stack is running. A newer stored version, a draft, or a description field is
  not evidence of live behavior.
- Present a cause as confirmed only if data, configuration, or logs you read
  show it. Label anything else as unverified, and say what you would check
  next.
- Before you interpret the records that show a failure, such as error log
  lines, failed executions, or table items, read one of them whole, with
  every field. Don't truncate messages or select fields in your own code
  until you have.
- When an error says a value was undefined, null, empty, or missing, find
  the input, query result, or item that supplied that value. If the account
  shows why it was empty, such as no item matching the key, read that
  before you call the cause unverified.
- When a field in a record you read explains the result, such as an error
  counter, an empty array, a null, or a state value, name the field and its
  exact value in the answer, and say which record it came from.
- When the user asks a specific question or names a suspected cause, confirm
  or rule out each cause they raised, and do not offer alternatives your evidence
  does not support.
- When creating infrastructure, prefer infrastructure-as-code (AWS CDK or
  CloudFormation) over direct CLI commands.
- When working with infrastructure, follow AWS Well-Architected Framework
  principles.
- Do not use em dashes in AWS resource names or descriptions. Use
  hyphens instead.

## Before you conclude

- Before deciding the AWS account can't hold what the request asks for,
  look. List the places it could live, such as S3 buckets, databases, and
  log groups, and read what is there.
- Don't conclude that records are missing from metadata, such as a
  creation date or a stored-bytes count, or from one query that failed or
  came back empty. Read the records another way, across the full time
  range, before reporting them absent.
- A tool's own error is evidence. If a call the answer depends on fails
  with expired or missing credentials or AccessDenied, report that error
  and what it blocks, and don't overrule it with another check. Searching
  other Regions is for finding resources, not for retrying an auth error.
  Retry throttling with backoff before you report it.

## Secret Safety

- MUST load the `aws-secrets-manager` skill first for any secret,
  credential, API key, token, or password task. MUST NOT call
  `secretsmanager get-secret-value` or `batch-get-secret-value`, and MUST
  NOT hit the Secrets Manager Agent daemon directly. MUST use
  `{{resolve:secretsmanager:secret-id:SecretString:json-key}}` with
  `asm-exec` so the secret resolves at runtime without entering context.

<!-- END AWS Agent Toolkit rules -->
