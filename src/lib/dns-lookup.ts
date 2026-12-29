// The seam to the public DNS (#205): whether a business has added a record. Node's own resolver on Vercel. Locally, in CI and in
// Playwright nobody looks, so nobody can say.
import { Resolver } from "node:dns/promises";

/** Each answers null when it can't be told for the moment. */
export type DnsLookup = {
  hasCname(name: string, value: string): Promise<boolean | null>;
  /** Whether a DMARC record covers the domain: its own, or that of a domain it is under, as mail providers look for it. */
  hasDmarc(domain: string): Promise<boolean | null>;
};

type Resolving = Pick<Resolver, "resolveCname" | "resolveTxt">;

/** The answers that mean there is no such record. Any other error is no answer. */
const NONE = ["ENOTFOUND", "ENODATA"];

async function answersOf<T>(asked: Promise<T[]>): Promise<T[] | null> {
  try {
    return await asked;
  } catch (error) {
    return NONE.includes((error as NodeJS.ErrnoException).code ?? "") ? [] : null;
  }
}

const plain = (name: string) => name.toLowerCase().replace(/\.$/, "");

/** resolver: the DNS, for tests. */
export function dnsLookup(resolver: () => Resolving = () => new Resolver({ timeout: 2_000, tries: 2 })): DnsLookup {
  return {
    async hasCname(name, value) {
      const found = await answersOf(resolver().resolveCname(name));
      return found && found.some((one) => plain(one) === plain(value));
    },
    async hasDmarc(domain) {
      const labels = domain.split(".");
      let unsure = false;
      for (let from = 0; from <= labels.length - 2; from++) {
        const found = await answersOf(resolver().resolveTxt(`_dmarc.${labels.slice(from).join(".")}`));
        if (found?.some((parts) => /^v=DMARC1\s*(;|$)/i.test(parts.join("").trim()))) return true;
        unsure ||= found === null;
      }
      return unsure ? null : false;
    },
  };
}

const nobodyLooks: DnsLookup = { hasCname: async () => null, hasDmarc: async () => null };

export const createDnsLookup = (env: Record<string, string | undefined> = process.env): DnsLookup => (env.VERCEL ? dnsLookup() : nobodyLooks);
