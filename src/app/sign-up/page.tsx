import type { Metadata } from "next";
import { addressDomain } from "@/features/auth/address-availability";
import { timezoneList } from "@/features/auth/timezone";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Sign up · Helpdesk" };

export default function SignUpPage() {
  return <SignUpForm domain={addressDomain()} timezones={timezoneList()} />;
}
