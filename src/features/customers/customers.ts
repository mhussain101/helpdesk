// Customers (#82, baseline §1d, §1j): adding one, the Customers list and a customer's page. Every function takes one
// workspace's own database: the signed-in staff member's (requireWorkspace), or the one that a customer's page or email is for. So another
// workspace's customers can't be reached: an ID from there simply isn't found. A customer is also found by their email here, and nowhere else (#496, §1d): the same email in
// another case is the same customer.
import { and, asc, count, eq, isNull, sql, type Column, type SQL } from "drizzle-orm";
import { z } from "zod";
import { customer, ticket } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { isUniqueViolation } from "@/lib/unique-violation";
import { endLogin } from "@/features/customer-logins/end-login";
import { may } from "@/features/workspaces/permissions";
import { parsePhone, shownPhone } from "@/lib/phone";
import { isSampleCustomer } from "./sample-customer";

export const PAGE_SIZE = 50;

export const SAME_EMAIL = "Another customer has that email.";

export type Customer = typeof customer.$inferSelect;

/** What a customer is called on screen: their name, or their email when they were saved without one. */
export function customerName({ name, email }: { name: string | null; email: string }): string {
  return name ?? email;
}

/** The web form's longest first name and surname, joined (#144). The error keeps the round number (owner, 25 Dec 2026). */
export const NAME_MAX = 101;

/** The rule for a valid address, once emailOf() has tidied it. */
export const emailInput = z.email({ error: "Enter a valid email address" });
/** An address as it was typed or written, tidied: trimmed, in lower case. */
export const emailOf = (raw: string) => raw.trim().toLowerCase();

/** empty: what the form says without one. */
const nameInput = (empty: string) => z.string().min(1, { error: empty }).max(NAME_MAX, { error: "Use 100 characters or fewer" });
const nameFromStaff = nameInput("Enter a name");
const ownName = nameInput("Enter your name");

export type CustomerErrors = Partial<Record<"email" | "name" | "number", string>>;

export type AddResult =
  | { ok: true; id: string }
  /** sameEmail: the customer who already has that email, for the error's link. */
  | { ok: false; fieldErrors: CustomerErrors; sameEmail?: string };

/**
 * "This customer's email is this address, ignoring case", as a condition in any query. address: one in any case, or another table's column that is in
 * lower case, as an email waiting to be sent has it. Written here only (email-comparison.test.ts checks it), in the form of the table's unique index.
 */
export const hasEmail = (address: string | Column): SQL => eq(sql`lower(${customer.email})`, typeof address === "string" ? address.toLowerCase() : address);

/** The customer with this email, ignoring case, if there is one. */
export async function customerWithEmail(db: Pick<WorkspaceDb, "select">, email: string) {
  const [found] = await db
    .select({ id: customer.id, name: customer.name, email: customer.email, suspendedAt: customer.suspendedAt })
    .from(customer)
    .where(hasEmail(email))
    .limit(1);
  return found ?? null;
}

/** A customer already in the workspace, as a form that asks for an email names them. */
export type KnownCustomer = { id: string; name: string };

/** "Known customer: Priya Shah" as the email is typed: the customer this email belongs to, or null for a new one. */
export async function knownCustomer(db: WorkspaceDb, raw: string): Promise<KnownCustomer | null> {
  const email = emailInput.safeParse(emailOf(raw));
  if (!email.success) return null;
  const found = await customerWithEmail(db, email.data);
  return found ? { id: found.id, name: customerName(found) } : null;
}

/** A new customer needs a name (owner, 23 Dec 2026). A known one doesn't: the form doesn't ask for it. What a form then says is its own. */
export async function missingName(db: WorkspaceDb, email: string, name: string): Promise<boolean> {
  return !name && !(await customerWithEmail(db, email));
}

/** The ID of the customer with this email (in lower case, as a new one is saved with it): a new one, unless one has it; if another request adds them first, theirs. */
export async function customerFor(tx: Pick<WorkspaceDb, "select" | "insert">, email: string, name: string): Promise<string> {
  const [added] = await tx
    .insert(customer)
    .values({ email, name: name || null })
    .onConflictDoNothing()
    .returning({ id: customer.id });
  return added?.id ?? (await customerWithEmail(tx, email))!.id;
}

