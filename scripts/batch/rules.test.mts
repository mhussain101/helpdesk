import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { batchBody, behind, casesIn, closesBecause, failuresIn, firstBody, pointsToLookAt, mayMerge, type Gate, type Merged, newDecisions, nextBatch, PREVIEW, readRepeated, readVerdict, ticketsOf, whatToLookAt } from "./rules.mts";

const ready: Gate = { risk: "low", draft: false, ci: "passed", review: "passed", openComments: false, conflicts: false, missedBatch: false, revert: false };

describe("mayMerge", () => {
  it("merges a low-risk PR once CI and the review pass", () => {
    expect(mayMerge(ready)).toEqual({ merge: true });
  });

  it.each<[string, Partial<Gate>]>([
    ["it is high risk", { risk: "high" }],
    ["it is a draft", { draft: true }],
    ["CI is running", { ci: "running" }],
    ["CI failed", { ci: "failed" }],
    ["CI never ran", { ci: "none" }],
    ["the review said nothing", { review: "none" }],
    ["the review found something", { review: "failed" }],
    ["a person's comment is open", { openComments: true }],
    ["it has conflicts", { conflicts: true }],
    ["the batch is closed", { missedBatch: true }],
  ])("doesn't merge when %s", (_, change) => {
    expect(mayMerge({ ...ready, ...change }).merge).toBe(false);
  });

  it("takes a ticket out without a person, whatever its risk, but not without its verdict", () => {
    expect(mayMerge({ ...ready, revert: true, risk: "high", openComments: true }).merge).toBe(true);
    expect(mayMerge({ ...ready, revert: true, review: "none" }).merge).toBe(false);
    expect(mayMerge({ ...ready, revert: true, ci: "failed" }).merge).toBe(false);
  });
});

describe("readVerdict", () => {
  it("passes only on a clear pass", () => {
    expect(readVerdict('{"verdict":"pass","findings":[]}').passed).toBe(true);
  });
  it.each(["", "null", "not json", "{}", '{"verdict":"pass"}', '{"verdict":"maybe","findings":[]}', '{"verdict":"fail","findings":[]}'])(
    "fails on %j",
    (answer) => expect(readVerdict(answer).passed).toBe(false),
  );
  it("fails a pass that comes with a finding", () => {
    const findings = [{ file: "src/a.ts", line: 3, problem: "Loses data" }];
    expect(readVerdict(JSON.stringify({ verdict: "pass", findings }))).toEqual({ passed: false, findings, says: "1 to fix" });
  });
});

describe("closesBecause", () => {
  const at = (iso: string) => new Date(iso);

  it("closes at 12 tickets, at any hour", () => {
    const twelve = Array.from({ length: 12 }, () => at("2026-12-29T09:00:00Z"));
    expect(closesBecause(twelve, at("2026-12-29T09:30:00Z"))).toBe("it has 12 tickets");
    expect(closesBecause(twelve.slice(1), at("2026-12-29T09:30:00Z"))).toBeNull();
  });

  it("closes at 18:00 in London with at least one, in winter and in summer", () => {
    expect(closesBecause([at("2026-12-29T09:00:00Z")], at("2026-12-29T17:59:00Z"))).toBeNull();
    expect(closesBecause([at("2026-12-29T09:00:00Z")], at("2026-12-29T18:05:00Z"))).toBe("it is past 18:00");
    expect(closesBecause([at("2027-07-01T09:00:00Z")], at("2027-07-01T16:59:00Z"))).toBeNull();
    expect(closesBecause([at("2027-07-01T09:00:00Z")], at("2027-07-01T17:05:00Z"))).toBe("it is past 18:00");
    expect(closesBecause([], at("2026-12-29T18:05:00Z"))).toBeNull();
  });

  it("still closes when GitHub starts the run hours late", () => {
    expect(closesBecause([at("2026-12-29T09:00:00Z")], at("2026-12-30T02:00:00Z"))).toBe("it is past 18:00");
  });

  it("leaves a ticket merged after 18:00 for the next day's", () => {
    const evening = [at("2026-12-29T19:00:00Z")];
    expect(closesBecause(evening, at("2026-12-29T23:00:00Z"))).toBeNull();
    expect(closesBecause(evening, at("2026-12-30T18:05:00Z"))).toBe("it is past 18:00");
  });
});

