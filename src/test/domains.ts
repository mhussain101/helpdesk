// For tests: a mail service that knows own domains (#205) and the public DNS, whose answers a test can change.
import type { DnsLookup } from "@/lib/dns-lookup";
import type { DomainService } from "@/lib/domain-service";

/** The 3 records of a domain, as a real one's look. */
export const recordsFor = (domain: string) => ["one", "two", "three"].map((token) => ({ name: `${token}._domainkey.${domain}`, value: `${token}.dkim.example.com` }));

export function testDomains() {
  /** What the service has, by "<region>/<domain>", and whether it says each is verified: null when it can't say. */
  const registered = new Map<string, { verified: boolean | null }>();
  const cnames = new Set<string>();
  /** The domains whose DNS has a DMARC record. */
  const dmarc = new Set<string>();
  const is = { down: false, dnsDown: false };
  const up = () => {
    if (is.down) throw new Error("down");
  };
  const service: DomainService = {
    async add(region, domain) {
      up();
      if (!registered.has(`${region}/${domain}`)) registered.set(`${region}/${domain}`, { verified: false });
      return recordsFor(domain);
    },
    async look(region, domain) {
      // As Amazon's: one that it no longer has is registered again.
      const records = await service.add(region, domain);
      return { verified: registered.get(`${region}/${domain}`)!.verified, records };
    },
    async remove(region, domain) {
      up();
      registered.delete(`${region}/${domain}`);
    },
  };
  const dns: DnsLookup = {
    hasCname: async (name) => (is.dnsDown ? null : cnames.has(name)),
    hasDmarc: async (domain) => (is.dnsDown ? null : dmarc.has(domain)),
  };
  return {
    service,
    dns,
    registered,
    dmarc,
    /** Set down or dnsDown to true for a service, or a DNS, that can't be reached. */
    is,
    /** The business adds this many of the domain's 3 records, or takes them all out. */
    addRecords: (domain: string, many = 3) => recordsFor(domain).slice(0, many).forEach(({ name }) => cnames.add(name)),
    removeRecords: (domain: string) => recordsFor(domain).forEach(({ name }) => cnames.delete(name)),
    /** What the service says of it from now on. */
    say: (region: string, domain: string, verified: boolean | null) => void registered.set(`${region}/${domain}`, { verified }),
  };
}
