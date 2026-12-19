import { mkdtemp, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { readCapturedEmails } from "./captured-emails";
import { createMailer, fileMailer, resendMailer } from "./mailer";

const mail = { to: "a@example.com", subject: "Hi", text: "Body", html: "<p>Body</p>" };

describe("fileMailer", () => {
  it("captures each email as a file", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "mail-"));
    await fileMailer(dir).send(mail);
    await fileMailer(dir).send({ ...mail, subject: "Second" });
    expect(await readdir(dir)).toHaveLength(2);
    expect((await readCapturedEmails(dir)).map((m) => m.subject).sort()).toEqual(["Hi", "Second"]);
    expect((await readCapturedEmails(dir))[0]).toMatchObject({ text: "Body", html: "<p>Body</p>" });
  });
});

describe("resendMailer", () => {
  it("makes one authenticated call from EMAIL_FROM", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    await resendMailer({ apiKey: "re_key", from: "Help <help@x.com>", fetch: fetchMock }).send(mail);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers.Authorization).toBe("Bearer re_key");
    expect(JSON.parse(init.body)).toMatchObject({ from: "Help <help@x.com>", to: ["a@example.com"],
      subject: "Hi",
      text: "Body",
      html: "<p>Body</p>",
    });
  });

  it("fails loudly when Resend refuses", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("no", { status: 403 }));
    await expect(resendMailer({ apiKey: "k", from: "f", fetch: fetchMock }).send(mail)).rejects.toThrow(/403/);
  });
});

describe("createMailer", () => {
  it("refuses to start on Vercel without both settings", () => {
    expect(() => createMailer({ VERCEL: "1" })).toThrow(/RESEND_API_KEY and EMAIL_FROM/);
    expect(() => createMailer({ VERCEL: "1", RESEND_API_KEY: "k" })).toThrow(/EMAIL_FROM/);
    expect(() => createMailer({ VERCEL: "1", EMAIL_FROM: "f" })).toThrow(/RESEND_API_KEY/);
  });
  it("starts on Vercel with both, and anywhere else with neither", () => {
    expect(() => createMailer({ VERCEL: "1", RESEND_API_KEY: "k", EMAIL_FROM: "f" })).not.toThrow();
    expect(() => createMailer({})).not.toThrow();
  });
});
