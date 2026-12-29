import "server-only";
import type { WorkspaceDb } from "@/db/workspaces";
import { sendAfterResponse } from "@/features/customer-email/send-afterwards";
import { sendNewsAfterwards } from "@/features/staff-mail/send-afterwards";
import type { Placed } from "./place";

/** What is left to send of a message that was placed. Both null when nothing was: it was held, or was a ticket already. */
type ToSend = { receipt: Placed["receipt"]; news: Placed["news"] | null };

/** Once the response has gone, sends what placing messages left to send: each one's receipt, then the emails to staff (#154). Null, or one with neither, sends nothing. */
export function sendPlaced(inWorkspace: { db: WorkspaceDb; workspace: { id: string; slug: string; region: string } }, placed: ToSend | ToSend[] | null): void {
  const all = [placed ?? []].flat();
  sendAfterResponse(inWorkspace, all.flatMap(({ receipt }) => receipt ?? []));
  sendNewsAfterwards(inWorkspace, all.flatMap(({ news }) => news ?? []));
}
