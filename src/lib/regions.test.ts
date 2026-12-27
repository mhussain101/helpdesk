// The one list of data regions (#213, baseline §1m): what each entry decides, that a new entry is all a new region
// needs, and that no other source file names one.
import { cpSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SignUpForm } from "@/app/sign-up/sign-up-form";
import { createPgliteMainDb, getRegionDb } from "@/db/client";
import { workspaceList } from "@/db/main-schema";
import { unfinishedSignUp } from "@/db/schema";
import { createWorkspaceDirectory, serversFromEnv } from "@/db/workspaces";
import { signUpOwner } from "@/features/auth/sign-up";
import { verifyLink } from "@/features/auth/verification";
import { readCapturedEmails } from "./captured-emails";
import { memoryRegionDbs } from "@/test/region-dbs";
import { linkIn } from "@/test/workspaces";
import { fileMailer } from "./mailer";
import { isRegion, REGIONS, regionLabel, suggestedRegion, type Region } from "./regions";

// The form is only drawn here, never submitted: its actions need a running Next.js server.
vi.mock("@/features/auth/actions", () => ({ signUpAction: vi.fn(), checkAddressAction: vi.fn() }));

const UK = ["GB", "IM", "JE", "GG", "GI"];
const EU = [
  ...["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"],
  ...["IS", "LI", "NO", "CH"],
];

/** Sign-up's "Data region" menu as the server draws it: each line, the one selected, and the text under it. */
function menu(suggested: string | null) {
  const html = renderToStaticMarkup(createElement(SignUpForm, { domain: "chatnow.help", timezones: ["Europe/London"], addressTimezone: null, suggestedRegion: suggested }));
  const select = html.match(/<select id="dataRegion".*?<\/select>/)![0];
  return {
    lines: [...select.matchAll(/<option[^>]*>([^<]*)</g)].map((m) => m[1]),
    selected: select.match(/<option[^>]*selected=""[^>]*>([^<]*)</)?.[1],
    help: html.match(/id="dataRegion-hint"[^>]*>([^<]*)</)![1].replaceAll("&#x27;", "'"),
  };
}

const third: Region = {
  code: "us",
  label: "US (Virginia)",
  countries: ["US"],
  connection: { url: "US_DATABASE_URL", unpooled: "US_DATABASE_URL_UNPOOLED" },
  mail: { place: "us-east-1", domain: "us.mail.chatnow.help" },
  folder: "workspaces-us",
};

afterEach(() => {
  const added = REGIONS.indexOf(third);
  if (added >= 0) REGIONS.splice(added, 1);
});

describe("the region suggested for a country", () => {
  it.each(UK)("is UK for %s", (country) => expect(suggestedRegion(country)).toBe("uk"));
  it.each(EU)("is EU for %s", (country) => expect(suggestedRegion(country)).toBe("eu"));
  it("suggests a region to those countries and no others", () => {
    expect(REGIONS.flatMap((r) => r.countries).sort()).toEqual([...UK, ...EU].sort());
  });
  it.each(["US", "IN", "AU", "TR", "XX", "", null])("is none for %j", (country) => expect(suggestedRegion(country)).toBeNull());
  it("reads the code however it is written", () => expect(suggestedRegion(" gb ")).toBe("uk"));
});

describe("sign-up's menu", () => {
  it("offers EU and UK, with the suggested one selected", () => {
    expect(menu("uk")).toMatchObject({ lines: ["Choose a data region", "EU (Frankfurt)", "UK (London)"], selected: "UK (London)" });
    expect(menu("eu").selected).toBe("EU (Frankfurt)");
  });

  it("starts at \"Choose a data region\" when none is suggested", () => {
    expect(menu(null).selected).toBe("Choose a data region");
  });

  it("says what is stored there", () => {
    expect(menu(null).help).toBe("Where your customers' conversations and your team's sign-in details are stored. You can't change this later.");
  });
});

describe("a region's code", () => {
  it("is one on the list, exactly", () => {
    expect(["eu", "uk", "us", "UK", ""].filter(isRegion)).toEqual(["eu", "uk"]);
  });
  it("gives its label", () => {
    expect(regionLabel("uk")).toBe("UK (London)");
    expect(() => regionLabel("us")).toThrow(/us/);
  });
});

