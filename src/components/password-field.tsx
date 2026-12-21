"use client";

import { useState } from "react";
import { PASSWORD_RULES } from "@/features/auth/password-rule";
import { Field } from "./ui";

/**
 * A new-password box with the password rules listed under it (#9). From the first key an unmet rule shows a red X
 * and red text, a met one a green tick (#49, baseline §1c); screen readers hear "(done)" / "(not yet)".
 */
export function PasswordField({ label, error }: { label: string; error?: string }) {
  const [password, setPassword] = useState("");
  const rulesId = "password-rules";
  return (
    <div className="flex flex-col gap-1.5">
      <Field
        label={label}
        name="password"
        type="password"
        autoComplete="new-password"
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={error}
        aria-describedby={error ? `${rulesId} password-error` : rulesId}
      />
      <ul id={rulesId} aria-label="Must have" className="flex flex-col gap-1 text-[13px] leading-snug">
        {PASSWORD_RULES.map((rule) => {
          const met = rule.met(password);
          const look = met ? "text-success" : password ? "text-danger" : "text-muted";
          return (
            <li key={rule.label} aria-live="polite" className={`flex items-center gap-1.5 ${look}`}>
              <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                {met ? (
                  <path d="M3 8.5l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
                ) : password ? (
                  <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" strokeLinecap="round" />
                ) : (
                  <circle cx="8" cy="8" r="5.5" strokeWidth="1.5" />
                )}
              </svg>
              {rule.label}
              <span className="sr-only">{met ? " (done)" : " (not yet)"}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
