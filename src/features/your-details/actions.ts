"use server";

import { refresh } from "next/cache";
import { getDb } from "@/db/client";
import { requireUser } from "@/features/auth/current-user";
import { saveDetails, type DetailsErrors } from "./your-details";

export type DetailsValues = { firstName: string; surname: string; country: string; number: string; ticketEmails: boolean };

export type DetailsState = { values: DetailsValues; fieldErrors: DetailsErrors; saved: boolean };

/** Saves the signed-in person's own details, then redraws the page so the avatar and its menu show them at once. */
export async function saveDetailsAction(_prev: DetailsState, formData: FormData): Promise<DetailsState> {
  const person = await requireUser();
  const values: DetailsValues = {
    firstName: String(formData.get("firstName") ?? ""),
    surname: String(formData.get("surname") ?? ""),
    country: String(formData.get("country") ?? ""),
    number: String(formData.get("number") ?? ""),
    ticketEmails: formData.get("ticketEmails") === "on",
  };
  const result = await saveDetails(await getDb(), person.id, values);
  if (!result.ok) return { values, fieldErrors: result.fieldErrors, saved: false };
  refresh();
  return { values, fieldErrors: {}, saved: true };
}
