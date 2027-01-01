import "server-only";
import { after } from "next/server";
import { getMainDb } from "@/db/client";
import type { WorkspaceDb } from "@/db/workspaces";
import { liveChatNowMail } from "@/features/chatnow-email/live";
import { sendTicketNews, type TicketNews } from "./staff-mail";

/** Emails staff the news, if there is any, one after another once the response has gone (#154), so nobody waits for the mail service. */
export function sendNewsAfterwards({ db, workspace }: { db: WorkspaceDb; workspace: { id: string; region: string } }, news: TicketNews | TicketNews[] | null): void {
  const all = [news ?? []].flat();
  if (all.length === 0) return;
  after(async () => {
    const deps = { main: await getMainDb(), db, workspace, chatNow: liveChatNowMail() };
    for (const each of all) await sendTicketNews(deps, each);
  });
}
