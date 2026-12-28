// Reads a raw email (#189): the text that mail servers pass on, with its headers, versions and files in one (MIME). The
// parser does the reading; this puts what it finds in our own plain values.
import PostalMime, { type Address } from "postal-mime";
import type { Person } from "./mailer";

export type RawEmail = {
  /** Its Message-ID header, or empty. */
  messageId: string;
  /** address: empty when it names no sender. */
  from: Person;
  to: Person[];
  cc: Person[];
  subject: string;
  text: string;
  html: string;
  /** Every header's values as written, by its name in lower case. */
  headers: Record<string, string[]>;
  /** The content types of its parts that aren't its text. */
  attachmentTypes: string[];
};

type Part = Record<"contentType" | "contentDisposition", { parsed: { params: Record<string, string> } }>;

/**
 * The parser takes any part of plain or formatted text as the email's own, a text file shown inline too. One with a file name
 * is a file. This replaces a method the parser doesn't document, so a test holds it to it (amazon-notices.test.ts).
 */
class Parser extends PostalMime {
  isInlineTextNode(part: Part): boolean {
    if (part.contentDisposition.parsed.params.filename || part.contentType.parsed.params.name) return false;
    return (PostalMime.prototype as unknown as { isInlineTextNode(part: Part): boolean }).isInlineTextNode.call(this, part);
  }
}

/** A group's name ("Team: a@example.com;") is nobody's address: only its members are people. */
const people = (listed: Address[] | undefined): Person[] =>
  (listed ?? []).flatMap((entry) => entry.group ?? [entry]).flatMap(({ name, address }) => (address ? [{ name: name || null, address }] : []));

export async function readRawEmail(raw: Uint8Array): Promise<RawEmail> {
  const email = await new Parser({ forceRfc822Attachments: true }).parse(raw);
  // A header can have any name, "constructor" too.
  const headers: Record<string, string[]> = Object.create(null);
  for (const { key, value } of email.headers) (headers[key] ??= []).push(value);
  return {
    messageId: (headers["message-id"]?.[0] ?? "").trim(),
    from: people(email.from && [email.from])[0] ?? { name: null, address: "" },
    to: people(email.to),
    cc: people(email.cc),
    subject: email.subject ?? "",
    text: email.text ?? "",
    html: email.html ?? "",
    headers,
    attachmentTypes: email.attachments.map(({ mimeType }) => mimeType),
  };
}
