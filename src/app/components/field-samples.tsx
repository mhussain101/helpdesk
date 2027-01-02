"use client";
// The "Fields" part of /components (#223): each form field in each state, with made-up values.
import { useState, type ReactNode } from "react";
import { BotCheckBox } from "@/components/bot-check-box";
import { EmailField } from "@/components/email-field";
import { CheckboxField, DateField, Field, SelectField, TextAreaField } from "@/components/fields";
import { FilesField } from "@/components/files-field";
import { PasswordField } from "@/components/password-field";
import { PhoneField, type PhoneCountry } from "@/components/phone-field";
import { SubdomainField } from "@/components/subdomain-field";
import { Switch } from "@/components/switch";
import { TimezoneField } from "@/components/timezone-field";
import type { FieldErrorProps } from "@/components/use-field-error";
import { FORM_FILES_HELP, formFileErrors } from "@/features/files/file-rules";
import { ComponentSamples, Sample, SampleSection } from "./samples";

type FieldState = { hint?: string; disabled?: boolean } & FieldErrorProps;
/** What differs between one field's samples: its ID, which is its name too, and its state. */
type FieldSample = { id: string; name: string } & FieldState;

const states: { state: string; caption: string; props: FieldState }[] = [
  { state: "normal", caption: "Normal · point at it for Mouse over, press Tab for Keyboard focus", props: {} },
  { state: "error", caption: "Error", props: { error: "This is an error message.", answer: {} } },
  { state: "help", caption: "Help text", props: { hint: "This is help text." } },
  { state: "unavailable", caption: "Unavailable", props: { disabled: true } },
];

const choices = [
  { value: "first", label: "First choice" },
  { value: "second", label: "Second choice" },
];

export function FieldSamples({ countries, timezones }: { countries: PhoneCountry[]; timezones: string[] }) {
  const fields: { component: string; draw: (sample: FieldSample) => ReactNode }[] = [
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
    <SampleSection title="Fields">
      {fields.map(({ component, draw }) => (
        <ComponentSamples key={component} name={component}>
          {states.map(({ state, caption, props }) => (
            <Sample key={state} caption={caption}>
              {draw({ id: `${component}-${state}`, name: `${component}-${state}`, ...props })}
            </Sample>
          ))}
        </ComponentSamples>
      ))}
      <ComponentSamples name="FilesField">
        <Sample caption="Normal">
          <FilesSample id="FilesField-normal" names={[]} />
        </Sample>
        <Sample caption="Error">
          <FilesSample id="FilesField-error" names={["lid-photo.jpg", "order.zip"]} />
        </Sample>
        <Sample caption="Sending">
          <FilesSample id="FilesField-sending" names={["lid-photo.jpg"]} sending />
        </Sample>
      </ComponentSamples>
      <ComponentSamples name="BotCheckBox">
        <Sample caption="Stand-in">
          <BotCheckBox box={{ kind: "stand-in" }} />
        </Sample>
        <Sample caption="Error">
          <BotCheckBox box={{ kind: "stand-in" }} refusal="Tick the box to show you're not a robot" />
        </Sample>
      </ComponentSamples>
    </SampleSection>
  );
}

function FilesSample({ id, names, sending = false }: { id: string; names: string[]; sending?: boolean }) {
  const [files, setFiles] = useState(() => names.map((name) => new File(["sample"], name)));
  return <FilesField id={id} label="Files (optional)" hint={FORM_FILES_HELP} errorsOf={formFileErrors} files={files} errors={undefined} answer={undefined} sending={sending} onChange={setFiles} />;
}

function SwitchSample(sample: FieldSample) {
  const [on, setOn] = useState(true);
  return <Switch label="Switch" checked={on} onChange={setOn} {...sample} />;
}

/** Nothing is looked up: every subdomain that follows the rules is available. */
const alwaysFree = async () => ({ error: null });

function SubdomainSample({ error, ...sample }: FieldSample) {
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

function TimezoneSample({ id, hint, error, answer, disabled, timezones }: FieldSample & { timezones: string[] }) {
  const [value, setValue] = useState("Europe/London");
  return <TimezoneField id={id} timezones={timezones} value={value} onChange={setValue} hint={hint} error={error} answer={answer} disabled={disabled} />;
}
