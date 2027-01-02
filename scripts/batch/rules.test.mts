import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { batchBody, behind, casesIn, closesBecause, failuresIn, firstBody, pointsToLookAt, mayMerge, type Gate, type Merged, newDecisions, nextBatch, PREVIEW, readRepeated, readVerdict, ticketsOf, whatToLookAt, wrongCases, wrongDecisions, wrongTicket } from "./rules.mts";

const ready: Gate = { risk: "low", draft: false, ci: "passed", decisions: "passed", ticket: "passed", review: "passed", openComments: false, conflicts: false, missedBatch: false, revert: false };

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
    ["its description doesn't match its decisions", { decisions: "failed" }],
    ["its decisions are being checked", { decisions: "running" }],
    ["its decisions were never checked", { decisions: "none" }],
    ["its description names another ticket or other test cases", { ticket: "failed" }],
    ["its ticket and test cases are being checked", { ticket: "running" }],
    ["its ticket and test cases were never checked", { ticket: "none" }],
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
  // A ticket's own file.
  expect(newDecisions(`${before}\n| 199.1 | 29 Dec 2026 | #199 | By name | By date | D |`, before)).toEqual([
    { number: "199.1", ticket: "#199", chosen: "By name", insteadOf: "By date" },
  ]);
});

describe("a ticket PR's \"Decisions logged\"", () => {
  const log = (...rows: (number | string)[]) =>
    ["| No. | Date | Ticket | Chosen | Instead of | Looked in |", "| --- | --- | --- | --- | --- | --- |", ...rows.map((row) => `| ${row} | 2 Jan 2027 | #1 | A | B | C |`)].join("\n");
  const wrong = (section: string, now: string, before = log(177, 178, 179)) => wrongDecisions(`Closes #1\n\n${section}\n\n## Look at\n\n- 5 things`, now, before);
  const two = log(177, 178, 179, 189, 190);

  it("is wrong when it cites another PR's numbers, as in #503, and right once corrected", () => {
    const says = wrong("## Decisions\n\n- 178: `parcel` joins the list.\n- 179: the driver adds the letters.", two);
    expect(says).toContain("doesn't name 189 and 190");
    expect(says).toContain("names 178 and 179");
    expect(wrong("## Decisions\n\n- 189: `parcel` joins the list.\n- 190: the driver adds the letters.", two)).toBeNull();
  });

  it("is wrong when it says \"None\" but rows were added, as in #499, and right once corrected", () => {
    const three = log(177, 178, 179, 189, 190, 191);
    expect(wrong("## Decisions logged\n\nNone logged.", three)).toContain("doesn't name 189, 190 and 191");
    expect(wrong("## Decisions logged\n\nIn `docs/decisions.md`:\n- **189**: Sign in keeps\n  20 letters.\n- **190**: the cursor.\n- **191**: Add CC.\n\n`route.ts` keeps its plain forms: it is a page for tests.", three)).toBeNull();
  });

  it("is wrong when it isn't there but rows were added", () => {
    expect(wrong("", two)).toContain('no section "Decisions logged"');
    expect(wrong("## Decisions for the owner\n\n- 189: A\n- 190: B", two)).toContain('no section "Decisions logged"');
  });

  it.each(["", "## Decisions logged\n\nNone.", "## Decisions logged\n\nNone: D103, TC-143-02 and #558 say how.", "## Decisions\r\n\r\nNone logged. TC-143-02 is gone.", "## Decisions logged\n\n**None.** One that failed counts towards the 200."])("is right in %j when no rows were added", (section) => {
    expect(wrong(section, log(177, 178, 179))).toBeNull();
  });

  it("is wrong when it cites a decision but no rows were added", () => {
    expect(wrong("## Decisions logged\n\n- 178: A", log(177, 178, 179))).toContain("names 178");
  });

  it("reads the numbers before the colon, or all of them without one, as in #553", () => {
    const one = log(177, 178, 179, 219);
    expect(wrong("## Decisions logged\n\n219 (218 is used by #558).", one)).toContain("names 218");
    for (const right of ["219.", "- 219 (#558): A", "- [x] **219** (Owner's request): the first 20, which decision 49 took away", "* Row 219: A", "- `219`: A at 10:30"]) {
      expect(wrong(`## Decisions logged\n\n${right}`, one), right).toBeNull();
    }
    for (const line of ["**Decisions logged:** 219 (218 is used by #558).", "## Decisions logged: 219 and 218"]) expect(wrong(line, one)).toContain("names 218");
    expect(wrong("**Decisions logged:** 219", one)).toBeNull();
    // Each row has a number of its own.
    expect(wrong("## Decisions logged\n\n189 to 191: A", log(177, 178, 179, 189, 190, 191))).toContain("doesn't name 190");
  });

  it.each([
    "189: A\n190: B", "189. A\n190. B", "1. 189: A\n2. 190: B", "- In `docs/decisions.md`:\n  - 189: A\n  - 190: B", "**189: A**\n\n**190: B**",
    "- 189: a line that is cut\n  20 words in\n- 190: B\n20 more", "- 189, 190 (the owner's): A\n\n**Look at**\n\n- 5 things",
  ])("finds each decision in %j", (section) => {
    expect(wrong(`## Decisions logged\n\n${section}`, two)).toBeNull();
    expect(wrong(`## Decisions logged\n\n${section}`, log(177, 178, 179, 189))).toContain("names 190");
  });

  it("knows the decisions of a ticket's own file by their whole number", () => {
    const own = log(177, 178, 179, "467.1", "467.2");
    for (const right of ["- 467.1: A\n- 467.2: B", "467.1: A\n467.2: B", "467.1. A\n467.2. B", "1. 467.1: A\n2. 467.2: B", "- **467.1** (#467): the first 20\n- `467.2`: B", "**467.1: A**\n\n**467.2: B**", "467.1, 467.2."]) {
      expect(wrong(`## Decisions logged\n\n${right}`, own), right).toBeNull();
    }
    expect(wrong("## Decisions logged\n\n- 467.1: A", own)).toContain("doesn't name 467.2");
    // "#467.1" is no number, as "#558" isn't, and its ".1" isn't decision 1.
    expect(wrong("## Decisions logged\n\n- #467.1: A\n- 467.2: B", own)).toMatch(/doesn't name 467\.1, which this PR adds\. Write/);
    expect(wrong("## Decisions logged\n\n- 467: A", own)).toContain("doesn't name 467.1 and 467.2");
    expect(wrong("## Decisions logged\n\n- 467.1: A\n- 467.2: B\n- 467.10: C", own)).toContain("names 467.10");
  });

  it("may name a row that the PR changes, but needn't", () => {
    const now = log(177, 178, 179).replace("| 178 | 2 Jan 2027 | #1 | A", "| 178 | 2 Jan 2027 | #1 | **Confirmed by the owner**: A");
    expect(wrong("## Decisions logged\n\n- 178: confirmed", now)).toBeNull();
    expect(wrong("## Decisions logged\n\nNone.", now)).toBeNull();
    expect(wrong("## Decisions logged\n\n- 177: A", now)).toContain("names 177");
    // Not changed but added: the row that had the number first is still there.
    expect(wrong("## Decisions logged\n\nNone.", `${log(177, 178, 179)}\n| 179 | 2 Jan 2027 | #2 | D | E | F |`)).toContain("doesn't name 179");
  });
});

describe("the ticket that a PR's description names", () => {
  const wrong = (body: string, title = "A customer marks a request as solved (#525)") => wrongTicket({ title, body });

  it("is wrong when it is another ticket than the title's, as in #584 and #589, and right once corrected", () => {
    const says = wrong("Issue: #562\n\n**What you can now do:** see what an issue lacks.");
    expect(says).toContain("names #562");
    expect(says).toContain("#525");
    expect(wrong("Issue: #525 · Spec: #500\n\n## What a user can now do")).toBeNull();
  });

  it.each(["Closes #562. Part of #500.", "**Ticket:** #562", "None: no rule is touched. Spec: #500. Ticket: #562", "Issue: [#562](https://github.com/o/r/issues/562)", "Fixes: #562\r\n\r\nNothing to set up.", "For #562. Part of #500.", "**Issue #562**", "Intro\n\nImplements #562", "Issue: https://github.com/o/r/issues/562"])("is found in %j", (body) => {
    expect(wrong(body)).toContain("names #562");
  });

  it.each([
    "", "Since #593 (ticket #522), \"Contact us\" opens New request.", "The last of the five tickets of #459.", "Spec: #500. As in #562.", "<!-- Issue: #562 -->",
    "Closes #525, closes #562", "For #525. Blocked by ticket: #562", "https://github.com/o/r/issues/525\n\nTicket: #562 is next", "Part of #500.", "Closes #525\n\n## Review\n\n- Ticket: #562 has the same fault.",
  ])("isn't wrong in %j", (body) => {
    expect(wrong(body)).toBeNull();
  });

  it("isn't checked for a PR without a ticket in its title", () => {
    expect(wrong("Issue: #562", "Tidy the issues after each batch")).toBeNull();
  });
});

describe("a ticket PR's \"Test cases\"", () => {
  const script = (...cases: [id: string, steps?: string][]) =>
    ({ file: "docs/test-scripts/522-portal.md", text: `# #522 The portal\n\n${cases.map(([id, steps = "Click it."]) => `## ${id} — A case\nType: Playwright\n\nSteps:\n1. ${steps}\n`).join("\n")}` });
  const spec = (...tests: [tags: string, does?: string][]) =>
    ({ file: "e2e/portal.spec.ts", text: `import { test } from "./helpers";\n\n${tests.map(([tags, does = "click"]) => `test("${tags}", { tag: ${tags} }, async ({ page }) => {\n  await page.${does}();\n});\n`).join("\n")}` });
  const before = [script(["TC-521-01"], ["TC-1672"]), spec(['"@TC-521-01"'], ['["@TC-1672", "@TC-1671"]'])];
  const body = (...ids: string[]) => `Closes #522\n\n## Test cases\n\n${ids.map((id) => testCase(id)).join("\n") || "No test cases: nothing on a screen changes."}`;

  it("are wrong when they are another ticket's, as in #593, and right once corrected", () => {
    const now = [script(["TC-521-01"], ["TC-1672"], ["TC-522-01"], ["TC-1379"]), spec(['"@TC-521-01"'], ['["@TC-1672", "@TC-1671"]'], ['["@TC-522-01", "@TC-1379"]'])];
    const says = wrongCases(body("TC-521-01", "TC-1672"), now, before);
    expect(says).toContain("doesn't name TC-522-01 and TC-1379");
    expect(says).toContain("names TC-521-01 and TC-1672");
    expect(says).toContain("npm run -s test-scripts:pr -- TC-522-01 TC-1379`");
    expect(wrongCases(body("TC-522-01", "TC-1379"), now, before)).toBeNull();
  });

  it("are wrong when they are left out, but the PR adds one", () => {
    expect(wrongCases(body(), [script(["TC-521-01"], ["TC-1672"], ["TC-522-02"])], [before[0]])).toContain("doesn't name TC-522-02");
  });

  it("are wrong when the PR changes no case", () => {
    expect(wrongCases(body("TC-521-01"), [], [])).toContain("names TC-521-01");
    expect(wrongCases(body(), [], [])).toBeNull();
  });

  it("may name a case whose script or browser test the PR changes, but needn't", () => {
    const steps = [script(["TC-521-01"], ["TC-1672", "Press it."]), before[1]];
    const test = [before[0], spec(['"@TC-521-01"'], ['["@TC-1672", "@TC-1671"]', "press"])];
    for (const now of [steps, test]) {
      expect(wrongCases(body("TC-1672"), now, before)).toBeNull();
      expect(wrongCases(body(), now, before)).toBeNull();
      expect(wrongCases(body("TC-521-01"), now, before)).toContain("names TC-521-01");
    }
    expect(wrongCases(body("TC-1671"), test, before)).toBeNull();
  });

  it("may name a browser test that the PR changes after a step, a longer time limit or a skip of its own", () => {
    const long = (last: string) => [{ file: "e2e/portal.spec.ts", text: `test.describe("The portal", () => {\n  test(\n    "A case",\n    { tag: "@TC-521-01" },\n    async ({ page }) => {\n      test.setTimeout(60_000);\n      test.skip(isPhone, "a wide window only");\n      await test.step("first", async () => {});\n      await page.${last}();\n    },\n  );\n\n  test.fixme("Another", { tag: "@TC-1672" }, async () => {});\n});\n` }];
    expect(wrongCases(body("TC-521-01"), long("press"), long("click"))).toBeNull();
    expect(wrongCases(body("TC-1672"), long("press"), long("click"))).toContain("names TC-1672");
  });

  it("needn't list the cases of a whole area that the PR adds, which are too long for a description", () => {
    const area = { ...script(["TC-1801"], ["TC-1802"]), file: "docs/test-scripts/area-18-roles.md" };
    expect(wrongCases(body(), [area], [])).toBeNull();
    expect(wrongCases(body("TC-1801"), [area], [])).toBeNull();
    expect(wrongCases(body(), [{ ...script(["TC-1801"], ["TC-1802"], ["TC-1803"]), file: area.file }], [area])).toContain("doesn't name TC-1803");
  });

  it("aren't added by moving to another file", () => {
    const moved = [{ ...script(["TC-521-01"], ["TC-1672"]), file: "docs/test-scripts/area-16-portal.md" }, { ...before[1], file: "e2e/replies.spec.ts" }];
    expect(wrongCases(body(), moved, before)).toBeNull();
    expect(wrongCases(body("TC-521-01"), moved, before)).toContain("names TC-521-01");
  });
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
