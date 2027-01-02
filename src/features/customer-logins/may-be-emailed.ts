// Who is emailed about their login once they have one (docs/requirements/later/portal.md "Emails about a customer's login").
import { and, eq, isNull } from "drizzle-orm";
import { customer, customerLogin } from "@/db/workspace-schema";
import { hasEmail } from "@/features/customers/customers";

/**
 * Joins a login to its customer, for an email about it. It finds none for a suspended customer, nor once staff have changed the customer's
 * address: someone else may have the old mailbox.
 */
export const customerToEmail = and(eq(customer.id, customerLogin.customerId), hasEmail(customerLogin.email), isNull(customer.suspendedAt));
