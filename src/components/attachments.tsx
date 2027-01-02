"use client";
// Attaching files to a reply (#197), a note or a new ticket's message (#195, docs/DESIGN.md "Files"), and to a customer's reply in the portal
// (#523): chosen with Attach files and, for staff, dropped on the box, or a picture pasted into it. Each is uploaded at once, straight to the workspace's file store. Adding the message waits
// for uploads that are still running, and stops when one of them fails.
import { useInsertionEffect, useRef, useState, type ClipboardEvent, type DragEvent, type RefObject } from "react";
import { checkUploadAction, startUploadAction } from "@/features/files/actions";
import type { Chosen, FileRefusal } from "@/features/files/files";
import { notUploaded, sortChosen } from "@/features/files/file-rules";
import { postFile } from "@/features/files/post-file";
import { FieldError } from "./fields";
import { FileChip, FileList } from "./file-chip";
import { Icon, paperclipIcon } from "./icon";
import { Button } from "./ui";

/** uploadId: null while it uploads. */
type Attached = { key: string; name: string; size: number; uploadId: string | null };
type Upload = { stop: AbortController; done: Promise<boolean> };

/** What the server is asked about an upload: a staff member's own actions, or those of the portal, which ask whose request it is for. */
export type UploadActions = { start: typeof startUploadAction; check: typeof checkUploadAction };
const staffUploads: UploadActions = { start: startUploadAction, check: checkUploadAction };

/**
 * Uploads one file, checked by the server once it is there. before: the bytes of those chosen before it. Its name and size are
 * then the server's: a HEIC picture is a JPEG by now (#200).
 */
async function uploadFile({ start, check }: UploadActions, file: File, before: number, signal: AbortSignal): Promise<{ ok: true; uploadId: string; name: string; size: number } | { ok: false; error: string }> {
  try {
    const target = await start({ name: file.name, size: file.size }, before);
    if (!target.ok) return target;
    if (!(await postFile(target, file, signal))) return { ok: false, error: notUploaded(file.name) };
    const checked = await check({ uploadId: target.uploadId, name: file.name });
    return checked.ok ? { ...checked, uploadId: target.uploadId } : checked;
  } catch {
    return { ok: false, error: notUploaded(file.name) };
  }
}

/** What is true of several files, such as a full storage, is said once. */
const once = (errors: string[]) => [...new Set(errors)];

export type Attachments = ReturnType<typeof useAttachments>;

