// The move's command (#220), run as the owner runs it, with addresses that lead nowhere: it loads in plain Node, and stops
// before writing anything when a connection is missing, wrong or unreachable. The move itself is tested in move.test.mts.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { expect, it } from "vitest";

const url = (host: string) => `postgresql://app:secret@${host}.invalid/neondb`;
const connected = { DATABASE_URL: url("main"), EU_DATABASE_URL: url("frankfurt"), UK_DATABASE_URL: url("london") };

function run(env: Record<string, string>) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(import.meta.dirname, "run.mts")], {
    env: { PATH: process.env.PATH, ...env } as unknown as NodeJS.ProcessEnv,
    encoding: "utf8",
    timeout: 15_000,
  });
  return { status, output: stdout + stderr };
}

it.each([
  ["DATABASE_URL", ""],
  ["UK_DATABASE_URL", ""],
  ["EU_DATABASE_URL", url("main")],
])("stops when %s is %j, naming it", (setting, value) => {
  const { status, output } = run({ ...connected, [setting]: value });
  expect(status).toBe(1);
  expect(output).toMatch(new RegExp(`Not finished: ${setting} is`));
});

it("stops when the main database can't be reached, and never prints a password", () => {
  const { status, output } = run(connected);
  expect(status).toBe(1);
  expect(output).toMatch(/Not finished: The main database can't be used: .*Nothing was changed/);
  expect(output).not.toContain("secret");
});
