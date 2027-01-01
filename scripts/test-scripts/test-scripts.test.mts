// Manual test scripts (docs/test-scripts/*.md): parsing, the tag/script check and the sheet export.
import { describe, expect, it } from "vitest";
import { checkTestScripts, parseScript, toPrChecklist, toSheetRows } from "./test-scripts.mts";

const forgotPassword = `# #10 Forgot password
Release: R1 · Requirements: IAM-01, D65

Short notes about the feature are free prose.

## TC-10-01 — A forgotten password can be reset by email
Type: Playwright
Playwright: a forgotten password can be reset by email

Preconditions: Fresh address qa+r{N}-tc1001@example.com,
already verified.

Steps:
1. Open /forgot-password.
2. Enter the address and press "Send link".

Expected: "If an account exists for that email, we've sent a link" shows.
The email arrives within a minute.

## TC-10-02 — The email arrives in a real inbox
Type: Manual only

Preconditions: An address you can read on your phone.

Steps:
1. Ask for a reset link.

Expected: The email arrives, from the workspace sender.
`;

const area = `# Area 1: Landing page and sign-up form
Release: R0 to R3b · Requirements: REQ-101 to REQ-111

- REQ-101 (TC-101, TC-168): As a visitor, I want to see what ChatNow is so that I can decide.

## TC-101 — The landing page looks right
Type: Playwright
Playwright: the landing page says what ChatNow is

Preconditions: A private window.

Steps:
1. Open the app.

Expected: The title "ChatNow".

## TC-168 — The landing page fits a phone
Type: Manual only
By hand because: How it looks on a real phone.

Preconditions: A phone.

Steps:
1. Open the app.

Expected: Nothing is cut off.
`;
const areaFile = { file: "area-01-landing-and-sign-up.md", text: area };

describe("parseScript", () => {
  it("reads the issue, feature, release and requirement IDs from the header", () => {
    const script = parseScript("010-forgot-password.md", forgotPassword);
    expect(script).toMatchObject({
      file: "010-forgot-password.md",
      source: "#10",
      feature: "Forgot password",
      release: "R1",
      requirements: "IAM-01, D65",
      problems: [],
    });
  });

  it("reads each case's fields, keeping multi-line prose", () => {
    const [playwright, manual] = parseScript("010-forgot-password.md", forgotPassword).cases;
    expect(playwright).toEqual({
      id: "TC-10-01",
      title: "A forgotten password can be reset by email",
      type: "Playwright",
      playwright: "a forgotten password can be reset by email",
      preconditions: "Fresh address qa+r{N}-tc1001@example.com,\nalready verified.",
      steps: '1. Open /forgot-password.\n2. Enter the address and press "Send link".',
      expected: `"If an account exists for that email, we've sent a link" shows.\nThe email arrives within a minute.`,
      byHandBecause: "",
    });
    expect(manual).toEqual({
      id: "TC-10-02",
      title: "The email arrives in a real inbox",
      type: "Manual only",
      playwright: "",
      preconditions: "An address you can read on your phone.",
      steps: "1. Ask for a reset link.",
      expected: "The email arrives, from the workspace sender.",
      byHandBecause: "",
    });
  });

  it.each([
    ["the file name is not <NNN>-<slug>.md", "10-forgot.md", forgotPassword, "10-forgot.md: name it <NNN>-<slug>.md, e.g. 010-forgot-password.md"],
    ["the file number is not the issue's", "011-forgot-password.md", forgotPassword, "011-forgot-password.md: the file is numbered 011 but its heading is for #10"],
    ["the heading is missing", "010-forgot-password.md", forgotPassword.replace("# #10 Forgot password", "# Forgot password"), 'start the file with "# #<issue> <feature>"'],
    ["the release line is missing", "010-forgot-password.md", forgotPassword.replace("Release: R1 · Requirements: IAM-01, D65", ""), 'follow the heading with "Release: R<n> · Requirements: <IDs>"'],
    ["a case heading has no TC ID", "010-forgot-password.md", forgotPassword.replace("## TC-10-02 — ", "## "), 'case headings read "## TC-<issue>-<nn> — <scenario>"'],
    ["a case belongs to another issue", "010-forgot-password.md", forgotPassword.replace("TC-10-02", "TC-9-02"), "TC-9-02 belongs to #9, not #10"],
    ["a case has an unknown type", "010-forgot-password.md", forgotPassword.replace("Type: Manual only", "Type: Manual"), 'TC-10-02: Type must be "Playwright" or "Manual only"'],
    ["a Playwright case names no test", "010-forgot-password.md", forgotPassword.replace("Playwright: a forgotten password can be reset by email\n", ""), "TC-10-01: a Playwright case needs a Playwright: <exact test title> line"],
    ["a manual-only case names a test", "010-forgot-password.md", forgotPassword.replace("Type: Manual only\n", "Type: Manual only\nPlaywright: some test\n"), "TC-10-02: a Manual only case has no Playwright: line"],
    ["a case has no steps", "010-forgot-password.md", forgotPassword.replace("Steps:\n1. Ask for a reset link.\n", ""), "TC-10-02: Steps is missing"],
    ["a case has no expected result", "010-forgot-password.md", forgotPassword.replace(/Expected: The email arrives, from[^\n]*/, ""), "TC-10-02: Expected is missing"],
  ])("reports a problem when %s", (_, file, markdown, problem) => {
    const { problems } = parseScript(file, markdown);
    expect(problems.join("\n")).toContain(problem);
  });
});

