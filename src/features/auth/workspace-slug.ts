// Turns a workspace name into the short name used in its address (acme.<domain> later).
// Release 1 replaces this with the owner choosing it, under the rules in TEN-01 and D81.

export function slugFromName(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return slug.length >= 3 ? slug : `workspace-${slug}`.replace(/-+$/g, "");
}

/** First free slug: "acme", then "acme-2", "acme-3", ... */
export async function firstFreeSlug(
  base: string,
  isTaken: (slug: string) => Promise<boolean>,
): Promise<string> {
  for (let n = 1; n < 1000; n++) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    if (!(await isTaken(candidate))) return candidate;
  }
  throw new Error(`No free workspace address for "${base}"`);
}
