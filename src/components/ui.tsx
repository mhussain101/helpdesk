// Small shared form pieces. Errors follow the old design decision D61/D62:
// a red outline on the field and a plain message under it, no summary box.
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

export function Field({
  label,
  name,
  error,
  hint,
  suffix,
  live,
  ...input
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  /** Text after the box, e.g. the domain after a workspace address. */
  suffix?: string;
  /** The message under the field changes as the person types: screen readers announce it. */
  live?: boolean;
} & InputHTMLAttributes<HTMLInputElement>) {
  const errorId = `${name}-error`;
  const box = (
    <input
      id={name}
      name={name}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      className={`min-w-0 rounded-md border px-3 py-2 text-base outline-none focus:ring-2 focus:ring-emerald-600 ${
        suffix ? "flex-1" : ""
      } ${error ? "border-2 border-red-600" : "border-zinc-300 dark:border-zinc-700"} bg-white dark:bg-zinc-900`}
      {...input}
    />
  );
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-sm font-medium">
        {label}
      </label>
      {suffix ? (
        <div className="flex items-center gap-1.5">
          {box}
          <span className="text-zinc-600 dark:text-zinc-400">{suffix}</span>
        </div>
      ) : (
        box
      )}
      <div aria-live={live ? "polite" : undefined}>
        {hint && !error && <p className="text-sm text-zinc-500">{hint}</p>}
        {error && (
          <p id={errorId} className="text-sm text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

type SelectOption = { value: string; label: string };

/**
 * A list to pick from, with the same label, outline and message as Field.
 * options: value and the text shown, or groups of them under a heading ({ label, options }).
 * placeholder: shown while nothing is chosen (value ""); it can't be picked back once something is.
 */
export function SelectField({
  label,
  name,
  error,
  options,
  placeholder,
  ...select
}: {
  label: string;
  name: string;
  error?: string;
  placeholder?: string;
  options: (SelectOption | { label: string; options: SelectOption[] })[];
} & SelectHTMLAttributes<HTMLSelectElement>) {
  const errorId = `${name}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-sm font-medium">
        {label}
      </label>
      <select
        id={name}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={`rounded-md border px-3 py-2 text-base outline-none focus:ring-2 focus:ring-emerald-600 ${
          error ? "border-2 border-red-600" : "border-zinc-300 dark:border-zinc-700"
        } bg-white dark:bg-zinc-900`}
        {...select}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((item) =>
          "options" in item ? (
            <optgroup key={item.label} label={item.label}>
              {item.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          ) : (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ),
        )}
      </select>
      {error && (
        <p id={errorId} className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
    >
      {pending ? "Please wait…" : children}
    </button>
  );
}

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <h1 className="mb-6 text-2xl font-semibold">{title}</h1>
        {children}
      </div>
    </main>
  );
}
