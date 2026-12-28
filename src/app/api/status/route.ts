import { connection } from "next/server";
import { getMainDb, getRegionDb } from "@/db/client";
import { appStatus } from "@/features/status/status";

// Which version is live and whether its databases answer, for the production smoke test (scripts/smoke.mts). Public and
// read-only: the commit is public anyway, and a failure names a database but not the reason.
export async function GET() {
  await connection(); // Asked on every request, never at build time.
  const status = await appStatus({ main: getMainDb, regionDbs: getRegionDb, commit: process.env.VERCEL_GIT_COMMIT_SHA });
  return Response.json(status, { status: status.failed.length > 0 ? 503 : 200, headers: { "Cache-Control": "no-store" } });
}
