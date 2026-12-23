"use server";

import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { addCustomer, type CustomerErrors } from "./customers";

export type NewCustomerValues = { email: string; name: string; country: string; number: string };

export type NewCustomerState = {
  values: NewCustomerValues;
  fieldErrors: CustomerErrors;
  /** The customer who already has the email typed, for the error's link. */
  sameEmail?: string;
  /** The customer just added: the sheet shuts and their page opens. */
  added?: string;
};

/** Adds a customer to the signed-in staff member's own workspace. */
export async function addCustomerAction(_prev: NewCustomerState, formData: FormData): Promise<NewCustomerState> {
  const { db } = await requireWorkspace();
  const values: NewCustomerValues = {
    email: String(formData.get("email") ?? ""),
    name: String(formData.get("name") ?? ""),
    country: String(formData.get("country") ?? ""),
    number: String(formData.get("number") ?? ""),
  };
  const result = await addCustomer(db, values);
  if (!result.ok) return { values, fieldErrors: result.fieldErrors, sameEmail: result.sameEmail };
  return { values, fieldErrors: {}, added: result.id };
}
