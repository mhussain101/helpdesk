"use server";

import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { saveWorkspaceSettings, type WorkspaceSettingsErrors, type WorkspaceSettingsValues } from "./workspace-settings";

/** saves: how many times this form has saved. saved: whether the last try did. */
export type WorkspaceSettingsState = {
  values: WorkspaceSettingsValues;
  fieldErrors: WorkspaceSettingsErrors;
  saved: boolean;
  saves: number;
};

/** Saves the Workspace page, then redraws the page so the avatar menu shows the new name at once. */
export async function saveWorkspaceSettingsAction(prev: WorkspaceSettingsState, formData: FormData): Promise<WorkspaceSettingsState> {
  const inWorkspace = await requireWorkspace();
  const values: WorkspaceSettingsValues = {
    workspaceName: String(formData.get("workspaceName") ?? ""),
    timezone: String(formData.get("timezone") ?? ""),
  };
  const result = await saveWorkspaceSettings(await getDb(), inWorkspace, values);
  if (!result) notFound();
  if (!result.ok) return { values, fieldErrors: result.fieldErrors, saved: false, saves: prev.saves };
  refresh();
  return { values: result.saved, fieldErrors: {}, saved: true, saves: prev.saves + 1 };
}
