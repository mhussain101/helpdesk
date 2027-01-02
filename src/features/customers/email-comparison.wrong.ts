// Wrong on purpose (#496): a customer's email compared by hand, each of which email-comparison.test.ts has to refuse on the line under a "Refused".
// What has no such line has to pass. Nothing uses this file.
import { asc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { customer, outgoingEmail, user } from "@/db/workspace-schema";

const sender = alias(customer, "sender");

export const byHand = (address: string) => [
  // Refused: an address in lower case already
  eq(sql`lower(${customer.email})`, address),
  // Refused: lowered in the query
  sql`lower(${customer.email}) = lower(${address})`,
  // Refused: another table's column
  eq(outgoingEmail.to, sql`lower(${customer.email})`),
  // Refused: customers by another name, in capitals
  sql`LOWER( ${sender.email} ) = ${address}`,
  // Refused: trimmed first
  sql`lower(trim(${customer.email})) = ${address}`,
  // Refused: trimmed the long way
  sql`lower(trim(both from ${customer.email})) = ${address}`,
  // Refused: a space before the bracket
  sql`lower (${customer.email}) = ${address}`,
  // Refused: in brackets of its own
  sql`lower((${customer.email})) = ${address}`,
  // Refused: as plain text
  sql`lower("customer"."email") = ${address}`,
  // Refused: the same, with the schema
  sql`lower(public.customer.email) = ${address}`,
  // Refused: the same, without the table
  sql`lower(email) = ${address}`,
];

/** Free: the sort by name, with the email when there is none, and a staff member's email. */
export const free = (address: string) => [
  asc(sql`lower(coalesce(${customer.name}, ${customer.email}))`),
  eq(sql`lower(${user.email})`, address),
  sql`lower("user"."email") = ${address}`,
];
