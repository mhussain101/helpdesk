// The deploy's migrations (scripts/migrate.mts, #218) stop the deploy when a database's connection is missing, or two are the
// same server, before anything is connected to. Run as Vercel runs it, with addresses that lead nowhere.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const url = (host: string) => `postgresql://app:secret@${host}.invalid/neondb`;
const connected = { VERCEL: "1", DATABASE_URL: url("main-pooler"), EU_DATABASE_URL: url("frankfurt-pooler"), UK_DATABASE_URL: url("london-pooler") };

function deploy(env: Record<string, string>) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(import.meta.dirname, "migrate.mts")], {
    // Nothing of this machine's own settings but PATH.
    env: { PATH: process.env.PATH, ...env } as unknown as NodeJS.ProcessEnv,
    encoding: "utf8",
    // Vitest can't stop a test that waits here, so a deploy that hangs would hang the whole run.
    timeout: 15_000,
  });
  return { status, output: stdout + stderr };
}

describe("a deploy", () => {
  it.each(["DATABASE_URL", "EU_DATABASE_URL", "UK_DATABASE_URL"])("fails without %s, naming it", (setting) => {
    const { status, output } = deploy({ ...connected, [setting]: "" });
    expect(status).not.toBe(0);
    expect(output).toContain(`Error: ${setting} is not set`);
  });

  it("fails when the main database and EU's are on one server, pooled or not", () => {
    const { status, output } = deploy({ ...connected, EU_DATABASE_URL: url("main") });
    expect(status).not.toBe(0);
    expect(output).toContain("Error: EU_DATABASE_URL is the main database's server (DATABASE_URL)");
  });

  it("migrates the main database first: with nothing at its address, it stops there", () => {
    const { status, output } = deploy(connected);
    expect(status).not.toBe(0);
    expect(output).toContain("main-pooler.invalid");
    expect(output).not.toContain("frankfurt");
  });
});

it("without Vercel or DATABASE_URL, a laptop or CI, there is nothing to do", () => {
  expect(deploy({})).toMatchObject({ status: 0 });
});
