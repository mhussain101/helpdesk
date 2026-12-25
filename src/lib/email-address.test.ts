import { describe, expect, it } from "vitest";
import { parseSender } from "./email-address";

describe("a From header", () => {
  it.each([
    ["Tom Baker <tom@example.com>", "Tom Baker", "tom@example.com"],
    ["tom@example.com", null, "tom@example.com"],
    ["<tom@example.com>", null, "tom@example.com"],
    ['"Baker, Tom" <tom@example.com>', "Baker, Tom", "tom@example.com"],
    ['"Tom \\"TB\\" Baker" <tom@example.com>', 'Tom "TB" Baker', "tom@example.com"],
    ['"Tom <the real one>" <tom@example.com>', "Tom <the real one>", "tom@example.com"],
    ["Tom O'Neil <tom@example.com>", "Tom O'Neil", "tom@example.com"],
    ["  Zoë   Baker\r\n <zoe@example.com> ", "Zoë Baker", "zoe@example.com"],
    ['"" <tom@example.com>', null, "tom@example.com"],
    ["=?UTF-8?Q?Zo=C3=AB_Baker?= <zoe@example.com>", "Zoë Baker", "zoe@example.com"],
    ["=?utf-8?B?Wm/DqyBCYWtlcg==?= <zoe@example.com>", "Zoë Baker", "zoe@example.com"],
    ["=?iso-8859-1?q?Zo=EB?= Baker <zoe@example.com>", "Zoë Baker", "zoe@example.com"],
    // Long names come in pieces, whose gap isn't part of the name, cut anywhere: here in the middle of the "ë".
    ["=?UTF-8?Q?Zo=C3?= =?UTF-8?Q?=AB_Baker?= <zoe@example.com>", "Zoë Baker", "zoe@example.com"],
    ["=?made-up?Q?Zo=EB?= <zoe@example.com>", "=?made-up?Q?Zo=EB?=", "zoe@example.com"],
    ["", null, ""],
    ["nothing here", null, "nothing here"],
  ])("%j", (written, name, address) => {
    expect(parseSender(written)).toEqual({ name, address });
  });

  it("is read quickly, however it is written", () => {
    const started = performance.now();
    for (const hostile of ["<".repeat(200_000), '"'.repeat(200_000), "=?".repeat(100_000), "=?a?q?".repeat(50_000), " ".repeat(200_000) + "x", "\\".repeat(200_000), "=?utf-8?q?a?= ".repeat(20_000)]) parseSender(hostile);
    expect(performance.now() - started).toBeLessThan(2_000);
  });
});
