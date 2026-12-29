// The mail service's adapter: what is sent through it, and what it hands us, from the examples in its documentation.
import { createHmac } from "node:crypto";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { UnverifiedSender } from "./hand-over";
import { amazonMailer, createServiceMailer, mailDomain, mailDomains, readWebhook, resendMailer } from "./mail-service";

const mail = { to: "a@example.com", subject: "Hi", text: "Body", html: "<p>Body</p>", region: "uk" };

describe("sending", () => {
  it("makes one authenticated call from EMAIL_FROM", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    await resendMailer({ apiKey: "re_key", from: "Help <help@x.com>", fetch: fetchMock }).send(mail);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers.Authorization).toBe("Bearer re_key");
    expect(JSON.parse(init.body)).toMatchObject({
      from: "Help <help@x.com>",
      to: ["a@example.com"],
      subject: "Hi",
      text: "Body",
      html: "<p>Body</p>",
    });
  });

  it("sends an email from its own sender, with its reply address, headers and key, and returns Resend's ID", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "49a3999c" }), { status: 200 }));
    const sent = await resendMailer({ apiKey: "re_key", from: "Help <help@x.com>", fetch: fetchMock }).send({
      ...mail,
      from: "Acme Support <acme@mail.chatnow.help>",
      replyTo: "acme@mail.chatnow.help",
      headers: { "Message-ID": "<1@mail.chatnow.help>" },
      idempotencyKey: "reply/1/1",
    });
    expect(sent).toEqual({ id: "49a3999c" });
    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers["Idempotency-Key"]).toBe("reply/1/1");
    expect(JSON.parse(init.body)).toMatchObject({
      from: "Acme Support <acme@mail.chatnow.help>",
      reply_to: "acme@mail.chatnow.help",
      headers: { "Message-ID": "<1@mail.chatnow.help>" },
    });
  });

  it("puts the people copied in on its Cc line (#192)", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => new Response("{}", { status: 200 }));
    const mailer = resendMailer({ apiKey: "k", from: "f", fetch: fetchMock });
    await mailer.send({ ...mail, cc: ["b@example.com", "c@example.com"] });
    await mailer.send(mail);
    const [copied, plain] = fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));
    expect(copied).toMatchObject({ to: ["a@example.com"], cc: ["b@example.com", "c@example.com"] });
    expect(plain).not.toHaveProperty("cc");
  });

  it("attaches files, in base64, by their names (#197)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    await resendMailer({ apiKey: "k", from: "f", fetch: fetchMock }).send({ ...mail, attachments: [{ name: "lid.png", type: "image/png", content: Buffer.from([0x89, 0xff]) }] });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).attachments).toEqual([{ filename: "lid.png", content: "if8=" }]);
  });

  it("counts an email Resend took as sent even when its answer can't be read", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("not json", { status: 200 }));
    expect(await resendMailer({ apiKey: "k", from: "f", fetch: fetchMock }).send(mail)).toEqual({ id: null });
  });

  it("fails loudly when Resend refuses", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("no", { status: 403 }));
    await expect(resendMailer({ apiKey: "k", from: "f", fetch: fetchMock }).send(mail)).rejects.toThrow(/403/);
  });

  it("refuses to start without both settings", () => {
    expect(() => createServiceMailer({})).toThrow(/RESEND_API_KEY and EMAIL_FROM/);
    expect(() => createServiceMailer({ RESEND_API_KEY: "k" })).toThrow(/EMAIL_FROM/);
    expect(() => createServiceMailer({ EMAIL_FROM: "f" })).toThrow(/RESEND_API_KEY/);
    expect(() => createServiceMailer({ RESEND_API_KEY: "k", EMAIL_FROM: "f" })).not.toThrow();
  });
});

/** Its documentation's example of an answer to SendEmail, and of a refusal. */
const TAKEN = { status: 200, body: { MessageId: "0100018dc83ba7e0-7b3149d7-3616-49c2-92b6-00e7d574f567-000000" } };
const REFUSED = { status: 400, body: { message: "Email address is not verified." }, type: "MessageRejected" };

type AmazonCall = { hostname: string; path: string; headers: Record<string, string>; body: string };

