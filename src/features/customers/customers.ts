// Customers (#82, baseline §1d, §1j): adding one, the Customers list and a customer's page. Every function takes the
// signed-in staff member's own workspace database (requireWorkspace), so another workspace's customers can't be
// reached: an ID from there simply isn't found.
import { asc, count, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { customer } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { isUniqueViolation } from "@/features/auth/address-availability";
import { parsePhone } from "@/lib/phone";

export const PAGE_SIZE = 50;

export const SAME_EMAIL = "Another customer has that email.";

export type Customer = typeof customer.$inferSelect;

/** What a customer is called on screen: their name, or their email when they have none. */
export function customerName({ name, email }: { name: string | null; email: string }): string {
  return name ?? email;
}

const emailInput = z.email({ error: "Enter a valid email address" });
const nameInput = z.string().max(100, { error: "Use 100 characters or fewer" });

export type CustomerErrors = Partial<Record<"email" | "name" | "number", string>>;

export type AddResult =
  | { ok: true; id: string }
  /** sameEmail: the customer who already has that email, for the error's link. */
  | { ok: false; fieldErrors: CustomerErrors; sameEmail?: string };

/** The customer with this email, ignoring case, if there is one. */
async function withEmail(db: WorkspaceDb, email: string) {
  const [found] = await db
    .select({ id: customer.id })
    .from(customer)
    .where(sql`lower(${customer.email}) = lower(${email})`)
    .limit(1);
  return found?.id;
}

/**
 * Adds a customer: email required, name optional (at most 100 characters), phone optional and checked for its
 * country. Every bad field gets its message and nothing is saved. A used email is refused by the database's unique
 * index, so two requests racing with the same email can't both add it.
 */
export async function addCustomer(
  db: WorkspaceDb,
  raw: { email: string; name: string; country: string; number: string },
): Promise<AddResult> {
  const email = emailInput.safeParse(raw.email.trim().toLowerCase());
  const name = nameInput.safeParse(raw.name.trim());
  const phone = parsePhone(raw.country, raw.number);
  const fieldErrors: CustomerErrors = {};
  if (!email.success) fieldErrors.email = email.error.issues[0].message;
  if (!name.success) fieldErrors.name = name.error.issues[0].message;
  if (!phone.ok) fieldErrors.number = phone.error;
  if (!email.success || !name.success || !phone.ok) return { ok: false, fieldErrors };

  try {
    const [added] = await db
      .insert(customer)
      .values({ email: email.data, name: name.data || null, phone: phone.phone })
      .returning({ id: customer.id });
    return { ok: true, id: added.id };
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const sameEmail = await withEmail(db, email.data);
    return { ok: false, fieldErrors: { email: SAME_EMAIL }, ...(sameEmail ? { sameEmail } : {}) };
  }
}

// The list's order: by name, ignoring case, the email standing in for a missing name; then by email and ID, so the
// order (and so each page) is the same every time.
const sortKey = sql`lower(coalesce(${customer.name}, ${customer.email}))`;
const order = [asc(sortKey), asc(customer.email), asc(customer.id)];

const isId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export type CustomerRow = Pick<Customer, "id" | "name" | "email">;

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
    .select({ id: customer.id, name: customer.name, email: customer.email })
    .from(customer)
    .orderBy(...order)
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
