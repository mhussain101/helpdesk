"use client";
// Whose email is this? As an email is typed in New ticket (#84) or Change customer (#88): "Known customer: Priya Shah",
// or that it is a new one.
import { useEffect, useState, type ReactNode } from "react";
import type { KnownCustomer } from "@/features/customers/customers";
import { knownCustomerAction } from "@/features/tickets/actions";

const looksLikeEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());

/**
 * The customer with this email as it's typed: undefined until it looks like an email, null for a new customer.
 * already: whose email the field opens with, if the page knows, so they are recognised at once.
 */
export function useKnownCustomer(email: string, already?: KnownCustomer & { email: string }) {
  const [known, setKnown] = useState<{ email: string; customer: KnownCustomer | null } | undefined>(
    already && { email: already.email, customer: already },
  );
  useEffect(() => {
    if (!looksLikeEmail(email)) return;
    let current = true;
    const timer = setTimeout(async () => {
      const customer = await knownCustomerAction(email);
      if (current) setKnown({ email, customer });
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [email]);
  // An answer for an email no longer in the field counts for nothing.
  return known && known.email === email ? known.customer : undefined;
}

/**
 * What was wrong with the new customer's name, in answer. The name field goes once the email is a known customer's, and comes back empty for
 * another new one: what was said of the old name is over then. The field can't remember that itself, as it was gone in between.
 */
export function useNameError(known: KnownCustomer | null | undefined, error: string | undefined, answer: object) {
  const [over, setOver] = useState<object | null>(null);
  if (known && over !== answer) setOver(answer);
  return over === answer ? undefined : error;
}

/** The line under the email: who it is, or `newCustomer`'s words. */
export function knownCustomerLine(known: KnownCustomer | null | undefined, newCustomer: string): ReactNode {
  if (known === undefined) return undefined;
  if (known === null) return newCustomer;
  return (
    <span className="text-success">
      Known customer: <strong className="font-semibold">{known.name}</strong>
    </span>
  );
}
