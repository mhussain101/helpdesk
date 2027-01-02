import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { customerHere } from "@/features/customer-logins/current-customer";
import { botCheckBox } from "@/features/web-form/bot-check";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { ContactForm } from "./contact-form";

export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  return found ? { title: `Contact ${found.workspace.name}`, description: null } : {};
}

// A business's web form (#144): a customer asks for help, and the request becomes a ticket once they confirm their email.
// One who is signed in has proved theirs, so "Contact us" and this address open New request for them (#522).
export default function ContactPage() {
  return (
    <Suspense fallback={null}>
      <Contact />
    </Suspense>
  );
}

async function Contact() {
  const { workspace } = await requirePublicWorkspace();
  if (await customerHere()) redirect("/portal/new");
  return (
    <PublicPage title={`Contact ${workspace.name}`} business={workspace.name}>
      <ContactForm subdomain={workspace.slug} box={botCheckBox()} />
    </PublicPage>
  );
}