/** Stands in for the network under Amazon's client: keeps each call, and gives the same recorded answer to all. */
function amazon(answer: { status: number; body: unknown; type?: string }) {
  const calls: { host: string; path: string; authorization: string; body: Record<string, unknown> }[] = [];
  const requestHandler = {
    async handle({ hostname, path, headers, body }: AmazonCall) {
      calls.push({ host: hostname, path, authorization: headers.authorization, body: JSON.parse(body) });
      const answered = { "content-type": "application/json", ...(answer.type && { "x-amzn-errortype": answer.type }) };
      return { response: { statusCode: answer.status, headers: answered, body: Readable.from([Buffer.from(JSON.stringify(answer.body))]) } };
    },
  };
  const mailer = amazonMailer({ accessKeyId: "AKIDEXAMPLE", secretAccessKey: "secret", from: "ChatNow <accounts@chatnow.help>", requestHandler: requestHandler as never });
  return { calls, mailer };
}

describe("sending through Amazon", () => {
  it.each([
    ["uk", "eu-west-2"],
    ["eu", "eu-central-1"],
  ])("hands an email for the %s region to %s, signed for it, from EMAIL_FROM, and returns its ID", async (region, amazonRegion) => {
    const { calls, mailer } = amazon(TAKEN);
    expect(await mailer.send({ ...mail, region })).toEqual({ id: TAKEN.body.MessageId });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ host: `email.${amazonRegion}.amazonaws.com`, path: "/v2/email/outbound-emails" });
    expect(calls[0].authorization).toMatch(new RegExp(`Credential=AKIDEXAMPLE/\\d{8}/${amazonRegion}/ses/`));
    expect(calls[0].body).toEqual({
      FromEmailAddress: "ChatNow <accounts@chatnow.help>",
      Destination: { ToAddresses: ["a@example.com"] },
      Content: {
        Simple: {
          Subject: { Data: "Hi", Charset: "UTF-8" },
          Body: { Text: { Data: "Body", Charset: "UTF-8" }, Html: { Data: "<p>Body</p>", Charset: "UTF-8" } },
          Headers: [],
        },
      },
    });
  });

  it("sends an email from its own sender, with its reply address and headers, but not its Message-ID, which Amazon refuses", async () => {
    const { calls, mailer } = amazon(TAKEN);
    const headers = { "Message-ID": "<1@uk.mail.chatnow.help>", "In-Reply-To": "<2@example.com>", References: "<2@example.com>", "Auto-Submitted": "auto-replied" };
    await mailer.send({ ...mail, from: "Acme Support <acme@uk.mail.chatnow.help>", replyTo: "acme@uk.mail.chatnow.help", headers });
    expect(calls[0].body).toMatchObject({
      FromEmailAddress: "Acme Support <acme@uk.mail.chatnow.help>",
      ReplyToAddresses: ["acme@uk.mail.chatnow.help"],
      Content: {
        Simple: {
          Headers: [
            { Name: "In-Reply-To", Value: "<2@example.com>" },
            { Name: "References", Value: "<2@example.com>" },
            { Name: "Auto-Submitted", Value: "auto-replied" },
          ],
        },
      },
    });
  });

  it("asks to be told what became of an email from a business's own domain (#206), as only our own mail domains do that by themselves", async () => {
    const { calls, mailer } = amazon(TAKEN);
    await mailer.send({ ...mail, region: "uk", from: "Acme Support <support@acme.com>", replyTo: "support@acme.com" });
    await mailer.send({ ...mail, region: "uk", from: "Acme Support <acme@uk.mail.chatnow.help>" });
    expect(calls.map(({ body }) => body.ConfigurationSetName)).toEqual(["chatnow", undefined]);
  });

  it("puts the people copied in on its Cc line (#192)", async () => {
    const { calls, mailer } = amazon(TAKEN);
    await mailer.send({ ...mail, cc: ["b@example.com", "c@example.com"] });
    expect(calls[0].body).toMatchObject({ Destination: { ToAddresses: ["a@example.com"], CcAddresses: ["b@example.com", "c@example.com"] } });
  });

  it("attaches files, each with its type, in base64 (#197)", async () => {
    const { calls, mailer } = amazon(TAKEN);
    await mailer.send({ ...mail, attachments: [{ name: "lid.png", type: "image/png", content: Buffer.from([0x89, 0xff]) }] });
    expect(calls[0].body).toMatchObject({
      Content: { Simple: { Attachments: [{ FileName: "lid.png", ContentType: "image/png", RawContent: "if8=", ContentDisposition: "ATTACHMENT", ContentTransferEncoding: "BASE64" }] } },
    });
  });

  it("leaves out a header longer than Amazon takes, rather than lose the email", async () => {
    const { calls, mailer } = amazon(TAKEN);
    const long = `<${"x".repeat(990)}@example.com>`;
    await mailer.send({ ...mail, headers: { "In-Reply-To": long, References: long, "Auto-Submitted": "auto-replied" } });
    expect(calls[0].body).toMatchObject({ Content: { Simple: { Headers: [{ Name: "Auto-Submitted", Value: "auto-replied" }] } } });
  });

  it("writes a sender's name with letters beyond ASCII the way email headers need", async () => {
    const { calls, mailer } = amazon(TAKEN);
    await mailer.send({ ...mail, from: "Café Zoë Support <cafe@uk.mail.chatnow.help>" });
    const from = String(calls[0].body.FromEmailAddress);
    expect(from).toMatch(/^=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?= <cafe@uk\.mail\.chatnow\.help>$/);
    expect(Buffer.from(from.split("?")[3], "base64").toString()).toBe("Café Zoë Support");
  });

  it("splits a long name into words of at most 75 characters, never inside a letter", async () => {
    const { calls, mailer } = amazon(TAKEN);
    const name = "é漢😀".repeat(20);
    await mailer.send({ ...mail, from: `"${name}, \\"Best\\" Ltd." <cafe@uk.mail.chatnow.help>` });
    const words = String(calls[0].body.FromEmailAddress).split(" ").slice(0, -1);
    expect(words.length).toBeGreaterThan(1);
    expect(words.every((word) => word.length <= 75)).toBe(true);
    expect(words.map((word) => Buffer.from(word.split("?")[3], "base64").toString()).join("")).toBe(`${name}, "Best" Ltd.`);
  });

  it("fails loudly after one call when Amazon refuses: the three tries are the caller's", async () => {
    const { calls, mailer } = amazon(REFUSED);
    await expect(mailer.send(mail)).rejects.toThrow(/MessageRejected.*not verified/);
    expect(calls).toHaveLength(1);
    const busy = amazon({ status: 500, body: {} });
    await expect(busy.mailer.send(mail)).rejects.toThrow();
    expect(busy.calls).toHaveLength(1);
  });

  it.each([
    ["MailFromDomainNotVerifiedException", "The sending domain isn't verified."],
    ["MessageRejected", "Email address is not verified."],
    ["MessageRejected", "Email address is not verified. The following identities failed the check in region EU-WEST-2: Acme Support <support@acme.com>, support@acme.com"],
  ])("says so when the refusal is because the business's own domain isn't verified (#207): %s, %s", async (type, message) => {
    const from = "Acme Support <support@acme.com>";
    await expect(amazon({ status: 400, type, body: { message } }).mailer.send({ ...mail, from })).rejects.toBeInstanceOf(UnverifiedSender);
  });

  it.each([
    ["the person it is to, while the account is new", "support@acme.com", "MessageRejected", "Email address is not verified. The following identities failed the check in region EU-WEST-2: a@example.com"],
    ["what the email says", "support@acme.com", "MessageRejected", "Email content is not accepted."],
    ["too many at once", "support@acme.com", "TooManyRequestsException", "Slow down."],
    ["our own mail domain", "acme@uk.mail.chatnow.help", "MailFromDomainNotVerifiedException", "The sending domain isn't verified."],
  ])("doesn't blame the own domain for a refusal because of %s", async (_, from, type, message) => {
    const thrown = await amazon({ status: 400, type, body: { message } }).mailer.send({ ...mail, region: "uk", from: `Acme Support <${from}>` }).then(() => expect.fail("taken"), (error) => error);
    expect(thrown).not.toBeInstanceOf(UnverifiedSender);
  });

  it("keeps people's addresses out of the reason it throws, which is logged", async () => {
    const message = "Email address is not verified. The following identities failed the check in region EU-WEST-2: a@example.com, Acme <acme@uk.mail.chatnow.help>";
    const thrown: Error = await amazon({ ...REFUSED, body: { message } }).mailer.send(mail).then(() => expect.fail("taken"), (error) => error);
    expect(thrown.message).toContain("in region EU-WEST-2: (address), Acme <(address)>");
    expect(String(thrown.cause ?? "")).toBe("");
  });

  it("refuses a region that isn't on the list", async () => {
    await expect(amazon(TAKEN).mailer.send({ ...mail, region: "us" })).rejects.toThrow('No data region "us".');
  });
});

