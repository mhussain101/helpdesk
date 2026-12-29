// Only for change-subdomain.test.ts, until it asks the workspace list itself.
import type { MainDb } from "@/db/client";
import { at } from "@/db/workspace-list";

export async function helpdeskAt(main: MainDb, subdomain: string, now = new Date()): Promise<string | null> {
  const found = await at(main, subdomain, now);
  return found?.held ? subdomain : (found?.workspace?.subdomain ?? null);
}
