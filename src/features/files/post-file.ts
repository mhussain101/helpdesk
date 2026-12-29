// The browser's own upload, straight to the workspace's file store (#195, #199), at an address the server gave it.
import type { UploadTarget } from "@/lib/file-store";

/** Whether the store took it. Throws when the store can't be reached, or signal stops it. */
export async function postFile({ url, fields }: UploadTarget, file: File, signal: AbortSignal): Promise<boolean> {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  // Last: Amazon ignores what comes after the file.
  form.append("file", file);
  return (await fetch(url, { method: "POST", body: form, signal })).ok;
}

/** Uploads each file to its target. False when one couldn't be, which stops the others. */
export async function postFiles(targets: UploadTarget[], files: File[]): Promise<boolean> {
  const stop = new AbortController();
  try {
    await Promise.all(
      targets.map(async (target, i) => {
        if (!(await postFile(target, files[i], stop.signal))) throw new Error("The file store refused a file");
      }),
    );
    return true;
  } catch (error) {
    console.error("Files not uploaded:", String(error));
    stop.abort();
    return false;
  }
}
