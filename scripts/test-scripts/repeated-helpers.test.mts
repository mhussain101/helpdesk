// The check that no two browser test files define a helper of the same name (#466), tried on samples: if it stops finding the
// pair it has to refuse, it has stopped working. repo.test.mts tries it on the real files.
import { describe, expect, it } from "vitest";
import { checkHelpers } from "./repeated-helpers.mts";

const file = (name: string, text: string) => ({ file: `e2e/${name}`, text });
const inbox = file("inbox.spec.ts", 'import { title } from "./helpers";\nconst openMenu = (page: Page) => page.getByRole("menu").click();\n');

describe("two files that define the same name", () => {
  it("are refused, with the name, the files and where the helper goes", () => {
    const tickets = file("tickets.spec.ts", "async function openMenu(page: Page) {\n  await page.click();\n}\n");
    expect(checkHelpers([inbox, tickets], [])).toEqual([
      "openMenu is defined in e2e/inbox.spec.ts and e2e/tickets.spec.ts: put it in the screen's driver, or use the one that is there " +
        '(docs/test-scripts/README.md, "Where a helper goes")',
    ]);
  });

  it("are refused when one is a driver or the shared helpers file", () => {
    const shared = file("helpers.ts", "export const openMenu = () => {};\n");
    expect(checkHelpers([shared, inbox], [])).toEqual([expect.stringContaining("openMenu is defined in e2e/helpers.ts and e2e/inbox.spec.ts")]);
  });

  it.each([
    ["a value", "const shared = 1;"],
    ["a value that changes", "export let shared = 1;"],
    ["one of several", "const other = 1, shared = 2;"],
    ["taken out of an object", "const { a: shared } = made;"],
    ["taken out of a list, deep down", "const [, { shared = 1, ...more }] = made;"],
    ["the rest of a list", "const [first, ...shared] = made;"],
    ["a function", "export async function shared() {}"],
    ["a class", "class shared {}"],
    ["a type", "type shared = string;"],
    ["an interface", "export interface shared { a: string }"],
    ["an enum", "enum shared { a }"],
  ])("are refused for %s", (_, text) => {
    const problems = checkHelpers([file("one.spec.ts", text), file("two.spec.ts", "const shared = 0;")], []);
    expect(problems).toEqual([expect.stringContaining("shared is defined in e2e/one.spec.ts and e2e/two.spec.ts")]);
  });
});

it("accepts two files that use the same helper, and names inside a test or a function", () => {
  const customers = file(
    "customers.spec.ts",
    'import { title } from "./helpers";\ntest("a menu", async ({ page }) => {\n  const openMenu = page.getByRole("menu");\n  function row() {}\n});\n' +
      "function add() {\n  const openMenu = 1;\n}\n// const openMenu = 1;\n",
  );
  expect(checkHelpers([inbox, customers, file("helpers.ts", "export const title = 1;\n")], [])).toEqual([]);
});

it("accepts a name defined twice in one file", () => {
  expect(checkHelpers([file("one.spec.ts", "function a(x: string): void;\nfunction a(x: unknown) {}\ntype b = string;\nconst b = 1;\n")], [])).toEqual([]);
});

describe("the names not yet moved", () => {
  const ccs = file("ccs.spec.ts", "const openMenu = 1;\n");

  it("may still be defined in two files", () => {
    expect(checkHelpers([inbox, ccs], ["openMenu"])).toEqual([]);
  });

  it("don't excuse another name", () => {
    expect(checkHelpers([inbox, ccs], ["openMenu", "row"])).toEqual([expect.stringMatching(/^row .*take it off/)]);
  });

  it.each([
    ["one file", [inbox]],
    ["no file", []],
  ])("are refused once only %s defines them, as the list only gets shorter", (_, files) => {
    expect(checkHelpers(files, ["openMenu"])).toEqual([
      "openMenu is no longer defined in two browser test files: take it off notYetMoved in scripts/test-scripts/repeated-helpers.mts",
    ]);
  });
});
