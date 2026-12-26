"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { requireVerifiedUser, type CurrentUser } from "@/features/auth/current-user";
import { SAMPLE_SHEET_COOKIE, sampleSheetCookie } from "@/features/tickets/sample-sheet";
import { sampleTicketAfterOnboarding } from "@/features/tickets/tickets";
import { getWorkspaceDirectory } from "@/features/workspaces/directory";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { getOnboarding, onboardingPath, saveName, savePhone, saveTeamSize, type NameErrors, type Step } from "./onboarding";

const onboardingDeps = async () => ({ db: await getDb(), workspaces: await getWorkspaceDirectory() });

/**
 * After a step is saved: the step after it (Next, even when coming back by Back), or the inbox once finished. The
 * request that finishes the owner's onboarding also makes the sample ticket, and their inbox opens with its sheet (#90).
 */
async function goOn(person: CurrentUser, saved: Step, finished: boolean): Promise<never> {
  if (finished && person.workspace?.role === "owner") {
    const sample = await sampleTicketAfterOnboarding(async () => (await requireWorkspace()).db, person.id);
    if (sample) (await cookies()).set(SAMPLE_SHEET_COOKIE, sample, sampleSheetCookie);
    redirect("/inbox");
  }
  const { steps, next } = await getOnboarding(await onboardingDeps(), person.id);
  const following = steps[steps.indexOf(saved) + 1];
  redirect(!next ? "/inbox" : onboardingPath(following ?? next));
}

export type NameState = { values: { firstName: string; surname: string }; fieldErrors: NameErrors };

export async function saveNameAction(_prev: NameState, formData: FormData): Promise<NameState> {
  const person = await requireVerifiedUser();
  const values = { firstName: String(formData.get("firstName") ?? ""), surname: String(formData.get("surname") ?? "") };
  const result = await saveName(await onboardingDeps(), person.id, values);
  if (!result.ok) return { values, fieldErrors: result.fieldErrors };
  return goOn(person, "name", result.finished);
}

export type PhoneState = { values: { country: string; number: string }; error?: string };

/** Next, or Skip (intent "skip"), which saves no phone whatever was typed. */
export async function savePhoneAction(_prev: PhoneState, formData: FormData): Promise<PhoneState> {
  const person = await requireVerifiedUser();
  const values = { country: String(formData.get("country") ?? ""), number: String(formData.get("number") ?? "") };
  const skip = formData.get("intent") === "skip";
  const result = await savePhone(await onboardingDeps(), person.id, skip ? { ...values, number: "" } : values);
  if (!result.ok) return { values, error: result.error };
  return goOn(person, "phone", result.finished);
}

export async function saveTeamSizeAction(formData: FormData): Promise<void> {
  const person = await requireVerifiedUser();
  // Only a value from the buttons is saved; anything else leaves the step as it was.
  const result = await saveTeamSize(await onboardingDeps(), person.id, String(formData.get("teamSize") ?? ""));
  return goOn(person, "team-size", result.ok && result.finished);
}
