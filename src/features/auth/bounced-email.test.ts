// The holding page says when its email bounced (#274). Real Postgres (PGlite, in memory), a mail service that is a list
// and a fake clock.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import { testChatNowMail, type TestChatNowMail } from "@/test/chatnow-emails";
import { testDatabases } from "@/test/databases";
import { newestSignUpEmails, recordSignUpBounce } from "./bounced-email";
import { changeEmail, resendFromHoldingPage } from "./change-email";
import { signUpOwner } from "./sign-up";
import { findSignUp } from "./unfinished-sign-ups";

let regionDbs: RegionDbs;
let main: MainDb;
/** Its mail service's IDs for the emails it takes are "service-1", "service-2" and so on. */
let by: TestChatNowMail;

const start = new Date("2026-12-28T09:00:00Z");
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));
const MINUTE = 60_000;
const email = "priya@example.com";

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  ({ main, regionDbs } = await testDatabases());
  by = testChatNowMail(regionDbs);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function signUp({ slug = "acme", region = "uk", address = email } = {}) {
  const result = await signUpOwner(
    { regionDbs, main, chatNow: by.chatNow },
    { email: address, password: "correct-horse-1", workspaceName: "Acme", workspaceAddress: slug, timezone: "Europe/London", dataRegion: region },
  );
  if (!result.ok) throw new Error("sign-up failed");
  const db: RegionDb = await regionDbs(region);
  return { id: result.workspaceId, deps: { db, region, chatNow: by.chatNow }, bounced: async () => (await findSignUp(db, result.workspaceId))!.emailBouncedAt };
}
const bounce = (serviceId: string, failed = [email]) => recordSignUpBounce(regionDbs, { serviceId, failed });

describe("a verification email that bounced", () => {
  it.each(["eu", "uk"])("is recorded on its sign-up, whichever data region that is in (%s)", async (region) => {
    const signedUp = await signUp({ region });
    expect(await signedUp.bounced()).toBeNull();
    expect(await bounce("service-1")).toBe(true);
    expect(await signedUp.bounced()).toEqual(start);
  });

  it("is recorded on no other sign-up with the same address", async () => {
    const first = await signUp();
    const second = await signUp({ slug: "bolt" });
    await bounce("service-2");
    expect(await first.bounced()).toBeNull();
    expect(await second.bounced()).not.toBeNull();
  });

  it("is forgotten once another email goes, and an older email's bounce no longer counts", async () => {
    const signedUp = await signUp();
    await bounce("service-1");
    at(MINUTE);
    expect((await resendFromHoldingPage(signedUp.deps, signedUp.id)).status).toBe("sent");
    expect(await signedUp.bounced()).toBeNull();

    at(2 * MINUTE);
    expect(await bounce("service-1")).toBe(false);
    expect(await signedUp.bounced()).toBeNull();
    expect(await bounce("service-2")).toBe(true);
  });

  it("still shows when another email couldn't be handed over", async () => {
    const signedUp = await signUp();
    await bounce("service-1");
    at(MINUTE);
    vi.spyOn(console, "error").mockImplementation(() => {});
    by.failNext(Infinity);
    await resendFromHoldingPage(signedUp.deps, signedUp.id);
    expect(await signedUp.bounced()).not.toBeNull();
  });

  it("is forgotten when the address changes, even if no email can go to the new one now", async () => {
    const signedUp = await signUp();
    await bounce("service-1");
    at(MINUTE);
    vi.spyOn(console, "error").mockImplementation(() => {});
    by.failNext(Infinity);
    expect(await changeEmail(signedUp.deps, signedUp.id, { email: "sam@example.com" })).toEqual({ ok: true, email: "sam@example.com" });
    expect(await signedUp.bounced()).toBeNull();
    expect(await bounce("service-1")).toBe(false);
  });
});

describe("news of an email no sign-up waits on", () => {
  it("changes nothing", async () => {
    const signedUp = await signUp();
    at(MINUTE);
    expect(await bounce("a password reset's")).toBe(false);
    expect(await bounce("someone else's", ["tom@example.com"])).toBe(false);
    expect(await signedUp.bounced()).toBeNull();
  });

  it("is asked for again while an email to that address may have been sent and its ID not saved yet", async () => {
    let answer = () => {};
    const slow = testChatNowMail(regionDbs, { answersAfter: new Promise((resolve) => (answer = resolve)), serviceId: (count) => `slow-${count}` });
    const signedUp = await signUp();
    at(MINUTE);
    const pressed = resendFromHoldingPage({ ...signedUp.deps, chatNow: slow.chatNow }, signedUp.id);
    await vi.waitFor(async () => {
      await expect(bounce("slow-1")).rejects.toThrow("being sent");
    });
    // Nor once two tries have got no answer, each in its 10 seconds, and the third is on its way (#464).
    at(MINUTE + 32_000);
    await expect(bounce("slow-1")).rejects.toThrow("being sent");
    // Nobody else's news waits for it.
    expect(await bounce("other", ["tom@example.com"])).toBe(false);
    await vi.waitFor(() => {
      answer();
      return expect(pressed).resolves.toMatchObject({ status: "sent" });
    });
    expect(await bounce("slow-1")).toBe(true);
  });
});

describe("the test page's bounce", () => {
  it("bounces the newest email of each sign-up with that address, in any region", async () => {
    const [first, second, other] = [await signUp(), await signUp({ slug: "bolt", region: "eu" }), await signUp({ slug: "cog", address: "sam@example.com" })];
    const newest = await newestSignUpEmails(regionDbs, "priya@example.com");
    expect(newest).toHaveLength(2);
    expect(await first.bounced()).toBeNull();
    for (const serviceId of newest) expect(await bounce(serviceId)).toBe(true);
    expect(await first.bounced()).not.toBeNull();
    expect(await second.bounced()).not.toBeNull();
    expect(await other.bounced()).toBeNull();
    expect(await newestSignUpEmails(regionDbs, "nobody@example.com")).toEqual([]);
  });
});
