import "server-only";
import { getMainDb, getRegionDb } from "@/db/client";
import { sendAfterResponse } from "@/features/customer-email/send-afterwards";
import { sendNewsAfterwards } from "@/features/staff-mail/send-afterwards";
import { getWorkspaceDirectory } from "@/features/workspaces/directory";
import { createFileStore } from "@/lib/file-store";
import type { WebhookCall } from "@/lib/mail-service";
import { handleCall, type Handled } from "./handle-call";

/** The app's own databases, for finding whose email it is. */
export const liveDatabases = async () => ({ main: await getMainDb(), workspaces: await getWorkspaceDirectory() });

/** Handles what the mail service says, or the test page in its place (#313). Receipts, and the emails to staff (#154), are sent after the answer. */
export async function handleNow(call: WebhookCall): Promise<Handled> {
  const handled = await handleCall({ ...(await liveDatabases()), regionDbs: getRegionDb, store: createFileStore() }, call);
  for (const { db, workspace, receipt, news } of handled.received) {
    sendAfterResponse({ db, workspace }, receipt);
    sendNewsAfterwards({ db, workspace }, news);
  }
  if (handled.bounced) sendNewsAfterwards(handled.bounced, handled.bounced.news);
  return handled;
}
