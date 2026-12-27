// For tests: a region database in memory for each data region on the list (#219), made when it is first asked for.
import { createPgliteDb, type RegionDb, type RegionDbs } from "@/db/client";
import { regionLabel } from "@/lib/regions";

export function memoryRegionDbs(): RegionDbs {
  const made = new Map<string, Promise<RegionDb>>();
  return async (region) => {
    regionLabel(region); // Throws for one that isn't on the list, as the app's own do.
    let db = made.get(region);
    if (!db) made.set(region, (db = createPgliteDb("memory://")));
    return db;
  };
}
