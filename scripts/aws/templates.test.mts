// The AWS templates in aws/ (docs/adr/0014-aws-is-built-from-templates.md): their tags are as docs/agents/aws.md says, and they
// hold nothing private, as the repository is public. AWS itself checks the rest when it lists what a template would change.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const folder = path.join(import.meta.dirname, "../../aws");
const templates = readdirSync(folder).map((name) => ({ name, text: readFileSync(path.join(folder, name), "utf8") }));

/** Types that take no tags from a template. AWS says so: `aws cloudformation describe-type`, "taggable". */
const TAKES_NO_TAGS = [
  "AWS::IAM::ManagedPolicy",
  "AWS::S3::BucketPolicy",
  "AWS::SES::ConfigurationSetEventDestination",
  "AWS::SES::ReceiptRule",
  "AWS::SES::ReceiptRuleSet",
  "AWS::SNS::Subscription",
  "AWS::SNS::TopicPolicy",
];

/** Types that take a description. */
const TAKES_DESCRIPTION = ["AWS::IAM::ManagedPolicy", "AWS::IAM::Role"];

/** Each resource of a template, with its type and its own lines. */
function resourcesOf(text: string) {
  const [, resources = ""] = text.match(/^Resources:\n((?:(?: .*)?\n)*)/m) ?? [];
  return resources.split(/^(?=  \w+:\n)/m).flatMap((block) => {
    const id = block.match(/^  (\w+):\n/)?.[1];
    const type = block.match(/^    Type: (\S+)$/m)?.[1];
    return id && type ? [{ id, type, block }] : [];
  });
}

/** The lines of the only resource of this type in a template. */
const blockOfType = (name: string, type: string) =>
  resourcesOf(templates.find((template) => template.name === name)?.text ?? "").find((resource) => resource.type === type)?.block ?? "";

const tagsOf = (block: string) =>
  Object.fromEntries([...block.matchAll(/^ +- Key: (\S+)\n +Value: (.+)$/gm)].map(([, key, value]) => [key, value]));

describe.each(templates)("the template $name", ({ text }) => {
  const resources = resourcesOf(text);

  it("has resources that this test can read", () => {
    expect(resources.length).toBeGreaterThan(0);
    expect(resources).toHaveLength(text.match(/^    Type: AWS::/gm)!.length);
  });

  it.each(resources.filter(({ type }) => !TAKES_NO_TAGS.includes(type)))("has the three tags on $id", ({ block }) => {
    expect(tagsOf(block)).toEqual({ Project: "ChatNow", Environment: "shared", Purpose: expect.stringMatching(/^[A-Za-z0-9 _.:/=+-]{1,256}$/) });
  });

  const described = resources.filter(({ type }) => TAKES_DESCRIPTION.includes(type));
  it("has a description wherever AWS takes one", () => {
    expect(described.filter(({ block }) => !/^      Description: \S.{10,}$/m.test(block)).map(({ id }) => id)).toEqual([]);
  });

  it("holds no account number, no email address but ChatNow's own, and no webhook address", () => {
    expect(text).not.toMatch(/\d{12}/);
    expect(text).not.toMatch(/[\w.+-]+@(?!(\w+\.mail\.)?chatnow\.help\b)[\w-]+\.\w/);
    expect(text).not.toMatch(/https:\/\/[^\s*]+\.vercel\.app|protection-bypass/);
  });
});

describe("email-and-files.yaml", () => {
  const { text } = templates.find(({ name }) => name === "email-and-files.yaml")!;

  // src/lib/amazon-notices.ts, amazon-file-store.ts and mail-service.ts look for these.
  it.each([
    "BucketName: !Sub chatnow-store-${AWS::AccountId}-${AWS::Region}",
    "TopicName: chatnow-incoming-email",
    "TopicName: chatnow-bounces",
    "Name: chatnow",
  ])("keeps the name the app relies on: %s", (line) => {
    expect(text.split("\n").map((each) => each.trim())).toContain(line);
  });

  it("hides the address that Amazon calls, as it holds a secret", () => {
    expect(text).toMatch(/^  WebhookUrl:\n(?:    .+\n)*    NoEcho: true$/m);
  });

  it("keeps the email domains and the store if they leave the template or the stack is deleted", () => {
    const kept = resourcesOf(text).filter(({ type }) => ["AWS::SES::EmailIdentity", "AWS::S3::Bucket"].includes(type));
    expect(kept.map(({ id }) => id).sort()).toEqual(["AccountsDomain", "MailDomain", "Store"]);
    for (const { block } of kept) {
      expect(block).toMatch(/^    DeletionPolicy: Retain/m);
      expect(block).toMatch(/^    UpdateReplacePolicy: Retain$/m);
    }
  });
});

