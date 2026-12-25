"use client";
import { useEffect } from "react";
import { clearDraft } from "../contact-draft";

/** The request went: what was typed is no longer kept in this tab. */
export function ForgetDraft({ business, requestId }: { business: string; requestId: string }) {
  useEffect(() => {
    clearDraft(business, requestId);
  }, [business, requestId]);
  return null;
}
