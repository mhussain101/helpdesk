// The messages against the wording the owner approved in #559, word for word. `shown` is what Slack shows of one.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Next, Ticket } from "../claude-hooks/ticket-rules.mts";
import { smoke } from "../smoke.mts";
import type { Issue, Pull } from "./github.mts";
import {
  batchClosed, batchMerged, batchReady, batchStuck, called, ciFailed, ciStillFails, fixWaits, hasConflict, liveSiteFailed, pullMerged, pullOpened,
  pullReady, releaseBuilt, specWithoutTickets, suiteFailed, ticketTakenOut, toDecide, workflowFailed,
} from "./messages.mts";
import type { Merged } from "./rules.mts";

const root = path.join(import.meta.dirname, "../..");
const REPO = "mhussain101/helpdesk";
const pull = (number: number, title: string, body = ""): Pull => ({
  number, title, body, url: `https://github.test/pull/${number}`, draft: false, open: true, createdAt: new Date(), mergedAt: null, mergeCommit: null,
  head: `feat/${number}`, sha: `sha-${number}`, base: "batch/1", labels: [], automatic: false,
});
const batch = pull(541, "Batch 2027-01-01 #3");
const issue = (number: number, title: string, body = ""): Issue => ({
  number, title, body, url: `https://github.test/issues/${number}`, type: "Feature", labels: [], parent: null, blockers: 0, openBlockers: 0, children: 0, assigned: false, ours: true,
});
const merged = (number: number, body: string, risk: Merged["risk"] = "low"): Merged => ({ number, title: `PR ${number}`, body, url: `https://github.test/pull/${number}`, risk, files: [] });
const next = (number: number): Next => ({ kind: "ticket", ticket: { number, title: "", body: "", blockers: [], started: false } satisfies Ticket });
const waits: Next = { kind: "wait", soonest: [{ what: "PR", number: 556 }], all: [{ what: "PR", number: 556 }, { what: "ticket", number: 480 }] };
const busy: Next = { kind: "busy", building: [1, 2, 3] };

const shown = (message: string) =>
  message.replace(/```\n?/g, "").replace(/<[^|>]+\|([^>]*)>/g, "$1").replaceAll("`", "").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&").trim();
const links = (message: string) => [...message.matchAll(/<([^|>]+)\|/g)].map((m) => m[1]);
const blocks = (message: string) => [...message.matchAll(/^```\n([\s\S]*?)\n```$/gm)].map((m) => m[1]);