describe("the choice of mail service", () => {
  const amazonEnv = { MAIL_SERVICE: "amazon", AMAZON_ACCESS_KEY_ID: "k", AMAZON_SECRET_ACCESS_KEY: "s", EMAIL_FROM: "f" };

  it("is Resend unless MAIL_SERVICE says amazon, and nothing else is taken", () => {
    const resendEnv = { RESEND_API_KEY: "k", EMAIL_FROM: "f" };
    expect(() => createServiceMailer({ ...resendEnv, MAIL_SERVICE: "" })).not.toThrow();
    expect(() => createServiceMailer({ ...resendEnv, MAIL_SERVICE: "resend" })).not.toThrow();
    expect(() => createServiceMailer({ ...resendEnv, MAIL_SERVICE: "Amazn" })).toThrow(/MAIL_SERVICE/);
    expect(() => createServiceMailer(amazonEnv)).not.toThrow();
  });

  it.each(["AMAZON_ACCESS_KEY_ID", "AMAZON_SECRET_ACCESS_KEY", "EMAIL_FROM"])("refuses to start with Amazon without %s", (name) => {
    expect(() => createServiceMailer({ ...amazonEnv, [name]: "" })).toThrow(name);
  });

  it("decides the built-in addresses' domain: one for all, or each region's own", () => {
    expect([mailDomain("uk", {}), mailDomain("eu", {})]).toEqual(["mail.chatnow.help", "mail.chatnow.help"]);
    expect([mailDomain("uk", amazonEnv), mailDomain("eu", amazonEnv)]).toEqual(["uk.mail.chatnow.help", "eu.mail.chatnow.help"]);
    expect(mailDomains({})).toEqual(["mail.chatnow.help"]);
    expect(mailDomains(amazonEnv)).toEqual(["eu.mail.chatnow.help", "uk.mail.chatnow.help"]);
  });
});

