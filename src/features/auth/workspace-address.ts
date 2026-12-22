// The subdomain: the `acme` in acme.<domain>, chosen by the owner at sign-up (#7, TEN-01, D81).
// On screen it's "subdomain" (#76); in the code, still "workspace address". Pure rules: the sign-up form uses them in the browser too.

// dev, preview and staging are kept for our own test sites (baseline §1a).
const RESERVED = new Set(["admin", "api", "app", "dev", "help", "mail", "preview", "staging", "status", "support", "www"]);

/** Why the address can't be used, in the words shown under the field; null if it follows the rules. */
export function checkAddress(address: string): string | null {
  if (address.length < 3) return "Use at least 3 characters";
  if (address.length > 30) return "Use 30 characters or fewer";
  if (!/^[a-z0-9-]+$/.test(address)) return "Use only lowercase letters, numbers and hyphens";
  if (address.startsWith("-") || address.endsWith("-")) return "Don't start or end with a hyphen";
  if (RESERVED.has(address)) return "That subdomain is reserved";
  return null;
}

/** The address pre-filled from the workspace name. It may still break a rule (too short, reserved): the check says so. */
export function suggestAddress(workspaceName: string): string {
  return workspaceName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30)
    .replace(/-+$/g, "");
}

export const TAKEN = "That subdomain is taken";

