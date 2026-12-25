// The earlier messages an email app puts in a reply (#149, EML-02), taken out, so that a ticket's thread shows only what
// is new. Two ways of quoting are known. Gmail, Apple Mail and most others start each quoted line with ">", under a line
// that says who wrote it. Outlook writes the earlier email's From, Sent, To and Subject, then the email itself, unmarked.

/** Outlook's "From" and "Subject" in the languages its users are likeliest to have. */
const FROM = /^[*\s]*(?:From|Von|De|Da|Van|Från|Fra|Od)\s?:/i;
const SUBJECT = /^[*\s]*(?:Subject|Betreff|Objet|Asunto|Assunto|Oggetto|Onderwerp|Ämne|Emne|Temat)\s?:/i;
/** From, Sent, To, Cc and Importance come before Subject, or some of them on two lines. */
const HEADER_LINES = 8;
/** What Outlook draws above them: a line, or "-----Original Message-----" in any language. */
const RULE = /^\s*(?:_{5,}|-{3,}[^-]{1,60}-{3,})\s*$/;

/** How many lines the one that says who wrote the quoted lines may be cut into. */
const WROTE_LINES = 4;
/** Longer than any such line. */
const WROTE_MAX = 500;

const isQuoted = (line: string) => line.startsWith(">");
const isBlank = (line: string | undefined) => line !== undefined && !line.trim();

export function withoutQuotes(text: string): string {
  const lines = beforeOutlookQuote(text.split("\n"));
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!isQuoted(lines[i])) {
      kept.push(lines[i]);
      continue;
    }
    if (i === 0 || !isQuoted(lines[i - 1])) dropWhoWrote(kept);
    // What was written above and under the quote stays apart.
    if (!isBlank(kept.at(-1))) kept.push("");
    while (isBlank(lines[i + 1])) i++;
  }
  return kept.join("\n").trim();
}

function beforeOutlookQuote(lines: string[]): string[] {
  const from = lines.findIndex(
    (line, i) => FROM.test(line) && lines.slice(i + 1, i + 1 + HEADER_LINES).some((next) => SUBJECT.test(next)),
  );
  if (from === -1) return lines;
  let end = from;
  while (end > 0 && isBlank(lines[end - 1])) end--;
  return lines.slice(0, end > 0 && RULE.test(lines[end - 1]) ? end - 1 : from);
}

/**
 * Takes "On 24 Dec 2026 at 10:02, Acme Support <acme@mail.chatnow.help> wrote:" off the end. In another language it is
 * known by its year, its address and its colon.
 */
function dropWhoWrote(kept: string[]): void {
  let last = kept.length - 1;
  while (last >= 0 && isBlank(kept[last])) last--;
  if (last < 0 || !kept[last].trimEnd().endsWith(":")) return;
  let line = "";
  for (let i = last; i >= 0 && i > last - WROTE_LINES && !isBlank(kept[i]); i--) {
    line = `${kept[i].trim()} ${line}`.trim();
    if (line.length > WROTE_MAX) return;
    if (/^On .*\d.* wrote:$/.test(line) || (/\b\d{4}\b/.test(line) && /<\s*[^\s<>@]+@[^\s<>@]+>/.test(line))) {
      kept.length = i;
      return;
    }
  }
}
