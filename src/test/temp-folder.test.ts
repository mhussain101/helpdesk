// A run of the tests gets a temporary folder of its own, and nothing of it is left afterwards (temp-folder.ts).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import setup, { RUN_FOLDER } from "./temp-folder";

it("is where this test's own temporary folders go", () => {
  expect(path.basename(tmpdir())).toMatch(new RegExp(`^${RUN_FOLDER}\\d+-`));
});

it("gives a run a temporary folder of its own, and removes it with all the tests left in it", () => {
  const before = tmpdir();

  const end = setup();
  const folder = tmpdir();
  writeFileSync(path.join(mkdtempSync(path.join(folder, "mail-")), "email.json"), "{}");
  end();

  expect(path.dirname(folder)).toBe(before);
  expect(path.basename(folder).startsWith(`${RUN_FOLDER}${process.pid}-`)).toBe(true);
  expect(existsSync(folder)).toBe(false);
  expect(tmpdir()).toBe(before);
});

it("removes its folder when the run is stopped part-way", () => {
  const run = `
    import { mkdtempSync } from "node:fs";
    import { tmpdir } from "node:os";
    import path from "node:path";
    import setup from ${JSON.stringify(path.join(import.meta.dirname, "temp-folder.ts"))};
    setup();
    mkdtempSync(path.join(tmpdir(), "mail-"));
    console.log(tmpdir());
    process.exit(1); // As Vitest does when it is told to stop.
  `;
  const folder = spawnSync(process.execPath, ["--input-type=module", "-e", run], { encoding: "utf8" }).stdout.trim();

  expect(path.basename(folder).startsWith(RUN_FOLDER)).toBe(true);
  expect(existsSync(folder)).toBe(false);
});

it("removes the folder of a run that was killed, and leaves the folder of one still running", () => {
  const killed = spawnSync(process.execPath, ["-e", ""]).pid;
  const left = path.join(tmpdir(), `${RUN_FOLDER}${killed}-left`);
  const inUse = path.join(tmpdir(), `${RUN_FOLDER}${process.pid}-in-use`);
  mkdirSync(path.join(left, "mail-1"), { recursive: true });
  mkdirSync(inUse);

  const end = setup();
  try {
    expect(existsSync(left)).toBe(false);
    expect(existsSync(inUse)).toBe(true);
  } finally {
    end();
    rmSync(inUse, { recursive: true });
  }
});