export function useAttachments(actions = staffUploads) {
  const [files, setFiles] = useState<Attached[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  /** What screen readers hear when an upload finishes. */
  const [news, setNews] = useState("");
  // The same list, for what runs between two drawings, and the uploads that are running.
  const now = useRef<Attached[]>([]);
  const uploads = useRef(new Map<string, Upload>());
  const nextKey = useRef(0);

  const change = (next: Attached[]) => {
    now.current = next;
    setFiles(next);
  };

  // Closing the sheet stops them, and so does Next.js letting go of the ticket's page. Opening another ticket doesn't (#405): the
  // page is only hidden then, which runs the cleanup of every kind of effect but this one.
  useInsertionEffect(() => {
    const running = uploads.current;
    return () => running.forEach(({ stop }) => stop.abort());
  }, []);

  const start = (key: string, file: File, before: number) => {
    const stop = new AbortController();
    const done = uploadFile(actions, file, before, stop.signal).then((result) => {
      uploads.current.delete(key);
      // Removed meanwhile: neither attached nor an error.
      if (stop.signal.aborted) return true;
      if (result.ok) {
        change(now.current.map((one) => (one.key === key ? { ...one, uploadId: result.uploadId, name: result.name, size: result.size } : one)));
        setNews(`${result.name} attached`);
      } else {
        change(now.current.filter((one) => one.key !== key));
        setErrors((shown) => once([...shown, result.error]));
      }
      return result.ok;
    });
    uploads.current.set(key, { stop, done });
  };

  return {
    files,
    errors,
    news,
    /** Attaches these, up to the most a message can have, and says why for each that can't be. */
    choose(chosen: File[]) {
      const { taken, errors: refused } = sortChosen(chosen, now.current.length);
      const added = taken.map((file) => ({ key: String(nextKey.current++), file }));
      setErrors(refused);
      setNews("");
      let before = now.current.reduce((total, { size }) => total + size, 0);
      change([...now.current, ...added.map(({ key, file }) => ({ key, name: file.name, size: file.size, uploadId: null }))]);
      for (const { key, file } of added) {
        start(key, file, before);
        before += file.size;
      }
    },
    /** Takes one off. What was said of the files goes too, as any field's message does once it is changed (docs/decisions.md 103). */
    remove(key: string) {
      uploads.current.get(key)?.stop.abort();
      setErrors([]);
      change(now.current.filter((one) => one.key !== key));
    },
    /**
     * Waits for the uploads that are running. The files to send with the message, or null when one of them failed or was
     * stopped: it never goes without a file that is still listed.
     */
    async ready(): Promise<Chosen[] | null> {
      const all = await Promise.all([...uploads.current.values()].map(({ done }) => done));
      if (all.includes(false) || now.current.some(({ uploadId }) => uploadId === null)) return null;
      return now.current.flatMap(({ uploadId, name }) => (uploadId === null ? [] : [{ uploadId, name }]));
    },
    /** The server refused some as the message was saved: they go, and it says why. */
    refuse(refusals: FileRefusal[]) {
      const ids = new Set(refusals.map(({ uploadId }) => uploadId));
      change(now.current.filter(({ uploadId }) => uploadId === null || !ids.has(uploadId)));
      setErrors(once(refusals.map(({ error }) => error)));
    },
    /** Their message is saved. */
    clear() {
      change([]);
      setErrors([]);
      setNews("");
    },
  };
}

const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");

/**
 * Dropping files on a form, and pasting a picture into its box. form: for the form. paste: for its box. dropping: files are over
 * it now. off: it takes none, and a file dropped there must not open in the ticket's place either.
 */
export function useFileDrop({ choose }: Attachments, off: boolean) {
  const [over, setOver] = useState(false);
  return {
    dropping: over && !off,
    form: {
      onDragOver(event: DragEvent) {
        if (!hasFiles(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = off ? "none" : "copy";
        setOver(true);
      },
      onDragLeave(event: DragEvent<HTMLElement>) {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      },
      onDrop(event: DragEvent) {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setOver(false);
        if (!off) choose([...event.dataTransfer.files]);
      },
    },
    paste(event: ClipboardEvent) {
      // Copied text can bring a picture of itself along, as from Word: that is text.
      const pictures = [...event.clipboardData.files].filter(({ type }) => type.startsWith("image/"));
      if (off || pictures.length === 0 || event.clipboardData.getData("text/plain")) return;
      event.preventDefault();
      choose(pictures);
    },
  };
}

/** The button that opens the device's own file chooser, which offers every type: one that isn't allowed is told why. look: outline in the portal. */
export function AttachButton({
  attachments,
  button,
  saving,
  look = "text",
  className = "",
}: {
  attachments: Attachments;
  button: RefObject<HTMLButtonElement | null>;
  saving: boolean;
  look?: "text" | "outline";
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button ref={button} {...(look === "outline" ? { look, size: "field" } : { look })} unavailable={saving} onClick={() => input.current?.click()} className={`gap-1.5 ${className}`}>
        <Icon path={paperclipIcon} className="size-4" />
        Attach files
      </Button>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const chosen = [...(event.currentTarget.files ?? [])];
          // So that the same file can be chosen again.
          event.currentTarget.value = "";
          if (chosen.length > 0) attachments.choose(chosen);
        }}
      />
    </>
  );
}

/** The chosen files and what went wrong with others. button: where the cursor goes once a file is removed. */
export function AttachedFiles({ attachments, button, saving }: { attachments: Attachments; button: RefObject<HTMLButtonElement | null>; saving: boolean }) {
  const { files, errors, news, remove } = attachments;
  return (
    <div className={`flex flex-col gap-2 ${files.length + errors.length === 0 ? "sr-only" : ""}`}>
      {files.length > 0 && (
        <FileList>
          {files.map(({ key, name, size, uploadId }) => (
            <FileChip
              key={key}
              name={name}
              size={size}
              uploading={uploadId === null}
              // While the message waits for an upload, that one can still be taken off.
              onRemove={
                saving && uploadId !== null
                  ? undefined
                  : () => {
                      remove(key);
                      button.current?.focus();
                    }
              }
            />
          ))}
        </FileList>
      )}
      <div aria-live="polite" className="flex flex-col gap-1">
        {errors.map((error, i) => (
          <FieldError key={i}>{error}</FieldError>
        ))}
      </div>
      <p role="status" className="sr-only">
        {news}
      </p>
    </div>
  );
}