/** Gives the customer with this address this name, if one is given and they have none: a saved name is never replaced (#144, #193). */
export async function fillName(tx: Pick<WorkspaceDb, "update">, address: string, name: string | null): Promise<void> {
  if (!name) return;
  await tx
    .update(customer)
    .set({ name, updatedAt: sql`now()` })
    .where(and(hasEmail(address), isNull(customer.name)));
}

export type CustomerInput = { email: string; name: string; country: string; number: string };

/**
 * A customer's fields, checked: email required, name required (at most NAME_MAX characters), phone optional and checked
 * for its country. Every bad field gets its message.
 */
function parseCustomer(raw: CustomerInput) {
  const email = emailInput.safeParse(emailOf(raw.email));
  const name = nameFromStaff.safeParse(raw.name.trim());
  const phone = parsePhone(raw.country, raw.number);
  if (email.success && name.success && phone.ok) {
    return { ok: true as const, values: { email: email.data, name: name.data, phone: phone.phone } };
  }
  const fieldErrors: CustomerErrors = {};
  if (!email.success) fieldErrors.email = email.error.issues[0].message;
  if (!name.success) fieldErrors.name = name.error.issues[0].message;
  if (!phone.ok) fieldErrors.number = phone.error;
  return { ok: false as const, fieldErrors };
}

export type OwnDetailsInput = Omit<CustomerInput, "email">;
export type OwnDetailsErrors = Omit<CustomerErrors, "email">;
type OwnDetails = Pick<Customer, "phone"> & { name: string };

/** What a customer says of themselves in Profile (#528), by parseCustomer's rules, in words to them. Their email isn't theirs to change. */
export function parseOwnDetails(raw: OwnDetailsInput): { ok: true; values: OwnDetails } | { ok: false; fieldErrors: OwnDetailsErrors } {
  const name = ownName.safeParse(raw.name.trim());
  const phone = parsePhone(raw.country, raw.number);
  if (name.success && phone.ok) return { ok: true, values: { name: name.data, phone: phone.phone } };
  const fieldErrors: OwnDetailsErrors = {};
  if (!name.success) fieldErrors.name = name.error.issues[0].message;
  if (!phone.ok) fieldErrors.number = phone.error;
  return { ok: false, fieldErrors };
}

/** Saves them on the customer's record, and moves Updated. values: what parseOwnDetails gives. */
export async function saveOwnDetails(tx: Pick<WorkspaceDb, "update">, id: string, { name, phone }: OwnDetails): Promise<void> {
  await tx.update(customer).set({ name, phone, updatedAt: new Date() }).where(eq(customer.id, id));
}

/** A used email, refused by the database's unique index: the error, with the customer who has it for its link. */
async function sameEmailRefusal(db: WorkspaceDb, email: string) {
  const other = await customerWithEmail(db, email);
  return { ok: false as const, fieldErrors: { email: SAME_EMAIL }, ...(other ? { sameEmail: other.id } : {}) };
}

/**
 * Adds a customer, with parseCustomer's rules; nothing is saved when a field is bad. A used email is refused by the
 * database's unique index, so two requests racing with the same email can't both add it.
 */
export async function addCustomer(db: WorkspaceDb, raw: CustomerInput): Promise<AddResult> {
  const parsed = parseCustomer(raw);
  if (!parsed.ok) return parsed;
  try {
    const [added] = await db.insert(customer).values(parsed.values).returning({ id: customer.id });
    return { ok: true, id: added.id };
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    return sameEmailRefusal(db, parsed.values.email);
  }
}

export type SaveResult =
  | { ok: true }
  | { ok: false; fieldErrors: CustomerErrors; sameEmail?: string }
  /** The new address would end a login that staff weren't told of (#487): nothing is saved until they are. */
  | { ok: false; fieldErrors: CustomerErrors; endsLogin: true }
  /** An ID this workspace hasn't got: a bad request, since the page only offers its own customers. */
  | { ok: false; status: 400 };

/** Undoes a save. Our own, as drizzle's tx.rollback() throws an error that the built app doesn't recognise by its class. */
class UntoldLoginEnd extends Error {}

