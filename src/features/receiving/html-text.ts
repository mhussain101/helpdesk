// The words of an email's formatted version (#148), for an email that has no plain-text one (owner, 25 Dec 2026). Text
// only: nothing here makes HTML safe to show. It reads the HTML once, forwards, so no email can make it slow.

/** Left out whole, with what is inside them. */
const UNSEEN = new Set(["style", "script", "title", "template"]);
/** How many line breaks each puts around itself, at least. */
const BREAKS = new Map<string, number>([
  ...["div", "tr", "li", "section", "article", "header", "footer", "address", "hr", "dt", "dd", "center"].map((tag): [string, number] => [tag, 1]),
  ...["p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "dl", "table", "blockquote", "pre"].map((tag): [string, number] => [tag, 2]),
]);

/** HTML's names for the characters 160 to 255, in order, then the other common ones. */
const LATIN =
  "nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest " +
  "Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig " +
  "agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml";
const NAMED = new Map<string, string>([
  ...LATIN.split(" ").map((name, i): [string, string] => [name, String.fromCharCode(160 + i)]),
  ...Object.entries({
    amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", euro: "€", hellip: "…", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", sbquo: "‚",
    ldquo: "“", rdquo: "”", bdquo: "„", bull: "•", trade: "™", zwnj: "", zwj: "\u200d", ensp: " ", emsp: " ", thinsp: " ",
  }),
]);

/** "&amp;", "&#233;" and "&#xE9;" as their characters; one that means nothing stays as written. */
const decoded = (text: string) =>
  text.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z][a-zA-Z0-9]{1,30}));/g, (written, decimal?: string, hex?: string, name?: string) => {
    if (name) return NAMED.get(name) ?? written;
    const code = decimal ? parseInt(decimal, 10) : parseInt(hex!, 16);
    return code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) ? "" : String.fromCodePoint(code);
  });

/** Where the tag that starts before `from` ends, past any ">" in a quoted attribute; -1 when it never does. */
function endOfTag(html: string, from: number): number {
  const mark = /[>"']/g;
  mark.lastIndex = from;
  for (let found = mark.exec(html); found; found = mark.exec(html)) {
    if (found[0] === ">") return found.index;
    const close = html.indexOf(found[0], found.index + 1);
    if (close === -1) return html.indexOf(">", found.index);
    mark.lastIndex = close + 1;
  }
  return -1;
}

/** markQuotes: starts each line of a quoted earlier message with "> ", as a plain-text email does (#149). */
export function textOfHtml(html: string, { markQuotes = false } = {}): string {
  let out = "";
  /** How many quotes the text being read is inside. */
  let quotes = 0;
  /** Line breaks to write before the next word: none are written at the start or the end. */
  let breaks = 0;
  const write = (raw: string) => {
    const text = decoded(raw.replace(/[ \t\r\n\f]+/g, " ")).replaceAll("\u00a0", " ");
    if (!text.trim()) {
      if (text && out && breaks === 0 && !out.endsWith(" ")) out += " ";
      return;
    }
    const newLine = !out || breaks > 0;
    if (out && breaks > 0) out += "\n".repeat(Math.min(breaks, 2));
    if (newLine && quotes > 0) out += "> ";
    out += newLine || out.endsWith(" ") ? text.trimStart() : text;
    breaks = 0;
  };

  let at = 0;
  while (at < html.length) {
    const open = html.indexOf("<", at);
    if (open === -1) {
      write(html.slice(at));
      break;
    }
    write(html.slice(at, open));
    if (html.startsWith("<!--", open)) {
      const end = html.indexOf("-->", open + 4);
      if (end === -1) break;
      at = end + 3;
      continue;
    }
    const [, closing, name] = /^<(\/?)([a-zA-Z][a-zA-Z0-9]*|[!?])/.exec(html.slice(open, open + 40)) ?? [];
    if (!name) {
      write("<");
      at = open + 1;
      continue;
    }
    const end = endOfTag(html, open + 1);
    if (end === -1) break;
    at = end + 1;
    const tag = name.toLowerCase();
    if (tag === "blockquote" && markQuotes) quotes = Math.max(0, quotes + (closing ? -1 : 1));
    if (tag === "br") breaks += 1;
    else if (BREAKS.has(tag)) breaks = Math.max(breaks, BREAKS.get(tag)!);
    else if (tag === "td" || tag === "th") write(" ");
    else if (UNSEEN.has(tag) && !closing) {
      const close = new RegExp(`</${tag}`, "gi");
      close.lastIndex = at;
      const found = close.exec(html);
      if (!found) break;
      at = found.index;
    }
  }
  return out
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim();
}