const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
const NOW = new Date("2026-02-22T23:41:14Z");

/** Its documentation's example of an email that was received. */
const RECEIVED = {
  type: "email.received",
  created_at: "2026-02-22T23:41:12.126Z",
  data: {
    email_id: "56761188-7520-42d8-8898-ff6fc54ce618",
    created_at: "2026-02-22T23:41:11.894Z",
    from: "tom@example.com",
    to: ["acme@mail.chatnow.help"],
    bcc: [],
    cc: ["Copy@example.com"],
    received_for: ["forwarded@example.com"],
    message_id: "<111-222-333@email.example.com>",
    subject: "Where is my parcel",
    attachments: [],
  },
};
/** And of that email's content, which it only gives when asked. */
const CONTENT = {
  object: "email",
  id: "56761188-7520-42d8-8898-ff6fc54ce618",
  to: ["acme@mail.chatnow.help"],
  from: "tom@example.com",
  created_at: "2026-02-22T23:41:11.894Z",
  subject: "Where is my parcel",
  html: "<p>It was due on <strong>Monday</strong>.</p>",
  text: "It was due on Monday.",
  headers: { from: "Tom Baker <tom@example.com>", "mime-version": "1.0" },
  bcc: [],
  cc: ["Copy@example.com"],
  reply_to: [],
  received_for: ["forwarded@example.com"],
  message_id: "<111-222-333@email.example.com>",
  attachments: [],
};

const signatureOf = (id: string, timestamp: string, body: string, secret = SECRET) =>
  `v1,${createHmac("sha256", Buffer.from(secret.slice("whsec_".length), "base64")).update(`${id}.${timestamp}.${body}`).digest("base64")}`;

