// Reads the repo's test scripts and Playwright specs for the check and the export.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { SourceFile } from "./test-scripts.mts";

export const repoRoot = path.resolve(import.meta.dirname, "../..");

/** docs/test-scripts/*.md, named by file name (e.g. "010-forgot-password.md"). */
export function readTestScripts(root = repoRoot): SourceFile[] {
  const dir = path.join(root, "docs/test-scripts");
  return readdirSync(dir)
    .filter((name) => name.endsWith(".md") && name !== "README.md")
    .sort()
    .map((name) => ({ file: name, text: readFileSync(path.join(dir, name), "utf8") }));
}

/** Every Playwright spec under e2e/ (Playwright's default test file pattern), named by repo path. */
export const readPlaywrightSpecs = (root = repoRoot) => readBrowserTestFiles(root).filter(({ file }) => /\.(spec|test)\.[cm]?[jt]sx?$/.test(file));

/** All the browser tests' code: the specs, the drivers and the shared helpers file, named by repo path. */
export function readBrowserTestFiles(root = repoRoot): SourceFile[] {
  const dir = path.join(root, "e2e");
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((name) => /\.[cm]?[jt]sx?$/.test(name))
    .sort()
    .map((name) => ({ file: path.join("e2e", name), text: readFileSync(path.join(dir, name), "utf8") }));
}
