// The look comes from one place (#49, docs/DESIGN.md): every colour is a token in globals.css with a light and a
// dark value, and components use the tokens, never a hex, a Tailwind palette colour or a `dark:` class.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

/** The Colour table in docs/DESIGN.md: token, light value, dark value ("none" in light means no edge). */
function designTokens() {
  const colour = read("docs/DESIGN.md").split("## Colour")[1].split("\n## ")[0];
  return [...colour.matchAll(/^\| `([a-z-]+)` \| (#[0-9A-Fa-f]{6}|none) \| (#[0-9A-Fa-f]{6}) \|/gm)].map(
    ([, token, light, dark]) => ({ token, light, dark }),
  );
}

function tokenValue(css: string, token: string) {
  return css.match(new RegExp(`--color-${token}:\\s*([^;]+);`))?.[1].trim().toLowerCase();
}

describe("colour tokens", () => {
  const css = read("src/app/globals.css");
  const light = css.match(/@theme\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
  const dark = css.match(/@media \(prefers-color-scheme: dark\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";

  it("reads the whole table from DESIGN.md", () => {
    expect(designTokens().map((t) => t.token)).toEqual(
      expect.arrayContaining(["accent", "accent-text", "ink", "page", "surface", "card-edge", "danger", "success"]),
    );
  });

  it.each(designTokens())("$token has DESIGN.md's light and dark values", ({ token, light: l, dark: d }) => {
    expect(tokenValue(light, token)).toBe(l === "none" ? "transparent" : l.toLowerCase());
    expect(tokenValue(dark, token)).toBe(d.toLowerCase());
  });
});

describe("components use the tokens", () => {
  const sources = (dir: string): string[] =>
    readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) return sources(file);
      return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [file] : [];
    });
  const palette =
    /\b(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/;

  it.each(sources("src"))("%s has no dark: class, palette colour or raw hex", (file) => {
    const text = read(file);
    expect(text).not.toMatch(/\bdark:/);
    expect(text).not.toMatch(palette);
    // A 6 or 8 digit hex, or a short one with a letter in it (so issue numbers such as #123 in comments pass).
    expect(text).not.toMatch(/#(?:[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?|(?=\d*[a-fA-F])[0-9a-fA-F]{3,4})\b/);
  });
});
