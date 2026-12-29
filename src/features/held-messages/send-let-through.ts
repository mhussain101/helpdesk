import "server-only";
import type { WorkspaceDb } from "@/db/workspaces";
import { sendNewsAfterwards } from "@/features/staff-mail/send-afterwards";
import { sendAfterResponse } from "@/features/customer-email/send-afterwards";
import type { StaffInWorkspace } from "@/features/workspaces/workspaces";
import type { LetThrough } from "./held-messages";

/** Once the response has gone, sends the receipts, and the emails to the other staff, of what lifting a suspension let through (#186). */
export function sendLetThrough({ db, workspace }: { db: WorkspaceDb; workspace: StaffInWorkspace["workspace"] }, { receipts, news }: Pick<LetThrough, "receipts" | "news">): void {
  sendAfterResponse({ db, workspace }, receipts);
  sendNewsAfterwards({ db, workspace }, news);
}
