// node scripts/browser-tests/tests-for-machine.mts <machine>/<machines> <file> [--grep pattern]
// Writes the Playwright tests this CI machine runs to <file>, for `playwright test --test-list <file>`. Empty if it has none.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { listedTests, share } from "./split.mts";

const [, machine, machines] = process.argv[2]?.match(/^(\d+)\/(\d+)$/)?.map(Number) ?? [];
const file = process.argv[3];
if (!machine || machine > machines || !file) {
  console.error("Say which machine of how many, and the file to write, e.g. node scripts/browser-tests/tests-for-machine.mts 3/12 tests.txt");
  process.exit(1);
}
const root = path.join(import.meta.dirname, "../..");
const list = (...args: string[]) => {
  const json = execFileSync("npx", ["playwright", "test", "--list", "--reporter=json", ...args], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return listedTests(JSON.parse(json));
};

const all = list(...process.argv.slice(4));
const { tests, seconds, untimed } = share(all, JSON.parse(readFileSync(path.join(root, "e2e/times.json"), "utf8")), machine, machines);
writeFileSync(file, tests.join("\n"));
// Playwright says nothing about a line it finds no test for, such as a title with "›" in it, and no machine would run that test.
if (tests.length > 0) {
  const found = new Set(list("--test-list", path.resolve(file)));
  const lost = tests.filter((test) => !found.has(test));
  if (lost.length > 0 || found.size !== tests.length) throw new Error(`Playwright doesn't find these tests by their titles:\n${lost.join("\n")}`);
}
console.log(
  `Machine ${machine} of ${machines}: ${tests.length} of ${all.length} tests, about ${Math.round(seconds)} seconds. ` +
    `Of the ${all.length}, ${untimed} have no saved time (scripts/browser-tests/save-times.mts).`,
);
