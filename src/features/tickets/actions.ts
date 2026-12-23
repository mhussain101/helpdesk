"use server";

import { getDb } from "@/db/client";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { createTicket, knownCustomer, workspaceStaff, type NewTicketInput, type TicketErrors } from "./tickets";

export type NewTicketState = {
  values: NewTicketInput;
  fieldErrors: TicketErrors;
  /** The ticket just made: the sheet shuts and it opens. */
  created?: string;
};

/**
 * Makes a ticket in the signed-in staff member's own workspace, as them. An assignee from outside the workspace, or a
 * priority that doesn't exist, is a bad request: it is refused and nothing is saved.
 */
export async function createTicketAction(_prev: NewTicketState, formData: FormData): Promise<NewTicketState> {
  const { db, staff, workspace } = await requireWorkspace();
  const values: NewTicketInput = {
    email: String(formData.get("email") ?? ""),
    name: String(formData.get("name") ?? ""),
    subject: String(formData.get("subject") ?? ""),
    message: String(formData.get("message") ?? ""),
    priority: String(formData.get("priority") ?? ""),
    assignee: String(formData.get("assignee") ?? ""),
  };
  const result = await createTicket(db, { staffId: staff.id, staff: await workspaceStaff(await getDb(), workspace.id) }, values);
  if (!result.ok) {
    if ("status" in result) throw new Error(`Bad request (${result.status}): an assignee or priority this workspace hasn't got.`);
    return { values, fieldErrors: result.fieldErrors };
  }
  return { values, fieldErrors: {}, created: result.id };
}

/** "Known customer: Priya Shah" under the email as it is typed, from the signed-in staff member's own workspace. */
export async function knownCustomerAction(email: string): Promise<{ name: string } | null> {
  const { db } = await requireWorkspace();
  return knownCustomer(db, email);
}
