// How /components (#224) is laid out: a heading, then a card for each component under its name in the code, with its
// states side by side in the card, each under its caption.
import { useId, type ReactNode } from "react";

export function SampleSection({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-6">
      <h2 id={id} className="font-display text-2xl leading-tight font-bold text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function ComponentSamples({ name, children }: { name: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="rounded-card-phone border border-line bg-surface p-5 md:rounded-card md:p-6">
      <h3 id={id} className="mb-4 text-lg font-semibold text-ink">
        {name}
      </h3>
      <div className="grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-2">{children}</div>
    </section>
  );
}

/** wide: across the whole card. */
export function Sample({ caption, wide = false, children }: { caption: string; wide?: boolean; children: ReactNode }) {
  return (
    <div role="group" aria-label={caption} className={`flex min-w-0 flex-col gap-3 ${wide ? "md:col-span-2" : ""}`}>
      <p className="text-[13px] text-muted">{caption}</p>
      {children}
    </div>
  );
}
