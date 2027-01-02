"use server";

import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { createFileStore } from "@/lib/file-store";
import { checkUpload, type Chosen } from "./files";
import { startUploadThatFits } from "./storage";

const mine = async () => ({ store: createFileStore(), workspace: (await requireWorkspace()).workspace });

/** Where the signed-in staff member's browser may upload a file of this name and size (#195), or why it can't be attached. before: the bytes of those already chosen with it (#201). */
export async function startUploadAction(asked: { name: string; size: number }, before: number) {
  const { workspace, db } = await requireWorkspace();
  return startUploadThatFits(db, { store: createFileStore(), workspace }, { name: String(asked.name), size: Number(asked.size) }, Number(before), "staff");
}

/** Whether what their browser uploaded can be attached. */
export async function checkUploadAction(chosen: Chosen) {
  return checkUpload(await mine(), { uploadId: String(chosen.uploadId), name: String(chosen.name) });
}