describe("a third region added to the list", () => {
  it("is in the menu, has a server of its own, and a sign-up that picks it gets its database there", async () => {
    REGIONS.push(third);
    expect(menu(suggestedRegion("US"))).toMatchObject({
      lines: ["Choose a data region", "EU (Frankfurt)", "UK (London)", "US (Virginia)"],
      selected: "US (Virginia)",
    });

    const cwd = mkdtempSync(path.join(tmpdir(), "regions-"));
    const emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
    const regionDbs = memoryRegionDbs();
    const main = await createPgliteMainDb("memory://");
    const mailer = fileMailer(emailDir);
    const workspaces = createWorkspaceDirectory({ main, servers: serversFromEnv({}, cwd) });
    const result = await signUpOwner(
      { regionDbs, main, mailer },
      { email: "sam@example.com", password: "correct-horse-1", workspaceName: "Acme", workspaceAddress: "acme", timezone: "America/New_York", dataRegion: "us" },
    );
    if (!result.ok) throw new Error("sign-up failed");
    const [mail] = await readCapturedEmails(emailDir);
    await verifyLink({ regionDbs, main, workspaces }, { ...linkIn(mail.text), cookie: result.pendingCookie });

    const [row] = await main.select().from(workspaceList);
    expect(row.dataRegion).toBe("us");
    expect(readdirSync(path.join(cwd, ".data"))).toEqual(["workspaces-us"]);
    expect(readdirSync(path.join(cwd, ".data", "workspaces-us"))).toEqual([row.databaseName]);
  });

  it("gets a region database of its own, in a local folder named by its code", async () => {
    await expect(getRegionDb("us")).rejects.toThrow('No data region "us".');
    REGIONS.push(third);
    const cwd = mkdtempSync(path.join(tmpdir(), "regions-"));
    cpSync("drizzle", path.join(cwd, "drizzle"), { recursive: true });
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("VERCEL", "");
    const here = vi.spyOn(process, "cwd").mockReturnValue(cwd);
    try {
      const db = await getRegionDb("us");
      expect(await db.select().from(unfinishedSignUp)).toEqual([]);
      expect(await getRegionDb("us")).toBe(db);
      expect(readdirSync(path.join(cwd, ".data"))).toEqual(["region-us"]);
    } finally {
      here.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it("stops a deploy that has no connection for it, naming the setting", () => {
    const env = { VERCEL: "1", DATABASE_URL: "postgresql://a:b@main.example/db", EU_DATABASE_URL: "postgresql://a:b@frankfurt.example/db", UK_DATABASE_URL: "postgresql://a:b@london.example/db" };
    expect(Object.keys(serversFromEnv(env))).toEqual(["eu", "uk"]);
    REGIONS.push(third);
    expect(() => serversFromEnv(env)).toThrow(/^US_DATABASE_URL is not set/);
    expect(() => serversFromEnv({ ...env, US_DATABASE_URL: env.UK_DATABASE_URL })).toThrow(/^US_DATABASE_URL is the UK \(London\) server/);
    expect(Object.keys(serversFromEnv({ ...env, US_DATABASE_URL: "postgresql://a:b@virginia.example/db" }))).toEqual(["eu", "uk", "us"]);
  });
});

describe("no region is hard-coded", () => {
  const root = path.resolve(import.meta.dirname, "../..");
  /** What a source file says of a region: its code in quotes or as a key, its label, its settings, its mail or its folder. */
  function named(text: string): string[] {
    return REGIONS.flatMap(({ code, label, connection, mail, folder }) => [
      ...(new RegExp(`(["'\`])${code}\\1|(?<![\\w.-])${code}\\s*:`).test(text) ? [code] : []),
      ...[label, mail.place, mail.domain].filter((name) => text.includes(name)),
      ...[connection.url, connection.unpooled].filter((setting) => new RegExp(`\\b${setting}\\b`).test(text)),
      ...(new RegExp(`(["'\`])${folder}\\1|\\.data/${folder}(?![\\w-])`).test(text) ? [folder] : []),
    ]);
  }

  it("in any source file but the list", () => {
    const files = ["src", "scripts"]
      .flatMap((dir) => readdirSync(path.join(root, dir), { recursive: true, encoding: "utf8" }).map((file) => path.posix.join(dir, file)))
      .filter((file) => /\.(ts|tsx|mts|mjs|js|sh)$/.test(file) && !/\.test\.\w+$/.test(file) && file !== "src/lib/regions.ts");
    expect(files.length).toBeGreaterThan(100);
    const found = files.map((file) => [file, named(readFileSync(path.join(root, file), "utf8"))] as const).filter(([, names]) => names.length > 0);
    expect(found).toEqual([]);
  });

  it("is a check that notices each way of naming one", () => {
    for (const text of ['region === "uk"', "{ uk: server }", "UK (London)", "env.UK_DATABASE_URL", "env.UK_DATABASE_URL_UNPOOLED", "in .data/workspaces-uk.", '"workspaces-uk"', "env.EU_DATABASE_URL", '"eu-west-2"', "acme@uk.mail.chatnow.help"]) {
      expect(named(text), text).not.toEqual([]);
    }
    expect(named('hotmail.co.uk, "Europe/London", @/features/workspaces/workspaces')).toEqual([]);
  });
});