it("names the next batch after London's date, and counts within a day", () => {
  expect(nextBatch(new Date("2027-07-01T23:30:00Z"), [])).toEqual({ branch: "batch/2027-07-02", title: "Batch 2027-07-02" });
  expect(nextBatch(new Date("2026-12-29T12:00:00Z"), ["batch/2026-12-29", "batch/2026-12-29-2"])).toEqual({ branch: "batch/2026-12-29-3", title: "Batch 2026-12-29 #3" });
});

it("has Vercel deploy main and the high-risk PRs' preview branches, and nothing else", () => {
  const { git } = JSON.parse(readFileSync(path.join(import.meta.dirname, "../../vercel.json"), "utf8"));
  const rules = Object.entries(git.deploymentEnabled as Record<string, boolean>);
  // Vercel's rule: a branch that matches several patterns deploys if any of them is on, and one that matches none deploys too.
  const deploys = (branch: string) => {
    const matching = rules.filter(([pattern]) => path.matchesGlob(branch, pattern));
    return matching.length === 0 || matching.some(([, on]) => on);
  };
  const now = new Date("2026-12-29T12:00:00Z");
  const tickets = ["feat/10", "ticket/518-portal-my-requests", "claude/batch-previews", "fix-typo"];
  for (const branch of [nextBatch(now, []).branch, nextBatch(now, ["batch/2026-12-29"]).branch, ...tickets]) expect(deploys(branch), branch).toBe(false);
  for (const branch of ["main", ...tickets.map((ticket) => PREVIEW + ticket)]) expect(deploys(branch), branch).toBe(true);
});

it("finds the tickets a PR closes", () => {
  expect(ticketsOf({ title: "Files on a reply (#197)", body: "Issue: #197\n\nCloses #198. See #12." })).toEqual([197, 198]);
  expect(ticketsOf({ title: "CI runs side by side", body: "" })).toEqual([]);
});

describe("failuresIn", () => {
  const stamp = (lines: string[]) => lines.map((line) => `2026-12-28T13:30:27.1506957Z ${line}`).join("\n");

  // As CI wrote it on 28 Dec 2026, with a test that passed the second time added.
  it("reads Playwright's list of what failed, without a test that passed when tried again", () => {
    const log = stamp([
      "  1) [chromium] › e2e/customers.spec.ts:55:5 › a flaky one @TC-82-01 ",
      "    Error: locator.click: Test timeout of 150000ms exceeded.",
      "  1 failed",
      "    [chromium] › e2e/smoke.spec.ts:4923:1 › people are copied in on a ticket @TC-192-01 ",
      "  1 flaky",
      "    [chromium] › e2e/customers.spec.ts:55:5 › a flaky one @TC-82-01 ",
      "  9 passed (5.2m)",
    ]);
    expect(failuresIn(log)).toEqual([{ file: "e2e/smoke.spec.ts", issues: [192] }]);
  });

  it("reads Vitest, TypeScript and ESLint, through their colours", () => {
    const log = stamp([
      "\u001b[41m\u001b[1m FAIL \u001b[22m\u001b[49m src/features/tickets/ccs.test.ts\u001b[2m > \u001b[22mCCs > adds one",
      "src/lib/phone.ts(12,3): error TS2322: Type 'string' is not assignable to type 'number'.",
      "/home/runner/work/helpdesk/helpdesk/src/components/icon.tsx",
      "   3:10  warning  'a' is defined but never used",
      "/home/runner/work/helpdesk/helpdesk/src/components/ui.tsx",
      "  12:7   error  Do not use an <a> element",
    ]);
    expect(failuresIn(log).map((f) => f.file)).toEqual(["src/features/tickets/ccs.test.ts", "src/lib/phone.ts", "src/components/ui.tsx"]);
  });

  it("finds nothing in a log that says something else", () => {
    expect(failuresIn(stamp(["npm error network timeout"]))).toEqual([]);
  });
});

