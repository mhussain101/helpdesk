// Settings, "Change subdomain" (#152, baseline §1g, §1k): the owner moves the workspace to another subdomain, with their
// password. It takes effect at once: everyone is signed out, and the built-in address changes with it. What becomes of
// the subdomain left behind is in features/tenancy/old-subdomains. As workspace-settings, each function that takes the
// signed-in staff member answers null to anyone but the owner.
import { eq } from "drizzle-orm";
import type { MainDb, RegionDbs } from "@/db/client";
import { subdomainChange, workspaceList } from "@/db/main-schema";
import { user } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { staffName } from "@/features/app-frame/staff-name";
import { addressAvailability, addressDomain, isUniqueViolation } from "@/features/auth/address-availability";
import { confirmPassword, type ConfirmPasswordDeps } from "@/features/auth/confirm-password";
import { endWorkspaceSessions } from "@/features/auth/sign-in-audit";
import { checkAddress, TAKEN } from "@/features/auth/workspace-address";
import { countStaffEmail } from "@/features/email-counts/staff-emails";
import { subdomainChangesSince } from "@/features/tenancy/old-subdomains";
import { deployment, workspaceOrigin } from "@/features/tenancy/site";
import { builtInAddress } from "@/features/customer-email/built-in-address";
import { escapeHtml } from "@/lib/email-body";
import { isOwner, type StaffInWorkspace } from "@/features/workspaces/workspaces";
import type { Mailer } from "@/lib/mailer";

/** Who is asking, and in which workspace: what these functions need of a StaffInWorkspace. */
type Asking = Pick<StaffInWorkspace, "staff" | "db"> & { workspace: Pick<StaffInWorkspace["workspace"], "id" | "name" | "region" | "timezone"> };

const CHANGES = 2;
const CHANGES_WITHIN_MS = 30 * 24 * 60 * 60 * 1000;

const SAME_SUBDOMAIN = "That's already your subdomain";
const NO_PASSWORD = "Enter your password";
const WRONG_PASSWORD = "That password is wrong";
const LOCKED = "This account is locked for 15 minutes after too many wrong passwords.";

export type ChangeSubdomainInput = { subdomain: string; password: string };
export type ChangeSubdomainErrors = Partial<Record<keyof ChangeSubdomainInput, string>>;

/** A change that was made, for the email to staff. by: the owner's name. */
export type SubdomainChanged = { workspaceId: string; workspaceName: string; region: string; from: string; to: string; by: string };

export type ChangeSubdomainResult =
  | { ok: true; changed: SubdomainChanged }
  | { ok: false; fieldErrors: ChangeSubdomainErrors }
  /** A refusal that isn't about one field. */
  | { ok: false; problem: string }
  /** Both changes are used up: the day the next can be made, "23 Jan 2027". */
  | { ok: false; changeableOn: string };

/** Why the workspace can't have this subdomain, in the words shown under the field; null if it can, and to anyone but the owner. */
export async function newSubdomainError(main: MainDb, { staff, workspace }: Asking, subdomain: string): Promise<string | null> {
  return isOwner(staff) ? subdomainError(main, workspace.id, subdomain) : null;
}

async function subdomainError(main: MainDb, workspaceId: string, subdomain: string): Promise<string | null> {
  const problem = checkAddress(subdomain);
  if (problem) return problem;
  const [own] = await main.select({ slug: workspaceList.slug }).from(workspaceList).where(eq(workspaceList.id, workspaceId));
  if (own?.slug === subdomain) return SAME_SUBDOMAIN;
  return (await addressAvailability(main, subdomain, workspaceId)) === "taken" ? TAKEN : null;
}

/** The day the subdomain can be changed again, "23 Jan 2027", in the workspace's timezone; null when it can be now. */
export async function subdomainChangeableOn(main: MainDb, { workspace }: Pick<Asking, "workspace">, now = new Date()): Promise<string | null> {
  const changes = await subdomainChangesSince(main, workspace.id, new Date(now.getTime() - CHANGES_WITHIN_MS));
  if (changes.length < CHANGES) return null;
  const freeAt = new Date(changes[CHANGES - 1].getTime() + CHANGES_WITHIN_MS);
  // Workspaces from before sign-up asked for a timezone (#8) have none.
  const options = { timeZone: workspace.timezone || "UTC", day: "numeric", month: "short", year: "numeric" } as const;
  return new Intl.DateTimeFormat("en-GB", options).format(freeAt);
}

