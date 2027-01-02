// What reaches Slack, and what the automation remembers of it. What happens on a batch, and in which words: tick.test.mts and
// messages.test.mts.
import { describe, expect, it } from "vitest";
import type { Comment, GitHub, Pull } from "./github.mts";
import { connectSlack, type News, sendNews, startNews } from "./slack.mts";

const batch = (number: number) => ({ number }) as Pull;

function setUp() {
  const comments = new Map<number, Comment[]>();
  const sent: string[] = [];
  const logged: string[] = [];
  const world = { now: new Date("2027-01-02T10:00:00Z"), answer: null as { problem: string; answered: boolean } | null, edits: true, batches: [batch(1)], on: true };
  let id = 0;
  const github = {
    comments: async (number: number) => (comments.get(number) ?? []).map((one) => ({ ...one })),
    async comment(number: number, body: string) {
      comments.set(number, [...(comments.get(number) ?? []), { id: ++id, body }]);
      return id;
    },
    async editComment(which: number, body: string) {
      if (!world.edits) throw new Error("GitHub answered 502");
      for (const list of comments.values()) for (const one of list) if (one.id === which) one.body = body;
    },
  } as unknown as GitHub;
  const send = async (message: string) => {
    if (world.answer === null) sent.push(message);
    return world.answer;
  };
  const run = (find: (news: News) => void, complete = true) => {
    const news = startNews();
    find(news);
    return sendNews({ github, send: world.on ? send : null, now: world.now, log: (line) => void logged.push(line) }, world.batches, news, complete);
  };
  const later = (minutes: number) => void (world.now = new Date(world.now.getTime() + minutes * 60_000));
  return { world, sent, logged, comments, run, later };
}
const refuses = (status: number) => ({ problem: `it answered ${status}`, answered: true });
/** Slack is on, and knows of nothing. */
async function switchedOn() {
  const w = setUp();
  await w.run(() => {});
  return w;
}
const say = (...keys: string[]) => (news: News) => keys.forEach((key) => news.tell(key, () => `⚪ ${key}`));

describe("a message", () => {
  it("is sent once, however often the run is repeated", async () => {
    const w = await switchedOn();
    for (let i = 0; i < 3; i++) await w.run(say("a"));
    expect(w.sent).toEqual(["⚪ a"]);
    expect(w.comments.get(1)).toHaveLength(1);
  });

  it("is sent by the next run when Slack refuses it, once, and in the words that are right by then", async () => {
    const w = await switchedOn();
    let next = "#1";
    const find = (news: News) => news.tell("a", () => `⚪ Next: ${next}`);
    w.world.answer = refuses(500);
    await w.run(find);
    w.world.answer = null;
    next = "#2";
    await w.run(find);
    await w.run(find);
    expect(w.sent).toEqual(["⚪ Next: #2"]);
  });

  it("isn't sent late when it is no longer so, but is kept when a run couldn't read everything", async () => {
    const w = await switchedOn();
    w.world.answer = refuses(500);
    await w.run(say("a", "b"));
    w.world.answer = null;
    await w.run(say("b"), false);
    expect(w.sent).toEqual(["⚪ b"]);
    await w.run(say("a"));
    expect(w.sent).toEqual(["⚪ b", "⚪ a"]);
    w.world.answer = refuses(500);
    await w.run(say("c"));
    w.world.answer = null;
    await w.run(() => {});
    expect(w.sent).toHaveLength(2);
  });

  it("doesn't hold the others up when it alone is refused, but one that isn't answered does, as Slack is down", async () => {
    const w = await switchedOn();
    w.world.answer = refuses(400);
    await w.run(say("a", "b"));
    expect(w.logged.filter((line) => line.includes("answered 400"))).toHaveLength(2);
    w.world.answer = { problem: "it didn't answer (TimeoutError)", answered: false };
    await w.run(say("a", "b"));
    expect(w.logged.filter((line) => line.includes("didn't answer"))).toHaveLength(1);
  });

  it("isn't sent when GitHub doesn't take the note of it, and is by the next run", async () => {
    const w = await switchedOn();
    w.world.edits = false;
    await expect(w.run(say("a"))).rejects.toThrow("502");
    expect(w.sent).toEqual([]);
    w.world.edits = true;
    await w.run(say("a"));
    expect(w.sent).toEqual(["⚪ a"]);
  });

  it("isn't worded again once sent, and one that can't be worded is tried again", async () => {
    const w = await switchedOn();
    let worded = 0;
    const words = () => {
      if (++worded === 1) throw new Error("GitHub answered 502");
      return "⚪ a";
    };
    for (let i = 0; i < 4; i++) await w.run((news) => { news.tell("a", words); news.tell("b", () => "⚪ b"); });
    expect(worded).toBe(2);
    expect(w.sent).toEqual(["⚪ b", "⚪ a"]);
  });

  it("is said again when it was over and happens again", async () => {
    const w = await switchedOn();
    await w.run(say("ci 5"));
    await w.run((news) => news.forget((key) => key === "ci 5"));
    await w.run(say("ci 5"));
    expect(w.sent).toEqual(["⚪ ci 5", "⚪ ci 5"]);
  });

  it("waits until it has been so for its time, and isn't said when it is over before", async () => {
    const w = await switchedOn();
    const wait = (key: string) => (news: News) => news.tell(key, () => `🔴 ${key}`, { afterMinutes: 60 });
    await w.run(wait("a"));
    w.later(59);
    await w.run(wait("a"));
    expect(w.sent).toEqual([]);
    w.later(1);
    await w.run(wait("a"));
    await w.run(wait("a"));
    expect(w.sent).toEqual(["🔴 a"]);
    await w.run(wait("b"));
    w.later(30);
    await w.run((news) => news.forget((key) => key === "b"));
    w.later(40);
    await w.run(wait("b"));
    expect(w.sent).toEqual(["🔴 a"]);
  });
});