const seconds = (date: Date) => String(Math.floor(date.getTime() / 1000));

function webhook(event: unknown, headers: Record<string, string> = {}, at = NOW) {
  const [body, id, timestamp] = [JSON.stringify(event), "msg_1", seconds(at)];
  return new Request("http://localhost/webhook", {
    method: "POST",
    body,
    headers: { "svix-id": id, "svix-timestamp": timestamp, "svix-signature": signatureOf(id, timestamp, body), ...headers },
  });
}

const answers = (content: unknown, status = 200) => vi.fn().mockImplementation(async () => new Response(JSON.stringify(content), { status }));
const env = { RESEND_API_KEY: "re_key", RESEND_WEBHOOK_SECRET: SECRET };
const read = (request: Request, fetchMock = answers(CONTENT), settings: Record<string, string | undefined> = env, now = NOW) =>
  readWebhook(request, { env: settings, fetch: fetchMock, now });

describe("a webhook call", () => {
  // Published test vectors, so that this file's own signing isn't what is trusted.
  it.each([
    ["whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw", "msg_p5jXN8AQM9LWM0D4loKWxJek", "1614265330", '{"test": 2432232314}', "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE="],
    ["whsec_plJ3nmyCDGBKInavdOK15jsl", "msg_loFOjxBNrRLzqYUf", "1731705121", '{"event_type":"ping","data":{"success":true}}', "v1,rAvfW3dJ/X/qxhsaXPOyyCGmRKsaKWcsNccKXlIktD0="],
  ])("with a published signature is let in (%s)", async (secret, id, timestamp, body, signature) => {
    const at = new Date(Number(timestamp) * 1000);
    const settings = { ...env, RESEND_WEBHOOK_SECRET: secret };
    const call = (text: string) =>
      new Request("http://localhost/webhook", { method: "POST", body: text, headers: { "svix-id": id, "svix-timestamp": timestamp, "svix-signature": signature } });
    expect(await read(call(body), answers({}), settings, at)).toEqual({ state: "ignored" });
    expect(await read(call(`${body} `), answers({}), settings, at)).toEqual({ state: "refused" });
  });

  it("is let in when any one of its signatures is right, as while the secret is being changed", async () => {
    const body = JSON.stringify(RECEIVED);
    const right = signatureOf("msg_1", seconds(NOW), body);
    expect((await read(webhook(RECEIVED, { "svix-signature": `v1,AAAA v1a,xyz ${right}` }))).state).toBe("received");
  });

  it.each([
    ["no signature", { "svix-signature": "" }],
    ["a wrong signature", { "svix-signature": `v1,${Buffer.alloc(32).toString("base64")}` }],
    ["another secret's signature", { "svix-signature": signatureOf("msg_1", seconds(NOW), JSON.stringify(RECEIVED), "whsec_plJ3nmyCDGBKInavdOK15jsl") }],
    ["another version's signature", { "svix-signature": signatureOf("msg_1", seconds(NOW), JSON.stringify(RECEIVED)).replace("v1,", "v2,") }],
    ["another ID", { "svix-id": "msg_2" }],
    ["another time", { "svix-timestamp": String(Number(seconds(NOW)) + 1) }],
    ["no time", { "svix-timestamp": "" }],
    ["a time that isn't one", { "svix-timestamp": "soon" }],
  ])("with %s is refused, and nothing is fetched", async (_, headers) => {
    const fetchMock = answers(CONTENT);
    expect(await read(webhook(RECEIVED, headers), fetchMock)).toEqual({ state: "refused" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("signed more than 5 minutes ago, or ahead, is refused", async () => {
    const at = (ms: number) => read(webhook(RECEIVED, {}, new Date(NOW.getTime() + ms)));
    expect((await at(-5 * 60_000)).state).toBe("received");
    expect((await at(5 * 60_000)).state).toBe("received");
    expect((await at(-5 * 60_000 - 1000)).state).toBe("refused");
    expect((await at(5 * 60_000 + 1000)).state).toBe("refused");
  });

  it("is refused while the signing secret isn't set", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const unsigned = (secret: string | undefined) => {
      const [body, timestamp] = [JSON.stringify(RECEIVED), seconds(NOW)];
      return read(webhook(RECEIVED, { "svix-signature": signatureOf("msg_1", timestamp, body, "whsec_") }), answers(CONTENT), { ...env, RESEND_WEBHOOK_SECRET: secret });
    };
    expect([await unsigned(undefined), await unsigned(""), await unsigned("whsec_")]).toEqual(Array(3).fill({ state: "refused" }));
    expect(log).toHaveBeenCalledWith(expect.stringContaining("RESEND_WEBHOOK_SECRET"));
    log.mockRestore();
  });

  it("about anything but a received or an undelivered email is let in and ignored", async () => {
    const fetchMock = answers(CONTENT);
    expect(await read(webhook({ type: "email.opened", data: { email_id: "1", from: "acme@mail.chatnow.help" } }), fetchMock)).toEqual({ state: "ignored" });
    expect(await read(webhook("just text"), fetchMock)).toEqual({ state: "ignored" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

// As in its documentation. "suppressed": it no longer sends to an address that bounced before.
describe("an email that couldn't be delivered", () => {
  const data = {
    created_at: "2026-02-22T23:41:11.894Z",
    email_id: "56761188-7520-42d8-8898-ff6fc54ce618",
    from: "Acme Support <acme@mail.chatnow.help>",
    to: ["tom@example.com"],
    subject: "Re: Where is my parcel [#1]",
  };
  it.each([
    ["email.bounced", { message_id: "<111-222-333@email.example.com>", bounce: { message: "The mailbox doesn't exist.", subType: "General", type: "Permanent" } }],
    ["email.suppressed", { suppressed: { message: "Resend has suppressed sending to this address", type: "OnAccountSuppressionList" } }],
  ])("is given by its ID and the address it came from (%s), with nothing fetched", async (type, more) => {
    const fetchMock = answers(CONTENT);
    expect(await read(webhook({ type, created_at: "2026-02-22T23:41:12.126Z", data: { ...data, ...more } }), fetchMock)).toEqual({
      state: "undelivered",
      email: { serviceId: "56761188-7520-42d8-8898-ff6fc54ce618", from: "acme@mail.chatnow.help", failed: ["tom@example.com"] },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("an email that was delivered (#250)", () => {
  it("is given by its ID, the address it came from and those it was delivered to, with nothing fetched", async () => {
    const fetchMock = answers(CONTENT);
    const data = { created_at: "2026-02-22T23:41:11.894Z", email_id: "56761188", from: "Acme Support <acme@mail.chatnow.help>", to: ["Tom@example.com"], subject: "Re: Where is my parcel [#1]" };
    expect(await read(webhook({ type: "email.delivered", created_at: "2026-02-22T23:41:12.126Z", data }), fetchMock)).toEqual({
      state: "delivered",
      email: { serviceId: "56761188", from: "acme@mail.chatnow.help", delivered: ["tom@example.com"] },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("a received email", () => {
  it("is fetched, and given in our own values", async () => {
    const fetchMock = answers(CONTENT);
    expect(await read(webhook(RECEIVED), fetchMock)).toEqual({
      state: "received",
      email: {
        messageId: "<111-222-333@email.example.com>",
        to: ["acme@mail.chatnow.help", "Copy@example.com", "forwarded@example.com"],
        toList: [{ name: null, address: "acme@mail.chatnow.help" }],
        ccList: [{ name: null, address: "Copy@example.com" }],
        from: { name: "Tom Baker", address: "tom@example.com" },
        subject: "Where is my parcel",
        text: "It was due on Monday.",
        html: "<p>It was due on <strong>Monday</strong>.</p>",
        answers: [],
        automatic: null,
        files: [], verdict: null,
      },
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://api.resend.com/emails/receiving/56761188-7520-42d8-8898-ff6fc54ce618?html_format=cid");
    expect(init.headers.Authorization).toBe("Bearer re_key");
  });

  it.each([
    ["written on one line each", { "in-reply-to": "<3@x>", references: "<1@x> <2@x> <3@x>" }],
    ["folded over lines, with other capitals", { "In-Reply-To": " <3@x>\r\n", References: "<1@x>\r\n\t<2@x>\r\n <3@x>" }],
    ["given as lists", { "in-reply-to": ["<3@x>"], references: ["<1@x> <2@x>", "<3@x>"] }],
  ])("names the emails it answers, the latest first, from its reply headers %s", async (_, headers) => {
    expect(await read(webhook(RECEIVED), answers({ ...CONTENT, headers }))).toMatchObject({ email: { answers: ["<3@x>", "<2@x>", "<1@x>"] } });
  });

  describe("with files (#198)", () => {
    const rawAt = "https://cdn.resend.example/raw?signature=1";
    const content = { ...CONTENT, attachments: [{ id: "1", filename: "lid.jpg", content_type: "image/jpeg" }], raw: { download_url: rawAt } };
    const raw = 'Content-Type: multipart/mixed; boundary=B\r\n\r\n--B\r\nContent-Type: image/jpeg; name="lid.jpg"\r\nContent-Transfer-Encoding: base64\r\n\r\n/9j/\r\n--B--\r\n';
    const answersWith = (status: number) =>
      vi.fn().mockImplementation(async (url: string) => (url === rawAt ? new Response(raw, { status }) : new Response(JSON.stringify(content))));

    it("has them from the whole email, fetched without our key", async () => {
      const fetchMock = answersWith(200);
      const call = await read(webhook(RECEIVED), fetchMock);
      expect(call).toMatchObject({ email: { text: "It was due on Monday.", files: [{ name: "lid.jpg", type: "image/jpeg", inline: false }] } });
      expect(call.state === "received" && Buffer.from(call.email.files[0].content).toString("hex")).toBe("ffd8ff");
      expect(fetchMock.mock.calls[1][1].headers).toBeUndefined();
    });

    it("isn't taken when they can't be fetched, so that the service calls again", async () => {
      await expect(read(webhook(RECEIVED), answersWith(503))).rejects.toThrow("503");
    });
  });

  it("names none when its reply headers have no Message-ID in them", async () => {
    const headers = { "in-reply-to": "your email of Monday", references: null };
    expect(await read(webhook(RECEIVED), answers({ ...CONTENT, headers }))).toMatchObject({ email: { answers: [] } });
  });

  it("says when it is automatic, by its headers, its sender or the report it carries", async () => {
    const automatic = async (values: object) => {
      const call = await read(webhook(RECEIVED), answers({ ...CONTENT, ...values }));
      return call.state === "received" && call.email.automatic;
    };
    expect(await automatic({ headers: { "auto-submitted": "auto-replied" } })).toBe("automatic_reply");
    expect(await automatic({ from: "Mail Delivery Subsystem <mailer-daemon@example.com>" })).toBe("delivery_failure");
    expect(await automatic({ attachments: [{ id: "1", content_type: "message/delivery-status" }, { id: "2", content_type: null }] })).toBe("delivery_failure");
    expect(await automatic({ attachments: null })).toBeNull();
  });

  it("can have gaps: no name, subject, text, HTML or Message-ID", async () => {
    const event = { ...RECEIVED, data: { ...RECEIVED.data, message_id: null, subject: null, cc: null } };
    const content = { ...CONTENT, message_id: null, subject: null, text: null, html: null, headers: null, cc: null };
    expect(await read(webhook(event), answers(content))).toMatchObject({
      email: {
        messageId: "56761188-7520-42d8-8898-ff6fc54ce618",
        from: { name: null, address: "tom@example.com" },
        subject: "",
        text: "",
        html: "",
      },
    });
  });

  it("throws when its content can't be fetched, so that the service delivers it again", async () => {
    await expect(read(webhook(RECEIVED), answers({}, 401))).rejects.toThrow(/401/);
    await expect(read(webhook(RECEIVED), vi.fn().mockRejectedValue(new Error("network down")))).rejects.toThrow(/network down/);
    await expect(read(webhook(RECEIVED), answers("nonsense"))).rejects.toThrow();
    await expect(read(webhook(RECEIVED), answers(CONTENT), { RESEND_WEBHOOK_SECRET: SECRET })).rejects.toThrow(/RESEND_API_KEY/);
  });
});
