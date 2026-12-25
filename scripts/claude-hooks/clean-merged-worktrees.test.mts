// clean-merged-worktrees.mts, run as Claude Code runs it, on a real git repository. `gh` and `lsof` are stand-ins.
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../..");
const script = path.join(import.meta.dirname, "clean-merged-worktrees.mts");

type Pr = { state: string; baseRefName: string; headRefOid: string; mergedAt: string | null };

let dir: string;
let repo: string;
let env: NodeJS.ProcessEnv;

const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim();
const head = (cwd: string) => git(cwd, "rev-parse", "HEAD");
const folder = (name: string) => path.join(repo, ".claude/worktrees", name);

function commit(cwd: string, file: string) {
  writeFileSync(path.join(cwd, file), file);
  git(cwd, "add", file);
  git(cwd, "commit", "-m", file);
  return head(cwd);
}

function command(name: string, body: string) {
  writeFileSync(path.join(dir, "bin", name), `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(path.join(dir, "bin", name), 0o755);
}

/** The pull requests GitHub has for a branch. */
function pullRequests(branch: string, ...prs: Partial<Pr>[]) {
  const file = path.join(dir, "prs", `${branch.replaceAll("/", "_")}.json`);
  const merged = { state: "MERGED", baseRefName: "main", headRefOid: "", mergedAt: "2026-12-24T10:00:00Z" };
  writeFileSync(file, JSON.stringify(prs.map((pr) => ({ ...merged, ...pr }))));
}

/** A worktree whose ticket is merged into batch/1, and batch/1 into main, unless `prs` says otherwise. */
function worktree(name: string, prs?: (tip: string) => Partial<Pr>[]) {
  git(repo, "worktree", "add", "-b", `feat/${name}`, folder(name));
  const tip = commit(folder(name), `${name}.txt`);
  pullRequests(`feat/${name}`, ...(prs?.(tip) ?? [{ headRefOid: tip, baseRefName: "batch/1" }]));
  return folder(name);
}

function clean(...args: string[]) {
  const run = spawnSync("node", [script, ...args], { cwd: repo, env, input: "{}", encoding: "utf8" });
  expect(run.stderr).toBe("");
  expect(run.status).toBe(0);
  return run.stdout ? (JSON.parse(run.stdout) as { systemMessage: string }).systemMessage : "";
}

beforeEach(() => {
  dir = realpathSync(mkdtempSync(path.join(tmpdir(), "clean-worktrees-")));
  repo = path.join(dir, "repo");
  for (const name of ["bin", "prs", "repo"]) mkdirSync(path.join(dir, name));
  env = {
    ...process.env,
    PATH: `${path.join(dir, "bin")}:${process.env.PATH}`,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_SYSTEM: "/dev/null",
    GIT_AUTHOR_NAME: "t",
    GIT_AUTHOR_EMAIL: "t@example.com",
    GIT_COMMITTER_NAME: "t",
    GIT_COMMITTER_EMAIL: "t@example.com",
  };
  // gh pr list --head <branch> …
  command(
    "gh",
    `echo "$@" >> "${dir}/gh-calls"
while [ $# -gt 0 ]; do [ "$1" = --head ] && branch="$2"; shift; done
file="${dir}/prs/\${branch//\\//_}.json"
if [ -f "$file" ]; then cat "$file"; else echo "[]"; fi`,
  );
  command("lsof", `echo p1; echo "n$(pwd -P)"; cat "${dir}/busy" 2>/dev/null || true`);
  git(repo, "init", "-b", "main");
  writeFileSync(path.join(repo, ".gitignore"), "/node_modules\n/.data\n.env*\n/.claude/worktrees\n");
  commit(repo, "readme.txt");
  git(repo, "add", ".gitignore");
  git(repo, "commit", "-m", "ignore");
  pullRequests("batch/1", { mergedAt: "2026-12-24T12:00:00Z" });
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("removes a worktree once its work is on main", () => {
  it("after its batch merged, with its packages and local data, keeping the branch", () => {
    const done = worktree("done");
    for (const name of ["node_modules", ".data"]) {
      mkdirSync(path.join(done, name));
      writeFileSync(path.join(done, name, "file"), "x");
    }
    expect(clean()).toBe("Removed 1 merged worktree: done. Its branch is kept.");
    expect(existsSync(done)).toBe(false);
    expect(git(repo, "branch", "--list", "feat/done")).toContain("feat/done");
    expect(git(repo, "worktree", "list")).not.toContain("done");
  });

  it("when its PR went straight into main", () => {
    const done = worktree("docs", (tip) => [{ headRefOid: tip }]);
    clean();
    expect(existsSync(done)).toBe(false);
  });

  it("when more commits were pushed to the PR from elsewhere", () => {
    const done = worktree("behind");
    const later = commit(done, "later.txt");
    git(done, "reset", "--hard", "HEAD~1");
    pullRequests("feat/behind", { headRefOid: later });
    clean();
    expect(existsSync(done)).toBe(false);
  });

  it("run from another worktree", () => {
    const done = worktree("done");
    const mine = worktree("mine", () => []);
    const run = spawnSync("node", [script], { cwd: mine, env, input: "{}", encoding: "utf8" });
    expect(run.stdout).toContain("done");
    expect(existsSync(done)).toBe(false);
    expect(existsSync(mine)).toBe(true);
  });
});

describe("keeps a worktree", () => {
  const cases: Record<string, () => string> = {
    "whose batch isn't merged": () => {
      pullRequests("batch/1", { state: "OPEN", mergedAt: null });
      return worktree("kept");
    },
    "whose batch merged before its ticket did": () => {
      pullRequests("batch/1", { mergedAt: "2026-12-24T09:00:00Z" });
      return worktree("kept");
    },
    "without a PR": () => worktree("kept", () => []),
    "whose PR was closed unmerged": () =>
      worktree("kept", (tip) => [{ headRefOid: tip, state: "CLOSED", mergedAt: null }]),
    "whose branch has a second PR open": () =>
      worktree("kept", (tip) => [{ headRefOid: tip }, { headRefOid: tip, state: "OPEN", mergedAt: null }]),
    "with commits made after the merge": () => {
      const kept = worktree("kept");
      commit(kept, "more.txt");
      return kept;
    },
    "with changed files": () => {
      const kept = worktree("kept");
      writeFileSync(path.join(kept, "kept.txt"), "changed");
      return kept;
    },
    "with new files": () => {
      const kept = worktree("kept");
      writeFileSync(path.join(kept, "new.txt"), "new");
      return kept;
    },
    "with an ignored file that can't be rebuilt, such as .env.local": () => {
      const kept = worktree("kept");
      writeFileSync(path.join(kept, ".env.local"), "KEY=1");
      return kept;
    },
    "a program is running in": () => {
      const kept = worktree("kept");
      writeFileSync(path.join(dir, "busy"), `p2\nn${kept}/src\n`);
      return kept;
    },
    "the Claude app made": () => {
      const kept = worktree("kept");
      writeFileSync(path.join(git(kept, "rev-parse", "--absolute-git-dir"), "claude-desktop-worktree"), "");
      return kept;
    },
    "that is locked": () => {
      const kept = worktree("kept");
      git(repo, "worktree", "lock", kept);
      return kept;
    },
    "on no branch": () => {
      const kept = worktree("kept");
      git(kept, "checkout", "--detach");
      return kept;
    },
    "outside .claude/worktrees": () => {
      const kept = path.join(dir, "elsewhere");
      git(repo, "worktree", "move", worktree("kept"), kept);
      return kept;
    },
  };

  for (const [name, set] of Object.entries(cases)) {
    it(name, () => {
      const kept = set();
      expect(clean()).toBe("");
      expect(existsSync(kept)).toBe(true);
    });
  }

  it("when GitHub can't be reached, and says so", () => {
    const kept = worktree("kept");
    command("gh", 'echo "error connecting to api.github.com" >&2; exit 1');
    expect(clean()).toBe("Merged worktrees weren't cleaned up: error connecting to api.github.com");
    expect(existsSync(kept)).toBe(true);
  });

  it("when it can't tell which programs are running, and says so", () => {
    const kept = worktree("kept");
    command("lsof", "exit 1");
    expect(clean()).toContain("couldn't tell which folders are in use");
    expect(existsSync(kept)).toBe(true);
  });

  it("on a dry run, naming what it would remove", () => {
    const kept = worktree("done");
    expect(clean("--dry-run")).toBe("Would remove 1 merged worktree: done.");
    expect(existsSync(kept)).toBe(true);
  });
});

it("never asks GitHub when there is nothing to remove, as in a cloud session", () => {
  expect(clean()).toBe("");
  expect(existsSync(path.join(dir, "gh-calls"))).toBe(false);
});

it("runs in the background when a new session starts", () => {
  const { hooks } = JSON.parse(readFileSync(path.join(root, ".claude/settings.json"), "utf8"));
  expect(hooks.SessionStart).toEqual([
    {
      matcher: "startup",
      hooks: [
        {
          type: "command",
          command: "node",
          args: ["${CLAUDE_PROJECT_DIR}/scripts/claude-hooks/clean-merged-worktrees.mts"],
          async: true,
        },
      ],
    },
  ]);
});
