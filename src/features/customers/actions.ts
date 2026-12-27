"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { liftSuspension } from "@/features/held-messages/held-messages";
import { sendNewsAfterwards } from "@/features/staff-mail/send-afterwards";
import { sendReceipt } from "@/features/workspace-mail/workspace-mail";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { createMailer } from "@/lib/mailer";
import { addCustomer, customerForm, getCustomer, saveCustomer, suspendCustomer, type CustomerErrors } from "./customers";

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

/**
 * Suspends a customer of the signed-in staff member's own workspace (#185), then redraws the page. Anyone who may not
 * delete tickets, the sample customer, or another workspace's customer is refused and nothing changes.
 */
export async function suspendCustomerAction(id: string): Promise<void> {
  const { db, staff } = await requireWorkspace();
  const result = await suspendCustomer(db, { role: staff.role }, String(id));
  if (!result.ok) throw new Error(`Refused (${result.status}): customer ${id} can't be suspended by ${staff.id}.`);
  refresh();
}

/**
 * "Lift suspension", refused as suspendCustomerAction is, then redraws the page. Returns how many messages held for it
 * became tickets (#186): their receipts, and the emails to the other staff, are sent after that.
 */
export async function liftSuspensionAction(id: string): Promise<number> {
  const { db, staff, workspace } = await requireWorkspace();
  const result = await liftSuspension(db, { staffId: staff.id, role: staff.role }, String(id));
  if (!result.ok) throw new Error(`Refused (${result.status}): customer ${id} can't have their suspension lifted by ${staff.id}.`);
  const { tickets, receipts, news } = result;
  if (receipts.length > 0) {
    after(async () => {
      for (const receipt of receipts) await sendReceipt({ db, workspace, mailer: createMailer() }, receipt);
    });
  }
  sendNewsAfterwards({ db, workspace }, news);
  refresh();
  return tickets;
}
