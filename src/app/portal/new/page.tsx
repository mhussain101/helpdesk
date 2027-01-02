import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { senderNameOf } from "@/features/customer-email/sender";
import { requireCustomer } from "@/features/portal/require-customer";
import { botCheckBox } from "@/features/web-form/bot-check";
import { publicWorkspace } from "@/features/workspaces/public-workspace";
import { NewRequestForm } from "./new-request-form";

const TITLE = "New request";

export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  return found ? { title: `${TITLE} · ${found.workspace.name}`, description: null } : {};
}

// A signed-in customer's new request (#522, docs/DESIGN.md "The portal"). "Contact us" leads here too, by way of the web form's address.
export default function NewRequestPage() {
  return (
    <Suspense fallback={null}>
      <NewRequest />
    </Suspense>
  );
}

async function NewRequest() {
  const { workspace, customer } = await requireCustomer();
  return (
    <PublicPage title={TITLE} business={workspace.name} back={{ href: "/portal", label: "My requests" }}>
      <NewRequestForm from={{ name: customer.name, email: customer.email }} senderName={senderNameOf(workspace)} box={botCheckBox()} />
    </PublicPage>
  );
}
