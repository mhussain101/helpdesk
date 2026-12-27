import { getDb, getMainDb } from "@/db/client";
import { isCronRequest, runDailyCleanup } from "@/features/auth/daily-cleanup";
import { sendLateConfirmEmails } from "@/features/web-form/requests";
import { getWorkspaceDirectory } from "@/features/workspaces/directory";
import { createMailer } from "@/lib/mailer";

// The daily cleanup (#47, #93), called once a day by Vercel Cron (vercel.json). Refuses any request without
// `Authorization: Bearer <CRON_SECRET>`, and does nothing then. When a workspace's database failed, the rest is done
// and the answer is a 500 that says how many failed, so the run shows as an error in Vercel.
// Last, it sends the web form's confirm emails that couldn't go when their request was sent (#144).
export async function GET(request: Request) {
  if (!isCronRequest(request, process.env.CRON_SECRET)) return new Response("Unauthorized", { status: 401 });
  const [db, main, workspaces] = [await getDb(), await getMainDb(), await getWorkspaceDirectory()];
  const result = await runDailyCleanup({ db, main, workspaces });
  const lateEmails = await sendLateConfirmEmails({ main, workspaces, mailer: createMailer() });
  return Response.json({ ...result, lateEmails }, { status: result.failedWorkspaces > 0 ? 500 : 200 });
}