describe("the wording of each message", () => {
  const search = pull(561, "A customer searches their requests (#520)");
  const password = pull(562, "A customer changes their password (#529)", "## Look at\n\nProfile → Password. Five wrong passwords should lock the login.\n\n## Review\n\nx");
  it.each<[string, string, string]>([
    ["1, a low-risk PR opened", pullOpened(search, "low", true, next(521)), `⚪ PR 561 is open: A customer searches their requests (low risk)
You: nothing. It merges by itself once its checks pass.
Next: /implement #521`],
    ["2, a high-risk PR opened", pullOpened(password, "high", true, next(522)), `⚪ PR 562 is open: A customer changes their password (high risk)
You: nothing yet. I'll tell you when it's ready to test.
Next: /implement #522`],
    ["3, a high-risk PR is ready", pullReady(password, "high", REPO), `🔴 PR 562 is ready for you: A customer changes their password
You: test it on its preview, then merge it.
Look at: Profile → Password. Five wrong passwords should lock the login.
gh pr merge 562 --repo mhussain101/helpdesk --squash`],
    ["4, a ticket PR merged", pullMerged(search, 5, next(523)), `⚪ PR 561 merged. The batch has 5 of 12 tickets.
Next: /implement #523`],
    ["5, CI failed", ciFailed(search), `⚪ CI failed on PR 561: A customer searches their requests
You: nothing yet. The session that opened it should fix it.`],
    ["6, it still fails", ciStillFails(search), `🔴 PR 561 has been failing for an hour.
You: paste this into the session that opened it, or a new one:
/diagnosing-bugs PR 561 is failing. Find the cause, fix it and push.`],
    ["7, a conflict", hasConflict(search), `🔴 PR 561 has a conflict, so it can't merge.
You: paste this into the session that opened it, or a new one:
/resolving-merge-conflicts PR 561, as docs/agents/batches.md says`],
    ["8, a batch closed", batchClosed(batch, 12), `⚪ Batch 2027-01-01 #3 has closed with 12 tickets.
You: nothing yet. The full suite is running, and I'll tell you when to merge.`],
    ["9, a batch is ready", batchReady(batch, REPO), `🔴 Batch 2027-01-01 #3 is ready to merge.
You: read its decisions, then merge.
gh pr merge 541 --repo mhussain101/helpdesk --merge`],
    ["10, its suite failed twice", suiteFailed(batch), `⚪ Batch 2027-01-01 #3 failed its tests twice.
You: nothing. Claude is trying one fix.`],
    ["11, Claude's fix waits", fixWaits(batch, pull(563, "Fix"), REPO), `🔴 Claude's fix for Batch 2027-01-01 #3 works, but it's high risk.
You: read PR 563, then merge it.
gh pr merge 563 --repo mhussain101/helpdesk --squash`],
    ["12, a ticket is taken out", ticketTakenOut(batch, [pull(544, "A")]), `⚪ PR 544 is being taken out of Batch 2027-01-01 #3, because the tests fail with it.
You: nothing. It comes back in the next batch as a high-risk PR.`],
    ["13, a batch is stuck", batchStuck(batch), `🔴 Batch 2027-01-01 #3 is stuck. Claude couldn't fix it.
You: paste this into a new session:
/diagnosing-bugs The full suite fails on batch PR 541. Find the cause and fix it as docs/agents/batches.md says.`],
    ["14, a batch merged", batchMerged(batch, [merged(544, "## Look at\n\n- The new Profile screen"), merged(540, "## Look at\n\n- The reply email's wording", "high")], next(519)),
      `🔴 Batch 2027-01-01 #3 has merged and is going live. The next batch is open.
You: do these in order.
1. Once it's live, look at:
   - The reply email's wording (PR 540)
   - The new Profile screen (PR 544)
2. Tidy up. In a new session, on Sonnet: /tidy-issues
3. Start the next ticket, in another new session: /implement #519`],
    ["18, something to decide", toDecide(issue(542, "What went wrong more than once in batch 2027-01-01 #2")), `🔴 There's something for you to decide: What went wrong more than once in batch 2027-01-01 #2
You: paste this into a new session:
Explain issue #542 simply, and give me your recommendation for each choice.`],
    ["19, a spec without tickets", specWithoutTickets(issue(580, "Spec: Release 4, a team")), `🔴 The spec for Release 4 is filed, but it has no tickets yet.
You: paste this into the session that wrote it, or a new one on Fable:
/to-tickets #580`],
    ["20, a workflow failed", workflowFailed("Ticket in progress", "https://github.test/runs/9"), `🔴 "Ticket in progress" failed on GitHub.
You: paste this into a new session:
/diagnosing-bugs The workflow "Ticket in progress" failed: https://github.test/runs/9. Find the cause and fix it.`],
  ])("%s", (_, message, wording) => expect(shown(message)).toBe(wording));

  it("has a link in each, and at most one block to copy", () => {
    for (const message of [pullOpened(search, "low", true, next(1)), pullReady(password, "high", REPO), batchReady(batch, REPO), toDecide(issue(1, "A"))]) {
      expect(links(message).length).toBeGreaterThan(0);
      expect(blocks(message).length).toBeLessThan(2);
    }
    expect(blocks(batchReady(batch, REPO))).toEqual(["gh pr merge 541 --repo mhussain101/helpdesk --merge"]);
  });
});

describe("what's next", () => {
  const line = (what: Next | null) => shown(pullMerged(pull(1, "A"), 1, what)).split("\n").slice(1).join("\n");
  const step = (what: Next | null) => shown(batchMerged(batch, [], what)).split("\n").at(-1);

  it("says why no ticket can start", () => {
    expect(line(busy)).toBe("Next: nothing. Three tickets are being built, which is the most at once.");
    expect(line(waits)).toBe("Next: nothing. No ticket can start until PR 556 has merged.");
    expect(line({ kind: "full", waiting: Array(12).fill(1) })).toBe("Next: nothing. 12 ticket PRs wait for you. Merge some first.");
    expect(line({ kind: "nothing left" })).toBe("Next: nothing. Every ticket is built or being built.");
  });

  it("is the last step after a batch, which then has no list of things to look at when there are none", () => {
    expect(step(waits)).toBe("2. Don't start a ticket yet. None can start until PR 556 has merged.");
    expect(step(busy)).toBe("2. Don't start a ticket yet. Three tickets are being built, which is the most at once.");
    expect(shown(batchMerged(batch, [merged(1, "")], next(5)))).toContain("You: do these in order.\n1. Tidy up.");
  });

  it("is left out when GitHub didn't say", () => {
    expect(line(null)).toBe("");
    expect(step(null)).toBe("2. Start the next ticket, in another new session: it shows you which.");
  });
});

describe("text that somebody else wrote", () => {
  const nasty = "<!channel> & <@U1> <https://evil.test|click>";
  it("tags nobody and adds no link", () => {
    const message = pullOpened(pull(1, nasty), "low", true, null);
    expect(links(message)).toEqual(["https://github.test/pull/1"]);
    expect(message).not.toMatch(/<[!@]/);
    expect(shown(message)).toContain(nasty);
    for (const one of [toDecide(issue(2, nasty)), called(pull(3, nasty), nasty), pullReady(pull(4, "A", `## Look at\n\n${nasty}`), "high", REPO)]) {
      expect(one).not.toMatch(/<[!@]|<https:\/\/evil/);
    }
  });

  it("stays within what Slack takes", () => {
    const long = Array.from({ length: 9 }, () => `- ${"word ".repeat(300)}`).join("\n");
    expect(pullReady(pull(1, "x".repeat(900), `## Look at\n\n${long}`), "high", REPO).length).toBeLessThan(3000);
    expect(batchMerged(batch, [merged(1, `## Look at\n\n${long}`)], null)).toContain("4 more");
    expect(batchMerged(batch, [merged(1, `## Look at\n\n${long}`)], null).length).toBeLessThan(3000);
  });
});