describe("access.yaml", () => {
  const resources = resourcesOf(templates.find(({ name }) => name === "access.yaml")!.text);
  const blockOf = (name: string) => resources.find(({ id }) => id === name)!.block;
  /** A policy's statements, by name: whether each allows or refuses, and what. */
  const statementsOf = (name: string) =>
    Object.fromEntries(blockOf(name).split(/^ +- Sid: /m).slice(1).map((statement) => {
      const sid = statement.match(/^\w+/)![0];
      const effect = statement.match(/Effect: (\w+)/)![1];
      const one = statement.match(/^ +Action: (\S+)$/m)?.[1];
      const list = statement.match(/^( +)Action:\n((?:\1  - .+\n)+)/m)?.[2] ?? "";
      return [sid, { effect, actions: one ? [one] : [...list.matchAll(/- (\S+)/g)].map(([, action]) => action) }];
    }));

  it("names the user whose access key the app has, and keeps it if it leaves the template", () => {
    expect(blockOf("App")).toContain("UserName: chatnow-app\n");
    expect(blockOf("App")).toMatch(/^    DeletionPolicy: Retain$/m);
  });

  it("never makes an access key", () => {
    expect(resources.map(({ type }) => type)).not.toContain("AWS::IAM::AccessKey");
  });

  it("lets the app change only domains with the tag that the app gives them", () => {
    const purpose = readFileSync(path.join(import.meta.dirname, "../../src/lib/amazon-domains.ts"), "utf8").match(/Purpose: "(.+?)"/)![1];
    expect(blockOf("OwnDomains").match(/Tag\/Purpose: (.+)/g)).toEqual([`Tag/Purpose: ${purpose}`, `Tag/Purpose: ${purpose}`]);
    expect(blockOf("SendFromOwnDomains")).toContain(`Tag/Purpose: ${purpose}\n`);
  });

  it("lets the look-only role read, and make or discard a list of changes, but nothing else", () => {
    const statements = statementsOf("LookOnlyRights");
    const allowed = Object.values(statements).filter(({ effect }) => effect === "Allow").flatMap(({ actions }) => actions);
    expect(allowed.length).toBeGreaterThan(5);
    expect(allowed.filter((action) => !/^[\w-]+:(Get|List|Describe|View|Detect|Validate)\w*\*?$/.test(action)).sort())
      .toEqual(["cloudformation:CreateChangeSet", "cloudformation:DeleteChangeSet"]);
    expect(blockOf("LookOnly").match(/^ +ManagedPolicyArns:\n((?: +[-#] .+\n)+)/m)![1].match(/- .+/g))
      .toEqual(["- arn:aws:iam::aws:policy/SecurityAudit", "- !Ref LookOnlyRights"]);
  });

  it("refuses the look-only role customers' files, emails and addresses, and the addresses Amazon calls", () => {
    expect(statementsOf("LookOnlyRights").NothingPrivate).toEqual({
      effect: "Deny",
      actions: expect.arrayContaining(["cloudtrail:LookupEvents", "s3:GetObject*", "s3:ListBucket*", "ses:ListSuppressedDestinations", "ses:GetSuppressedDestination", "sns:GetSubscriptionAttributes", "sns:ListSubscriptions*"]),
    });
  });
});

describe("costs.yaml", () => {
  const text = templates.find(({ name }) => name === "costs.yaml")?.text ?? "";

  it("warns at half of $10 a month, at all of it, and when more is forecast", () => {
    const budget = blockOfType("costs.yaml", "AWS::Budgets::Budget");
    expect(budget).toMatch(/BudgetLimit:\n +Amount: 10\n +Unit: USD\n/);
    expect(budget).toContain("TimeUnit: MONTHLY\n");
    expect(budget).toContain("IncludeCredit: false\n");
    const alerts = [...budget.matchAll(/NotificationType: (\w+)\n +ComparisonOperator: GREATER_THAN\n +Threshold: (\d+)\n +ThresholdType: PERCENTAGE\n/g)];
    expect(alerts.map(([, type, percent]) => `${type} ${percent}`)).toEqual(["ACTUAL 50", "ACTUAL 100", "FORECASTED 100"]);
  });

  it("tells of a sudden jump from $5, whatever its percentage", () => {
    const rule = JSON.parse(blockOfType("costs.yaml", "AWS::CE::AnomalySubscription").match(/ThresholdExpression: '(.+)'/)?.[1] ?? "{}");
    expect(rule).toEqual({ Dimensions: { Key: "ANOMALY_TOTAL_IMPACT_ABSOLUTE", MatchOptions: ["GREATER_THAN_OR_EQUAL"], Values: ["5"] } });
  });

  it("names no amounts in its tags, as changing one could mean a new alert", () => {
    expect(resourcesOf(text).map(({ block }) => tagsOf(block).Purpose).join(" ")).not.toMatch(/\d/);
  });

  it("hides the address that the alerts go to, and uses it for every one", () => {
    expect(text).toMatch(/^  AlertsAddress:\n(?:    .+\n)*    NoEcho: true$/m);
    expect(text.match(/Address: .+/g)).toEqual(Array(4).fill("Address: !Ref AlertsAddress"));
  });
});

describe("record.yaml", () => {
  const trail = blockOfType("record.yaml", "AWS::CloudTrail::Trail");
  const store = blockOfType("record.yaml", "AWS::S3::Bucket");
  const policy = blockOfType("record.yaml", "AWS::S3::BucketPolicy");

  it("records the changes made in every region, and not each file that is read or written", () => {
    expect(trail).toContain("IsLogging: true\n");
    expect(trail).toContain("IsMultiRegionTrail: true\n");
    expect(trail).toContain("IncludeGlobalServiceEvents: true\n");
    expect(trail).toMatch(/EventSelectors:\n +- IncludeManagementEvents: true\n +ReadWriteType: WriteOnly\n/);
    expect(trail).not.toContain("DataResources");
  });

  it("lets its own trail, and no other, put the record in the store", () => {
    const name = trail.match(/TrailName: (\S+)/)![1];
    expect(policy.match(/Service: .+/g)).toEqual(Array(2).fill("Service: cloudtrail.amazonaws.com"));
    expect(policy.match(/aws:SourceArn: .+/g)).toEqual(Array(2).fill(`aws:SourceArn: !Sub arn:aws:cloudtrail:\${AWS::Region}:\${AWS::AccountId}:trail/${name}`));
  });

  it("keeps the record for a year, in a private store that stays if the stack is deleted", () => {
    expect(store.match(/ExpirationInDays: .+/g)).toEqual(["ExpirationInDays: 365"]);
    expect(store).not.toContain("Prefix:");
    expect(store.match(/(BlockPublicAcls|BlockPublicPolicy|IgnorePublicAcls|RestrictPublicBuckets): true/g)).toHaveLength(4);
    expect(store).toMatch(/^    DeletionPolicy: Retain/m);
    expect(store).toMatch(/^    UpdateReplacePolicy: Retain$/m);
  });

  it("refuses the app's user everything in the store, whatever rights it is given later", () => {
    const user = templates.find(({ name }) => name === "access.yaml")!.text.match(/UserName: (\S+)/)![1];
    const [, refusal = ""] = policy.match(/- Sid: NeverTheApp\n((?: {12}.+\n)+)/) ?? [];
    expect(refusal).toContain("Effect: Deny\n");
    expect(refusal).toContain(`AWS: !Sub arn:aws:iam::\${AWS::AccountId}:user/${user}\n`);
    expect(refusal).toContain("Action: s3:*\n");
    expect(refusal).toMatch(/- !GetAtt Store\.Arn\n +- !Sub \$\{Store\.Arn\}\/\*\n/);
  });
});
