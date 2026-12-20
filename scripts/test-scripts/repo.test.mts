// The repo's own check: each Playwright test is tagged with a case from docs/test-scripts/, and back.
// Runs in `npm test`, so `npm run check` and CI fail on a missing or mismatched @TC-… tag.
import { expect, it } from "vitest";
import { readPlaywrightSpecs, readTestScripts } from "./files.mts";
import { checkTestScripts, toSheetRows } from "./test-scripts.mts";

it("every Playwright test matches a case in docs/test-scripts/, and every Playwright case a test", () => {
  expect(checkTestScripts(readTestScripts(), readPlaywrightSpecs())).toEqual([]);
});

it("the scripts export without problems", () => {
  expect(toSheetRows(readTestScripts(), {}).length).toBeGreaterThan(1);
});
