"use server";

import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { createFileStore } from "@/lib/file-store";
import { checkUpload, startUpload, type Chosen } from "./files";

const mine = async () => ({ store: createFileStore(), workspace: (await requireWorkspace()).workspace });

/** Where the signed-in staff member's browser may upload a file of this name and size (#195), or why it can't be attached. */
export async function startUploadAction(asked: { name: string; size: number }) {
  return startUpload(await mine(), { name: String(asked.name), size: Number(asked.size) });
}

/** Whether what their browser uploaded can be attached. */
export async function checkUploadAction(chosen: Chosen) {
  return checkUpload(await mine(), { uploadId: String(chosen.uploadId), name: String(chosen.name) });
}
