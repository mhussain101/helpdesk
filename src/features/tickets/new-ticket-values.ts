// What the New ticket form holds, read from the form itself: by the action, and by the browser when it stops before it (#195).
import type { NewTicketInput } from "./new-ticket";

export function newTicketValues(form: FormData): NewTicketInput {
  const value = (name: keyof NewTicketInput) => String(form.get(name) ?? "");
  return { email: value("email"), name: value("name"), subject: value("subject"), message: value("message"), priority: value("priority"), assignee: value("assignee") };
}
