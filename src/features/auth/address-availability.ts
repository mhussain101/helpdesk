import { and, eq, ne } from "drizzle-orm";
import type { MainDb } from "@/db/client";
import { workspaceList } from "@/db/main-schema";
import { isKeptForAnother } from "@/features/tenancy/old-subdomains";

/**
 * Whether another workspace already has this address, or left it in the last 90 days (#152). workspaceId: who is asking, when
 * it is a workspace that is changing its own. Only the database constraint settles a race.
 */
export async function addressAvailability(main: MainDb, address: string, workspaceId?: string): Promise<"available" | "taken"> {
  const others = workspaceId === undefined ? undefined : ne(workspaceList.id, workspaceId);
  const rows = await main.select({ id: workspaceList.id }).from(workspaceList).where(and(eq(workspaceList.slug, address), others)).limit(1);
  // In this order: a change of subdomain at this moment moves an address from the first to the second.
  return rows.length > 0 || (await isKeptForAnother(main, address, workspaceId)) ? "taken" : "available";
}

/** Postgres refused a duplicate (23505). Drizzle may wrap the driver's error in `cause`. */
export function isUniqueViolation(error: unknown): boolean {
  for (let e: unknown = error; e; e = (e as { cause?: unknown }).cause) {
    if ((e as { code?: unknown }).code === "23505") return true;
  }
  return false;
}

/** The domain workspace addresses sit under: the production address (chatnow.help), on previews too; localhost in dev. */
export function addressDomain(): string {
  return process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "localhost";
}
