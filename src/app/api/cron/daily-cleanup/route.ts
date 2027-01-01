import { getMainDb, getRegionDb } from "@/db/client";
import { isCronRequest, runDailyCleanup } from "@/features/auth/daily-cleanup";
import { liveChatNowMail } from "@/features/chatnow-email/live";
import { liveMailService } from "@/features/customer-email/send-afterwards";
import { checkOwnDomains } from "@/features/settings/own-domain";
import { sendLateConfirmEmails } from "@/features/web-form/requests";
import { getWorkspaceDirectory } from "@/features/workspaces/directory";
import { createDnsLookup } from "@/lib/dns-lookup";
import { createDomainService } from "@/lib/domain-service";
import { createFileStore } from "@/lib/file-store";

// The daily cleanup (#47, #93), called once a day by Vercel Cron (vercel.json). Refuses any request without
// `Authorization: Bearer <CRON_SECRET>`, and does nothing then. When a region's or a workspace's database failed, the rest is done
// and the answer is a 500 that says how many failed, so the run shows as an error in Vercel.
// Then it sends the web form's confirm emails that couldn't go when their request was sent (#144). Last, as that takes longer the more there are, it
// checks every own domain (#207), removes those that weren't proven in time (#205) and emails their owners; one that couldn't be checked counts as failed too.
export async function GET(request: Request) {
  if (!isCronRequest(request, process.env.CRON_SECRET)) return new Response("Unauthorized", { status: 401 });
  const [main, workspaces] = [await getMainDb(), await getWorkspaceDirectory()];
  const result = await runDailyCleanup({ regionDbs: getRegionDb, main, workspaces, store: createFileStore() });
  const lateEmails = await sendLateConfirmEmails({ main, workspaces, service: liveMailService() });
  const domains = await checkOwnDomains({ regionDbs: getRegionDb, main, workspaces, chatNow: liveChatNowMail(), service: createDomainService(), dns: createDnsLookup() });
  const failed = result.failedRegions + result.failedWorkspaces + domains.failedDomainChecks;
  return Response.json({ ...result, ...domains, lateEmails }, { status: failed > 0 ? 500 : 200 });
}
