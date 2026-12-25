"use client";
import { useEffect } from "react";
import { clearSentDraft } from "../contact-draft";

/** The request went: what this tab sent is no longer kept in it. */
export function ForgetDraft({ subdomain }: { subdomain: string }) {
  useEffect(() => {
    clearSentDraft(subdomain);
  }, [subdomain]);
  return null;
}
