// Own domains at Amazon (#205): the real client, over a network that a test answers for. What is checked is what we ask and how we take the answers.
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { amazonEnv } from "@/test/amazon";
import { amazonDomains } from "./amazon-domains";
import { createDomainService } from "./domain-service";

type Answer = { status?: number; body?: unknown; type?: string };
type Call = { method: string; hostname: string; path: string; headers: Record<string, string>; body?: string };

const PURPOSE = "An own domain that a business added in ChatNow";
const dkim = (Status: string, Tokens = ["one", "two", "three"]) => ({ Status, Tokens, SigningAttributesOrigin: "AWS_SES", SigningHostedZone: "dkim.eu-west-2.amazonses.com" });
const records = ["one", "two", "three"].map((token) => ({ name: `${token}._domainkey.acme.com`, value: `${token}.dkim.eu-west-2.amazonses.com` }));
const notFound = { status: 404, type: "NotFoundException", body: { message: "none" } };
const exists = { status: 400, type: "AlreadyExistsException", body: { message: "there" } };
const identity = (status: string, maySend: boolean, Tags = [{ Key: "Purpose", Value: PURPOSE }]) => ({ body: { IdentityType: "DOMAIN", VerifiedForSendingStatus: maySend, DkimAttributes: dkim(status), Tags } });

/** Gives these answers, one a call. */
function amazon(...answers: Answer[]) {
  const calls: { call: string; host: string; signedFor: string; body: unknown }[] = [];
  const requestHandler = {
    async handle({ method, hostname, path, headers, body }: Call) {
      calls.push({ call: `${method} ${path}`, host: hostname, signedFor: headers.authorization, body: body ? JSON.parse(body) : null });
      const { status = 200, body: answer = {}, type } = answers.shift()!;
      return { response: { statusCode: status, headers: { "content-type": "application/json", ...(type && { "x-amzn-errortype": type }) }, body: Readable.from([Buffer.from(JSON.stringify(answer))]) } };
    },
  };
  return { calls, service: amazonDomains({ env: amazonEnv, requestHandler: requestHandler as never }) };
}

describe("adding a domain", () => {
  it.each([
    ["uk", "eu-west-2"],
    ["eu", "eu-central-1"],
  ])("registers one of the %s region in %s, with our tags, and gives its records", async (region, place) => {
    const { calls, service } = amazon({ body: { IdentityType: "DOMAIN", VerifiedForSendingStatus: false, DkimAttributes: dkim("PENDING") } });
    expect(await service.add(region, "acme.com")).toEqual(records);
    expect(calls).toEqual([
      {
        call: "POST /v2/email/identities",
        host: `email.${place}.amazonaws.com`,
        signedFor: expect.stringContaining(`/${place}/ses/`),
        body: {
          EmailIdentity: "acme.com",
          Tags: [
            { Key: "Project", Value: "ChatNow" },
            { Key: "Environment", Value: "shared" },
            { Key: "Purpose", Value: PURPOSE },
          ],
        },
      },
    ]);
  });

  it("takes over one that a removal left behind", async () => {
    const { service } = amazon(exists, identity("PENDING", false));
    expect(await service.add("uk", "acme.com")).toEqual(records);
  });

  it("never takes over one that no business added, such as our own", async () => {
    const { service } = amazon(exists, identity("SUCCESS", true, [{ Key: "Purpose", Value: "ChatNow's own email" }]));
    await expect(service.add("uk", "mail.example.com")).rejects.toThrow("not as a business's own");
  });
});

describe("looking at a domain", () => {
  it.each([
    ["SUCCESS", true, true],
    ["PENDING", false, false],
    // A subdomain of a domain that someone else has proven: it may send, but not by its own records.
    ["PENDING", true, false],
    ["SUCCESS", false, false],
    ["FAILED", false, false],
    ["TEMPORARY_FAILURE", true, null],
  ])("reads the state %s, that may send: %s, as verified: %s", async (status, maySend, verified) => {
    const { calls, service } = amazon(identity(status, maySend));
    expect(await service.look("uk", "acme.com", false)).toEqual({ verified, records });
    expect(calls.map(({ call }) => call)).toEqual(["GET /v2/email/identities/acme.com"]);
  });

  it.each(["FAILED", "NOT_STARTED"])("has Amazon look again once every record is there and its own look has stopped (%s)", async (status) => {
    const { calls, service } = amazon(identity(status, false), { body: { DkimStatus: "PENDING", DkimTokens: ["one", "two", "three"] } });
    expect(await service.look("uk", "acme.com", true)).toEqual({ verified: false, records });
    expect(calls[1]).toMatchObject({ call: "PUT /v2/email/identities/acme.com/dkim/signing", body: { SigningAttributesOrigin: "AWS_SES" } });
  });

  it("registers it again when Amazon no longer has it", async () => {
    const { calls, service } = amazon(notFound, { body: { DkimAttributes: dkim("PENDING", ["four"]) } });
    expect(await service.look("uk", "acme.com", false)).toEqual({ verified: false, records: [{ name: "four._domainkey.acme.com", value: "four.dkim.eu-west-2.amazonses.com" }] });
    expect(calls.map(({ call }) => call)).toEqual(["GET /v2/email/identities/acme.com", "POST /v2/email/identities"]);
  });

  it("throws when Amazon refuses", async () => {
    const { service } = amazon({ status: 403, type: "AccessDeniedException", body: { message: "no" } });
    await expect(service.look("uk", "acme.com", false)).rejects.toThrow();
  });
});

describe("removing a domain", () => {
  it("deletes it in its own region", async () => {
    const { calls, service } = amazon(identity("SUCCESS", true), {});
    await service.remove("eu", "acme.com");
    expect(calls.map(({ call, host }) => `${host} ${call}`)).toEqual([
      "email.eu-central-1.amazonaws.com GET /v2/email/identities/acme.com",
      "email.eu-central-1.amazonaws.com DELETE /v2/email/identities/acme.com",
    ]);
  });

  it("is done when Amazon doesn't have it", async () => {
    const { calls, service } = amazon(notFound);
    await service.remove("uk", "acme.com");
    expect(calls).toHaveLength(1);
  });

  it("never deletes one that no business added, such as our own", async () => {
    const { calls, service } = amazon(identity("SUCCESS", true, []));
    await expect(service.remove("uk", "mail.example.com")).rejects.toThrow("not as a business's own");
    expect(calls).toHaveLength(1);
  });
});

it("is Amazon's only where Amazon is the mail service, and a stand-in that never says off Vercel", async () => {
  expect(createDomainService({ VERCEL: "1" })).toBeNull();
  expect(createDomainService({ VERCEL: "1", ...amazonEnv })).not.toBeNull();
  const standIn = createDomainService({})!;
  const added = await standIn.add("uk", "acme.com");
  expect(added).toHaveLength(3);
  expect(await standIn.look("uk", "acme.com", false)).toEqual({ verified: null, records: added });
});
