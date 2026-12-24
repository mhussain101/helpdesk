import { getDb } from "@/db/client";
import { isCronRequest, runDailyCleanup } from "@/features/auth/daily-cleanup";
import { getWorkspaceDirectory } from "@/features/workspaces/directory";

// The daily cleanup (#47, #93), called once a day by Vercel Cron (vercel.json). Refuses any request without
// `Authorization: Bearer <CRON_SECRET>`, and does nothing then. When a workspace's database failed, the rest is done
// and the answer is a 500 that says how many failed, so the run shows as an error in Vercel.
export async function GET(request: Request) {
  if (!isCronRequest(request, process.env.CRON_SECRET)) return new Response("Unauthorized", { status: 401 });
  const result = await runDailyCleanup({ db: await getDb(), workspaces: await getWorkspaceDirectory() });
  return Response.json(result, { status: result.failedWorkspaces > 0 ? 500 : 200 });
}
