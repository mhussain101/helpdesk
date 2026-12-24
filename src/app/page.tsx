import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CustomerPage } from "@/components/customer-page";
import { Logo } from "@/components/logo";
import { ButtonLink, PageTitle } from "@/components/ui";
import { isStaffHere } from "@/features/auth/current-user";
import { currentSite } from "@/features/tenancy/current-site";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";

/** At a subdomain the tab names the business, not ChatNow, and ChatNow's own description is left out. */
export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  return found ? { title: found.workspace.name, description: null } : {};
}

// The root address of each site (#78): ChatNow's landing page, or at a subdomain the business's page (#141).
export default function Home() {
  return (
    <Suspense fallback={null}>
      <HomeOfThisSite />
    </Suspense>
  );
}

async function HomeOfThisSite() {
  // Which site depends on the request: render it per request, never at build time.
  await connection();
  return (await currentSite()).kind === "root" ? <LandingPage /> : <BusinessPage />;
}

/** What a customer sees at a business's subdomain. Its staff, once signed in, go to their inbox. */
async function BusinessPage() {
  const { workspace } = await requirePublicWorkspace();
  if (await isStaffHere()) redirect("/inbox");
  return (
    <CustomerPage title={workspace.name} centred>
      <p className="mt-4 text-lg text-muted md:text-xl">How can we help?</p>
      {/* The web form's address: "not found" until the form's own ticket (#144). */}
      <ButtonLink href="/contact" variant="primary" className="mt-8 min-w-50">
        Contact us
      </ButtonLink>
    </CustomerPage>
  );
}

function LandingPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <Logo />
      <PageTitle className="mt-8">ChatNow</PageTitle>
      <p className="mt-5 max-w-md text-lg text-muted">One shared inbox for every email, form and chat your customers send.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <ButtonLink href="/sign-up" variant="primary">
          Create your helpdesk
        </ButtonLink>
        <ButtonLink href="/sign-in" variant="outline">
          Sign in
        </ButtonLink>
      </div>
    </main>
  );
}
