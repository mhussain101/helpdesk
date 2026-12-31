// The branches the automation makes, in real repositories.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { gitIn } from "./git.mts";

let root: string;
let clone: string;
const run = (...args: string[]) => execFileSync("git", args, { cwd: clone, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
function commit(file: string, text: string) {
  writeFileSync(path.join(clone, file), text);
  run("add", file);
  run("commit", "-qm", `${file}: ${text}`);
  return run("rev-parse", "HEAD");
}
const onOrigin = (branch: string, file: string) => run("show", `origin/${branch}:${file}`);

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "batch-git-"));
  clone = path.join(root, "clone");
  execFileSync("git", ["init", "-q", "--bare", path.join(root, "origin")]);
  execFileSync("git", ["clone", "-q", path.join(root, "origin"), clone], { stdio: "ignore" });
  run("config", "user.name", "Test");
  run("config", "user.email", "test@example.com");
  run("config", "commit.gpgsign", "false");
  run("checkout", "-qb", "batch/1");
  commit("a", "old");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

it("undoes tickets on a branch of their own, and brings one back", () => {
  const [first, , third] = [commit("a", "new"), commit("b", "kept"), commit("c", "third")];
  run("push", "-q", "origin", "batch/1");
  const git = gitIn(clone);
  const made = git.revert("batch/1", "batch-revert/1", [first, third]);
  run("fetch", "-q");
  expect(made).toBe(run("rev-parse", "origin/batch-revert/1"));
  expect(onOrigin("batch-revert/1", "a")).toBe("old");
  expect(onOrigin("batch-revert/1", "b")).toBe("kept");
  expect(() => onOrigin("batch-revert/1", "c")).toThrow();
  expect(onOrigin("batch/1", "a")).toBe("new");

  expect(git.again("batch-revert/1", "again/1", first)).not.toBeNull();
  run("fetch", "-q");
  expect(onOrigin("again/1", "a")).toBe("new");
});

it("pushes nothing when a later ticket built on it", () => {
  const first = commit("a", "new");
  commit("a", "newer");
  run("push", "-q", "origin", "batch/1");
  const git = gitIn(clone);
  expect(git.revert("batch/1", "batch-revert/1", [first])).toBeNull();
  expect(git.again("batch/1", "again/1", first)).toBeNull();
  expect(run("status", "--porcelain")).toBe("");
  expect(run("ls-remote", "origin", "batch-revert/1", "again/1")).toBe("");
});

it("turns a patch into a branch, and an empty one into nothing", () => {
  run("push", "-q", "origin", "batch/1");
  const patch = path.join(root, "fix.patch");
  writeFileSync(path.join(clone, "a"), "fixed\n");
  writeFileSync(patch, execFileSync("git", ["diff", "--binary"], { cwd: clone }));
  const git = gitIn(clone);
  expect(git.patch("batch/1", "batch-fix/1", patch, "Fix")).not.toBeNull();
  run("fetch", "-q");
  expect(onOrigin("batch-fix/1", "a")).toBe("fixed");
  writeFileSync(patch, "");
  expect(git.patch("batch/1", "batch-fix/2", patch, "Fix")).toBeNull();
  expect(readFileSync(path.join(clone, "a"), "utf8")).toBe("old");
});
