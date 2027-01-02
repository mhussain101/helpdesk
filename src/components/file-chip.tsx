// Files on a ticket (#195, docs/DESIGN.md "Files"): a chosen file's chip, in the reply box and on New ticket, and a message's
// files: pictures as thumbnails that open in a new tab, any other a chip whose name downloads it.
import type { ReactNode } from "react";
import type { ShownFile } from "@/features/files/files";
import type { LeftOut } from "@/db/workspace-schema";
import { fileSize, filesLine, leftOutLine, type FilesAudience } from "@/features/files/file-rules";
import { clockIcon, crossIcon, fileIcon, Icon, infoIcon, paperclipIcon } from "./icon";
import { linkClass } from "./ui";

/** relative: the hidden full name stays in the chip; else it makes the whole page scroll. */
const chip = "relative flex h-9 max-w-full min-w-0 items-center gap-1.5 rounded-[10px] border border-field-border px-2.5 text-[13px] leading-none text-ink max-md:h-11";

/** A name that is too long for its place is cut off in the middle, so that its end still says what it is. Screen readers get it whole. */
export function FileName({ name }: { name: string }) {
  const end = name.length > 20 ? name.slice(-10) : "";
  return (
    <>
      <span className="sr-only">{name}</span>
      <span aria-hidden="true" className="flex min-w-0 leading-normal">
        <span className="overflow-hidden text-ellipsis whitespace-pre">{name.slice(0, name.length - end.length)}</span>
        {end && <span className="shrink-0 whitespace-pre">{end}</span>}
      </span>
    </>
  );
}

const Size = ({ bytes }: { bytes: number }) => <span className="shrink-0 whitespace-nowrap text-muted">{fileSize(bytes)}</span>;

/** A chosen file. onRemove: left out while its message is being saved. */
export function FileChip({ name, size, uploading = false, onRemove }: { name: string; size: number; uploading?: boolean; onRemove?: () => void }) {
  return (
    <li className={`${chip} ${uploading ? "border-dashed" : ""} ${onRemove ? "pr-1" : ""}`}>
      <Icon path={uploading ? clockIcon : fileIcon} className="size-4 shrink-0 text-muted" />
      {uploading ? (
        <span className="flex min-w-0 text-muted">
          <span className="shrink-0 leading-normal whitespace-pre">Uploading </span>
          <FileName name={name} />
        </span>
      ) : (
        <>
          <span className="flex min-w-0 font-semibold">
            <FileName name={name} />
          </span>
          <Size bytes={size} />
        </>
      )}
      {onRemove && (
        <button
          type="button"
          aria-label={`Remove ${name}`}
          onClick={onRemove}
          className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-text max-md:size-10"
        >
          <Icon path={crossIcon} className="size-4" />
        </button>
      )}
    </li>
  );
}

/** The row files are in, which screen readers call "Files". It takes the width it is given: a long name never widens the ticket. stacked: one under another. */
export function FileList({ stacked = false, children }: { stacked?: boolean; children: ReactNode }) {
  return (
    <ul role="list" aria-label="Files" className={`flex w-0 min-w-full gap-2 ${stacked ? "flex-col items-start" : "flex-wrap"}`}>
      {children}
    </ul>
  );
}

/** A file that isn't shown as a picture: its name downloads it. */
function DownloadChip({ href, name, size }: { href: string; name: string; size: number }) {
  return (
    <li className={`${chip} bg-surface`}>
      <Icon path={fileIcon} className="size-4 shrink-0 text-muted" />
      <a href={href} className={`flex min-w-0 ${linkClass}`}>
        <FileName name={name} />
      </a>
      <Size bytes={size} />
    </li>
  );
}

/** A message's files. Each link leads to the store by an address that works for 5 minutes, made when it is pressed. */
export function MessageFiles({ files }: { files: ShownFile[] }) {
  if (files.length === 0) return null;
  return (
    <FileList>
      {files.map(({ id, name, size, picture }) =>
        picture ? (
          <li key={id}>
            <a
              href={`/files/${id}`}
              target="_blank"
              rel="noreferrer"
              className="block overflow-hidden rounded-[10px] border border-line bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- private: Next's image server would fetch it without the person's session, and keep a copy. */}
              <img src={`/files/${id}`} alt={name} loading="lazy" className="h-18 w-24 object-cover text-[13px]" />
            </a>
          </li>
        ) : (
          <DownloadChip key={id} href={`/files/${id}`} name={name} size={size} />
        ),
      )}
    </FileList>
  );
}

/**
 * A message's files on a request's page in the portal (#519): chips one under another, a picture's with the picture itself in the icon's place.
 * Each opens by the portal's own address, which asks whose request it is on.
 */
export function RequestFiles({ files }: { files: ShownFile[] }) {
  if (files.length === 0) return null;
  return (
    <FileList stacked>
      {files.map(({ id, name, size, picture }) => {
        const href = `/portal/files/${id}`;
        return picture ? (
          <li key={id} className={`${chip} bg-surface pl-1`}>
            <a href={href} target="_blank" rel="noreferrer" className={`flex min-w-0 items-center gap-1.5 ${linkClass}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- private: as in MessageFiles. */}
              <img src={href} alt="" loading="lazy" className="size-7 shrink-0 rounded-md object-cover max-md:size-9" />
              <FileName name={name} />
            </a>
            <Size bytes={size} />
          </li>
        ) : (
          <DownloadChip key={id} href={href} name={name} size={size} />
        );
      })}
    </FileList>
  );
}

function AboutFiles({ icon, children }: { icon: string; children: string }) {
  return (
    <p className="flex gap-1.5 text-[13px] text-muted">
      <Icon path={icon} className="mt-0.5 size-3.5 shrink-0" />
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </p>
  );
}

/** Under a customer's message: the files on it that weren't kept (#198). */
export function LeftOutLine({ leftOut, audience }: { leftOut: LeftOut[]; audience?: FilesAudience }) {
  return leftOut.length > 0 && <AboutFiles icon={infoIcon}>{leftOutLine(leftOut, audience)}</AboutFiles>;
}

/** A held message's files, which nothing opens until it is a ticket: one may carry a virus (#198). */
export function HeldFilesLine({ files }: { files: { name: string; size: number }[] }) {
  return files.length > 0 && <AboutFiles icon={paperclipIcon}>{filesLine(files, "Make a ticket to open")}</AboutFiles>;
}
