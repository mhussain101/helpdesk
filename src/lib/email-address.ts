// Reads who an email is from (#148): "Tom Baker <tom@example.com>", as an email's From header writes it.

/** The name, null when there is none, and the address, which may not be a real one. */
export function parseSender(from: string): { name: string | null; address: string } {
  const text = from.replace(/\s+/g, " ").trim();
  const open = text.endsWith(">") ? text.lastIndexOf("<") : -1;
  if (open === -1) return { name: null, address: text };
  let name = text.slice(0, open).trim();
  if (name.length > 1 && name.startsWith('"') && name.endsWith('"')) name = name.slice(1, -1).replace(/\\(.)/g, "$1");
  return { name: decodedWords(name).trim() || null, address: text.slice(open + 1, -1).trim() };
}

/** The addresses a mail service lists, such as those that failed: once each, in small letters, without what isn't an address. */
export const listedAddresses = (listed: string[]): string[] => [
  ...new Set(listed.map((one) => parseSender(one).address.toLowerCase()).filter((address) => address.includes("@"))),
];

/**
 * The text of a header, in which other letters than English ones are written as encoded words (RFC 2047):
 * "=?UTF-8?Q?Zo=C3=AB?=" is "Zoë". One in a character set we don't know stays as written.
 */
function decodedWords(text: string): string {
  let out = "";
  let end = 0;
  /** The bytes of the words just read, in one character set: a long text is split into words anywhere, even inside a letter. */
  let open: { charset: string; bytes: Buffer[]; written: string } | null = null;
  const close = () => {
    if (open) out += decodedBytes(open.charset, Buffer.concat(open.bytes)) ?? open.written;
    open = null;
  };
  for (const word of text.matchAll(/=\?([^?\s*]{1,40})(?:\*[^?\s]{0,40})?\?([bq])\?([^?\s]{0,1000})\?=/gi)) {
    const [written, charset, encoding, value] = word;
    const between = text.slice(end, word.index);
    // The gap between two encoded words isn't part of the text.
    if (between.trim() || end === 0 || open?.charset !== charset.toLowerCase()) {
      close();
      if (between.trim() || end === 0) out += between;
    }
    open ??= { charset: charset.toLowerCase(), bytes: [], written: "" };
    open.bytes.push(encoding.toLowerCase() === "b" ? Buffer.from(value, "base64") : quotedBytes(value));
    open.written += written;
    end = word.index + written.length;
  }
  close();
  return out + text.slice(end);
}

const quotedBytes = (value: string) =>
  Buffer.from(
    value.replaceAll("_", " ").replace(/=([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))),
    "latin1",
  );

function decodedBytes(charset: string, bytes: Buffer): string | null {
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return null;
  }
}
