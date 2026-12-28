// An email that came in through Amazon (#189): its notice, checked, then the raw email from its region's store, read into our
// own values. The emails are written as Gmail, Apple Mail and Outlook write theirs.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { amazonCall, amazonEnv, amazonNetwork, bounced, delivered, bounceTopicIn, received, sampleEmail, storeIn, topicIn } from "@/test/amazon";
import { readWebhook } from "./mail-service";

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => void vi.restoreAllMocks());

const NOW = new Date("2026-12-27T09:00:02Z");
type CallOptions = NonNullable<Parameters<typeof amazonCall>[1]>;

/** Reads a call about an email, the Gmail one unless it says otherwise. */
async function read(message: unknown = received(), call: CallOptions = {}, raw: Parameters<typeof amazonNetwork>[0] = sampleEmail("gmail"), env = {}) {
  const network = amazonNetwork(raw);
  const answer = readWebhook(amazonCall(message, { at: NOW, ...call }), { ...network.options, env: { ...amazonEnv, ...env }, now: NOW });
  return { ...network, answer: await answer };
}
const emailOf = async (...asked: Parameters<typeof read>) => {
  const { answer } = await read(...asked);
  if (answer.state !== "received") throw new Error(answer.state);
  return answer.email;
};

describe("an email in Amazon's store", () => {
  it.each([
    ["uk", "eu-west-2"],
    ["eu", "eu-central-1"],
  ])("is fetched from the %s region's own store", async (region, place) => {
    const { asked, answer } = await read(received({ region }), { region });
    expect(answer.state).toBe("received");
    expect(asked).toEqual([{ host: `${storeIn(region)}.s3.${place}.amazonaws.com`, path: "/incoming-email/d6iitobk75ur44p8kdnnp7g2n800", owner: "111122223333" }]);
  });

  it("from Gmail is given in our own values", async () => {
    const { text, html, ...email } = await emailOf();
    expect(email).toEqual({
      messageId: "<CAKx9f1=parcel+1@mail.gmail.com>",
      to: ["acme@uk.mail.chatnow.help"],
      toList: [{ name: "Acme Support", address: "acme@uk.mail.chatnow.help" }, { name: null, address: "orders@acme.example" }],
      ccList: [{ name: "Søren Lee", address: "soren@example.com" }],
      from: { name: "Zoë Baker", address: "zoe.baker@gmail.com" },
      subject: "Where is my parcel? It was £20",
      answers: [],
      automatic: null,
      files: [], verdict: null,
    });
    expect(text.trim()).toBe("It was due on Monday, and I paid £20 for next-day delivery to a very long address.\n\nZoë");
    expect(html).toContain("<div>Zoë</div>");
  });

  it("from Apple Mail, a reply with a picture, names what it answers, the latest first", async () => {
    const email = await emailOf(received(), {}, sampleEmail("apple-mail"));
    const ours = "<0107018dc83ba7e0-7b3149d7-3616-49c2-92b6-00e7d574f567-000000@eu-west-2.amazonses.com>";
    expect(email).toMatchObject({
      messageId: "<4F0C9B1A-51B5-4B0E-8B0C-6C3E5B1F2D10@icloud.com>",
      toList: [{ name: "Acme Support", address: "acme@uk.mail.chatnow.help" }],
      ccList: [],
      from: { name: "Tom Baker", address: "tom@icloud.com" },
      subject: "Re: Where is my parcel [#1]",
      answers: [ours, "<first@icloud.com>"],
      automatic: null,
    });
    expect(email.text).toMatch(/^Yes, that’s the right address\. A photo of the card is below\.\n\n> On 27 Dec 2026/);
  });

  it("from Outlook, with a file, has names with commas and Windows' own letters right", async () => {
    const email = await emailOf(received(), {}, sampleEmail("outlook"));
    expect(email).toMatchObject({
      messageId: "<LO2P265MB1234ABCDEF0123456789ABCDEF012@LO2P265MB1234.GBRP265.PROD.OUTLOOK.COM>",
      toList: [{ name: null, address: "acme@uk.mail.chatnow.help" }, { name: "Baker, Tom", address: "tom@example.com" }],
      ccList: [{ name: "Purchasing", address: "purchasing@contoso.example" }, { name: "O'Neil, Ana (London)", address: "ana.oneil@contoso.example" }],
      from: { name: "Lee, Sam", address: "Sam.Lee@contoso.example" },
      subject: "Invoice 1042 - wrong total",
      automatic: null,
    });
    expect(email.text.trim()).toBe("Hello,\n\nThe total says €42, not €24 – see the “Total” line.\n\nSam");
  });

  it("is for the addresses it was delivered to, not those it names: a blind copy, or a forward", async () => {
    expect(await emailOf(received({ to: ["bolt@uk.mail.chatnow.help"] }))).toMatchObject({ to: ["bolt@uk.mail.chatnow.help"] });
  });

  it("can be formatted only, and can name a group", async () => {
    const raw = "From: tom@example.com\r\nTo: Team: a@example.com, Bo <b@example.com>;\r\nContent-Type: text/html\r\n\r\n<p>Hello</p>";
    expect(await emailOf(received(), {}, raw)).toMatchObject({
      text: "",
      html: expect.stringContaining("<p>Hello</p>"),
      toList: [{ name: null, address: "a@example.com" }, { name: "Bo", address: "b@example.com" }],
    });
  });

  it("leaves out its files, a text file or another email shown inline too", async () => {
    const part = (headers: string, body: string) => `--b\r\n${headers}\r\n\r\n${body}\r\n`;
    const raw = [
      'From: tom@example.com\r\nContent-Type: multipart/mixed; boundary="b"\r\n\r\n',
      part("Content-Type: text/plain", "Hello"),
      part("Content-Type: text/plain\r\nContent-Disposition: inline; filename=log.txt", "LOG"),
      part('Content-Type: text/html; name="page.html"', "<p>PAGE</p>"),
      part("Content-Type: message/rfc822", "From: ana@example.com\r\nSubject: Old\r\n\r\nFORWARDED"),
      "--b--",
    ].join("");
    const email = await emailOf(received(), {}, raw);
    expect(email.text.trim()).toBe("Hello");
    expect(email.html).toBe("");
  });

  it("can have gaps: then it is known by Amazon's ID", async () => {
    expect(await emailOf(received(), {}, "\r\n")).toMatchObject({
      messageId: "d6iitobk75ur44p8kdnnp7g2n800",
      from: { name: null, address: "" },
      subject: "",
      text: "",
      html: "",
      toList: [],
      ccList: [],
    });
  });

  it("says when it is automatic, by its headers or the report it carries", async () => {
    const automatic = async (raw: string) => (await emailOf(received(), {}, raw)).automatic;
    expect(await automatic("From: tom@example.com\r\nAuto-Submitted: auto-replied\r\n\r\nAway")).toBe("automatic_reply");
    expect(await automatic('From: post@example.com\r\nContent-Type: multipart/report; report-type=delivery-status; boundary="b"\r\n\r\n--b\r\n\r\nFailed\r\n--b--')).toBe("delivery_failure");
  });

  it("carries Amazon's verdict only when it is sure, a virus before spam", async () => {
    const verdict = async (values: Parameters<typeof received>[0]) => (await emailOf(received(values))).verdict;
    expect(await verdict({ virus: "FAIL" })).toBe("virus");
    expect(await verdict({ spam: "FAIL" })).toBe("spam");
    expect(await verdict({ virus: "FAIL", spam: "FAIL" })).toBe("virus");
    expect(await verdict({ virus: "GRAY", spam: "GRAY" })).toBeNull();
    expect(await verdict({ virus: "PROCESSING_FAILED", spam: "PROCESSING_FAILED" })).toBeNull();
  });

  it("throws when the store doesn't give it, so that Amazon tells us again", async () => {
    await expect(read(received(), {}, { status: 403 })).rejects.toThrow(/store/);
    await expect(read(received(), {}, undefined, { AMAZON_SECRET_ACCESS_KEY: "" })).rejects.toThrow(/AMAZON_SECRET_ACCESS_KEY/);
  });
});

