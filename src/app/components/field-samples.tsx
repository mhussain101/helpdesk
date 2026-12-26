"use client";
// The "Fields" part of /components (#223): each form field in each state, with made-up values.
import { useState, type ReactNode } from "react";
import { EmailField } from "@/components/email-field";
import { CheckboxField, DateField, Field, SelectField, TextAreaField } from "@/components/fields";
import { PasswordField } from "@/components/password-field";
import { PhoneField, type PhoneCountry } from "@/components/phone-field";
import { SubdomainField } from "@/components/subdomain-field";
import { Switch } from "@/components/switch";
import { TimezoneField } from "@/components/timezone-field";

/** What differs between one field's samples: its ID, which is its name too, and its state. */
type Sample = { id: string; name: string; hint?: string; error?: string; disabled?: boolean };

const states: { state: string; caption: string; props: Omit<Sample, "id" | "name"> }[] = [
  { state: "normal", caption: "Normal · point at it for Mouse over, press Tab for Keyboard focus", props: {} },
  { state: "error", caption: "Error", props: { error: "This is an error message." } },
  { state: "help", caption: "Help text", props: { hint: "This is help text." } },
  { state: "unavailable", caption: "Unavailable", props: { disabled: true } },
];

const choices = [
  { value: "first", label: "First choice" },
  { value: "second", label: "Second choice" },
];

export function FieldSamples({ countries, timezones }: { countries: PhoneCountry[]; timezones: string[] }) {
  const fields: { component: string; draw: (sample: Sample) => ReactNode }[] = [
    { component: "Field", draw: (sample) => <Field label="Text" defaultValue="Acme Support" {...sample} /> },
    { component: "TextAreaField", draw: (sample) => <TextAreaField label="Long text" defaultValue="Acme Support" {...sample} /> },
    { component: "SelectField", draw: (sample) => <SelectField label="Dropdown" options={choices} {...sample} /> },
    {
      component: "PhoneField",
      draw: ({ name, ...sample }) => (
        <PhoneField label="Phone" countries={countries} country="GB" number="020 7946 0018" countryName={`${name}-country`} numberName={name} {...sample} />
      ),
    },
    { component: "DateField", draw: (sample) => <DateField label="Date" defaultValue="2026-12-26" {...sample} /> },
    { component: "CheckboxField", draw: (sample) => <CheckboxField label="Checkbox" defaultChecked {...sample} /> },
    { component: "Switch", draw: (sample) => <SwitchSample {...sample} /> },
    { component: "EmailField", draw: (sample) => <EmailField label="Email" defaultValue="priya@example.com" {...sample} /> },
    { component: "PasswordField", draw: (sample) => <PasswordField label="New password" {...sample} /> },
    { component: "SubdomainField", draw: (sample) => <SubdomainSample {...sample} /> },
    { component: "TimezoneField", draw: (sample) => <TimezoneSample timezones={timezones} {...sample} /> },
  ];
  return (
    <section aria-labelledby="fields" className="flex flex-col gap-6">
      <h2 id="fields" className="font-display text-2xl leading-tight font-bold text-ink">
        Fields
      </h2>
      {fields.map(({ component, draw }) => (
        <section key={component} aria-labelledby={component} className="rounded-card-phone border border-line bg-surface p-5 md:rounded-card md:p-6">
          <h3 id={component} className="mb-4 text-lg font-semibold text-ink">
            {component}
          </h3>
          <div className="grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-2">
            {states.map(({ state, caption, props }) => (
              <div key={state} role="group" aria-label={caption} className="flex min-w-0 flex-col gap-3">
                <p className="text-[13px] text-muted">{caption}</p>
                {draw({ id: `${component}-${state}`, name: `${component}-${state}`, ...props })}
              </div>
            ))}
          </div>
        </section>
      ))}
    </section>
  );
}

function SwitchSample(sample: Sample) {
  const [on, setOn] = useState(true);
  return <Switch label="Switch" checked={on} onChange={setOn} {...sample} />;
}

/** Nothing is looked up: every subdomain that follows the rules is available. */
const alwaysFree = async () => ({ error: null });

function SubdomainSample({ error, ...sample }: Sample) {
  // Help shows while it is empty: then the field says whether what is typed is available.
  const [value, setValue] = useState(sample.hint ? "" : "acme");
  return (
    <SubdomainField
      label="Subdomain"
      domain="chatnow.help"
      value={value}
      onChange={setValue}
      check={alwaysFree}
      refused={{ subdomain: "acme", error }}
      {...sample}
    />
  );
}

function TimezoneSample({ id, hint, error, disabled, timezones }: Sample & { timezones: string[] }) {
  const [value, setValue] = useState("Europe/London");
  return <TimezoneField id={id} timezones={timezones} value={value} onChange={setValue} hint={hint} error={error} disabled={disabled} />;
}
