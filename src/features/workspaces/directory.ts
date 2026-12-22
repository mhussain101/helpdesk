import "server-only";
import { getDb } from "@/db/client";
import { createWorkspaceDirectory, serversFromEnv, type WorkspaceDirectory } from "@/db/workspaces";

const globalForWorkspaces = globalThis as unknown as { helpdeskWorkspaces?: Promise<WorkspaceDirectory> };

/** The app's workspace directory, on this environment's database servers. Created on first use. */
export function getWorkspaceDirectory(): Promise<WorkspaceDirectory> {
  globalForWorkspaces.helpdeskWorkspaces ??= getDb().then((accounts) =>
    createWorkspaceDirectory({ accounts, servers: serversFromEnv(process.env) }),
  );
  return globalForWorkspaces.helpdeskWorkspaces;
}