// Made once with openssl, so that this file's own signing isn't what is trusted.
const CERTIFICATE = `-----BEGIN CERTIFICATE-----
MIIC7jCCAdagAwIBAgIUcws9O5m0MahjbTVmekk/N78s+PowDQYJKoZIhvcNAQEL
BQAwFjEUMBIGA1UEAwwLc25zLmV4YW1wbGUwIBcNMjYxMjI3MTgyNDQzWhgPMjEy
NjEyMDMxODI0NDNaMBYxFDASBgNVBAMMC3Nucy5leGFtcGxlMIIBIjANBgkqhkiG
9w0BAQEFAAOCAQ8AMIIBCgKCAQEA48rQjKHJbh/SY8ecWRU5XGRWelnuPqE/q4uY
4ske0m0Rb6jVL90Ta268msgURAdlmohsPOLOho8wJQ6ra9NulljMOVRJF7MdOZ/q
8kdFizupvc2JrCp5C5VTq1i6KIcRMgVfrdqHJA6dTSkIw0NQOO06GMKV3j3LKb1s
dhVsmkI8Pr13I7n9+E13WX9IKFN+c4ZI8JabLhR+kC//+ISx2KEPl4viuqUpw/DX
rtRzlbrqjPYQJtTw5hezkMCg3PxZkuhPIjaKmGBGJSs4JzMxcg8zaH0uxqh6yQa8
MIk1jPP15VDF2TsQfzbpqdyyI7t12uOP/GhQExYwSssZFnrgMQIDAQABozIwMDAd
BgNVHQ4EFgQUjxt/pHrs2Qbn+bg5iwlTACTAc6EwDwYDVR0TAQH/BAUwAwEB/zAN
BgkqhkiG9w0BAQsFAAOCAQEA3ju1JgYc6IZt9fkxGkFSGOCwu7ocmBEVoGPtnL24
XQ+it1JJp70XIR61RK/bFDlIRxK9efF6lM6fok/JtELIWbnzWvxrn6vnKR7uQF+T
0DxkwCj/5425d0v6rO3OKqjYNo/dp9635i2IumlqgRitlP+7Qct1z63zAzkOeJul
NIDlcm/xYrunEixNaFUbTj9toCK6/G4IO1jH9u7khU2xv61Uexz9dhthPVz/NdZW
hvOZdaLSoNDyPjAO+BgZWU5RRGXiO3JsKsqiBTYT1Oyo67rydDwOuaJ2RZEHaGNK
d33+9lSjMKnSpGktA03OsDcm8NPSS3lvrOcJ4yihOhltJQ==
-----END CERTIFICATE-----`;
const SIGNATURE =
  "bBaZNJM487FG8mCk08O8W5ZsWjz11BpiDVaMn1SGkk3iubt7cNZNjc+CLifnO3UExLuFo63cbuwYFG32P+HNrDXb1nWklkvAqXr7IDNnehmKyPl9raSzy2kvm7NUHAg4te+/tHPtv9djwZhft+KxjJHV62CdcKXahNhz0MRhIm8H591DJm/iHQ4xv6iGFkX9046ubwvAEEBpfsQEXhopoTeeaoe1P0pj9Ydv3xqpP7NZIMkmTdYMEMby9aOz4wXE9ziv3FBaDBor9mfiXvac0UcqD9WNg9/IAH7osl1GFrr/8MpkzwATVLy7uDcJ0QHfFDkj0pCeD5tfDorlYgrOrA==";