/** Makes the change, or nothing. Email staff about it afterwards (sendSubdomainChanged). */
export async function changeSubdomain(
  deps: ConfirmPasswordDeps,
  asking: Asking,
  raw: ChangeSubdomainInput,
  now = new Date(),
): Promise<ChangeSubdomainResult | null> {
  const { staff, workspace } = asking;
  if (!isOwner(staff)) return null;
  const changeableOn = await subdomainChangeableOn(deps.main, asking, now);
  if (changeableOn) return { ok: false, changeableOn };

  const to = raw.subdomain.trim();
  const fieldErrors: ChangeSubdomainErrors = {};
  const badSubdomain = await subdomainError(deps.main, workspace.id, to);
  if (badSubdomain) fieldErrors.subdomain = badSubdomain;
  if (!raw.password) fieldErrors.password = NO_PASSWORD;
  else {
    const given = await confirmPassword(deps, asking, raw.password);
    if (given === "locked") return { ok: false, problem: LOCKED };
    if (given === "wrong") fieldErrors.password = WRONG_PASSWORD;
  }
  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };

  let result: ChangeSubdomainResult;
  try {
    result = await deps.main.transaction(async (tx): Promise<ChangeSubdomainResult> => {
      // Locked, so of two changes at once the second waits and is counted against the first.
      const [current] = await tx
        .select({ slug: workspaceList.slug })
        .from(workspaceList)
        .where(eq(workspaceList.id, workspace.id))
        .for("update");
      const usedUp = await subdomainChangeableOn(tx, asking, now);
      if (usedUp) return { ok: false, changeableOn: usedUp };
      const error = await subdomainError(tx, workspace.id, to);
      if (error) return { ok: false, fieldErrors: { subdomain: error } };
      await tx.update(workspaceList).set({ slug: to }).where(eq(workspaceList.id, workspace.id));
      await tx.insert(subdomainChange).values({ workspaceId: workspace.id, oldSubdomain: current.slug, changedAt: now });
      return { ok: true, changed: { workspaceId: workspace.id, workspaceName: workspace.name, region: workspace.region, from: current.slug, to, by: staffName(staff) } };
    });
  } catch (error) {
    // Someone else took it at the same moment.
    if (isUniqueViolation(error)) return { ok: false, fieldErrors: { subdomain: TAKEN } };
    throw error;
  }
  // In the workspace's own database (#215), so once the change is saved. One missed here opens nothing: nobody is signed
  // in at a subdomain its workspace has left.
  if (result.ok) await endWorkspaceSessions(asking.db);
  return result;
}

/** Emails every staff member that the subdomain changed. Never throws: one that can't go is logged, and the rest still go. */
export async function sendSubdomainChanged({ db, regionDbs, mailer }: { db: WorkspaceDb; regionDbs: RegionDbs; mailer: Mailer }, changed: SubdomainChanged): Promise<void> {
  const staff = await db.select({ email: user.email }).from(user);
  const content = changedEmail(changed);
  const workspace = { id: changed.workspaceId, region: changed.region };
  const counting: Promise<void>[] = [];
  for (const { email } of staff) {
    try {
      const { id } = await mailer.send({ to: email, region: changed.region, ...content });
      counting.push(countStaffEmail({ db, regionDbs, workspace }, "account", id));
    } catch (error) {
      console.error("Email about a changed subdomain not sent. Workspace:", changed.workspaceId, String(error));
    }
  }
  // After the last one, so that counting holds none up.
  await Promise.all(counting);
}

function changedEmail({ workspaceName, region, from, to, by }: SubdomainChanged) {
  const address = `${to}.${addressDomain()}`;
  const lines = (who: string, signIn: string) => [
    `${who} changed the subdomain from ${from} to ${to}.`,
    `Sign in at ${signIn}. The old address takes you there for 90 days.`,
    `Your helpdesk's email address is now ${builtInAddress({ slug: to, region })}. The old one keeps receiving for 90 days.`,
  ];
  const link = `<a href="${workspaceOrigin(to, deployment())}/sign-in">${address}</a>`;
  return {
    subject: `${workspaceName.replace(/\s+/g, " ")}'s helpdesk has a new address`,
    text: lines(by, address).join("\n\n"),
    html: lines(escapeHtml(by), link)
      .map((line) => `<p>${line}</p>`)
      .join(""),
  };
}
