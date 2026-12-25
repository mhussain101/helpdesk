// What marks an email as automatic (#150, EML-04): its headers, as real mail systems write them, never its wording.
import { describe, expect, it } from "vitest";
import { automaticKind } from "./automatic-mail";

const kind = (headers: Record<string, unknown>, address = "tom@example.com", attachmentTypes: string[] = []) => automaticKind({ headers, address, attachmentTypes });

describe("a delivery failure notice", () => {
  it.each([
    ["a delivery report", { "content-type": 'multipart/report; report-type=delivery-status; boundary="x"' }],
    ["one with quotes, capitals and folded lines", { "Content-Type": 'Multipart/Report;\r\n\tboundary="x";\r\n\tReport-Type="Delivery-Status"' }],
    ["the addresses that failed, as Gmail names them", { "x-failed-recipients": "nobody@example.com" }],
    ["automatic marks too: it is the failure first", { "auto-submitted": "auto-replied", "content-type": "multipart/report; report-type=delivery-status" }],
  ])("is known by %s", (_, headers) => {
    expect(kind(headers)).toBe("delivery_failure");
  });

  it.each(["mailer-daemon@example.com", "MAILER-DAEMON@mx.example.com"])("is known by its sender, %s", (address) => {
    expect(kind({}, address)).toBe("delivery_failure");
  });

  it("is known by the report it carries when its own type isn't given", () => {
    expect(kind({}, "postmaster@example.com", ["text/plain", "message/delivery-status"])).toBe("delivery_failure");
    // Someone passing a notice on: the email itself is a person's.
    expect(kind({ "content-type": "multipart/mixed; boundary=x" }, "tom@example.com", ["message/delivery-status"])).toBeNull();
  });
});

describe("an automatic reply", () => {
  it.each([
    ["Gmail's and most others' out-of-office", { "auto-submitted": "auto-replied" }],
    ["Outlook's", { "Auto-Submitted": "auto-generated", "X-Auto-Response-Suppress": "All" }],
    ["one with more after the word", { "auto-submitted": " Auto-Replied; owner-email=tom@example.com" }],
    ["a system's notification", { "auto-submitted": "auto-notified" }],
    ["older systems' marks", { "x-autoreply": "yes" }],
    ["others'", { "X-Autorespond": "Out of office" }],
    ["bulk mail", { precedence: "bulk" }],
    ["junk", { precedence: "Junk" }],
    ["a precedence only automatic replies have", { precedence: "auto_reply" }],
    ["a header given as a list", { "auto-submitted": ["auto-replied"] }],
  ])("is known by the headers of %s", (_, headers) => {
    expect(kind(headers)).toBe("automatic_reply");
  });
});

describe("a person's email", () => {
  it.each([
    ["no headers", {}],
    ["an ordinary type", { "content-type": "multipart/alternative; boundary=x" }],
    ["Auto-Submitted: no", { "auto-submitted": "no" }],
    // Google Groups marks every email it passes on so, and a business may forward its support address through one.
    ["a mailing list's mark", { precedence: "list", "list-id": "<support.example.com>" }],
    ["a wish for no automatic answers", { "x-auto-response-suppress": "OOF" }],
    ["a read receipt's report", { "content-type": "multipart/report; report-type=disposition-notification" }],
    ["empty headers", { "auto-submitted": "", precedence: null }],
  ])("isn't automatic with %s", (_, headers) => {
    expect(kind(headers)).toBeNull();
  });
});
