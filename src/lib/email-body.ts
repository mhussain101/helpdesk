// How an email's body is written, in its plain-text and its HTML version: those to a workspace's customers (src/features/customer-email)
// and those to its staff. What an email says is its feature's.
import type { Mail } from "./mailer";

const EMAIL_FONT = `-apple-system, "Segoe UI", Roboto, sans-serif`;

export const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

export const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const htmlLines = (text: string) => escapeHtml(text).replace(/\r?\n/g, "<br>");

/** Email apps know no design tokens: the light theme's accent (globals.css), as rgb. */
const BUTTON_STYLE =
  "display: inline-block; padding: 14px 24px; border-radius: 999px; background: rgb(109, 40, 217); color: rgb(255, 255, 255); font-weight: 600; text-decoration: none";

/** The light theme's muted, likewise. */
const SMALL_MUTED_STYLE = "font-size: 13px; color: rgb(75, 67, 99)";

/** Files as links (#197). until: the sentence that says how long they work. */
export type FileLinks = { files: { name: string; size: string; link: string }[]; until: string };

/** A paragraph in which some words are a link, such as "Choose a new one". The plain-text version has the bare link on the line under it. */
export type Linked = { text: string; linked: string; link: string };

/**
 * A part of an email's body: a paragraph, one in small muted words, one with a link in it, a button, which the plain-text version writes as its
 * bare link, or files as links.
 */
export type Part = string | { small: string } | Linked | { button: string; link: string } | FileLinks;

function partText(part: Part): string {
  if (typeof part === "string") return part;
  if ("small" in part) return part.small;
  if ("linked" in part) return `${part.text}\n${part.link}`;
  if ("button" in part) return part.link;
  return ["Files", ...part.files.map(({ name, size, link }) => `${name} (${size})\n${link}`), part.until].join("\n\n");
}

function partHtml(part: Part): string {
  const paragraph = (html: string) => `<p style="margin: 0 0 24px">${html}</p>`;
  const small = (text: string) => `<p style="margin: 0 0 24px; ${SMALL_MUTED_STYLE}">${escapeHtml(text)}</p>`;
  if (typeof part === "string") return paragraph(htmlLines(part));
  if ("small" in part) return small(part.small);
  if ("linked" in part) {
    const link = `<a href="${escapeHtml(part.link)}">${escapeHtml(part.linked)}</a>`;
    return paragraph(part.text.split(part.linked).map(htmlLines).join(link));
  }
  if ("button" in part) return paragraph(`<a href="${escapeHtml(part.link)}" style="${BUTTON_STYLE}">${escapeHtml(part.button)}</a>`);
  const files = part.files.map(({ name, size, link }) => `<a href="${escapeHtml(link)}">${escapeHtml(name)}</a> (${size})`);
  return paragraph(['<span style="font-weight: 600">Files</span>', ...files].join("<br>")) + small(part.until);
}

/** An email's body in both its versions: its parts, then a small last line, if it has one. */
export function emailBody(parts: Part[], last: { text: string; html: string } | null = null): Pick<Mail, "text" | "html"> {
  return {
    text: [...parts.map(partText), ...(last ? [last.text] : [])].join("\n\n"),
    html:
      `<div style="font-family: ${escapeHtml(EMAIL_FONT)}; font-size: 16px; line-height: 1.5; max-width: 600px">` +
      parts.map(partHtml).join("") +
      (last ? `<p style="margin: 0; font-size: 12px">${last.html}</p>` : "") +
      `</div>`,
  };
}
