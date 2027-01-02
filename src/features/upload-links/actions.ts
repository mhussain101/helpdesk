"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect, RedirectType } from "next/navigation";
import { z } from "zod";
import { FILES_NOT_UPLOADED } from "@/features/files/file-rules";
import type { PublicUploads } from "@/features/files/public-uploads";
import { deployment } from "@/features/tenancy/site";
import { sendPlaced } from "@/features/tickets/send-placed";
import { requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { createFileStore } from "@/lib/file-store";
import { FILES_SENT_COOKIE } from "./files-sent-cookie";
import { sendFiles, startSending } from "./send-files";

/** What the page is told. errors: a line for each thing wrong with the files. uploads: nothing is wrong, and it is to upload them there. */
export type SendFilesState = { errors: string[]; uploads?: PublicUploads };

const chosenFiles = z.array(z.object({ name: z.string(), size: z.number().int().nonnegative() }));

/** "Send files" on the page of an upload link (#506): where the browser may upload the files chosen, for sendFilesAction. */
export async function startSendingAction(token: string, files: { name: string; size: number }[]): Promise<SendFilesState> {
  const { workspace, db } = await requirePublicWorkspace();
  const chosen = chosenFiles.safeParse(files);
  if (!chosen.success) return { errors: [FILES_NOT_UPLOADED] };
  const started = await startSending(db, { store: createFileStore(), workspace }, String(token), chosen.data);
  return started.state === "uploads" ? { errors: [], uploads: started.uploads } : notSent(started);
}

/** Once they are uploaded: puts them on the ticket, emails staff, then opens "Files sent". */
export async function sendFilesAction(token: string, pass: string): Promise<SendFilesState> {
  const { workspace, db } = await requirePublicWorkspace();
  const sent = await sendFiles(db, { store: createFileStore(), workspace }, String(token), String(pass));
  if (sent.state !== "sent") return notSent(sent);
  sendPlaced({ db, workspace }, sent.placed);
  (await cookies()).set(FILES_SENT_COOKIE, String(sent.count), {
    httpOnly: true,
    sameSite: "lax",
    secure: deployment().rootUrl.startsWith("https:"),
    path: "/send-files",
  });
  // In place of the link's page, which has nothing more to offer: Back doesn't lead there.
  redirect("/send-files/sent", RedirectType.replace);
}

function notSent(why: Exclude<Awaited<ReturnType<typeof sendFiles>>, { state: "sent" }>): SendFilesState {
  if (why.state === "full") redirect("/send-files/full");
  // The page is drawn again, and says that its link no longer works.
  if (why.state === "gone") refresh();
  return { errors: why.state === "refused" ? why.errors : [] };
}
