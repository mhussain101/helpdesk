"use client";
// The Files sheet (#196, docs/DESIGN.md "Files"): "Files (4)" in the ticket's header opens a side sheet with every file on the
// ticket. Pressing one puts it in the list's place, with "All files" to go back, and Download. Escape goes back to the list
// first, then shuts the sheet. Each address leads to the store by one that works for 5 minutes, made as it is opened.
import { useRef, useState, type ReactNode } from "react";
import { fileSize, shownAs, typeOf } from "@/features/files/file-rules";
import type { TicketFile } from "@/features/tickets/open-ticket";
import { FileName } from "./file-chip";
import { backIcon, fileIcon, Icon, paperclipIcon } from "./icon";
import { SideSheet } from "./side-sheet";
import { Button, FileButtonLink, linkClass } from "./ui";

/** at: as it is read, in the workspace's time zone, and for <time>. */
type SheetFile = Omit<TicketFile, "at"> & { at: { text: string; iso: string } };

export function FilesButton({ files }: { files: SheetFile[] }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button ref={button} look="outline" size="row" aria-haspopup="dialog" onClick={() => setOpen(true)} className="gap-1.5">
        <Icon path={paperclipIcon} className="size-4" />
        Files ({files.length})
      </Button>
      {open && (
        <FilesSheet
          files={files}
          onClose={() => {
            setOpen(false);
            button.current?.focus();
          }}
        />
      )}
    </>
  );
}

function FilesSheet({ files, onClose }: { files: SheetFile[]; onClose: () => void }) {
  const [shownId, setShownId] = useState<string | null>(null);
  // The file last shown: back in the list, the cursor is on its row.
  const [lastId, setLastId] = useState<string | null>(null);
  const shown = files.find(({ id }) => id === shownId);
  const show = (id: string) => {
    setShownId(id);
    setLastId(id);
  };
  const back = () => setShownId(null);

  return (
    <SideSheet title="Files" onEscape={shown && back} onClose={onClose}>
      {shown ? (
        <OneFile key={shown.id} file={shown} onBack={back} />
      ) : (
        <ul role="list" aria-label="Files" className="flex-1 divide-y divide-line overflow-y-auto">
          {files.map((file) => (
            <li key={file.id}>
              <button
                type="button"
                autoFocus={file.id === lastId}
                onClick={() => show(file.id)}
                className="flex min-h-16 w-full items-center gap-3 px-6 py-2 text-left hover:bg-page focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-text"
              >
                <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-line bg-page text-muted">
                  {file.picture ? (
                    // eslint-disable-next-line @next/next/no-img-element -- private, as in a message (file-chip.tsx).
                    <img src={`/files/${file.id}`} alt="" loading="lazy" className="size-full object-cover" />
                  ) : (
                    <Icon path={fileIcon} className="size-5" />
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex min-w-0 text-sm font-semibold text-ink">
                    <FileName name={file.name} />
                  </span>
                  <About file={file} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </SideSheet>
  );
}

/** "2.4 MB · Tom Baker · 26 Dec 2026, 09:14" */
function About({ file }: { file: SheetFile }) {
  return (
    <span className="text-[13px] text-muted [overflow-wrap:anywhere]">
      {fileSize(file.size)} · {file.from} · <time dateTime={file.at.iso}>{file.at.text}</time>
    </span>
  );
}

function OneFile({ file, onBack }: { file: SheetFile; onBack: () => void }) {
  const [failed, setFailed] = useState(false);
  const kind = shownAs(typeOf(file.name));
  // Some browsers, such as Chrome on Android, have no PDF viewer. This only ever renders after a press, so in the browser.
  const canShow = kind !== null && !failed && !(kind === "pdf" && navigator.pdfViewerEnabled === false);
  const address = `/files/${file.id}?as=shown`;

  let content: ReactNode = <p className="text-[15px] text-muted">This file can&apos;t be shown here. Download it to open it.</p>;
  if (canShow && kind === "picture") {
    // eslint-disable-next-line @next/next/no-img-element -- private, as in a message (file-chip.tsx).
    content = <img src={address} alt={file.name} onError={() => setFailed(true)} className="h-auto max-w-full self-start rounded-[10px] border border-line" />;
  } else if (canShow && kind === "pdf") {
    content = <iframe src={address} title={file.name} className="min-h-96 w-full flex-1 rounded-[10px] border border-line" />;
  } else if (canShow) {
    content = (
      <video
        src={address}
        aria-label={file.name}
        controls
        playsInline
        preload="metadata"
        // Only a video this browser can't play: one that stops half way, such as when the connection drops, stays.
        onError={(event) => {
          if (event.currentTarget.error?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) setFailed(true);
        }}
        className="max-h-[70dvh] w-full rounded-[10px] border border-line bg-page"
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-4">
      <button type="button" autoFocus onClick={onBack} className={`inline-flex min-h-9 items-center gap-1 self-start text-sm max-md:min-h-11 ${linkClass}`}>
        <Icon path={backIcon} className="size-4.5" />
        All files
      </button>
      <div className="flex flex-col gap-0.5">
        <h3 className="text-base font-semibold text-ink [overflow-wrap:anywhere]">{file.name}</h3>
        <About file={file} />
      </div>
      {content}
      <FileButtonLink href={`/files/${file.id}?as=download`} look={canShow ? "outline" : "primary"} size="small" className="shrink-0 self-start">
        Download
      </FileButtonLink>
    </div>
  );
}
