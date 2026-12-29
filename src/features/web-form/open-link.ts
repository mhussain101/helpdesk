import "server-only";
import { cache } from "react";
import { sendNewsAfterwards } from "@/features/staff-mail/send-afterwards";
import { sendAfterResponse } from "@/features/customer-email/send-afterwards";
import { requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { createFileStore } from "@/lib/file-store";
import { asksForPhone, confirmRequest } from "./requests";

/**
 * Opens a confirm email's link at this subdomain's workspace (#144): once per page load, for the tab's title and the
 * page alike. A first opening's receipt, and the emails to staff (#154), are sent after the page. askPhone: whether to show "One more thing" (#146).
 */
export const openLink = cache(async (token: string) => {
  const { workspace, db } = await requirePublicWorkspace();
  const result = await confirmRequest(db, { store: createFileStore(), workspace }, token);
  sendAfterResponse({ db, workspace }, result.state === "sent" ? result.receipt : null);
  sendNewsAfterwards({ db, workspace }, result.state === "sent" ? result.news : null);
  return { ...result, askPhone: await asksForPhone(db, token) };
});
