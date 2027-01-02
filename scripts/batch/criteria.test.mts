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

  it("is null when it can't be read for sure", () => {
    for (const line of ["", "- the second one", "- 2", "Criterion 2 isn't met.", "- the last of 3: later", "- #12 2: another ticket", "- : why"]) {
      expect(read("## Criteria not met", "", "- 1: fine", line && `\n${line}`), line).toEqual(line ? null : [1]);
    }
    expect(read("## Criteria not met")).toBeNull();
  });
});