describe("a call to the webhook under Amazon", () => {
  it("is checked with the key in the certificate that Amazon publishes", async () => {
    const at = async (Message: string) => {
      const envelope = {
        Type: "Notification",
        MessageId: "1",
        TopicArn: "arn:aws:sns:eu-west-2:111122223333:chatnow-incoming-email",
        Message,
        Timestamp: "2026-12-27T09:00:00.000Z",
        SignatureVersion: "2",
        Signature: SIGNATURE,
        SigningCertURL: "https://sns.eu-west-2.amazonaws.com/SimpleNotificationService-0123456789abcdef.pem",
      };
      const request = new Request("http://localhost/x", { method: "POST", body: JSON.stringify(envelope) });
      return (await readWebhook(request, { env: amazonEnv, fetch: async () => new Response(CERTIFICATE), now: NOW })).state;
    };
    expect(await at("Successfully validated SNS topic for Amazon SES event publishing.")).toBe("ignored");
    expect(await at("Successfully validated SNS topic for Amazon SES event publishing!")).toBe("refused");
  });

  const url = "https://sns.eu-west-2.amazonaws.com/SimpleNotificationService-f3ecfb7224c7233fe7bb5f59f96de52f.pem";
  it.each<[string, unknown, CallOptions]>([
    ["signed by someone else", received(), { forged: true }],
    ["changed after it was signed", received(), { after: { Message: JSON.stringify(received({ to: ["bolt@uk.mail.chatnow.help"] })) } }],
    ["with no signature", received(), { after: { Signature: "" } }],
    ["signed the old, weaker way", received(), { values: { SignatureVersion: "1" } }],
    ["from another account", received(), { values: { TopicArn: topicIn("uk", "999999999999") } }],
    ["from a region that isn't ours", received(), { values: { TopicArn: topicIn("uk").replace("eu-west-2", "us-east-1") } }],
    ["from another topic of ours", received(), { values: { TopicArn: `${topicIn("uk")}-2` } }],
    ["about a bounce, signed by someone else", bounced(), { forged: true, values: { TopicArn: bounceTopicIn("uk") } }],
    ["about a bounce, from another account", bounced(), { values: { TopicArn: bounceTopicIn("uk").replace("111122223333", "999999999999") } }],
    ["about another store", received({ store: "someone-elses-store" }), {}],
    ["about the other region's store", received({ store: storeIn("eu") }), {}],
    ["whose certificate is elsewhere", received(), { values: { SigningCertURL: "https://example.com/SimpleNotificationService-f3ecfb7224c7233fe7bb5f59f96de52f.pem" } }],
    ["whose certificate only looks like Amazon's", received(), { values: { SigningCertURL: url.replace(".com/", ".com.example.com/") } }],
    ["whose certificate isn't fetched safely", received(), { values: { SigningCertURL: url.replace("https", "http") } }],
    ["from hours ago", received(), { at: new Date(NOW.getTime() - 2 * 60 * 60_000 - 1000) }],
    ["from the future", received(), { at: new Date(NOW.getTime() + 6 * 60_000) }],
  ])("is refused, with no email fetched, when it is %s", async (_, message, call) => {
    const { answer, asked } = await read(message, call);
    expect(answer).toEqual({ state: "refused" });
    expect(asked).toEqual([]);
  });

  it("is refused when Amazon has no such certificate, and tried again when Amazon can't say", async () => {
    const values = { SigningCertURL: url.replace("f3ecfb7224c7233fe7bb5f59f96de52f", "0000") };
    const answered = (status: number) => {
      const { options } = amazonNetwork("");
      return readWebhook(amazonCall(received(), { at: NOW, values }), { ...options, fetch: async () => new Response("", { status }), now: NOW });
    };
    expect(await answered(403)).toEqual({ state: "refused" });
    expect(await answered(404)).toEqual({ state: "refused" });
    await expect(answered(503)).rejects.toThrow(/certificate/);
    await expect(answered(429)).rejects.toThrow(/certificate/);
  });

  it("is let in up to two hours late, as Amazon tries for an hour", async () => {
    expect((await read(received(), { at: new Date(NOW.getTime() - 2 * 60 * 60_000) })).answer.state).toBe("received");
  });

  it("is refused when it isn't a notice at all, or our account isn't set", async () => {
    const { options } = amazonNetwork("");
    const post = (body: string) => readWebhook(new Request("http://localhost/x", { method: "POST", body }), { ...options, now: NOW });
    expect([await post("hello"), await post("null"), await post("{}")]).toEqual(Array(3).fill({ state: "refused" }));
    expect((await read(received(), {}, undefined, { AMAZON_ACCOUNT_ID: "" })).answer).toEqual({ state: "refused" });
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("AMAZON_ACCOUNT_ID"));
  });

  it("is refused while Resend is the mail service, as Resend's are under Amazon", async () => {
    expect((await read(received(), {}, undefined, { MAIL_SERVICE: "", RESEND_WEBHOOK_SECRET: "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw" })).answer).toEqual({ state: "refused" });
  });

  it("that asks whether we want its notices is answered yes, in our own region only", async () => {
    const values = { Type: "SubscriptionConfirmation", Token: "2336412f37", Subject: undefined, SubscribeURL: "https://example.com/elsewhere" };
    const { answer, fetched, asked } = await read("You have chosen to subscribe", { values });
    expect(answer).toEqual({ state: "ignored" });
    expect(fetched.filter((address) => !address.endsWith(".pem"))).toEqual([
      `https://sns.eu-west-2.amazonaws.com/?Action=ConfirmSubscription&TopicArn=${encodeURIComponent(topicIn("uk"))}&Token=2336412f37`,
    ]);
    expect(asked).toEqual([]);
    const forged = await read("You have chosen to subscribe", { values, forged: true });
    expect(forged.answer).toEqual({ state: "refused" });
    expect(forged.fetched.filter((address) => !address.endsWith(".pem"))).toEqual([]);
  });

  it("about anything else is let in and ignored", async () => {
    expect((await read("Successfully validated SNS topic for Amazon SES event publishing.")).answer).toEqual({ state: "ignored" });
    expect((await read({ notificationType: "Bounce" })).answer).toEqual({ state: "ignored" });
    // Each topic has its own kind of news.
    expect((await read(bounced())).answer).toEqual({ state: "ignored" });
    expect((await read(received(), { values: { TopicArn: bounceTopicIn("uk") } })).answer).toEqual({ state: "ignored" });
    expect((await read("Goodbye", { values: { Type: "UnsubscribeConfirmation", Token: "1", Subject: undefined, SubscribeURL: "https://example.com" } })).answer).toEqual({ state: "ignored" });
  });
});

