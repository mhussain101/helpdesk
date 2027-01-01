"use client";
// The subdomain field (docs/DESIGN.md "Forms"), on sign-up (#7, #50) and in "Change subdomain" (#152): the rules are
// checked as the person types, and whether the subdomain is free a moment later, on the server. "Available" or "Taken" sits
// on the label row, and the whole address is written out under the field.
import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { checkAddress, TAKEN } from "@/features/auth/workspace-address";
import { Field, type FieldSize } from "./fields";
import { Pill } from "./ui";

/**
 * domain: what subdomains sit under, e.g. chatnow.help. check: why this subdomain can't be used, or null if it can.
 * hint: help shown until there is something to say about the subdomain. refused: the last submit's subdomain and its message, which stands until the subdomain is changed.
 */
export function SubdomainField({
  domain,
  value,
  onChange,
  check,
  refused,
  hint,
  ...field
}: {
  label: string;
  name: string;
  domain: string;
  value: string;
  onChange: (subdomain: string) => void;
  check: (subdomain: string) => Promise<{ error: string | null }>;
  refused?: { subdomain: string; error?: ReactNode };
  hint?: string;
  fieldSize?: FieldSize;
} & Omit<ComponentProps<"input">, "value" | "onChange">) {
  // The rules are checked as the owner types; whether someone has the subdomain needs the server.
  const ruleError = value ? checkAddress(value) : null;
  const [availability, setAvailability] = useState<{ subdomain: string; error: string | null } | null>(null);
  useEffect(() => {
    if (!value || checkAddress(value)) return;
    let current = true;
    const timer = setTimeout(async () => {
      const result = await check(value);
      if (current) setAvailability({ subdomain: value, ...result });
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [value, check]);
  const checked = availability?.subdomain === value ? availability : null;
  const error = (refused?.subdomain === value ? refused.error : undefined) ?? ruleError ?? checked?.error ?? undefined;
  const available = !error && checked ? (
    <>
      <span className="font-semibold text-ink">
        {value}.{domain}
      </span>{" "}
      is available
    </>
  ) : undefined;

  return (
    <Field
      {...field}
      autoComplete="off"
      autoCapitalize="none"
      spellCheck={false}
      required
      suffix={`.${domain}`}
      live
      value={value}
      onChange={(event) => onChange(event.target.value)}
      hint={available ?? hint}
      badge={available ? <Pill tone="available">Available</Pill> : error === TAKEN ? <Pill tone="taken">Taken</Pill> : undefined}
      error={error}
      answer="as-typed"
    />
  );
}
