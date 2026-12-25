// What a customer has typed on the web form (#144, baseline §1k), kept in this browser tab only (sessionStorage), so a
// reload loses nothing, and cleared once the request is sent. One per business: a preview shows them all at one address.
import type { RequestInput } from "@/features/web-form/requests";

const draftKey = (subdomain: string) => `contact-draft:${subdomain}`;
const sendingKey = (subdomain: string) => `contact-draft-sending:${subdomain}`;

/** Runs with the tab's storage, or not at all where the browser refuses it (some private modes, or when it is full). */
function withStorage<T>(act: (storage: Storage) => T): T | null {
  try {
    return act(window.sessionStorage);
  } catch {
    return null;
  }
}

export const saveDraft = (subdomain: string, values: RequestInput) =>
  withStorage((storage) => storage.setItem(draftKey(subdomain), JSON.stringify(values)));

export const readDraft = (subdomain: string) =>
  withStorage((storage) => JSON.parse(storage.getItem(draftKey(subdomain)) ?? "null") as Partial<RequestInput> | null);

/** Marks the draft as being sent, or, when the send was refused, as still being written. */
export const markSending = (subdomain: string, sending: boolean) =>
  withStorage((storage) => (sending ? storage.setItem(sendingKey(subdomain), "yes") : storage.removeItem(sendingKey(subdomain))));

/** Clears the draft this tab sent. One begun since, or while another tab was sending, stays. */
export const clearSentDraft = (subdomain: string) =>
  withStorage((storage) => {
    if (!storage.getItem(sendingKey(subdomain))) return;
    storage.removeItem(draftKey(subdomain));
    storage.removeItem(sendingKey(subdomain));
  });