describe("what it remembers", () => {
  it("goes along to the next batch", async () => {
    const w = await switchedOn();
    await w.run(say("a"));
    w.world.batches = [batch(2), batch(1)];
    await w.run(say("a", "b"));
    w.world.batches = [batch(3), batch(2), batch(1)];
    await w.run(say("a", "b"));
    expect(w.sent).toEqual(["⚪ a", "⚪ b"]);
    expect(w.comments.get(2)).toHaveLength(1);
  });

  it("can't be read as part of the page, whatever is in it", async () => {
    const w = await switchedOn();
    await w.run(say("--> @someone closes #5 <b>"));
    const [{ body }] = w.comments.get(1)!;
    expect(body.match(/-->/g)).toHaveLength(1);
    expect(body).not.toMatch(/@someone|#5|<b>/);
    await w.run(say("--> @someone closes #5 <b>"));
    expect(w.sent).toHaveLength(1);
  });

  it("stays small, and never drops what is still so", async () => {
    const w = await switchedOn();
    await w.run(say("decide 166"));
    w.sent.length = 0;
    for (let i = 0; i < 6; i++) {
      w.later(60);
      await w.run(say("decide 166", ...Array.from({ length: 100 }, (_, n) => `merged ${i}-${n}`)));
    }
    expect(w.sent).not.toContain("⚪ decide 166");
    expect(w.comments.get(1)![0].body.match(/merged/g)).toHaveLength(499);
    expect(w.comments.get(1)![0].body.length).toBeLessThan(60_000);
  });
});

describe("switching it on", () => {
  it("sends nothing about what there is already, nor about what waits", async () => {
    const w = setUp();
    const find = (news: News) => {
      say("a")(news);
      news.tell("b", () => "🔴 b", { afterMinutes: 60 });
    };
    await w.run(find);
    w.later(90);
    await w.run(find);
    expect(w.sent).toEqual([]);
    await w.run(say("a", "c"));
    expect(w.sent).toEqual(["⚪ c"]);
  });

  it("waits for a run that could read everything", async () => {
    const w = setUp();
    await w.run(say("a"), false);
    await w.run(say("a", "b"));
    expect(w.sent).toEqual([]);
  });

  it("starts afresh after it was off", async () => {
    const w = await switchedOn();
    w.world.batches = [batch(2), batch(1)];
    await w.run(() => {});
    w.world.on = false;
    await w.run(say("a"));
    await w.run(say("a"));
    w.world.on = true;
    await w.run(say("a", "b"));
    await w.run(say("c"));
    expect(w.sent).toEqual(["⚪ c"]);
  });

  it("touches nothing without the webhook", async () => {
    const w = setUp();
    w.world.on = false;
    await w.run(say("a"));
    expect(w.comments.size).toBe(0);
  });
});

describe("Slack itself", () => {
  const WEBHOOK = "https://hooks.slack.test/services/T0/B0/secret";
  function slack(answer: () => Promise<Response>, owner?: string) {
    const asked: { url: string; body: { text: string; blocks: { text: { text: string; verbatim: boolean } }[] } }[] = [];
    const send = connectSlack({ webhook: WEBHOOK, owner, timeoutMs: 20, fetch: (async (url: string, options: RequestInit) => {
      asked.push({ url, body: JSON.parse(String(options.body)) });
      return answer();
    }) as typeof fetch });
    return { send, asked };
  }
  const ok = async () => new Response("ok");

  it("tags the owner in a red message only", async () => {
    const { send, asked } = slack(ok, "U012AB");
    expect([await send("🔴 Do this"), await send("⚪ Nothing")]).toEqual([null, null]);
    expect(asked.map(({ body }) => body.text)).toEqual(["🔴 <@U012AB> Do this", "⚪ Nothing"]);
    expect(asked[0]).toMatchObject({ url: WEBHOOK, body: { blocks: [{ text: { text: "🔴 <@U012AB> Do this", verbatim: true } }] } });
  });

  it.each([undefined, "", "!channel", "mohsin"])("still sends without a right member ID: %s", async (owner) => {
    const { send, asked } = slack(ok, owner);
    await send("🔴 Do this");
    expect(asked[0].body.text).toBe("🔴 Do this");
  });

  it("says why it wasn't taken, never where it was sent", async () => {
    const refused = await slack(async () => new Response("no_service", { status: 404 })).send("⚪ a");
    const down = await slack(async () => { throw new TypeError(`Failed to parse URL from ${WEBHOOK}`); }).send("⚪ a");
    expect([refused, down]).toEqual([refuses(404), { problem: "it didn't answer (TypeError)", answered: false }]);
    const slow = connectSlack({ webhook: WEBHOOK, timeoutMs: 5, fetch: ((_: string, { signal }: RequestInit) => new Promise((_, fail) => signal!.addEventListener("abort", () => fail(signal!.reason)))) as typeof fetch });
    expect(await slow("⚪ a")).toMatchObject({ problem: "it didn't answer (TimeoutError)" });
  });
});
