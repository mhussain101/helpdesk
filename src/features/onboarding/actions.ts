"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { requireVerifiedUser } from "@/features/auth/current-user";
import { getOnboarding, onboardingPath, saveName, savePhone, saveTeamSize, type NameErrors, type Step } from "./onboarding";

/** After a step is saved: the step after it (Next, even when coming back by Back), or the inbox once finished. */
async function goOn(userId: string, saved: Step): Promise<never> {
  const { steps, next } = await getOnboarding(await getDb(), userId);
  const following = steps[steps.indexOf(saved) + 1];
  redirect(!next ? "/inbox" : onboardingPath(following ?? next));
}

export type NameState = { values: { firstName: string; surname: string }; fieldErrors: NameErrors };

export async function saveNameAction(_prev: NameState, formData: FormData): Promise<NameState> {
  const person = await requireVerifiedUser();
  const values = { firstName: String(formData.get("firstName") ?? ""), surname: String(formData.get("surname") ?? "") };
  const result = await saveName(await getDb(), person.id, values);
  if (!result.ok) return { values, fieldErrors: result.fieldErrors };
  return goOn(person.id, "name");
}

export type PhoneState = { values: { country: string; number: string }; error?: string };

/** Next, or Skip (intent "skip"), which saves no phone whatever was typed. */
export async function savePhoneAction(_prev: PhoneState, formData: FormData): Promise<PhoneState> {
  const person = await requireVerifiedUser();
  const values = { country: String(formData.get("country") ?? ""), number: String(formData.get("number") ?? "") };
  const skip = formData.get("intent") === "skip";
  const result = await savePhone(await getDb(), person.id, skip ? { ...values, number: "" } : values);
  if (!result.ok) return { values, error: result.error };
  return goOn(person.id, "phone");
}

export async function saveTeamSizeAction(formData: FormData): Promise<void> {
  const person = await requireVerifiedUser();
  // Only a value from the buttons is saved; anything else leaves the step as it was.
  await saveTeamSize(await getDb(), person.id, String(formData.get("teamSize") ?? ""));
  return goOn(person.id, "team-size");
}
