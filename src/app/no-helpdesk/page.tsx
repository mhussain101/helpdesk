import type { Metadata } from "next";
import { AuthCard, TextLink } from "@/components/ui";
import { deployment } from "@/features/tenancy/site";

export const metadata: Metadata = { title: "No helpdesk here · ChatNow" };

// Opened at a subdomain that no workspace has, or a reserved one (#78, baseline §1j).
export default function NoHelpdeskPage() {
  const root = new URL(deployment().rootUrl);
  return (
    <AuthCard title="There's no helpdesk at this address">
      <p>
        <TextLink href={root.origin}>Go to {root.host}</TextLink>
      </p>
    </AuthCard>
  );
}
