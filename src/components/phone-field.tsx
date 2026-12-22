// The phone field (#77, baseline §1j), shared by onboarding, "Your details" and customers: a country on the left and
// the number on the right. The check is src/lib/phone.ts, on the server; this only draws the two parts. Countries
// come as props from server code, so the phone-number library never reaches the browser.
import { FieldError, fieldBox, labelClass } from "./ui";

export type PhoneCountry = { value: string; label: string };

export function PhoneField({
  label = "Phone number",
  optional = false,
  countries,
  country,
  number,
  error,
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
  countryName?: string;
  numberName?: string;
}) {
  const errorId = `${numberName}-error`;
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="mb-1.5 flex w-full items-baseline justify-between gap-2">
        <span className={labelClass}>{label}</span>
        {optional && <span className="text-[13px] text-muted">Optional</span>}
      </legend>
      <div className="flex gap-2">
        <div className="relative w-[44%] shrink-0">
          <select
            name={countryName}
            aria-label="Country"
            defaultValue={country}
            autoComplete="tel-country-code"
            className={`${fieldBox(undefined)} w-full appearance-none truncate pr-10`}
          >
            {countries.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-ink"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <input
          name={numberName}
          type="tel"
          aria-label="Number"
          autoComplete="tel-national"
          defaultValue={number}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`${fieldBox(error)} w-full flex-1`}
        />
      </div>
      <div aria-live="polite">{error && <FieldError id={errorId}>{error}</FieldError>}</div>
    </fieldset>
  );
}
