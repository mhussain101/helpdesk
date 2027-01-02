// Each ticket logs its decisions in a file of its own, docs/decisions/<ticket>.md, so that PRs built side by side never add to the same
// lines or take the same number. A row numbered any other way would clash, or be left out of the batch PR without a word.
import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const root = path.join(import.meta.dirname, "..");
const HEADER = "| No. | Date | Ticket | Chosen | Instead of | Looked in |";

/** What is wrong with a ticket's file. */
function problems(name: string, text: string): string[] {
  const ticket = name.match(/^(\d+)\.md$/)?.[1];
  if (!ticket) return [`${name}: name it after the ticket, or the PR if there is none, such as 467.md`];
  const [header, line, ...rows] = text.split("\n").filter((row) => row.startsWith("|"));
  if (header !== HEADER || !/^\|( --- \|){6}$/.test(line ?? "")) return [`${name}: start the table with "${HEADER}"`];
  if (rows.length === 0) return [`${name}: has no decisions`];
  return rows.flatMap((row, i) => {
    const number = `${ticket}.${i + 1}`;
    if (!row.startsWith(`| ${number} |`)) return [`${name}: row ${i + 1} must be number ${number}`];
    const cells = row.split(/(?<!\\)\|/).length - 2;
    return cells === 6 ? [] : [`${name}: ${number} has ${cells} cells, not 6`];
  });
}

it("finds a file or row that is numbered or laid out wrongly", () => {
  const file = (...rows: string[]) => ["# Decisions of #467", "", HEADER, "| --- | --- | --- | --- | --- | --- |", ...rows].join("\n");
  const row = (number: string) => `| ${number} | 2 Jan 2027 | #467 | A \\| B | C | D |`;
  expect(problems("467.md", file(row("467.1"), row("467.2")))).toEqual([]);
  expect(problems("new-sheet.md", file(row("467.1")))).toEqual([expect.stringContaining("name it after the ticket")]);
  expect(problems("467.md", file(row("238")))).toEqual(["467.md: row 1 must be number 467.1"]);
  expect(problems("467.md", file(row("467.1"), row("467.1")))).toEqual(["467.md: row 2 must be number 467.2"]);
  expect(problems("467.md", file("| 467.1 | 2 Jan 2027 | #467 | A | B |"))).toEqual(["467.md: 467.1 has 5 cells, not 6"]);
  expect(problems("467.md", row("467.1"))).toEqual([expect.stringContaining("start the table with")]);
  expect(problems("467.md", file())).toEqual(["467.md: has no decisions"]);
});

it("each ticket's decisions are in its own file, numbered after it", () => {
  const files = globSync("docs/decisions/*", { cwd: root });
  expect(files.flatMap((file) => problems(path.basename(file), readFileSync(path.join(root, file), "utf8")))).toEqual([]);
});
