// The data regions (baseline §1m, ADR-0010): the one list. Sign-up's menu and its check, each region's database
// server, the deploy's check that every region has a connection and the local .data folders all read it, and
// regions.test.ts fails when another source file names a region. Adding one is adding an entry and its database.
// Read by the sign-up form in the browser too, so nothing secret goes here: a connection is only its setting's name.

export type Region = {
  /** Stored on the workspace, so it never changes. */
  code: string;
  label: string;
  /** The countries (ISO 3166 two-letter codes) whose visitors find it selected on sign-up. */
  countries: string[];
  /** The environment settings that hold its Postgres connection: the pooled one, and the unpooled one if there is one. */
  connection: { url: string; unpooled: string };
  /** Under .data, where a laptop or CI keeps its workspace databases. */
  folder: string;
};

/** In the menu's order. */
export const REGIONS: Region[] = [
  {
    code: "eu",
    label: "EU (Frankfurt)",
    // The 27 EU countries, then Iceland, Liechtenstein, Norway and Switzerland.
    countries: [
      ...["AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK"],
      ...["IS", "LI", "NO", "CH"],
    ],
    connection: { url: "EU_DATABASE_URL", unpooled: "EU_DATABASE_URL_UNPOOLED" },
    folder: "workspaces",
  },
  {
    code: "uk",
    label: "UK (London)",
    // The United Kingdom, the Isle of Man, Jersey, Guernsey and Gibraltar.
    countries: ["GB", "IM", "JE", "GG", "GI"],
    connection: { url: "UK_DATABASE_URL", unpooled: "UK_DATABASE_URL_UNPOOLED" },
    folder: "workspaces-uk",
  },
];

/** Where workspaces from before sign-up asked for a region (#94) are. */
export const FIRST_REGION = "eu";

/** The shared database's connection (src/db/schema.ts): on the first region's server, beside its workspace databases. */
export const SHARED_CONNECTION = REGIONS.find((region) => region.code === FIRST_REGION)!.connection;

export const isRegion = (code: string) => REGIONS.some((region) => region.code === code);

export function regionLabel(code: string): string {
  const region = REGIONS.find((r) => r.code === code);
  if (!region) throw new Error(`No data region "${code}".`);
  return region.label;
}

/**
 * The region sign-up selects for a visitor from this country (Vercel's x-vercel-ip-country), or null when the country
 * is unknown or no region's: then the person must choose. Never a fallback, unlike the phone field's country.
 */
export function suggestedRegion(country: string | null): string | null {
  const code = country?.trim().toUpperCase();
  return REGIONS.find((region) => region.countries.some((c) => c === code))?.code ?? null;
}
