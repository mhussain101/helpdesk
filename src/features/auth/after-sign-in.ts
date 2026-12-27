// Where signing in leads (#154): the inbox, or the ticket whose link was opened while signed out, such as the "Open
// ticket" button in an email. Only a ticket's ID travels in the address, never a page's, so it can't lead off our site.
import { isId } from "@/features/customers/customers";

/** The ticket ID a sign-in page's address or form carries, or null: anything else it holds is ignored. */
export const ticketAsked = (value: unknown): string | null => (typeof value === "string" && isId(value) ? value : null);

/** The sign-in page, for someone who asked for this ticket, if any. */
export const signInPath = (ticketId?: string) => (ticketAsked(ticketId) ? `/sign-in?ticket=${ticketId}` : "/sign-in");

/** The page to open once signed in. */
export const afterSignIn = (ticketId: string | null) => (ticketId ? `/inbox/${ticketId}` : "/inbox");
