// A workspace's built-in address (CONTEXT.md): its subdomain, at the mail domain that its data region has with the mail service in use (#188).
import { mailDomain, mailDomains } from "@/lib/mail-service";

export const builtInAddress = ({ slug, region }: { slug: string; region: string }) => `${slug}@${mailDomain(region)}`;

/** The subdomain a built-in address belongs to, or null for an address that isn't one, or not one of this data region's. */
export function subdomainOfAddress(address: string, region?: string): string | null {
  const [, subdomain, domain] = address.trim().toLowerCase().match(/^([^@]+)@([^@]+)$/) ?? [];
  const domains = region === undefined ? mailDomains() : [mailDomain(region)];
  return domain && domains.includes(domain) ? subdomain : null;
}
