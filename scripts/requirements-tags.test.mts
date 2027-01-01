// A rule tagged [owner, …] is taken as settled and built without asking, so the tag must not cover a choice that the
// decision log records as Claude's (`docs/requirements/baseline.md`, "The owner's tag"; #517).
import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.join(import.meta.dirname, "..");
const rules = "docs/requirements/";

// The log's rows by number: whose choice each was, and what its "Looked in" column says.
function decisions(log: string) {
  const rows = new Map<number, { owners: boolean; lookedIn: string }>();
  for (const line of log.split("\n")) {
    if (!/^\| \d+ \|/.test(line)) continue;
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    const owners = /^\*\*(The owner's choice|Confirmed by the owner|Chosen by the owner)/.test(cells[3]);
    rows.set(Number(cells[0]), { owners, lookedIn: cells.at(-1)! });
  }
  return rows;
}

// The rule or section called `name` in an area file: a "- **Name**" bullet, up to the next one or a heading, or a
// "## Name" section, up to the next heading of its level or above. A bullet can be called as a section is, so both count.
function ruleNamed(file: string, name: string) {
  const lines = file.split("\n");
  const found: string[] = [];
  lines.forEach((line, start) => {
    const heading = line.match(/^(#{2,}) (.*)$/);
    if (heading?.[2] !== name && !line.startsWith(`- **${name}**`)) return;
    const next = heading ? new RegExp(`^#{1,${heading[1].length}} `) : /^(- \*\*|#)/;
    const end = lines.findIndex((other, i) => i > start && next.test(other));
    found.push(lines.slice(start, end === -1 ? undefined : end).join("\n"));
  });
  return found.join("\n");
}

// The decisions cited in the tags of `text`, and whether each tag is the owner's.
function citations(text: string) {
  return [...text.matchAll(/\[([^[\]]*)\]/g)].flatMap(([, tag]) => {
    const numbers = tag.match(/\bdecisions?\s+([\d,\s]+)/)?.[1].match(/\d+/g) ?? [];
    return numbers.map((n) => ({ n: Number(n), owners: /\bowner\b/.test(tag) }));
  });
}

function problems(log: string, files: Record<string, string>) {
  const rows = decisions(log);
  const found: string[] = [];
  for (const [name, text] of Object.entries(files)) {
    for (const { n, owners } of citations(text)) {
      if (!rows.has(n)) found.push(`${name} cites decision ${n}, which isn't in docs/decisions.md`);
      else if (owners && !rows.get(n)!.owners) found.push(`${name} tags decision ${n} as the owner's, and it was Claude's choice`);
    }
  }
  for (const [n, { owners, lookedIn }] of rows) {
    if (owners) continue;
    // Only the releases still to build, where planning writes its choices straight into the rules. Elsewhere "Looked in"
    // often names a rule that was only searched.
    for (const [, name, quoted] of lookedIn.matchAll(/`(later\/[^`]+\.md)` \(([^)]*)\)/g)) {
      for (const [, rule] of quoted.matchAll(/"([^"]+)"/g)) {
        const text = ruleNamed(files[name] ?? "", rule);
        if (text && !citations(text).some((cited) => cited.n === n)) {
          found.push(`${name} ("${rule}") doesn't cite decision ${n}: end Claude's sentences with [#<issue>, decision ${n}]`);
        }
      }
    }
  }
  return found;
}

describe("the check", () => {
  const log = [
    `| 1 | 1 Jan 2027 | #9 | A limit of 5 | 10 | \`later/portal.md\` ("Limits") |`,
    `| 2 | 1 Jan 2027 | #9 | **The owner's choice:** 60 days | 30 | \`later/portal.md\` ("Limits") |`,
  ].join("\n");
  const check = (text: string) => problems(log, { "later/portal.md": text });

  it("takes Claude's choice cited as such beside the owner's", () => {
    expect(check("- **Limits**: 5. [#9, decision 1] 60 days. [owner, 1 Jan 2027, #9, decision 2]")).toEqual([]);
  });

  it("refuses the owner's tag on Claude's choice", () => {
    expect(check("- **Limits**: 5. [owner, 1 Jan 2027, #9,\n  decisions 2, 1]")).toEqual([
      "later/portal.md tags decision 1 as the owner's, and it was Claude's choice",
    ]);
  });

  it("refuses a rule that the log names and that doesn't cite Claude's choice", () => {
    expect(check("- **Limits**: 5. [owner, 1 Jan 2027, #9]")).toEqual([
      'later/portal.md ("Limits") doesn\'t cite decision 1: end Claude\'s sentences with [#<issue>, decision 1]',
    ]);
  });

  it("reads a section with its rules and smaller headings, up to the next section", () => {
    expect(check("## Limits\n\n5. [owner, 1 Jan 2027, #9]")).toHaveLength(1);
    expect(check("## Limits\n\n### A day\n\n- **Most**: 5. [#9, decision 1]")).toEqual([]);
    expect(check("## Limits\n\nNone.\n\n## Other\n\n5. [#9, decision 1]")).toHaveLength(1);
  });

  it("leaves a file without the named rule, and the rules of what is built", () => {
    expect(check("- **Another rule**: nothing. [§1k]")).toEqual([]);
    expect(problems(log.replaceAll("later/portal.md", "files.md"), { "files.md": "- **Limits**: 5. [§1k]" })).toEqual([]);
  });

  it("refuses a decision that isn't in the log", () => {
    expect(check("- **Another rule**: 5. [#9, decision 3]")).toEqual([
      "later/portal.md cites decision 3, which isn't in docs/decisions.md",
    ]);
  });
});

it("the rules tag no choice of Claude's as the owner's", () => {
  const names = globSync("**/*.md", { cwd: path.join(root, rules) }).filter((name) => !name.startsWith("archive"));
  const files = Object.fromEntries(names.map((name) => [name, readFileSync(path.join(root, rules, name), "utf8")]));
  expect(problems(readFileSync(path.join(root, "docs/decisions.md"), "utf8"), files)).toEqual([]);
});
