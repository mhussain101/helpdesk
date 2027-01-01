import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/ui";
import { timezoneList } from "@/features/auth/timezone";
import { phoneCountries } from "@/lib/phone";
import { ButtonSamples } from "./button-samples";
import { DialogSamples } from "./dialog-samples";
import { BadgeSamples, LayoutSamples, MessageSamples } from "./display-samples";
import { FieldSamples } from "./field-samples";
import { FormSamples } from "./form-samples";

export const metadata: Metadata = { title: "Components · ChatNow" };

// Every shared component in every state (#223, #224), to look at while working on the design. It needs no sign-in and reads no
// workspace's data. For the people who build ChatNow: here and on Vercel previews, never on the live site.
export default function ComponentsPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-8 md:px-6 md:py-12">
      <PageTitle>Components</PageTitle>
      <FieldSamples countries={phoneCountries()} timezones={timezoneList()} />
      <FormSamples />
      <ButtonSamples />
      <BadgeSamples />
      <MessageSamples />
      <DialogSamples />
      <LayoutSamples />
    </main>
  );
}