const merged = (number: number, ticket: number, files: string[] = [], body = ""): Merged => ({
  number, title: `Ticket (#${ticket})`, body, url: `https://github.test/pull/${number}`, risk: "low", files,
});

describe("behind", () => {
  const [a, b] = [merged(1, 10, ["src/a.test.ts", "src/both.test.ts"]), merged(2, 20, ["src/both.test.ts"])];

  it("goes by the failing test's ticket, then by the only PR that changed the file", () => {
    expect(behind([{ file: "e2e/x.spec.ts", issues: [20] }], [a, b])).toEqual([b]);
    expect(behind([{ file: "src/a.test.ts", issues: [] }], [a, b])).toEqual([a]);
    expect(behind([{ file: "e2e/x.spec.ts", issues: [20] }, { file: "src/a.test.ts", issues: [] }], [a, b])).toEqual([b, a]);
  });

  it("doesn't guess", () => {
    expect(behind([{ file: "src/both.test.ts", issues: [] }], [a, b])).toBeNull();
    expect(behind([{ file: "e2e/x.spec.ts", issues: [20] }, { file: "src/old.test.ts", issues: [] }], [a, b])).toBeNull();
    expect(behind([], [a, b])).toBeNull();
  });
});

const testCase = (id: string, ticked = false, steps = "Click it.", branch = "feat/198-files") =>
  `- [${ticked ? "x" : " "}] **[${id}](https://github.com/o/r/blob/${branch}/docs/test-scripts/198-files.md) A case**\n\n  **Steps:**\n\n  1. ${steps}\n`;

it("reads a description's cases with their steps, and points their links at main", () => {
  const body = `Intro\n\n- [ ] Not a case\n${testCase("TC-198-01")}\n${testCase("TC-198-02", true)}\nThe end`;
  const cases = casesIn(body);
  expect(cases.map(({ id, ticked }) => [id, ticked])).toEqual([["TC-198-01", false], ["TC-198-02", true]]);
  expect(cases[0].text).toBe("**[TC-198-01](https://github.com/o/r/blob/main/docs/test-scripts/198-files.md) A case**\n\n  **Steps:**\n\n  1. Click it.");
  expect(cases[1].text).not.toContain("The end");
  // An area's own numbers too.
  expect(casesIn(`${testCase("TC-101")}\n${testCase("TC-2401", true)}`).map(({ id, ticked }) => [id, ticked])).toEqual([["TC-101", false], ["TC-2401", true]]);
});

it("finds the decisions a batch adds", () => {
  const before = "| No. | Date |\n| --- | --- |\n| 1 | 28 Dec 2026 | #198 | A | B | C |";
  expect(newDecisions(`${before}\n| 2 | 29 Dec 2026 | #199 | Sort by \\| name | By date | D |`, before)).toEqual([
    { number: "2", ticket: "#199", chosen: "Sort by \\| name", insteadOf: "By date" },
  ]);
});

