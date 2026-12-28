import "server-only";
import { after } from "next/server";
import { cache } from "react";
import { sendNewsAfterwards } from "@/features/staff-mail/send-afterwards";
import { sendReceipt } from "@/features/workspace-mail/workspace-mail";
import { requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { createFileStore } from "@/lib/file-store";
import { createMailer } from "@/lib/mailer";
import { asksForPhone, confirmRequest } from "./requests";

/**
 * Opens a confirm email's link at this subdomain's workspace (#144): once per page load, for the tab's title and the
 * page alike. A first opening's receipt, and the emails to staff (#154), are sent after the page. askPhone: whether to show "One more thing" (#146).
 */
export const openLink = cache(async (token: string) => {
  const { workspace, db } = await requirePublicWorkspace();
  const result = await confirmRequest(db, { store: createFileStore(), workspace }, token);
  const receipt = result.state === "sent" ? result.receipt : null;
  if (receipt) after(() => sendReceipt({ db, workspace, mailer: createMailer() }, receipt));
  sendNewsAfterwards({ db, workspace }, result.state === "sent" ? result.news : null);
  return { ...result, askPhone: await asksForPhone(db, token) };
});
