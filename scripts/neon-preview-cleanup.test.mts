// neon-preview-cleanup.sh, run as the workflow runs it, against a stand-in curl that answers as Neon's API would.
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const script = path.join(import.meta.dirname, "neon-preview-cleanup.sh");

/** Runs the script with Neon's projects holding these branches. Returns its output and the requests curl made. */
function cleanUp(gitBranch: string, projects: Record<string, string[]>, options: { failList?: boolean } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "neon-"));
  for (const [project, names] of Object.entries(projects)) {
    const branches = names.map((name, i) => ({ id: `br-${project}-${i}`, name }));
    writeFileSync(path.join(dir, `${project}.json`), JSON.stringify({ branches }));
  }
  const log = path.join(dir, "requests");
  writeFileSync(log, "");
  // Logs each request as "<method> <url>", then answers a list with the project's branches.
  writeFileSync(
    path.join(dir, "curl"),
    `#!/usr/bin/env bash
method=GET; url=""
while [ $# -gt 0 ]; do
  case "$1" in -X) method="$2"; shift ;; -H) shift ;; -*) ;; *) url="$1" ;; esac
  shift
done
echo "$method $url" >> "${log}"
if [ "$method" = GET ]; then
  ${options.failList ? 'echo "curl: (22) 401" >&2; exit 22' : ""}
  project=$(echo "$url" | sed -E 's#.*/projects/([^/]+)/branches#\\1#')
  cat "${dir}/$project.json"
else
  echo '{}'
fi
`,
  );
  chmodSync(path.join(dir, "curl"), 0o755);
  const env = {
    ...process.env,
    PATH: `${dir}:${process.env.PATH}`,
    NEON_API_KEY: "test-key",
    NEON_PROJECT_IDS: Object.keys(projects).join(" "),
    GIT_BRANCH: gitBranch,
  };
  try {
    const output = execFileSync("bash", [script], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return { status: 0, output, requests: readFileSync(log, "utf8").trim().split("\n") };
  } catch (error) {
    const failed = error as { status: number; stdout: string; stderr: string };
    return { status: failed.status, output: failed.stdout + failed.stderr, requests: readFileSync(log, "utf8").trim().split("\n") };
  }
}

const api = "https://console.neon.tech/api/v2";

describe("cleaning up a closed pull request's Neon preview branches", () => {
  it("deletes preview/<branch> in every project, and nothing else", () => {
    const result = cleanUp("feat/80-app-frame", {
      accounts: ["main", "preview/feat/80-app-frame", "preview/feat/81-your-details"],
      eu: ["preview/feat/80-app-frame", "main"],
    });
    expect(result.status).toBe(0);
    expect(result.requests).toEqual([
      `GET ${api}/projects/accounts/branches`,
      `DELETE ${api}/projects/accounts/branches/br-accounts-1`,
      `GET ${api}/projects/eu/branches`,
      `DELETE ${api}/projects/eu/branches/br-eu-0`,
    ]);
    expect(result.output).toContain("Deleted preview/feat/80-app-frame (br-accounts-1) in accounts");
  });

  it("passes when a project has no preview branch for it", () => {
    const result = cleanUp("chore/no-preview", { accounts: ["main", "preview/feat/80-app-frame"] });
    expect(result.status).toBe(0);
    expect(result.requests).toEqual([`GET ${api}/projects/accounts/branches`]);
    expect(result.output).toContain("No preview/chore/no-preview in accounts");
  });

  it("never matches a branch whose name only starts the same", () => {
    const result = cleanUp("feat/80", { accounts: ["preview/feat/80-app-frame", "preview/feat/80x"] });
    expect(result.requests).toEqual([`GET ${api}/projects/accounts/branches`]);
  });

  it("fails when Neon refuses the request", () => {
    const result = cleanUp("feat/80-app-frame", { accounts: ["preview/feat/80-app-frame"] }, { failList: true });
    expect(result.status).not.toBe(0);
    expect(result.requests).toEqual([`GET ${api}/projects/accounts/branches`]);
  });
});
