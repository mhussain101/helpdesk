import { describe, expect, it } from "vitest";
import { changedCaseIds, tagPattern } from "./test-scripts.mts";

// Lines:                                                    1-3 helper, 4 blank, 5-8 first test, 9 blank, 10-12 second test
const spec = {
  file: "e2e/smoke.spec.ts",
  text: `const open = () => {
  go();
};

test("first", { tag: ["@TC-1-01", "@TC-2-03"] }, async () => {
  one();
  two();
});

test("second", { tag: "@TC-3-01" }, async () => {
  three();
});
`,
};
const diff = (...hunks: string[]) => ["--- a/e2e/smoke.spec.ts", "+++ b/e2e/smoke.spec.ts", ...hunks].join("\n");

describe("the cases whose Playwright test a diff changes", () => {
  it.each([
    ["a step changed, the tag line not", diff("@@ -6 +6 @@", "-  old();", "+  one();"), ["TC-1-01", "TC-2-03"]],
    ["the tag line changed", diff("@@ -10 +10 @@"), ["TC-3-01"]],
    ["a step only removed", diff("@@ -7,2 +6,0 @@", "-  gone();", "-  gone();"), ["TC-1-01", "TC-2-03"]],
    ["one hunk across two tests", diff("@@ -7,5 +7,5 @@"), ["TC-1-01", "TC-2-03", "TC-3-01"]],
    ["two hunks in one test", diff("@@ -11 +11 @@", "@@ -12 +12 @@"), ["TC-3-01"]],
    ["only a shared helper changed", diff("@@ -2 +2 @@"), []],
    ["a whole test removed between two others", diff("@@ -9,4 +8,0 @@"), []],
    ["a line removed just before a test", diff("@@ -5 +4,0 @@"), []],
    ["nothing changed", "", []],
  ])("%s", (_, changes, expected) => {
    expect(changedCaseIds(spec, changes)).toEqual(expected);
  });
});

it("picks each tag and no longer one that starts the same", () => {
  const pattern = new RegExp(tagPattern(["TC-101", "TC-10-01"]));
  const picked = ["a @TC-101", "a @TC-101 @slow", "a @TC-10-01"];
  expect(picked.filter((title) => pattern.test(title))).toEqual(picked);
  expect(["a @TC-101-01", "a @TC-1010", "a @TC-10-011"].filter((title) => pattern.test(title))).toEqual([]);
});