describe("an area's file", () => {
  it("numbers its cases in the area's own hundred, and says why a case is only done by hand", () => {
    const script = parseScript(areaFile.file, areaFile.text);
    expect(script).toMatchObject({ source: "Area 1", feature: "Landing page and sign-up form", problems: [] });
    expect(script.cases.map((c) => [c.id, c.type, c.byHandBecause])).toEqual([
      ["TC-101", "Playwright", ""],
      ["TC-168", "Manual only", "How it looks on a real phone."],
    ]);
    expect(script.userStories).toEqual([
      { id: "REQ-101", story: "As a visitor, I want to see what ChatNow is so that I can decide.", caseIds: ["TC-101", "TC-168"] },
    ]);
  });

  it.each([
    ["the file name has another area's number", "area-02-landing.md", area, "area-02-landing.md: the file is numbered 02 but its heading is for Area 1"],
    ["the file name is an issue's", "001-landing.md", area, "001-landing.md: name it area-<nn>-<slug>.md, e.g. area-01-landing-and-sign-up.md"],
    ["a case has another area's number", areaFile.file, area.replaceAll("TC-168", "TC-268"), "TC-268 belongs to Area 2, not Area 1"],
    ["a case has an issue's number", areaFile.file, area.replaceAll("TC-168", "TC-1-68"), "TC-1-68 belongs to #1, not Area 1"],
    ["a manual case gives no reason", areaFile.file, area.replace("By hand because: How it looks on a real phone.\n", ""), "TC-168: say why no browser test can check it, with a By hand because: line"],
    ["a case is under no requirement", areaFile.file, area.replace("TC-101, TC-168", "TC-101"), "TC-168: list it at one requirement at the top, e.g. - REQ-101 (TC-101, TC-102): As a …, I want … so that …"],
    ["a case is under two requirements", areaFile.file, area.replace("\n## TC-101", "- REQ-102 (TC-101): As a visitor, I want more.\n\n## TC-101"), "TC-101: list it at one requirement at the top"],
  ])("reports a problem when %s", (_, file, markdown, problem) => {
    expect(parseScript(file, markdown).problems.join("\n")).toContain(problem);
  });

  it("stands beside the issues' files: tags, sheet rows and PR lists", () => {
    const issue = { file: "010-forgot-password.md", text: forgotPassword };
    const spec = {
      file: "e2e/sign-up.spec.ts",
      text: `test("the landing page says what ChatNow is", { tag: ["@TC-101"] }, async () => {});\ntest("a forgotten password can be reset by email", { tag: "@TC-10-01" }, async () => {});`,
    };
    expect(checkTestScripts([areaFile, issue], [spec])).toEqual([]);

    // The issues' cases first, then the areas'.
    const rows = toSheetRows([areaFile, issue], { "TC-101": "#347" }).slice(1);
    expect(rows.map((row) => [row[0], row[1], row[12]])).toEqual([
      ["TC-10-01", "#10", ""],
      ["TC-10-02", "#10", ""],
      ["TC-101", "Area 1", "#347"],
      ["TC-168", "Area 1", ""],
    ]);
    expect(toPrChecklist([areaFile, issue], ["TC-168"], "main")).toContain("- [ ] **[TC-168](");
  });

  it("takes TC-101 as the area's case, not as all of issue 101's", () => {
    const issue101 = { file: "101-files.md", text: forgotPassword.replaceAll("TC-10-", "TC-101-").replace("#10 ", "#101 ") };
    const ids = (wanted: string) => toPrChecklist([areaFile, issue101], [wanted], "main").match(/\[TC-[\d-]+\]/g);
    expect(ids("TC-101")).toEqual(["[TC-101]"]);
    expect(ids("TC-101-02")).toEqual(["[TC-101-02]"]);
  });
});

