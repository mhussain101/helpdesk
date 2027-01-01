// The repo's own checks: each Playwright test is tagged with a case from docs/test-scripts/, and back; and no two browser test
// files define a helper of the same name. They run in `npm test`, so `npm run check` and CI fail on a missing or mismatched @TC-…
// tag, or on a copied helper.
import { expect, it } from "vitest";
import { readBrowserTestFiles, readPlaywrightSpecs, readTestScripts } from "./files.mts";
import { checkHelpers, notYetMoved } from "./repeated-helpers.mts";
import { checkTestScripts, toSheetRows } from "./test-scripts.mts";

it("every Playwright test matches a case in docs/test-scripts/, and every Playwright case a test", () => {
  expect(checkTestScripts(readTestScripts(), readPlaywrightSpecs())).toEqual([]);
});

it("the scripts export without problems", () => {
  expect(toSheetRows(readTestScripts(), {}).length).toBeGreaterThan(1);
});

it("no two browser test files define a helper of the same name, but for those not yet moved", () => {
  expect(checkHelpers(readBrowserTestFiles(), notYetMoved)).toEqual([]);
});
