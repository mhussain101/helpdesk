"use client";
// "Files (optional)" on the web form (#199, docs/DESIGN.md "What customers see in 3b"). Choosing a file uploads nothing: the form
// does that once it is sent and the bot check has passed.
import { useRef } from "react";
import { describe, FieldLayout } from "@/components/fields";
import { FileChip, FileList } from "@/components/file-chip";
import { Icon, paperclipIcon } from "@/components/icon";
import { Button } from "@/components/ui";
import { FORM_FILES_HELP } from "@/features/files/file-rules";
import type { UploadTarget } from "@/lib/file-store";

/** Uploads each file to its target. False when one couldn't be, which stops the others. */
export async function uploadAll(targets: UploadTarget[], files: File[]): Promise<boolean> {
  const stop = new AbortController();
  try {
    await Promise.all(
      targets.map(async ({ url, fields }, i) => {
        const form = new FormData();
        for (const [name, value] of Object.entries(fields)) form.append(name, value);
        // Last: Amazon ignores what comes after the file.
        form.append("file", files[i]);
        const { ok, status } = await fetch(url, { method: "POST", body: form, signal: stop.signal });
        if (!ok) throw new Error(`The file store answered ${status}`);
      }),
    );
    return true;
  } catch (error) {
    console.error("Files not uploaded:", String(error));
    stop.abort();
    return false;
  }
}

/** errors: a line for each thing wrong with the files. sending: they can't be changed now. */
export function FormFiles({ files, errors, sending, onChange }: { files: File[]; errors: string[]; sending: boolean; onChange: (files: File[]) => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const lines = errors.length > 0 && errors.map((error, i) => <span key={i} className="block">{error}</span>);
  const described = describe({ id: "files", error: lines, hint: FORM_FILES_HELP })["aria-describedby"];
  return (
    <FieldLayout id="files" label="Files (optional)" group live hint={FORM_FILES_HELP} error={lines}>
      {files.length > 0 && (
        <FileList stacked>
          {files.map((file, i) => (
            <FileChip
              key={i}
              name={file.name}
              size={file.size}
              onRemove={
                sending
                  ? undefined
                  : () => {
                      onChange(files.filter((one) => one !== file));
                      button.current?.focus();
                    }
              }
            />
          ))}
        </FileList>
      )}
      <Button
        ref={button}
        look="outline"
        size="page"
        unavailable={sending}
        onClick={() => input.current?.click()}
        aria-describedby={described}
        data-invalid={errors.length > 0 || undefined}
        className="h-11! gap-1.5 self-start"
      >
        <Icon path={paperclipIcon} className="size-4" />
        Choose files
      </Button>
      {/* No name: the form itself never carries the files. It offers every type: one that isn't allowed is told why. */}
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const chosen = [...(event.currentTarget.files ?? [])];
          // So that the same file can be chosen again.
          event.currentTarget.value = "";
          if (chosen.length > 0) onChange([...files, ...chosen]);
        }}
      />
    </FieldLayout>
  );
}