describe("checkTestScripts", () => {
  const script = { file: "010-forgot-password.md", text: forgotPassword };
  const spec = (body: string) => ({ file: "e2e/smoke.spec.ts", text: `import { test } from "@playwright/test";\n${body}` });
  const tagged = spec(`
test.describe.configure({ mode: "serial" });

test("a forgotten password can be reset by email", { tag: "@TC-10-01" }, async ({ page }) => {
  test.setTimeout(150_000);
  await test.step("open the page", async () => {});
});
`);

  it("passes when every test is tagged and every tag and Playwright case match", () => {
    expect(checkTestScripts([script], [tagged])).toEqual([]);
  });

  it("accepts a list of tags, and tags that are not TC IDs", () => {
    const body = `test("a forgotten password can be reset by email", { tag: ["@slow", "@TC-10-01"] }, async () => {});`;
    expect(checkTestScripts([script], [spec(body)])).toEqual([]);
  });

  it("fails when a Playwright test has no @TC tag", () => {
    const body = `${tagged.text}\ntest("the inbox sends signed-out visitors to sign in", async ({ page }) => {});`;
    expect(checkTestScripts([script], [{ ...tagged, text: body }])).toEqual([
      'e2e/smoke.spec.ts:10: "the inbox sends signed-out visitors to sign in" has no @TC-… tag',
    ]);
  });

  it("fails when a tag has no matching script case", () => {
    const body = `${tagged.text}\ntest("the inbox sends signed-out visitors to sign in", { tag: "@TC-10-09" }, async () => {});`;
    expect(checkTestScripts([script], [{ ...tagged, text: body }])).toEqual([
      'e2e/smoke.spec.ts:10: "the inbox sends signed-out visitors to sign in" is tagged @TC-10-09, which no script in docs/test-scripts/ has',
    ]);
  });

  it("fails when a tag points at a manual-only case", () => {
    const body = `${tagged.text}\ntest("the inbox sends signed-out visitors to sign in", { tag: "@TC-10-02" }, async () => {});`;
    expect(checkTestScripts([script], [{ ...tagged, text: body }])).toEqual([
      'e2e/smoke.spec.ts:10: "the inbox sends signed-out visitors to sign in" is tagged @TC-10-02, but 010-forgot-password.md has TC-10-02 as Manual only',
    ]);
  });

  it("fails when a Playwright case has no matching test", () => {
    expect(checkTestScripts([script], [spec("")])).toEqual([
      "010-forgot-password.md: TC-10-01 is a Playwright case, but no test is tagged @TC-10-01",
    ]);
  });

  it("fails when the tagged test's title is not the case's Playwright: line", () => {
    const body = `test("a forgotten password can be reset", { tag: "@TC-10-01" }, async () => {});`;
    expect(checkTestScripts([script], [spec(body)])).toEqual([
      '010-forgot-password.md: TC-10-01 names the test "a forgotten password can be reset by email", but the test tagged @TC-10-01 is "a forgotten password can be reset"',
    ]);
  });

  it("fails when two tests carry the same tag", () => {
    const body = `${tagged.text}\ntest("a second test", { tag: "@TC-10-01" }, async () => {});`;
    expect(checkTestScripts([script], [{ ...tagged, text: body }])).toEqual([
      "010-forgot-password.md: TC-10-01 must match exactly one test, but 2 are tagged @TC-10-01 (e2e/smoke.spec.ts:5, e2e/smoke.spec.ts:10)",
    ]);
  });

  it("fails when two cases share an ID", () => {
    const copy = { file: "010-forgot-password-again.md", text: forgotPassword };
    expect(checkTestScripts([script, copy], [tagged])).toEqual([
      "TC-10-01 is used by more than one case (010-forgot-password.md, 010-forgot-password-again.md)",
      "TC-10-02 is used by more than one case (010-forgot-password.md, 010-forgot-password-again.md)",
    ]);
  });

  it("reports a script's layout problems", () => {
    const broken = { file: "010-forgot-password.md", text: forgotPassword.replace("Type: Manual only", "Type: Manual") };
    expect(checkTestScripts([broken], [tagged])).toEqual([
      '010-forgot-password.md: TC-10-02: Type must be "Playwright" or "Manual only"',
    ]);
  });
});

