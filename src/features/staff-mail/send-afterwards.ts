import "server-only";
import { after } from "next/server";
import { getDb } from "@/db/client";
import type { WorkspaceDb } from "@/db/workspaces";
import { createMailer } from "@/lib/mailer";
import { sendTicketNews, type TicketNews } from "./staff-mail";

/** Emails staff the news, if there is any, once the response has gone (#154), so nobody waits for the mail service. */
export function sendNewsAfterwards({ db, workspace }: { db: WorkspaceDb; workspace: { id: string } }, news: TicketNews | null): void {
  if (news) after(async () => sendTicketNews({ accounts: await getDb(), db, workspace, mailer: createMailer() }, news));
}
