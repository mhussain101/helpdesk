"use client";

// The phone field (#77, baseline §1j), shared by onboarding, "Your details" and customers: the country on the left, as
// its flag and code ("+44"), and the number on the right. The list it opens names the countries. Flags are ours to
// serve (public/flags), since Windows has no flag emoji. The check is src/lib/phone.ts, on the server; this only draws the two parts. Countries
// come as props from server code, so the phone-number library never reaches the browser.
import Image from "next/image";
import { useState } from "react";
import { FieldError, fieldBox, labelClass } from "./ui";

/** label: as the list names it, "United Kingdom (+44)". code: "+44". */
export type PhoneCountry = { value: string; label: string; code: string };

export function PhoneField({
  label = "Phone number",
  optional = false,
  countries,
  country,
  number,
  error,
  hint,
  countryName = "country",
  numberName = "number",
}: {
  label?: string;
  /** Shows "Optional" beside the label. */
  optional?: boolean;
  countries: PhoneCountry[];
  /** Pre-selected: a saved number's country, else the visitor's (src/lib/phone.ts countryFromHeaders). */
  country: string;
  number: string;
  error?: string;
  /** Help under the field, which an error takes the place of. */
  hint?: string;
  countryName?: string;
  numberName?: string;
}) {
  const [chosen, setChosen] = useState(country);
  const errorId = `${numberName}-error`;
  const hintId = `${numberName}-hint`;
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="mb-1.5 flex w-full items-baseline justify-between gap-2">
        <span className={labelClass}>{label}</span>
        {optional && <span className="text-[13px] text-muted">Optional</span>}
      </legend>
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
            onChange={(event) => setChosen(event.currentTarget.value)}
            autoComplete="tel-country-code"
            className="peer absolute inset-0 z-10 w-full cursor-pointer appearance-none text-base opacity-0"
          >
            {countries.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <div
            aria-hidden="true"
            className={`${fieldBox(undefined)} flex items-center gap-2 px-3.5 peer-focus-visible:outline-2 peer-focus-visible:outline-solid peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-text`}
          >
            <Image src={`/flags/${chosen}.svg`} alt="" width={24} height={16} unoptimized className="shrink-0 rounded-[2px] ring-1 ring-line" />
            <span>{countries.find((option) => option.value === chosen)?.code}</span>
            <svg
              viewBox="0 0 16 16"
              className="ml-auto size-4 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
        <input
          name={numberName}
          type="tel"
          aria-label="Number"
          autoComplete="tel-national"
          defaultValue={number}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={`${fieldBox(error)} w-full flex-1`}
        />
      </div>
      {hint && !error && (
        <p id={hintId} className="text-[13px] text-muted">
          {hint}
        </p>
      )}
      <div aria-live="polite">{error && <FieldError id={errorId}>{error}</FieldError>}</div>
    </fieldset>
  );
}
