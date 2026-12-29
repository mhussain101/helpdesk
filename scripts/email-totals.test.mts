// The script that prints a month's emails (scripts/email-totals.mts, #287), run as the owner runs it, with addresses that lead
// nowhere. What it counts is tested in src/features/email-counts.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { expect, it } from "vitest";

const url = (host: string) => `postgresql://app:secret@${host}.invalid/neondb`;
const connected = { DATABASE_URL: url("main"), EU_DATABASE_URL: url("frankfurt"), UK_DATABASE_URL: url("london") };

function run(env: Record<string, string>, ...args: string[]) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(import.meta.dirname, "email-totals.mts"), ...args], {
    env: { PATH: process.env.PATH, ...env } as unknown as NodeJS.ProcessEnv,
    encoding: "utf8",
    timeout: 15_000,
  });
  return { status, output: stdout + stderr };
}

it("without a database, says where to read how to run it", () => {
  expect(run({}, "2026-12")).toEqual({ status: 1, output: expect.stringContaining("docs/runbooks/287-email-totals.md") });
});

it("without a month, says how to write one", () => {
  expect(run(connected)).toEqual({ status: 1, output: expect.stringContaining("Write it as 2026-12") });
});

it("when the main database can't be reached, fails and shows no password", () => {
  const { status, output } = run(connected, "2026-12");
  expect(status).toBe(1);
  expect(output).not.toContain("secret");
});
