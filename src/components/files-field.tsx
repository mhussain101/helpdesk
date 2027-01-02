"use client";
// The files of a form that a customer sends: "Files (optional)" on the web form (#199, docs/DESIGN.md "What customers see in 3b") and on New request in
// the portal (#523, "The portal"), and "Files" on the page of an upload link (#506, "The upload link"). Choosing a file uploads nothing: the form does that once it is sent.
import { useRef } from "react";
import { describe, FieldLayout } from "./fields";
import { FileChip, FileList } from "./file-chip";
import { Icon, paperclipIcon } from "./icon";
import { Button } from "./ui";
import { useFieldError } from "./use-field-error";

/**
 * What is wrong with the files chosen now shows at once, a line for each thing: errorsOf gives those lines. A form that takes refused files off itself has none. errors: what the server said of them, in answer, until they are
 * changed. sending: they can't be changed now.
 */
export function FilesField({
  id = "files",
  label,
  hint,
  errorsOf,
  files,
  errors: given,
  answer,
  sending,
  onChange,
}: {
  id?: string;
  label: string;
  hint: string;
  errorsOf?: (files: File[]) => string[];
  files: File[];
  errors: string[] | undefined;
  answer: object | undefined;
  sending: boolean;
  onChange: (files: File[]) => void;
}) {
  const { error: refused = [], changed, listen } = useFieldError({ error: given, answer });
  const wrong = errorsOf?.(files) ?? [];
  const errors = wrong.length > 0 ? wrong : refused;
  const button = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const lines = errors.length > 0 && errors.map((error, i) => <span key={i} className="block">{error}</span>);
  const described = describe({ id, error: lines, hint })["aria-describedby"];
  return (
    <FieldLayout id={id} label={label} group live hint={hint} error={lines} listen={listen}>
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
                      changed();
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
        size="field"
        unavailable={sending}
        onClick={() => input.current?.click()}
        aria-describedby={described}
        data-invalid={errors.length > 0 || undefined}
        className="gap-1.5 self-start"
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
