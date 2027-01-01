"use client";

// The phone field (#77, baseline §1j), shared by onboarding, "Your details" and customers: the country on the left, as
// its flag and code ("+44"), and the number on the right. The list it opens names the countries. Flags are ours to
// serve (public/flags), since Windows has no flag emoji. The check is src/lib/phone.ts, on the server; this only draws the two parts. Countries
// come as props from server code, so the phone-number library never reaches the browser.
import Image from "next/image";
import { useState } from "react";
import { box, boxUnderPeer, Chevron, describe, FieldLayout, heights } from "./fields";
import { useFieldError, type FieldErrorProps } from "./use-field-error";

/** label: as the list names it, "United Kingdom (+44)". code: "+44". */
export type PhoneCountry = { value: string; label: string; code: string };

export function PhoneField({
  label = "Phone number",
  optional = false,
  countries,
  country,
  number,
  error: given,
  answer,
  hint,
  countryName = "country",
  numberName = "number",
  id = numberName,
  disabled,
}: {
  label?: string;
  /** Shows "Optional" beside the label. */
  optional?: boolean;
  countries: PhoneCountry[];
  /** Pre-selected: a saved number's country, else the visitor's (src/lib/phone.ts countryFromHeaders). */
  country: string;
  number: string;
  /** Help under the field, which an error takes the place of. */
  hint?: string;
  countryName?: string;
  numberName?: string;
  /** The number's own ID, for a page with another phone field; else numberName. */
  id?: string;
  disabled?: boolean;
} & FieldErrorProps) {
  // About the two parts together: a change to either hides it.
  const { error, listen } = useFieldError({ error: given, answer });
  const [chosen, setChosen] = useState(country);
  return (
    <FieldLayout
      id={id}
      label={label}
      group
      beside={optional && <span className="text-[13px] text-muted">Optional</span>}
      error={error}
      listen={listen}
      hint={hint}
      live
    >
      <div className="flex gap-2">
        {/* The list itself is invisible, over the flag and code: closed, it could only show a country's name. */}
        <div className="relative w-31 shrink-0">
          <select
            ref={(list) => {
              // The browser can change it without telling React: a form starting afresh, or a reload keeping a choice.
              if (list && list.value !== chosen) setChosen(list.value);
            }}
            name={countryName}
            aria-label="Country"
            defaultValue={country}
            disabled={disabled}
            onChange={(event) => setChosen(event.currentTarget.value)}
            autoComplete="tel-country-code"
            className="peer absolute inset-0 z-10 w-full cursor-pointer appearance-none text-base opacity-0 disabled:cursor-default"
          >
            {countries.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <div aria-hidden="true" className={`flex items-center gap-2 px-3.5 ${boxUnderPeer}`}>
            <Image src={`/flags/${chosen}.svg`} alt="" width={24} height={16} unoptimized className="shrink-0 rounded-[2px] ring-1 ring-line" />
            <span>{countries.find((option) => option.value === chosen)?.code}</span>
            <Chevron className="ml-auto shrink-0" />
          </div>
        </div>
        <input
          id={id}
          name={numberName}
          type="tel"
          aria-label="Number"
          autoComplete="tel-national"
          defaultValue={number}
          disabled={disabled}
          {...describe({ id, error, hint })}
          className={`${box(error)} ${heights.page} w-full flex-1 px-4`}
        />
      </div>
    </FieldLayout>
  );
}
