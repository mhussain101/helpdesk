import { sql } from "drizzle-orm";
import type { MainDb, RegionDbs } from "@/db/client";
import { REGIONS } from "@/lib/regions";

export type AppStatus = {
  /** The Git commit this deployment was built from. Null on a laptop or CI. */
  commit: string | null;
  /** The databases that didn't answer: "main", or a data region's code. Never why: this is public. */
  failed: string[];
};

/** Which version is running, and whether the main database and every data region's answer. Changes nothing. */
export async function appStatus(input: { main: () => Promise<MainDb>; regionDbs: RegionDbs; commit?: string; timeoutMs?: number }): Promise<AppStatus> {
  const databases = [{ name: "main", open: input.main as () => Promise<Pick<MainDb, "execute">> }, ...REGIONS.map(({ code }) => ({ name: code, open: () => input.regionDbs(code) }))];
  const answers = await Promise.all(
    databases.map(async ({ name, open }) => {
      try {
        await within(input.timeoutMs ?? 5_000, async () => (await open()).execute(sql`select 1`));
        return null;
      } catch (error) {
        console.error(`Status: the ${name} database didn't answer.`, error);
        return name;
      }
    }),
  );
  return { commit: input.commit ?? null, failed: answers.filter((name) => name !== null) };
}

async function within<T>(ms: number, work: () => Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(`No answer in ${ms} ms.`)), ms)));
  try {
    return await Promise.race([work(), late]);
  } finally {
    clearTimeout(timer);
  }
}
