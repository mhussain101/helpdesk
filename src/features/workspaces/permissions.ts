// What a staff member may do in their workspace (#312): the one place that knows which roles may. The function that does the
// work asks, and a screen that hides something asks the same. It also says who the owner is (#461). Until roles arrive (IAM-07, Release 4) every staff member is the owner.
// Onboarding asks something else, whether this is the person who signed up, so it reads the role itself.

export type Permission = "settings" | "the workspace" | "delete tickets" | "the held list";

/** The roles that may. */
const ROLES: Record<Permission, string[]> = {
  /** The Settings pages, email settings and support addresses. Admins too, from Release 4 (settings.md, email-setup.md). */
  settings: ["owner"],
  /** Its name, time zone and subdomain: the owner's alone (settings.md). */
  "the workspace": ["owner"],
  /** Delete and restore, mark as spam, suspend a customer and lift that, sign a customer out everywhere (#512). Later admins too, who can grant it to agents (TKT-09). */
  "delete tickets": ["owner"],
  /** See what is held, make a ticket of it, or delete it. Admins too, from Release 4 (web-form-and-held.md). */
  "the held list": ["owner"],
};

/** Who of these staff the owner is, for what is the owner's to be told. What anyone may do is may()'s to say. */
export const ownersAmong = <Staff extends { role: string }>(staff: Staff[]): Staff[] => staff.filter(({ role }) => role === "owner");

/** staff: anyone with a role, as requireWorkspace() gives them. */
export const may = (staff: { role: string }, permission: Permission): boolean => ROLES[permission].includes(staff.role);