describe("what to look at", () => {
  const pr = (number: number, risk: "high" | "low", section: string): Merged => ({ ...merged(number, number + 100, [], `Intro\n\n${section}\n\n## Review\n\n- Not this`), risk });

  it("reads a PR's section: each point, or each paragraph, on one line", () => {
    const read = (section: string) => pointsToLookAt(`## Checks\n\n- No\n\n${section}\n\n## Review\n\n- Not this`);
    expect(read("## Look at\n\n- Settings, Email: the new\n  wording fits\n- [ ] The email \"Reset\": reads well")).toEqual(["Settings, Email: the new wording fits", 'The email "Reset": reads well']);
    expect(read("### Look at\r\nOpen the inbox:\r\nthe badge is easy to see.\r\n\r\n1. Open a ticket")).toEqual(["Open the inbox: the badge is easy to see.", "Open a ticket"]);
    expect(pointsToLookAt("## Look at\n\nThe last section")).toEqual(["The last section"]);
  });

  it.each(["", "## Look at", "## Look at\n\nNothing", "## Look at\n\n- Nothing.", "## Look at\n\nNothing: there is no screen", "## Look at\n\n<!-- one or two lines -->", "## Look atlas\n\nA map"])(
    "finds nothing in %j",
    (section) => expect(pointsToLookAt(section)).toEqual([]),
  );

  it.each([
    ["1. The email's wording.\n\n   Click Settings.\n2. The badge", ["The email's wording. Click Settings.", "The badge"]],
    ["- Settings, Email\n  - Click Add\n  - A row appears\n- B", ["Settings, Email; Click Add; A row appears", "B"]],
    ["On the preview:\n\n- A\n- B", ["A", "B"]],
    ["A\n\n🤖 Generated with Claude Code\n\nhttps://claude.ai/code/x", ["A"]],
    ["A\n\n---\n_Generated by Claude Code_", ["A"]],
    ["None.", []], ["N/A", []], ["**Nothing**", []], ["_Nothing._", []], ["Nothing only a person can judge.", []], ["Nothing for you to look at", []],
  ])("reads %j as one point for each thing", (section, points) => {
    for (const heading of ["## Look at", "## Look at:", "**Look at**", "# look at"]) expect(pointsToLookAt(`${heading}\n\n${section}`)).toEqual(points);
  });

  it("keeps a point that only starts with the word nothing", () => {
    expect(pointsToLookAt("## Look at\n\nNothing moves when you open the menu")).toEqual(["Nothing moves when you open the menu"]);
  });

  it("puts high risk first, five at most, and says how many it left out", () => {
    const text = whatToLookAt([pr(1, "low", "## Look at\n- A\n- B"), pr(2, "low", ""), pr(3, "low", "## Look at\nC"), pr(4, "high", "## Look at\n- D\n- E"), pr(5, "high", "## Look at\n- F\n- G")])!;
    expect([...text.matchAll(/^- (\w) \(\[PR (\d)\]\(\S+\), (\w+) risk\)$/gm)].map((m) => m.slice(1).join(" "))).toEqual(["D 4 high", "E 4 high", "F 5 high", "G 5 high", "A 1 low"]);
    expect(text).toContain("2 more were left out");
    expect(whatToLookAt([pr(3, "low", "## Look at\nC")])).not.toContain("left out");
  });

  it("is at the top of the batch PR, which says so when there is nothing", () => {
    const body = batchBody(firstBody, [pr(4, "high", "## Look at\n- D")], [], [])!;
    expect(body).toMatch(/batch:start[^\n]*\n\n## What to look at\n\n- D \(\[PR 4\]/);
    expect(batchBody(firstBody, [pr(1, "low", ""), pr(2, "low", "## Look at\nNothing")], [], [])).toContain("No ticket names anything to look at, so this batch can be merged once its suite passes.");
    expect(batchBody(firstBody, [], [], [])).not.toContain("can be merged");
  });
});

describe("readRepeated", () => {
  const answer = (...mistakes: unknown[]) => JSON.stringify({ mistakes });
  const one = { mistake: "A message stays", prs: [7, 8], check: "A type" };

  it("keeps a mistake made in more than one of the batch's PRs", () => {
    expect(readRepeated(answer(one), [7, 8, 9])).toEqual([one]);
    expect(readRepeated(answer({ ...one, prs: [8, 7, 7, 99] }), [7, 8, 9])).toEqual([{ ...one, prs: [8, 7] }]);
  });

  it("drops one from a single PR, or from PRs that aren't in the batch", () => {
    expect(readRepeated(answer({ ...one, prs: [7, 7] }, { ...one, prs: [7, 99] }, { prs: [7, 8] }, null), [7, 8])).toEqual([]);
    expect(readRepeated(answer(), [7, 8])).toEqual([]);
  });

  it.each(["", "null", "not json", "{}", '{"mistakes":"none"}'])("says when %j is no answer", (text) => expect(readRepeated(text, [7, 8])).toBeNull());
});

describe("batchBody", () => {
  it("never asks for a case to be ticked", () => {
    const body = batchBody(firstBody, [merged(7, 198, [], testCase("TC-198-01"))], [], [])!;
    expect(body).not.toMatch(/\btick\b|still open|not checked/i);
    expect(body).toContain("You test these later, in the test pack's sheet");
  });

  it("lists tickets, decisions and cases, and closes the issues", () => {
    const body = batchBody(firstBody, [merged(7, 198, [], testCase("TC-198-01"))], [merged(8, 199)], [{ number: "2", ticket: "#198", chosen: "A", insteadOf: "B" }])!;
    expect(body).toContain("- closes #198 · low risk · [PR 7]");
    expect(body).toContain("Taken out");
    expect(body).not.toContain("closes #199");
    expect(body).toContain("- **2** (#198): A. Instead of: B.");
    expect(body).toContain("- [ ] **[TC-198-01]");
  });

  it("names the rules its tickets changed", () => {
    const tickets = [merged(7, 198, ["docs/requirements/files.md", "src/a.ts", "docs/DESIGN.md", "docs/agents/code-map.md", "docs/workflow.md"]), merged(8, 199, ["src/b.ts", "docs/decisions.md"])];
    const body = batchBody(firstBody, tickets, [], [])!;
    expect(body).toContain("## Rules changed");
    expect(body).toMatch(/- \[PR 7\]\(\S+\/files\): `docs\/requirements\/files.md`, `docs\/DESIGN.md`, `docs\/agents\/code-map.md`, `docs\/workflow.md`\n/);
    expect(body).not.toMatch(/- \[PR 8\]\(\S+\/files\)/);
    expect(batchBody(firstBody, [tickets[1]], [], [])).not.toContain("## Rules changed");
  });

  it("keeps the owner's ticks and their own text, and changes nothing the second time", () => {
    const tickets = [merged(7, 198, [], testCase("TC-198-01"))];
    const first = batchBody(`My note\n\n${firstBody}`, tickets, [], [])!;
    const ticked = first.replace("- [ ] **[TC-198-01]", "- [x] **[TC-198-01]");
    expect(batchBody(ticked, tickets, [], [])).toBe(ticked);
    expect(ticked).toContain("My note");
  });

  it("unticks a case that a later ticket changed", () => {
    const first = batchBody(firstBody, [merged(7, 198, [], testCase("TC-198-01", true))], [], [])!;
    expect(first).toContain("- [x] **[TC-198-01]");
    const later = [merged(7, 198, [], testCase("TC-198-01", true)), merged(8, 199, [], testCase("TC-198-01", false, "Click the other."))];
    expect(batchBody(first, later, [], [])).toContain("- [ ] **[TC-198-01]");
  });

  it("leaves steps out before GitHub refuses the length, and still keeps ticks", () => {
    const long = merged(7, 198, [], [1, 2, 3].map((n) => testCase(`TC-198-0${n}`, n > 1, "x".repeat(25_000))).join("\n"));
    const body = batchBody(firstBody, [long], [], [])!;
    expect(body.length).toBeLessThan(60_001);
    expect(casesIn(body).map((c) => [c.id, c.ticked, c.text.length > 20_000])).toEqual([["TC-198-01", false, true], ["TC-198-02", true, false], ["TC-198-03", true, false]]);
    expect(casesIn(batchBody(body, [long], [], [])!).map((c) => c.ticked)).toEqual([false, true, true]);
  });

  it("leaves a description written by hand alone", () => {
    expect(batchBody("Written by hand", [], [], [])).toBeNull();
  });
});
