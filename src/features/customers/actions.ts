"use server";

import { refresh } from "next/cache";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { addCustomer, customerForm, getCustomer, saveCustomer, type CustomerErrors } from "./customers";

export type NewCustomerValues = { email: string; name: string; country: string; number: string };

export type NewCustomerState = {
  values: NewCustomerValues;
  fieldErrors: CustomerErrors;
  /** The customer who already has the email typed, for the error's link. */
  sameEmail?: string;
  /** The customer just added: the sheet shuts and their page opens. */
  added?: string;
};

function valuesOf(formData: FormData): NewCustomerValues {
  return {
    email: String(formData.get("email") ?? ""),
    name: String(formData.get("name") ?? ""),
    country: String(formData.get("country") ?? ""),
    number: String(formData.get("number") ?? ""),
  };
}

/** Adds a customer to the signed-in staff member's own workspace. */
export async function addCustomerAction(_prev: NewCustomerState, formData: FormData): Promise<NewCustomerState> {
  const { db } = await requireWorkspace();
  const values = valuesOf(formData);
  const result = await addCustomer(db, values);
  if (!result.ok) return { values, fieldErrors: result.fieldErrors, sameEmail: result.sameEmail };
  return { values, fieldErrors: {}, added: result.id };
}

export type CustomerDetailsState = {
  values: NewCustomerValues;
  fieldErrors: CustomerErrors;
  /** The other customer who has the email typed, for the error's link. */
  sameEmail?: string;
  saved: boolean;
};

/**
 * Saves a customer's details (#83) in the signed-in staff member's own workspace, then redraws the page so the title
 * and the list show them. The form then shows what was saved (the email in lower case, the phone in its own form).
 * Another workspace's customer ID is a bad request: it is refused and nothing changes.
 */
export async function saveCustomerAction(id: string, _prev: CustomerDetailsState, formData: FormData): Promise<CustomerDetailsState> {
  const { db } = await requireWorkspace();
  const values = valuesOf(formData);
  const result = await saveCustomer(db, id, values);
  if (!result.ok) {
    if ("status" in result) throw new Error(`Bad request (${result.status}): no customer ${id} in this workspace.`);
    return { values, fieldErrors: result.fieldErrors, sameEmail: result.sameEmail, saved: false };
  }
  refresh();
  const saved = await getCustomer(db, id);
  return { values: saved ? customerForm(saved, values.country) : values, fieldErrors: {}, saved: true };
}
