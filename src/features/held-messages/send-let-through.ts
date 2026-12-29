import "server-only";
import { after } from "next/server";
import type { WorkspaceDb } from "@/db/workspaces";
import { sendNewsAfterwards } from "@/features/staff-mail/send-afterwards";
import { sendReceipt } from "@/features/customer-email/customer-email";
import type { StaffInWorkspace } from "@/features/workspaces/workspaces";
import { createMailer } from "@/lib/mailer";
import type { LetThrough } from "./held-messages";

/** Once the response has gone, sends the receipts, and the emails to the other staff, of what lifting a suspension let through (#186). */
export function sendLetThrough({ db, workspace }: { db: WorkspaceDb; workspace: StaffInWorkspace["workspace"] }, { receipts, news }: Pick<LetThrough, "receipts" | "news">): void {
  if (receipts.length > 0) {
    after(async () => {
      for (const receipt of receipts) await sendReceipt({ db, workspace, mailer: createMailer() }, receipt);
    });
  }
  sendNewsAfterwards({ db, workspace }, news);
}
