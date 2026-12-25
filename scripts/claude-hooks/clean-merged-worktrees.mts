// Claude Code hook (.claude/settings.json): when a session starts, deletes the worktrees in .claude/worktrees whose
// work has reached main, because each takes 1 to 6 GB. Runs in the background. See "Old worktrees" in
// docs/HOW-WE-WORK.md. Branches are kept. When in doubt about a worktree, it stays.
// By hand: node scripts/claude-hooks/clean-merged-worktrees.mts [--dry-run]
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

type Worktree = { folder: string; head: string; branch: string };
type PullRequest = { state: string; baseRefName: string; headRefOid: string; mergedAt: string | null };

const dryRun = process.argv.includes("--dry-run");

/** Ignored files that a fresh worktree makes again. Any other ignored file, such as .env.local, keeps the worktree. */
const rebuildable =
  /^(node_modules|\.next|\.data|out|build|coverage|test-results|playwright-report|next-env\.d\.ts|[^/]+\.tsbuildinfo|\.claude\/\.cc-writes|(.*\/)?\.DS_Store)$/;

function run(command: string, args: string[], cwd?: string) {
  return execFileSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function succeeds(command: string, args: string[], cwd: string) {
  return spawnSync(command, args, { cwd, stdio: "ignore" }).status === 0;
}

/** The worktrees in .claude/worktrees that are on a branch, aren't locked and weren't made by the Claude app. */
function candidates(): { main: string; worktrees: Worktree[] } {
  const entries = run("git", ["worktree", "list", "--porcelain", "-z"])
    .split("\0\0")
    .filter(Boolean)
    .map((entry) => new Map(entry.split("\0").map((line) => [line.split(" ")[0], line.slice(line.indexOf(" ") + 1)])));
  const main = entries[0].get("worktree")!; // git lists the main folder first
  const worktrees = entries
    .slice(1)
    .filter((entry) => entry.has("branch") && !entry.has("locked"))
    .map((entry) => ({
      folder: entry.get("worktree")!,
      head: entry.get("HEAD")!,
      branch: entry.get("branch")!.replace("refs/heads/", ""),
    }))
    .filter(({ folder }) => path.dirname(folder) === path.join(main, ".claude/worktrees") && existsSync(folder))
    .filter(({ folder }) => {
      // The app marks its own worktrees with this file, and reuses or removes them itself.
      const gitDir = run("git", ["rev-parse", "--absolute-git-dir"], folder).trim();
      return !existsSync(path.join(gitDir, "claude-desktop-worktree"));
    });
  return { main, worktrees };
}

/** Whether deleting the folder loses nothing but files that can be made again. */
function holdsNothingElse({ folder }: Worktree) {
  return run("git", ["status", "--porcelain", "-z", "--untracked-files=normal", "--ignored"], folder)
    .split("\0")
    .filter(Boolean)
    .every((line) => line.startsWith("!! ") && rebuildable.test(line.slice(3).replace(/\/$/, "")));
}

function pullRequests(branch: string, main: string) {
  const fields = "state,baseRefName,headRefOid,mergedAt";
  return JSON.parse(run("gh", ["pr", "list", "--head", branch, "--state", "all", "--json", fields], main)) as PullRequest[];
}

/** Whether everything on the branch is in a PR that reached main, by itself or in a batch. */
function reachedMain({ branch, head }: Worktree, main: string) {
  const prs = pullRequests(branch, main);
  if (prs.some((pr) => pr.state === "OPEN")) return false;
  return prs.some((pr) => {
    if (pr.state !== "MERGED") return false;
    const allMerged = head === pr.headRefOid || succeeds("git", ["merge-base", "--is-ancestor", head, pr.headRefOid], main);
    if (!allMerged) return false;
    if (pr.baseRefName === "main") return true;
    return pullRequests(pr.baseRefName, main).some(
      (batch) => batch.state === "MERGED" && batch.baseRefName === "main" && batch.mergedAt! >= pr.mergedAt!,
    );
  });
}

/** Whether a program, such as a dev server or another session, is running in the folder. */
function inUse({ folder }: Worktree) {
  // lsof exits 1 when it can't read some process, so judge it by its output: it must at least list this script.
  const { stdout } = spawnSync("lsof", ["-w", "-a", "-d", "cwd", "-Fn"], { encoding: "utf8" });
  const folders = (stdout ?? "").split("\n").filter((line) => line.startsWith("n")).map((line) => line.slice(1));
  if (!folders.includes(process.cwd())) throw new Error("couldn't tell which folders are in use");
  return folders.some((used) => used === folder || used.startsWith(`${folder}/`));
}

function tell(message: string) {
  console.log(JSON.stringify({ systemMessage: message }));
}

const removed: string[] = [];
let problem = "";
try {
  const { main, worktrees } = candidates();
  for (const worktree of worktrees) {
    if (!holdsNothingElse(worktree) || !reachedMain(worktree, main) || inUse(worktree)) continue;
    // Without --force, git itself also refuses a worktree with changed or new files.
    if (!dryRun) run("git", ["worktree", "remove", worktree.folder], main);
    removed.push(path.basename(worktree.folder));
  }
} catch (error) {
  const { stderr, message } = error as Error & { stderr?: string };
  problem = `Merged worktrees weren't cleaned up: ${(stderr || message).trim()}`;
}

const one = removed.length === 1;
const list = `${removed.length} merged ${one ? "worktree" : "worktrees"}: ${removed.join(", ")}.`;
const done = dryRun ? `Would remove ${list}` : `Removed ${list} ${one ? "Its branch is" : "Their branches are"} kept.`;
const message = [removed.length ? done : "", problem].filter(Boolean).join(" ");
if (message) tell(message);
