// Sample replies as each email app writes them (#149, EML-02), in plain text.
import { describe, expect, it } from "vitest";
import { textOfHtml } from "./html-text";
import { withoutQuotes } from "./quotes";

const GMAIL = `Yes, 12 High Street.

Is it lost?

On Thu, 24 Dec 2026 at 10:02, Acme Support <acme@mail.chatnow.help> wrote:

> Hi Tom,
>
> Is this the right address?
>
> Aisha
> Acme Support
>
> Powered by ChatNow: https://chatnow.help
>
`;

const GMAIL_WRAPPED = `Yes, that's right.

On Thu, 24 Dec 2026 at 10:02, The Very Long Name Of A Business Support <
the-very-long-name@mail.chatnow.help> wrote:

> Is this the right address?
`;

const GMAIL_GERMAN = `Ja, das stimmt.

Am Do., 24. Dez. 2026 um 10:02 Uhr schrieb Acme Support <
acme@mail.chatnow.help>:

> Is this the right address?
`;

const APPLE_MAIL = `Yes, that's right.

Tom

> On 24 Dec 2026, at 10:02, Acme Support <acme@mail.chatnow.help> wrote:
> 
> Is this the right address?
> 
> Aisha
`;

const APPLE_MAIL_ON_IPHONE = `Yes, that's right.

Sent from my iPhone

> On 24 Dec 2026, at 10:02, Acme Support <acme@mail.chatnow.help> wrote:
> 
> \uFEFF
> Is this the right address?
`;

const OUTLOOK = `Yes, that's right.

________________________________
From: Acme Support <acme@mail.chatnow.help>
Sent: 24 December 2026 10:02
To: Tom Baker <tom@example.com>
Subject: Re: Where is my parcel [#101]

Is this the right address?

Aisha
Acme Support
`;

const OUTLOOK_CLASSIC = `Yes, that's right.

-----Original Message-----
From: Acme Support <acme@mail.chatnow.help> 
Sent: Thursday, December 24, 2026 10:02 AM
To: Tom Baker <tom@example.com>
Subject: Re: Where is my parcel [#101]

Is this the right address?
`;

const OUTLOOK_GERMAN = `Ja, das stimmt.

Von: Acme Support <acme@mail.chatnow.help>
Gesendet: Donnerstag, 24. Dezember 2026 10:02
An: Tom Baker <tom@example.com>
Betreff: Re: Where is my parcel [#101]

Is this the right address?
`;

describe("the text of a reply without the earlier messages it quotes", () => {
  it.each([
    ["Gmail", GMAIL, "Yes, 12 High Street.\n\nIs it lost?"],
    ["Gmail, its line about who wrote cut in two", GMAIL_WRAPPED, "Yes, that's right."],
    ["Gmail in German", GMAIL_GERMAN, "Ja, das stimmt."],
    ["Apple Mail", APPLE_MAIL, "Yes, that's right.\n\nTom"],
    ["Apple Mail on an iPhone", APPLE_MAIL_ON_IPHONE, "Yes, that's right.\n\nSent from my iPhone"],
    ["Outlook", OUTLOOK, "Yes, that's right."],
    ["classic Outlook", OUTLOOK_CLASSIC, "Yes, that's right."],
    ["Outlook in German", OUTLOOK_GERMAN, "Ja, das stimmt."],
  ])("written in %s", (_, reply, text) => {
    expect(withoutQuotes(reply)).toBe(text);
  });

  it("is empty when there is nothing but the quote", () => {
    for (const reply of [GMAIL, APPLE_MAIL, OUTLOOK]) {
      expect(withoutQuotes(reply.slice(reply.search(/^(On |> |_{5})/m)))).toBe("");
    }
  });

  it("keeps answers written between the quoted lines", () => {
    expect(
      withoutQuotes("On Thu, 24 Dec 2026 at 10:02, Acme Support <acme@mail.chatnow.help> wrote:\n\n> What is your address?\n12 High Street.\n\n> And your phone number?\n020 7946 0000"),
    ).toBe("12 High Street.\n\n020 7946 0000");
  });

  it.each([
    ["a line that ends with a colon", "These are my order numbers:\n\n1042\n1043"],
    ["a list that looks like an email's headers", "Name: Tom Baker\nEmail: tom@example.com\nOrdered: 12 Dec 2026\nNumber: 1042"],
    ["a sentence that starts with On", "On Monday Aisha wrote: it's on its way.\n\nIt isn't here."],
    ["a sentence that starts with From", "From: the shop on the corner.\n\nCan you help?"],
    ["a line of its own", "First\n\n----------\n\nSecond"],
  ])("keeps %s", (_, text) => {
    expect(withoutQuotes(text)).toBe(text);
  });

  it("is found in an email that only has a formatted version", () => {
    const gmail =
      '<div dir="ltr">Yes, that\'s right.</div><br><div class="gmail_quote"><div class="gmail_attr">On Thu, 24 Dec 2026 at 10:02, Acme Support &lt;<a href="mailto:acme@mail.chatnow.help">acme@mail.chatnow.help</a>&gt; wrote:<br></div>' +
      '<blockquote class="gmail_quote"><div>Is this the <b>right</b> address?<br><br>Aisha</div></blockquote></div>';
    const outlook =
      "<p>Yes, that's right.</p><hr><div><b>From:</b> Acme Support &lt;acme@mail.chatnow.help&gt;<br><b>Sent:</b> 24 December 2026 10:02<br><b>To:</b> Tom Baker<br><b>Subject:</b> Re: Where is my parcel [#101]</div><p>Is this the right address?</p>";
    for (const html of [gmail, outlook]) expect(withoutQuotes(textOfHtml(html, { markQuotes: true }))).toBe("Yes, that's right.");
    // Marked only when asked for: an email that answers nothing is shown as it is.
    expect(textOfHtml("<p>Hello</p><blockquote>Quoted</blockquote>")).toBe("Hello\n\nQuoted");
  });

  it("is quick to find in a very long email", () => {
    const start = performance.now();
    for (const line of ["> quoted\n", "a:\n", "From: a\n", "On a wrote:\n", "\n", "-".repeat(50) + "\n", "_"]) withoutQuotes(line.repeat(200_000));
    withoutQuotes(`${"a ".repeat(500_000)}\n> quoted`);
    expect(performance.now() - start).toBeLessThan(3_000);
  });
});