describe("with automatic merging off", () => {
  it("never says that a PR merges by itself", () => {
    expect(shown(pullOpened(pull(1, "A"), "low", false, null))).toContain("You: nothing yet. I'll tell you when it's ready to merge.");
    expect(shown(pullReady(pull(1, "A"), "low", REPO))).toContain("You: merge it, as automatic merging is off.");
  });
});

describe("the live site", () => {
  const workflow = readFileSync(path.join(root, ".github/workflows/production-smoke.yml"), "utf8");
  const prompt = "Look at issue #570 and docs/runbooks/rollback.md, and tell me whether to roll back.";
  const failed = (report: string) => shown(liveSiteFailed(issue(570, "The live site failed its smoke test"), report));

  it("15, says what the smoke test found wrong", async () => {
    // What the test itself writes, so that a change to its words shows here.
    const site = (broken: string): typeof fetch => async (url) => {
      const { pathname } = new URL(String(url));
      if (pathname === broken) return new Response("", { status: 500 });
      if (pathname === "/api/status") return Response.json({ commit: "abc" });
      return new Response('One shared inbox for every email Forgot your subdomain? set up your helpdesk "/_next/static/a.css" "/_next/static/a.js"');
    };
    const reportOf = async (broken: string) => (await smoke({ url: "https://chatnow.help", retrySeconds: 0, fetch: site(broken) as never })).report;
    expect(failed(`The smoke test of https://chatnow.help failed.\n\n${await reportOf("/sign-in")}`)).toBe(
      `🔴 The live site may be broken: the sign-in page didn't load.\nYou: paste this into a new session now:\n${prompt}`,
    );
    expect(failed(await reportOf("/"))).toContain("the home page didn't load.");
    expect(failed(await reportOf("/api/status"))).toContain("a database didn't answer.");
    expect(failed(await reportOf("/_next/static/a.js"))).toContain("the home page didn't load, and 2 more things are wrong.");
    expect(failed("It stopped before it could test anything: see the run.")).toContain("the smoke test stopped before it could test it.");
  });

  it("16, says that nothing went live when CI failed on main", () => {
    const report = "CI failed on `main` for abc1234, so Vercel keeps the version before it live.";
    expect(workflow).toContain('echo "CI failed on \\`main\\` for');
    expect(failed(report)).toBe(`🔴 The new version didn't go live, because CI failed on main. The live site hasn't changed.
You: paste this into a new session:
/diagnosing-bugs CI failed on main. Find the cause and fix it.`);
  });
});

describe("17, a release is finished", () => {
  const roadmap = readFileSync(path.join(root, "docs/ROADMAP.md"), "utf8");
  const built = (release: string, planned: string[] = []) => shown(releaseBuilt(release, issue(500, `Spec: ${release}, x`), roadmap, planned));

  it("gives the steps for the next one in the roadmap", () => {
    expect(built("Release 3c")).toBe(`🔴 Release 3c is built. Next: simplify the code, then plan Release 4.
You: do these in order, on Fable.
In a new session:
1. /improve-codebase-architecture
In another new session, all in the same one:
2. /research What Release 4 needs from outside services: limits, prices and where data is stored. If it needs none, say so.
3. /grill-with-docs Release 4
4. Read the one-page brief, then type: Brief approved
5. /to-spec
6. /to-tickets`);
  });

  it("starts with /wayfinder for live chat", () => {
    expect(built("Release 5")).toContain("all in the same one:\n2. /wayfinder Release 6\n3. /research What Release 6 needs");
  });

  it("knows the order of them all, and passes over one that has a spec", () => {
    const after = (release: string, planned?: string[]) => built(release, planned).match(/then plan (.*)\./)?.[1];
    expect(["Release 3a", "Release 3b", "Release 9", "Release 9b", "Release 10", "Release 11", "Go-live"].map((release) => after(release))).toEqual(
      ["Release 3b", "Release 3c", "Release 9b", "Release 10", "Release 11", "Go-live", "Release 11b"],
    );
    expect(after("Release 3c", ["Release 4"])).toBe("Release 5");
  });

  it("only simplifies after the last one", () => {
    expect(built("Release 12")).toBe("🔴 Release 12 is built. Next: simplify the code.\nYou: on Fable, in a new session:\n1. /improve-codebase-architecture");
  });
});

it("gives a comment that has no message of its own by its first sentence, with its link", () => {
  const message = called(batch, "[PR 5](https://x.test/5) (Ticket (#10)) was taken out of the last batch, and no longer applies by itself. Ask Claude to bring it back.");
  expect(shown(message)).toBe("🔴 PR 5 (Ticket (#10)) was taken out of the last batch, and no longer applies by itself.\nThe comment on Batch 2027-01-01 #3");
  expect(links(message)).toEqual([batch.url]);
});
