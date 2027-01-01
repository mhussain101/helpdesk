"use client";
// The "Forms" part of /components (#455): the shared form, refused each time it is sent. Nothing is sent or saved.
import { useActionState, useId } from "react";
import { Field, SelectField } from "@/components/fields";
import { Form } from "@/components/form";
import { Notice, SubmitButton } from "@/components/ui";
import { ComponentSamples, Sample, SampleSection } from "./samples";

type Refusal = { email?: string; password?: string; problem?: string };

/** An email without an @, then the password, whatever it is. */
const refuseFields = async (_previous: Refusal, data: FormData): Promise<Refusal> => ({
  email: String(data.get("email")).includes("@") ? undefined : "Enter a valid email address",
  password: "That password is wrong",
});
const refuseNoField = async (): Promise<Refusal> => ({ problem: "That's too many tries for now. Try again in an hour." });

export function FormSamples() {
  return (
    <SampleSection title="Forms">
      <ComponentSamples name="Form">
        <Sample caption="Refused, with a field that is emptied">
          <FormSample refuse={refuseFields} />
        </Sample>
        <Sample caption="Refused, about no field">
          <FormSample refuse={refuseNoField} />
        </Sample>
      </ComponentSamples>
    </SampleSection>
  );
}

function FormSample({ refuse }: { refuse: (previous: Refusal, data: FormData) => Promise<Refusal> }) {
  const [state, formAction, pending] = useActionState(refuse, {});
  const id = useId();
  return (
    <Form action={formAction} answer={state} emptied="password" className="flex flex-col gap-4.5">
      <div role="alert">{state.problem && <Notice tone="danger">{state.problem}</Notice>}</div>
      <Field label="Name" id={`${id}-name`} name="name" autoComplete="name" />
      <SelectField
        label="Dropdown"
        id={`${id}-choice`}
        name="choice"
        options={[
          { value: "first", label: "First choice" },
          { value: "second", label: "Second choice" },
        ]}
      />
      <Field label="Email" id={`${id}-email`} name="email" autoComplete="email" error={state.email} answer={state} />
      <Field label="Password" id={`${id}-password`} name="password" type="password" autoComplete="current-password" error={state.password} answer={state} />
      <SubmitButton pending={pending} busyLabel="Sending">
        Send
      </SubmitButton>
    </Form>
  );
}
