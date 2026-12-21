import { getDb } from "@/db/client";
import { isCronRequest, runDailyCleanup } from "@/features/auth/daily-cleanup";

// The daily cleanup (#47), called once a day by Vercel Cron (vercel.json). Refuses any request without
// `Authorization: Bearer <CRON_SECRET>`, and does nothing then.
export async function GET(request: Request) {
  if (!isCronRequest(request, process.env.CRON_SECRET)) return new Response("Unauthorized", { status: 401 });
  return Response.json(await runDailyCleanup(await getDb()));
}
