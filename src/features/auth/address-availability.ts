import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { organization } from "@/db/schema";

/** Whether another workspace already has this address. Only the database constraint settles a race. */
export async function addressAvailability(db: Db, address: string): Promise<"available" | "taken"> {
  const rows = await db.select({ id: organization.id }).from(organization).where(eq(organization.slug, address)).limit(1);
  return rows.length > 0 ? "taken" : "available";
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
