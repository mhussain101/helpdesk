// A CC in the reply box's To / CC row (#192, docs/DESIGN.md "CCs").
import { crossIcon, Icon } from "./icon";
import { PillIcon } from "./ui";

/** name: what they are called, their address when they have no name. suspended: they are emailed nothing for now. */
export type ShownCc = { id: string; name: string; suspended: boolean };

/** One CC: their name, "Suspended" while they are, and the button that removes them. */
export function CcChip({ cc, onRemove }: { cc: ShownCc; onRemove: () => void }) {
  return (
    <li className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-full border border-field-border pr-0.5 pl-2.5 text-[13px] leading-none font-semibold text-ink">
      <span className="truncate leading-normal">{cc.name}</span>
      {cc.suspended && (
        <span className="inline-flex h-5 shrink-0 items-center gap-1 rounded-full bg-pill-taken px-1.5 text-pill-taken-text">
          <PillIcon tone="suspended" />
          Suspended
        </span>
      )}
      <button
        type="button"
        aria-label={`Remove ${cc.name} from the CCs`}
        onClick={onRemove}
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-text"
      >
        <Icon path={crossIcon} className="size-4" />
      </button>
    </li>
  );
}
