// Reads the emails fileMailer saved. Only tests use this, so the app never bundles it.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Mail } from "./mailer";

/** Emails captured by fileMailer, oldest first. For tests. */
export async function readCapturedEmails(dir: string = path.join(process.cwd(), ".data", "emails")): Promise<(Mail & { sentAt: string })[]> {
  const names = (await readdir(dir).catch(() => [])).filter((n) => n.endsWith(".json")).sort();
  return Promise.all(names.map(async (n) => JSON.parse(await readFile(path.join(dir, n), "utf8"))));
}
