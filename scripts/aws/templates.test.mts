// The AWS templates in aws/ (docs/adr/0014-aws-is-built-from-templates.md): their tags are as docs/agents/aws.md says, and they
// hold nothing private, as the repository is public. AWS itself checks the rest when it lists what a template would change.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const folder = path.join(import.meta.dirname, "../../aws");
const templates = readdirSync(folder).map((name) => ({ name, text: readFileSync(path.join(folder, name), "utf8") }));

/** Types that take neither tags nor a description. AWS says so: `aws cloudformation describe-type`, "taggable". */
const TAKES_NO_TAGS = [
  "AWS::S3::BucketPolicy",
  "AWS::SES::ConfigurationSetEventDestination",
  "AWS::SES::ReceiptRule",
  "AWS::SES::ReceiptRuleSet",
  "AWS::SNS::Subscription",
  "AWS::SNS::TopicPolicy",
];

/** Each resource of a template, with its type and its own lines. */
function resourcesOf(text: string) {
  const [, resources = ""] = text.match(/^Resources:\n((?:(?: .*)?\n)*)/m) ?? [];
  return resources.split(/^(?=  \w+:\n)/m).flatMap((block) => {
    const id = block.match(/^  (\w+):\n/)?.[1];
    const type = block.match(/^    Type: (\S+)$/m)?.[1];
    return id && type ? [{ id, type, block }] : [];
  });
}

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

  it("holds no account number, email address or webhook address", () => {
    expect(text).not.toMatch(/\d{12}/);
    expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.\w/);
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

  it("keeps the email domains and the store if they leave the template or the stack is deleted", () => {
    const kept = resourcesOf(text).filter(({ type }) => ["AWS::SES::EmailIdentity", "AWS::S3::Bucket"].includes(type));
    expect(kept.map(({ id }) => id).sort()).toEqual(["AccountsDomain", "MailDomain", "Store"]);
    for (const { block } of kept) {
      expect(block).toMatch(/^    DeletionPolicy: Retain/m);
      expect(block).toMatch(/^    UpdateReplacePolicy: Retain$/m);
    }
  });
});