describe("an email of ours that Amazon says bounced", () => {
  const told = async (values: Parameters<typeof bounced>[0] = {}, region = "uk") =>
    (await read(bounced(values), { region, values: { TopicArn: bounceTopicIn(region), Subject: "Amazon SES Email Event Notification" } })).answer;
  const id = "0107018dc83ba7e0-7b3149d7-3616-49c2-92b6-00e7d574f567-000000";

  it("is known by Amazon's ID, the address it came from and the one that failed", async () => {
    expect(await told()).toEqual({ state: "undelivered", email: { serviceId: id, from: "acme@uk.mail.chatnow.help", failed: ["tom@example.com"] } });
    expect(await told({ from: "=?UTF-8?B?Wm/DqyBTdXBwb3J0?= <bolt@eu.mail.chatnow.help>" }, "eu")).toMatchObject({ email: { from: "bolt@eu.mail.chatnow.help" } });
    expect(await told({ from: "acme@uk.mail.chatnow.help" })).toMatchObject({ email: { from: "acme@uk.mail.chatnow.help" } });
  });

  it("names every address that failed, once each, however Amazon writes them", async () => {
    const failed = ["Tom@Example.com", "<ana@example.com>", "tom@example.com", "unknown"];
    expect(await told({ failed })).toMatchObject({ email: { failed: ["tom@example.com", "ana@example.com"] } });
  });

  it("counts too when Amazon didn't send it, as the address bounced before", async () => {
    expect((await told({ subType: "OnAccountSuppressionList" })).state).toBe("undelivered");
    expect((await told({ subType: "Suppressed" })).state).toBe("undelivered");
  });

  it.each([
    ["Transient", "General"],
    ["Undetermined", "Undetermined"],
  ])("is ignored when nothing says it failed, as with an out-of-office answer: %s, %s", async (type, subType) => {
    expect(await told({ type, subType, action: null })).toEqual({ state: "ignored" });
  });

  it.each([
    ["Transient", "ContentRejected"],
    ["Transient", "General"],
    ["Undetermined", "Undetermined"],
  ])("is told apart when the mail server refused it but not for good (#274): %s, %s", async (type, subType) => {
    expect(await told({ type, subType, from: "ChatNow <accounts@chatnow.help>" })).toEqual({
      state: "undelivered-now",
      email: { serviceId: id, from: "accounts@chatnow.help", failed: ["tom@example.com"] },
    });
  });
});

describe("an email of ours that Amazon says was delivered (#250)", () => {
  const told = async (values: Parameters<typeof delivered>[0] = {}, more: object = {}) =>
    (await read(delivered(values), { values: { TopicArn: bounceTopicIn("uk"), Subject: "Amazon SES Email Event Notification" }, ...more })).answer;

  it("is known by Amazon's ID, the address it came from and those it was delivered to, once each", async () => {
    expect(await told({ to: ["Tom@Example.com", "ana@example.com", "tom@example.com"] })).toEqual({
      state: "delivered",
      email: { serviceId: "0107018dc83ba7e0-7b3149d7-3616-49c2-92b6-00e7d574f567-000000", from: "acme@uk.mail.chatnow.help", delivered: ["tom@example.com", "ana@example.com"] },
    });
  });

  it("is refused when someone else signed it, and ignored on the topic of incoming email", async () => {
    expect(await told({}, { forged: true })).toEqual({ state: "refused" });
    expect((await read(delivered())).answer).toEqual({ state: "ignored" });
  });
});
