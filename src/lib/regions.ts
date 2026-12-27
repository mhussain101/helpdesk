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
  /** Where the mail service sends its email from, by the service's own name for the place, and its built-in addresses' domain (#188). */
  mail: { place: string; domain: string };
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
    mail: { place: "eu-central-1", domain: "eu.mail.chatnow.help" },
    folder: "workspaces",
  },
  {
    code: "uk",
    label: "UK (London)",
    // The United Kingdom, the Isle of Man, Jersey, Guernsey and Gibraltar.
    countries: ["GB", "IM", "JE", "GG", "GI"],
    connection: { url: "UK_DATABASE_URL", unpooled: "UK_DATABASE_URL_UNPOOLED" },
    mail: { place: "eu-west-2", domain: "uk.mail.chatnow.help" },
    folder: "workspaces-uk",
  },
];

export const isRegion = (code: string) => REGIONS.some((region) => region.code === code);

/** The region with this code. Throws for one that isn't on the list. */
export function regionOf(code: string): Region {
  const region = REGIONS.find((r) => r.code === code);
  if (!region) throw new Error(`No data region "${code}".`);
  return region;
}

export const regionLabel = (code: string) => regionOf(code).label;

/**
 * The region sign-up selects for a visitor from this country (Vercel's x-vercel-ip-country), or null when the country
 * is unknown or no region's: then the person must choose. Never a fallback, unlike the phone field's country.
 */
export function suggestedRegion(country: string | null): string | null {
  const code = country?.trim().toUpperCase();
  return REGIONS.find((region) => region.countries.some((c) => c === code))?.code ?? null;
}