/**
 * Saves a customer's details (#83) with New customer's rules, and moves Updated. An empty number removes it.
 * Another customer's email is refused, ignoring case; their own, in any case, is kept. A new address ends the login of a customer who has one
 * (#487): it was proven for the old mailbox. toldLoginEnds: whether the page said so before this save; without that, it is refused.
 */
export async function saveCustomer(db: WorkspaceDb, id: string, raw: CustomerInput, { toldLoginEnds = false } = {}): Promise<SaveResult> {
  if (!isId(id)) return { ok: false, status: 400 };
  const parsed = parseCustomer(raw);
  if (!parsed.ok) return parsed;
  try {
    return await db.transaction(async (tx): Promise<SaveResult> => {
      const [before] = await tx.select({ email: customer.email }).from(customer).where(eq(customer.id, id)).for("no key update");
      if (!before) return { ok: false, status: 400 };
      await tx
        .update(customer)
        .set({ ...parsed.values, updatedAt: new Date() })
        .where(eq(customer.id, id));
      if (before.email.toLowerCase() !== parsed.values.email && (await endLogin(tx, id)) && !toldLoginEnds) throw new UntoldLoginEnd();
      return { ok: true };
    });
  } catch (error) {
    if (error instanceof UntoldLoginEnd) return { ok: false, fieldErrors: {}, endsLogin: true };
    if (!isUniqueViolation(error)) throw error;
    return sameEmailRefusal(db, parsed.values.email);
  }
}

/** 400: the sample customer, who can't be suspended. 403: only who may delete tickets (permissions.ts). 404: no such customer here. */
export type SuspendResult = { ok: true } | { ok: false; status: 400 | 403 | 404 };

/**
 * Suspends a customer (#185, baseline §1l): replies to them are saved but not emailed, and what they send is held (#186),
 * until it is lifted (liftSuspension, src/features/held-messages). Their tickets and details stay as they are. One who is suspended already stays so, since when they first were.
 */
export async function suspendCustomer(db: WorkspaceDb, by: { role: string }, id: string): Promise<SuspendResult> {
  if (!may(by, "delete tickets")) return { ok: false, status: 403 };
  const found = await getCustomer(db, id);
  if (!found) return { ok: false, status: 404 };
  if (isSampleCustomer(found.email)) return { ok: false, status: 400 };
  // Later than when any of their tickets was deleted, even in this same millisecond: the same time would mean that marking
  // that ticket as spam suspended them (suspendedWith, src/features/tickets/deleted-tickets.ts), and its Undo would lift this.
  const lastDeleted = sql`(select max(${ticket.deletedAt}) from ${ticket} where ${ticket.customerId} = ${id})`;
  await db
    .update(customer)
    .set({ suspendedAt: sql`greatest(now(), ${lastDeleted} + interval '1 millisecond')` })
    .where(and(eq(customer.id, id), isNull(customer.suspendedAt)));
  return { ok: true };
}

/**
 * The ID of the suspended customer with this address, or null when they aren't suspended or aren't a
 * customer. Their row stays locked until the transaction ends, so what they send is either held before a suspension is
 * lifted, which then lets it through, or handled after. Take it before a held message's lock, as liftSuspension does.
 */
export async function suspendedSender(tx: Pick<WorkspaceDb, "select">, address: string): Promise<string | null> {
  const [found] = await tx
    .select({ id: customer.id, suspendedAt: customer.suspendedAt })
    .from(customer)
    .where(hasEmail(address))
    .for("no key update");
  return found?.suspendedAt ? found.id : null;
}

/**
 * Remembers that this address (in lower case) is really its customer's (#202): an email came from it, or they opened a link sent to it.
 * Whether a customer has it.
 */
export async function rememberAddress(tx: Pick<WorkspaceDb, "update">, address: string): Promise<boolean> {
  const known = await tx.update(customer).set({ knownEmail: address }).where(hasEmail(address)).returning({ id: customer.id });
  return known.length > 0;
}

// The list's order: by name, ignoring case, the email standing in for a missing name; then by email and ID, so the
// order (and so each page) is the same every time.
const sortKey = sql`lower(coalesce(${customer.name}, ${customer.email}))`;
export const customerOrder = [asc(sortKey), asc(customer.email), asc(customer.id)];

