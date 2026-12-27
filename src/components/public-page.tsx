import Link from "next/link";
import type { ReactNode } from "react";
import { addressDomain } from "@/features/auth/address-availability";
import { deployment } from "@/features/tenancy/site";
import { ButtonLink, linkClass, PageTitle } from "./ui";

/** ChatNow's own site. A preview's root address is the remembered workspace's page, so there it is the live one. */
function chatNowUrl(): string {
  const here = deployment();
  return here.preview ? `https://${addressDomain()}` : new URL(here.rootUrl).origin;
}

/**
 * The frame of every page a customer sees at a business's subdomain (#141, DESIGN "What customers see"): the top bar,
 * the centred page title, the page's content, then "Powered by ChatNow".
 * business: its name in the top bar, a link to its page; left out on that page itself, where the name is the title.
 * centred: the title and content sit in the middle of the space between the bar and the footer.
 */
export function PublicPage({
  title,
  business,
  centred = false,
  children,
}: {
  title: string;
  business?: string;
  centred?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <header className="flex items-center justify-between gap-4 px-4 py-3 md:px-6 md:py-4">
        {business && (
          <Link
            href="/"
            className="flex min-h-11 min-w-0 items-center rounded-sm font-semibold text-ink [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
          >
            {business}
          </Link>
        )}
        <ButtonLink href="/sign-in" look="outline" size="app" className="ml-auto shrink-0">
          Sign in
        </ButtonLink>
      </header>
      <main className={`flex flex-1 flex-col items-center px-4 py-8 ${centred ? "justify-center text-center" : "md:py-14"}`}>
        <PageTitle className="max-w-full text-center [overflow-wrap:anywhere]">{title}</PageTitle>
        {children}
      </main>
      <footer className="px-4 py-3 md:py-6 text-center text-[13px] text-muted">
        Powered by{" "}
        <a href={chatNowUrl()} className={`${linkClass} inline-block py-3.5 md:py-1`}>
          ChatNow
        </a>
      </footer>
    </>
  );
}
