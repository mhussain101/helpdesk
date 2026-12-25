// What a customer has typed on the web form (#144, baseline §1k), kept in this browser tab only (sessionStorage), so a
// reload loses nothing, and cleared once the request is sent. One per business: a preview shows them all at one address.
import type { RequestInput } from "@/features/web-form/requests";

const draftKey = (business: string) => `contact-draft:${business}`;
const CLEARED_KEY = "contact-draft-cleared";

/** Runs with the tab's storage, or not at all where the browser refuses it (some private modes, or when it is full). */
function withStorage<T>(act: (storage: Storage) => T): T | null {
  try {
    return act(window.sessionStorage);
  } catch {
    return null;
  }
}

export const saveDraft = (business: string, values: RequestInput) =>
  withStorage((storage) => storage.setItem(draftKey(business), JSON.stringify(values)));

export const readDraft = (business: string) =>
  withStorage((storage) => JSON.parse(storage.getItem(draftKey(business)) ?? "null") as Partial<RequestInput> | null);

/** Clears the draft of the request just sent. Once per request: coming back to its page keeps a new draft begun since. */
export const clearDraft = (business: string, requestId: string) =>
  withStorage((storage) => {
    if (storage.getItem(CLEARED_KEY) === requestId) return;
    storage.removeItem(draftKey(business));
    storage.setItem(CLEARED_KEY, requestId);
  });
