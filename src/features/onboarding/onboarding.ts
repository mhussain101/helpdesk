// Onboarding after email verification (#77, baseline §1e): the name, the phone number and, for the owner, how many
// people will answer customers. Until it is finished the app is closed to that person (requireUser); every login
// that hasn't finished it goes through it once, including those from before #77.
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { member, user } from "@/db/schema";
import { settings } from "@/db/workspace-schema";
import type { WorkspaceDirectory } from "@/db/workspaces";
import { settingsOf } from "@/features/workspaces/workspaces";
import { parsePhone } from "@/lib/phone";

export type Step = "name" | "phone" | "team-size";

/** The page of an onboarding step, e.g. /onboarding/name. */
export function onboardingPath(step: Step): string {
  return `/onboarding/${step}`;
}

/** The team size buttons: what is stored, and what the button says. */
export const TEAM_SIZES = [
  { value: "1", label: "1" },
  { value: "2-5", label: "2–5" },
  { value: "6-10", label: "6–10" },
  { value: "11-25", label: "11–25" },
  { value: "26+", label: "26+" },
] as const;

export type Onboarding = {
  /** The person's steps, in order: the owner's three, or name and phone for anyone else. */
  steps: Step[];
  /** The first unfinished step, or null once onboarding is finished. */
  next: Step | null;
  /** What was answered so far, for Back and for a return visit on any device. */
  answers: { firstName: string; surname: string; phone: string | null; teamSize: string | null };
  workspaceName: string;
};

/** db: the accounts database, which has the person. workspaces: opens their workspace's, which has its name and team size (#214). */
export type OnboardingDeps = { db: Db; workspaces: WorkspaceDirectory };

async function load({ db, workspaces }: OnboardingDeps, userId: string) {
  const [found] = await db
    .select({
      firstName: user.firstName,
      surname: user.surname,
      phone: user.phone,
      phoneAnswered: user.phoneAnswered,
      onboardedAt: user.onboardedAt,
      role: member.role,
      workspaceId: member.organizationId,
    })
    .from(user)
    // A left join: someone with no workspace (a sign-up whose membership was never written) still gets the name and
    // phone steps, rather than an error on every page.
    .leftJoin(member, eq(member.userId, user.id))
    .where(eq(user.id, userId))
    .limit(1);
  if (!found) throw new Error(`Person ${userId} not found.`);
  const { workspaceId, ...person } = found;
  const workspaceDb = workspaceId ? await workspaces.open(workspaceId) : null;
  return { ...person, workspaceDb, workspace: workspaceDb && (await settingsOf(workspaceDb)) };
}

export async function getOnboarding(deps: OnboardingDeps, userId: string): Promise<Onboarding> {
  const found = await load(deps, userId);
  const owner = found.role === "owner";
  const steps: Step[] = owner ? ["name", "phone", "team-size"] : ["name", "phone"];
  const unfinished = (step: Step) =>
    step === "name" ? !found.firstName || !found.surname : step === "phone" ? !found.phoneAnswered : !found.workspace?.teamSize;
  return {
    steps,
    next: found.onboardedAt ? null : (steps.find(unfinished) ?? null),
    answers: { firstName: found.firstName ?? "", surname: found.surname ?? "", phone: found.phone, teamSize: found.workspace?.teamSize ?? null },
    workspaceName: found.workspace?.name ?? "",
  };
}

/** Whether the app is open to this person: true once they finished onboarding, and from then on. */
export async function isOnboarded(db: Db, userId: string): Promise<boolean> {
  const [found] = await db.select({ onboardedAt: user.onboardedAt }).from(user).where(eq(user.id, userId)).limit(1);
  return Boolean(found?.onboardedAt);
}

/**
 * Marks onboarding finished once no step is left. Only ever set once, and true only for the request that set it: what
 * happens once on finishing (the owner's sample ticket, #90) goes by this.
 */
async function finishIfDone(deps: OnboardingDeps, userId: string): Promise<boolean> {
  if ((await getOnboarding(deps, userId)).next) return false;
  const set = await deps.db
    .update(user)
    .set({ onboardedAt: new Date() })
    .where(and(eq(user.id, userId), isNull(user.onboardedAt)))
    .returning({ id: user.id });
  return set.length > 0;
}

/** A step saved. finished: this request finished the person's onboarding. */
export type Saved = { ok: true; finished: boolean };

const nameField = (missing: string) =>
  z.string().trim().min(1, { error: missing }).max(50, { error: "Use 50 characters or fewer" });

const nameInput = z.object({ firstName: nameField("Enter your first name"), surname: nameField("Enter your surname") });

export type NameErrors = Partial<Record<"firstName" | "surname", string>>;

/** The name rules, shared with "Your details" (#81): both required, trimmed, at most 50 characters each. */
export function parseNames(
  raw: { firstName: string; surname: string },
): { ok: true; firstName: string; surname: string } | { ok: false; fieldErrors: NameErrors } {
  const parsed = nameInput.safeParse(raw);
  if (parsed.success) return { ok: true, ...parsed.data };
  const fieldErrors: NameErrors = {};
  for (const issue of parsed.error.issues) fieldErrors[issue.path[0] as keyof NameErrors] ??= issue.message;
  return { ok: false, fieldErrors };
}

export async function saveName(
  deps: OnboardingDeps,
  userId: string,
  raw: { firstName: string; surname: string },
): Promise<Saved | { ok: false; fieldErrors: NameErrors }> {
  const parsed = parseNames(raw);
  if (!parsed.ok) return parsed;
  const { firstName, surname } = parsed;
  await deps.db
    .update(user)
    .set({ firstName, surname, name: `${firstName} ${surname}`, updatedAt: new Date() })
    .where(eq(user.id, userId));
  return { ok: true, finished: await finishIfDone(deps, userId) };
}

/** An empty number (Skip, or Next with nothing typed) answers the step and saves no phone. */
export async function savePhone(
  deps: OnboardingDeps,
  userId: string,
  raw: { country: string; number: string },
): Promise<Saved | { ok: false; error: string }> {
  const result = parsePhone(raw.country, raw.number);
  if (!result.ok) return result;
  await deps.db.update(user).set({ phone: result.phone, phoneAnswered: true, updatedAt: new Date() }).where(eq(user.id, userId));
  return { ok: true, finished: await finishIfDone(deps, userId) };
}

/**
 * The owner's answer, kept on the workspace for the operator. Refused for anyone else, for any other value, and once
 * onboarding is finished: it is never changeable in the app.
 */
export async function saveTeamSize(deps: OnboardingDeps, userId: string, teamSize: string): Promise<Saved | { ok: false }> {
  if (!TEAM_SIZES.some((size) => size.value === teamSize)) return { ok: false };
  const found = await load(deps, userId);
  if (found.role !== "owner" || !found.workspaceDb || found.onboardedAt) return { ok: false };
  await found.workspaceDb.update(settings).set({ teamSize });
  return { ok: true, finished: await finishIfDone(deps, userId) };
}
