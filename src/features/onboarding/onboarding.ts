// Onboarding after email verification (#77, baseline §1e): the name, the phone number and, for the owner, how many
// people will answer customers. Until it is finished the app is closed to that person (requireUser); every login
// that hasn't finished it goes through it once, including those from before #77.
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { settings, user } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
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

/** The person and their workspace's name and team size, both in the workspace's own database (#214, #215). */
async function load(db: WorkspaceDb, userId: string) {
  const [person] = await db
    .select({
      firstName: user.firstName,
      surname: user.surname,
      phone: user.phone,
      phoneAnswered: user.phoneAnswered,
      onboardedAt: user.onboardedAt,
      role: user.role,
    })
    .from(user)
    .where(eq(user.id, userId));
  if (!person) throw new Error(`Person ${userId} not found.`);
  return { ...person, workspace: await settingsOf(db) };
}

export async function getOnboarding(db: WorkspaceDb, userId: string): Promise<Onboarding> {
  const found = await load(db, userId);
  const owner = found.role === "owner";
  const steps: Step[] = owner ? ["name", "phone", "team-size"] : ["name", "phone"];
  const unfinished = (step: Step) =>
    step === "name" ? !found.firstName || !found.surname : step === "phone" ? !found.phoneAnswered : !found.workspace.teamSize;
  return {
    steps,
    next: found.onboardedAt ? null : (steps.find(unfinished) ?? null),
    answers: { firstName: found.firstName ?? "", surname: found.surname ?? "", phone: found.phone, teamSize: found.workspace.teamSize },
    workspaceName: found.workspace.name,
  };
}

/**
 * Marks onboarding finished once no step is left. Only ever set once, and true only for the request that set it: what
 * happens once on finishing (the owner's sample ticket, #90) goes by this.
 */
async function finishIfDone(db: WorkspaceDb, userId: string): Promise<boolean> {
  if ((await getOnboarding(db, userId)).next) return false;
  const set = await db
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
  db: WorkspaceDb,
  userId: string,
  raw: { firstName: string; surname: string },
): Promise<Saved | { ok: false; fieldErrors: NameErrors }> {
  const parsed = parseNames(raw);
  if (!parsed.ok) return parsed;
  const { firstName, surname } = parsed;
  await db
    .update(user)
    .set({ firstName, surname, name: `${firstName} ${surname}`, updatedAt: new Date() })
    .where(eq(user.id, userId));
  return { ok: true, finished: await finishIfDone(db, userId) };
}

/** An empty number (Skip, or Next with nothing typed) answers the step and saves no phone. */
export async function savePhone(
  db: WorkspaceDb,
  userId: string,
  raw: { country: string; number: string },
): Promise<Saved | { ok: false; error: string }> {
  const result = parsePhone(raw.country, raw.number);
  if (!result.ok) return result;
  await db.update(user).set({ phone: result.phone, phoneAnswered: true, updatedAt: new Date() }).where(eq(user.id, userId));
  return { ok: true, finished: await finishIfDone(db, userId) };
}

/**
 * The owner's answer, kept on the workspace for the operator. Refused for anyone else, for any other value, and once
 * onboarding is finished: it is never changeable in the app.
 */
export async function saveTeamSize(db: WorkspaceDb, userId: string, teamSize: string): Promise<Saved | { ok: false }> {
  if (!TEAM_SIZES.some((size) => size.value === teamSize)) return { ok: false };
  const found = await load(db, userId);
  if (found.role !== "owner" || found.onboardedAt) return { ok: false };
  await db.update(settings).set({ teamSize });
  return { ok: true, finished: await finishIfDone(db, userId) };
}