describe("toSheetRows", () => {
  const script = { file: "010-forgot-password.md", text: forgotPassword };

  it("gives a header row, then one row per case in the Scripts tab's columns", () => {
    const rows = toSheetRows([script], { "TC-10-01": "#31" });
    expect(rows).toEqual([
      [
        "TC ID",
        "Issue",
        "Feature",
        "Release",
        "Scenario",
        "Requirement IDs",
        "Type",
        "Preconditions & test data",
        "Steps",
        "Expected result",
        "Playwright test",
        "Script file (link)",
        "Added in PR",
      ],
      [
        "TC-10-01",
        "#10",
        "Forgot password",
        "R1",
        "A forgotten password can be reset by email",
        "IAM-01, D65",
        "Playwright",
        "Fresh address qa+r{N}-tc1001@example.com,\nalready verified.",
        '1. Open /forgot-password.\n2. Enter the address and press "Send link".',
        `"If an account exists for that email, we've sent a link" shows.\nThe email arrives within a minute.`,
        "a forgotten password can be reset by email",
        "https://github.com/mhussain101/helpdesk/blob/main/docs/test-scripts/010-forgot-password.md",
        "#31",
      ],
      [
        "TC-10-02",
        "#10",
        "Forgot password",
        "R1",
        "The email arrives in a real inbox",
        "IAM-01, D65",
        "Manual only",
        "An address you can read on your phone.",
        "1. Ask for a reset link.",
        "The email arrives, from the workspace sender.",
        "",
        "https://github.com/mhussain101/helpdesk/blob/main/docs/test-scripts/010-forgot-password.md",
        "",
      ],
    ]);
  });

  it("sorts by issue, then case number", () => {
    const later = { file: "011-lockout.md", text: forgotPassword.replaceAll("10", "11").replace("TC-11-01", "TC-11-10") };
    const ids = toSheetRows([later, script], {}).slice(1).map((row) => row[0]);
    expect(ids).toEqual(["TC-10-01", "TC-10-02", "TC-11-02", "TC-11-10"]);
  });

  it("refuses to export a script that breaks the layout", () => {
    const broken = { file: "010-forgot-password.md", text: forgotPassword.replace("Type: Manual only", "Type: Manual") };
    expect(() => toSheetRows([broken], {})).toThrow('TC-10-02: Type must be "Playwright" or "Manual only"');
  });
});

describe("toPrChecklist", () => {
  const files = [{ file: "010-forgot-password.md", text: forgotPassword }];

  it("gives each case a checkbox with what to have ready, its steps and what should happen", () => {
    expect(toPrChecklist(files, ["TC-10-01"], "feat/10")).toBe(`- [ ] **[TC-10-01](https://github.com/mhussain101/helpdesk/blob/feat/10/docs/test-scripts/010-forgot-password.md) A forgotten password can be reset by email**

  **Before you start:** Fresh address qa+r{N}-tc1001@example.com, already verified.

  **Steps:**

  1. Open /forgot-password.
  2. Enter the address and press "Send link".

  **Expected:** "If an account exists for that email, we've sent a link" shows. The email arrives within a minute.
`);
  });

  it("takes a whole issue's cases, in order and once each", () => {
    const ids = toPrChecklist(files, ["TC-10", "TC-10-02"], "main").match(/\[TC-[\d-]+\]/g);
    expect(ids).toEqual(["[TC-10-01]", "[TC-10-02]"]);
  });

  it("joins wrapped lines, and keeps <placeholders> visible on GitHub, but leaves code as it is", () => {
    const text = forgotPassword
      .replace("1. Open /forgot-password.", "1. Open the page at\n   <the preview> and run `select '<slug>'`.");
    expect(toPrChecklist([{ file: "010-forgot-password.md", text }], ["TC-10-01"], "main")).toContain(
      "  1. Open the page at \\<the preview> and run `select '<slug>'`.\n  2. Enter",
    );
  });

  it("refuses a case that no script has", () => {
    expect(() => toPrChecklist(files, ["TC-10-09"], "main")).toThrow("No case TC-10-09 in docs/test-scripts/");
  });
});
