// An email's formatted version as plain text (#148), on the HTML that mail apps and shops really send.
import { describe, expect, it } from "vitest";
import { textOfHtml } from "./html-text";

describe("the words of an HTML email", () => {
  it.each([
    ["Gmail's lines, one of them empty", '<div dir="ltr"><div>Hello,</div><div><br></div><div>Where is my <b>parcel</b>?</div></div>', "Hello,\n\nWhere is my parcel?"],
    ["paragraphs and line breaks", "<p>Hello,</p>\n<p>It was due<br>on Monday.<br/>Tom</p>", "Hello,\n\nIt was due\non Monday.\nTom"],
    [
      "Outlook's page, with its styles, comments and non-breaking spaces",
      `<html><head><title>Mail</title><meta charset="utf-8"><style><!-- p.MsoNormal {margin:0} --></style></head>
<body><!--[if mso]><p>not shown</p><![endif]--><p class="MsoNormal">Hello,<o:p></o:p></p><p class="MsoNormal">&nbsp;</p>
<p class="MsoNormal">Where is
my parcel?</p></body></html>`,
      "Hello,\n\nWhere is my parcel?",
    ],
    ["a shop's table", "<table><tr><td>Order</td><td>1042</td></tr><tr><td>Total</td><td>&pound;12.50</td></tr></table>", "Order 1042\nTotal £12.50"],
    ["a list", "<ul><li>One</li><li>Two</li></ul>", "One\nTwo"],
    ["characters written as codes", "J&ouml;rg &amp; Zo&#235; &lt;3 it&#x2019;s &euro;5 &ldquo;ok&rdquo; &unknown; AT&T", "Jörg & Zoë <3 it’s €5 “ok” &unknown; AT&T"],
    ["an attribute with a > in it", '<img alt="a > b" src="x.png">Hello', "Hello"],
    ["a < that isn't a tag", "<p>5 < 6 and 7 > 2</p>", "5 < 6 and 7 > 2"],
    ["scripts left out", "<script>if (a < b) alert('</p>')</script><p>Hello</p>", "Hello"],
    ["tags no one knows", "<constructor>One</constructor> <o:p>two</o:p>", "One two"],
    ["no words at all", '<div><img src="logo.png"><br></div>', ""],
    ["codes that are no character", "a&#0;b&#x110000;c&#xD800;d", "abcd"],
  ])("%s", (_, html, text) => {
    expect(textOfHtml(html)).toBe(text);
  });

  it.each([
    ["comments that never end", "<!--".repeat(250_000)],
    ["tags that never end", "<a \"'".repeat(200_000)],
    ["styles that never end", "<style>".repeat(150_000)],
    ["spaces", `<p>a${"&nbsp;".repeat(170_000)}b</p>`],
  ])("takes no time over a megabyte of %s", (_, html) => {
    const began = performance.now();
    textOfHtml(html);
    expect(performance.now() - began).toBeLessThan(2_000);
  });
});
