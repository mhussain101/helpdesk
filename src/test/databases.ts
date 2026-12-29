// For tests: the databases a test needs (#308), in memory, each starting as a copy of a migrated one (database-snapshots.ts). The only
// place that knows how a test builds them, and how to put them in the app's place.
import { onTestFinished } from "vitest";
import { createPgliteDb, createPgliteMainDb, type MainDb, type RegionDb, type RegionDbs } from "@/db/client";
import { createWorkspaceDirectory, memoryServer, type DatabaseServer, type WorkspaceDirectory } from "@/db/workspaces";
import { regionOf, REGIONS } from "@/lib/regions";

/** Where a test's workspace is unless it says otherwise. */
export const DEFAULT_REGION = REGIONS[0].code;

/** A region's server of workspace databases, which tells what was made on it. */
export type MemoryServer = ReturnType<typeof memoryServer>;

export type TestDatabases = {
  main: MainDb;
  /** For every data region on the list, whichever have a server. Each is made when it is first asked for. */
  regionDbs: RegionDbs;
  workspaces: WorkspaceDirectory;
  /** The servers in memory that it made, by their region: none where one was passed in. */
  servers: Record<string, MemoryServer>;
  /** For tests of routes: the app opens these until the test is over. Call it in a test or a beforeEach. */
  asTheApps(): Promise<void>;
};

/** Where the app keeps the databases it has opened (src/db/client.ts, src/features/workspaces/directory.ts). */
type OpenedByApp = { helpdeskMainDb?: Promise<MainDb>; helpdeskRegionDbs?: Map<string, Promise<RegionDb>>; helpdeskWorkspaces?: Promise<WorkspaceDirectory> };

/**
 * A test's own databases. regions: the data regions that workspaces can be in, one unless it says otherwise. The rest are used in place
 * of its own: servers, such as one that is down, and a main database and region databases made before, to find the same workspaces.
 */
export async function testDatabases({
  regions = [DEFAULT_REGION],
  servers: given = {},
  main: madeBefore,
  regionDbs = memoryRegionDbs(),
}: { regions?: string[]; servers?: Record<string, DatabaseServer>; main?: MainDb; regionDbs?: RegionDbs } = {}): Promise<TestDatabases> {
  const main = madeBefore ?? (await createPgliteMainDb("memory://"));
  const servers = Object.fromEntries(regions.filter((region) => !given[region]).map((region) => [region, memoryServer()]));
  const workspaces = createWorkspaceDirectory({ main, servers: { ...servers, ...given } });
  return {
    main,
    regionDbs,
    workspaces,
    servers,
    async asTheApps() {
      const opened = new Map(REGIONS.map(({ code }) => [code, regionDbs(code)]));
      // Ready before the test, which may not use them all, as they are closed after it (close-databases.ts). One may be made to fail.
      await Promise.allSettled(opened.values());
      const app = globalThis as unknown as OpenedByApp;
      app.helpdeskMainDb = Promise.resolve(main);
      app.helpdeskRegionDbs = opened;
      app.helpdeskWorkspaces = Promise.resolve(workspaces);
      onTestFinished(() => {
        delete app.helpdeskMainDb;
        delete app.helpdeskRegionDbs;
        delete app.helpdeskWorkspaces;
      });
    },
  };
}

function memoryRegionDbs(): RegionDbs {
  const made = new Map<string, Promise<RegionDb>>();
  return async (region) => {
    regionOf(region); // Throws for one that isn't on the list, as the app's own do.
    let db = made.get(region);
    if (!db) made.set(region, (db = createPgliteDb("memory://")));
    return db;
  };
}
