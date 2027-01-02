import { describe, expect, it } from "vitest";
import { boxesIn, notMet, withTicks } from "./criteria.mts";

const body = [
  "## What to build", "", "- [ ] Not a criterion", "", "## Acceptance criteria", "", "- [ ] It opens", "- [x] It closes", "  - [ ] Slowly", "* [ ] It `<!--` stays", "",
  "```", "- [ ] An example", "```", "<!--", "- [ ] Hidden", "-->", "", "### On a phone", "", "1. [ ] It fits", "- [link] no box", "", "## Touches", "", "- [ ] tickets", "",
].join("\n");

describe("a ticket's acceptance criteria", () => {
  it("are the boxes under that heading and its smaller ones, without examples and comments", () => {
    expect(boxesIn(body).map(({ text, ticked }) => [text, ticked])).toEqual([["It opens", false], ["It closes", true], ["Slowly", false], ["It `<!--` stays", false], ["It fits", false]]);
  });

  it("are none without the heading", () => {
    expect(boxesIn("## What to build\n\n- [ ] A page\n\n## Acceptance criteria later\n\n- [ ] No")).toEqual([]);
  });

  it("end at any heading, and are found after code on a line of its own", () => {
    const found = (...lines: string[]) => boxesIn(["## Acceptance criteria", "- [ ] One", ...lines, "- [ ] Two"].join("\n")).map(({ text }) => text);
    for (const lines of [[" ## Touches"], ["##"], ["````", "```js", "```"], ["```", "```js"], ["<!-- never closed"]]) expect(found(...lines), lines[0]).toEqual(["One"]);
    expect(found("- ```", "  - [ ] An example", "  ```")).toEqual(["One", "Two"]);
    expect(found("```x``` is code")).toEqual(["One", "Two"]);
  });

  it("are told apart when two have the same words", () => {
    const twice = "## Acceptance criteria\n\n- [x] Same\n- [ ] Same\n";
    const [, second] = boxesIn(twice);
    const ticked = withTicks(twice, [second.key], true);
    expect(ticked).toBe(twice.replace("[ ]", "[x]"));
    expect(withTicks(ticked, [second.key], false)).toBe(twice);
  });

  it("are ticked and unticked with every other character as it was, Windows line ends too", () => {
    for (const text of [body, body.replaceAll("\n", "\r\n")]) {
      const keys = boxesIn(text).filter((box) => ["It opens", "It fits"].includes(box.text)).map(({ key }) => key);
      const ticked = withTicks(text, keys, true);
      expect(ticked).toBe(text.replace("[ ] It opens", "[x] It opens").replace("[ ] It fits", "[x] It fits"));
      expect(withTicks(ticked, keys, false)).toBe(text);
    }
  });
});

describe('"Criteria not met" in a PR\'s description', () => {
  const read = (...lines: string[]) => notMet(["Issue: #10", "", ...lines, "", "## Look at", "", "- 9: no"].join("\n"), 10, [10, 11]);

  it("is none without the section, or when it says so", () => {
    expect(read()).toEqual([]);
    expect(read("## Criteria not met", "", "None")).toEqual([]);
    expect(read("**Criteria not met:** none.")).toEqual([]);
    expect(read("```", "## Criteria not met", "", "- 2: why", "```")).toEqual([]);
  });

  it("is the numbers before each colon", () => {
    expect(read("## Criteria not met", "", "- 2: needs 3 more days", "  and a key: 7", "- **4 and 5**: later")).toEqual([2, 4, 5]);
    expect(read("**Criteria not met**", "- 1, 3: later")).toEqual([1, 3]);
  });

  it("is about the ticket a line names, or else each that the PR closes", () => {
    expect(read("## Criteria not met", "", "- #11 2: later", "- #10 3: later", "- 4: later")).toEqual([3, 4]);
  });

  it("is every line that starts with a number, with a bullet or not", () => {
    expect(read("## Criteria not met", "", "2: a", "3: b at 10:30")).toEqual([2, 3]);
    expect(read("## Criteria not met", "", "- 2: a", "  - 3: b", "  - and more")).toEqual([2, 3]);
  });

  it("is null when it can't be read for sure", () => {
    for (const line of ["- the second one", "- 2", "Criterion 2 isn't met.", "- the last of 3: later", "- #12 2: another ticket", "- : why", "None", "### #10", "**#10**", "## Criteria not met", "  - `3`: b", "  - 3 (later)", "  3 as well"]) {
      expect(read("## Criteria not met", "", "- 1: fine", "", line), line).toBeNull();
    }
    expect(read("## Criteria not met", "", "- 2: a; 3: b")).toBeNull();
    expect(read("**Criteria not met**", "- 2: a", "", "### #10", "- 3: b")).toBeNull();
    expect(read("## Criteria not met", "", "- 2: 3 more days")).toEqual([2]);
    expect(read("## Criteria not met", "", "- 2: a", "  and 3: b")).toBeNull();
    for (const line of ["", "None except 2: later", "None of them is met"]) expect(read("## Criteria not met", "", line), line).toBeNull();
  });

  it("is null when its heading is nearly right, and none when it is only talked about", () => {
    for (const heading of ["## **Criteria not met**", "## Criteria not met.", "## Criteria not met (1)", "- **Criteria not met**: 2: x", "Criteria not met: 2: x", "## Criteria **not met**", "## Criteria not  met", '## "Criteria not met"', "### 1. Criteria not met"]) {
      expect(read(heading, "", "- 2: x"), heading).toBeNull();
    }
    expect(read("1. ```sh", "   npm run x", "   ```", "", "## Criteria not met", "", "- 2: x")).toEqual([2]);
    expect(read(" ## Criteria not met ##", "", "- 2: x")).toEqual([2]);
    expect(read('- The form of "Criteria not met" is new.', "- `Criteria not met` too")).toEqual([]);
  });
});
