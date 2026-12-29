// The seam to what the mail service knows about a business's own domain (#205, ADR-0008). On Vercel that is Amazon (amazon-domains.ts), each
// domain in its workspace's own data region. Locally, in CI and in Playwright there is no mail service to ask: a stand-in gives
// 3 records and never says whether they work, so what was said last stands, which the test page can change.
import { amazonDomains } from "./amazon-domains";
import { usesAmazon } from "./mail-service";
import { scramble } from "./secret";

/** A CNAME record that the business adds to its DNS. */
export type DnsRecord = { name: string; value: string };

/** verified: null when the service can't say for the moment. records: the 3 it asks for now. */
export type DomainAnswer = { verified: boolean | null; records: DnsRecord[] };

/** region: a data region's code. domain: in lower case. Each throws when the service can't be reached or refuses. */
export type DomainService = {
  /** Registers the domain, and gives the 3 records that prove it. One it has already gives them again. */
  add(region: string, domain: string): Promise<DnsRecord[]>;
  /** Whether the service takes the domain as proven. allFound: our own look-up found every record, so a service that stopped looking looks again. */
  look(region: string, domain: string, allFound: boolean): Promise<DomainAnswer>;
  /** One it doesn't have is no error. */
  remove(region: string, domain: string): Promise<void>;
};

const standIn: DomainService = {
  add: async (region, domain) => standInRecords(region, domain),
  look: async (region, domain) => ({ verified: null, records: standInRecords(region, domain) }),
  remove: async () => undefined,
};

const standInRecords = (region: string, domain: string): DnsRecord[] =>
  [1, 2, 3].map((number) => {
    const token = scramble("own domain", `${region}/${domain}/${number}`).slice(0, 32);
    return { name: `${token}._domainkey.${domain}`, value: `${token}.dkim.example.com` };
  });

/** Null when the mail service in use has no own domains: Resend, so the live site until go-live. */
export function createDomainService(env: Record<string, string | undefined> = process.env): DomainService | null {
  if (!env.VERCEL) return standIn;
  return usesAmazon(env) ? amazonDomains({ env }) : null;
}
