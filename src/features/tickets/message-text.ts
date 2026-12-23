// A message's text (#84, baseline §1d): plain text, line breaks kept, web addresses made into links, nothing else
// interpreted. The page draws each part as text (React escapes it), and a link only ever goes to an http(s) address.

export type MessagePart = { text: string; href?: string };

const address = /\b(?:https?:\/\/|www\.)[^\s<>"]+/gi;

/** The address without punctuation that ends the sentence around it, and without a ")" it doesn't open itself. */
function trimEnd(found: string): string {
  let end = found;
  for (;;) {
    const last = end.at(-1);
    if (last && ".,;:!?'\"".includes(last)) end = end.slice(0, -1);
    else if (last === ")" && (end.match(/\(/g)?.length ?? 0) < (end.match(/\)/g)?.length ?? 0)) end = end.slice(0, -1);
    else return end;
  }
}

/** The text in order, as plain parts and links. */
export function messageParts(text: string): MessagePart[] {
  const parts: MessagePart[] = [];
  let plain = "";
  let at = 0;
  for (const match of text.matchAll(address)) {
    const link = trimEnd(match[0]);
    plain += text.slice(at, match.index);
    if (plain) parts.push({ text: plain });
    plain = "";
    parts.push({ text: link, href: /^www\./i.test(link) ? `https://${link}` : link });
    at = match.index + link.length;
  }
  plain += text.slice(at);
  if (plain) parts.push({ text: plain });
  return parts;
}