/** Whether this is written as our IDs are; anything else can't be a customer, ticket or message. */
export const isId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export type CustomerRow = Pick<Customer, "id" | "name" | "email" | "suspendedAt">;

export type CustomerList = {
  rows: CustomerRow[];
  page: number;
  /** "1–50 of 64": the first and last row's place on this page, and how many there are. 0 when there are none. */
  from: number;
  to: number;
  total: number;
  /** The page Previous and Next go to, or null when there's none. */
  previous: number | null;
  next: number | null;
};

/** The page the customer is on in the list, or 1 if there's no such customer. */
async function pageOf(db: WorkspaceDb, id: string): Promise<number> {
  if (!isId(id)) return 1;
  const [selected] = await db
    .select({ key: sortKey, email: customer.email })
    .from(customer)
    .where(eq(customer.id, id));
  if (!selected) return 1;
  const [{ before }] = await db
    .select({ before: count() })
    .from(customer)
    .where(sql`(${sortKey}, ${customer.email}, ${customer.id}) < (${selected.key}, ${selected.email}, ${id}::uuid)`);
  return Math.floor(before / PAGE_SIZE) + 1;
}

/**
 * A page of the Customers list, 50 to a page. page: from the URL; a page past the end shows the last one, and
 * anything that isn't a page number shows the first. With no page asked for, it opens on the selected customer's.
 */
export async function customerList(db: WorkspaceDb, { page, selected }: { page?: string; selected?: string }): Promise<CustomerList> {
  const [{ total }] = await db.select({ total: count() }).from(customer);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const asked = page === undefined ? (selected ? await pageOf(db, selected) : 1) : Number(page);
  const current = Number.isInteger(asked) && asked >= 1 ? Math.min(asked, pages) : 1;
  const rows = await db
    .select({ id: customer.id, name: customer.name, email: customer.email, suspendedAt: customer.suspendedAt })
    .from(customer)
    .orderBy(...customerOrder)
    .limit(PAGE_SIZE)
    .offset((current - 1) * PAGE_SIZE);
  const from = total === 0 ? 0 : (current - 1) * PAGE_SIZE + 1;
  return {
    rows,
    page: current,
    from,
    to: total === 0 ? 0 : from + rows.length - 1,
    total,
    previous: current > 1 ? current - 1 : null,
    next: current < pages ? current + 1 : null,
  };
}

/**
 * The Customers list, with this customer open. q: the search shown in place of the list (#91); the page stays beside
 * it, for Clear search to go back to. No page: the first, or the open customer's.
 */
export function customersHref({ page, q }: { page?: string; q?: string }, id?: string): string {
  const query = new URLSearchParams();
  if (page) query.set("page", page);
  if (q) query.set("q", q);
  const path = id ? `/customers/${id}` : "/customers";
  return query.size ? `${path}?${query}` : path;
}

/** A customer of this workspace, or null: an unknown ID, or one that isn't an ID at all, is simply not found. */
export async function getCustomer(db: WorkspaceDb, id: string): Promise<Customer | null> {
  if (!isId(id)) return null;
  const [found] = await db.select().from(customer).where(eq(customer.id, id));
  return found ?? null;
}

/** "Customer since 21 Dec", in the workspace's time zone, with the year when it isn't this year. */
export function customerSince(createdAt: Date, timezone: string, now = new Date()): string {
  const year = (at: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: timezone, year: "numeric" }).format(at);
  const date = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    day: "numeric",
    month: "short",
    ...(year(createdAt) === year(now) ? {} : { year: "numeric" }),
  }).format(createdAt);
  return `Customer since ${date}`;
}

/** What the details form opens with: the saved values, a saved phone with its own country, else `country`. */
export function customerForm(saved: Customer, country: string): CustomerInput {
  const phone = saved.phone ? shownPhone(saved.phone) : null;
  return { email: saved.email, name: saved.name ?? "", country: phone?.country ?? country, number: phone?.number ?? "" };
}

/** Created and Updated: "22 Dec 2026, 09:05", in the workspace's time zone. */
export function customerTime(at: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(at);
}
