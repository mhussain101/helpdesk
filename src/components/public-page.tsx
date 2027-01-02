import Link from "next/link";
import type { ReactNode } from "react";
import { signOutCustomerAction } from "@/features/customer-logins/actions";
import { customerHere } from "@/features/customer-logins/current-customer";
import { addressDomain, deployment } from "@/features/tenancy/site";
import { CustomerMenu } from "./customer-menu";
import { backIcon, Icon } from "./icon";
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
 * line: a line of text under the title. login: a customer's sign-up and the like, with nothing on the right of the top bar.
 * back: the page that this one is under, a link above the title. longTitle: PageTitle's long.
 * centred: the title and content sit in the middle of the space between the bar and the footer.
 */
export function PublicPage({
  title,
  business,
  line,
  login = false,
  back,
  longTitle = false,
  centred = false,
  children,
}: {
  title: string;
  business?: string;
  line?: string;
  login?: boolean;
  back?: { href: string; label: string };
  longTitle?: boolean;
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
        {!login && <SignInOrMenu />}
      </header>
      <main className={`flex flex-1 flex-col items-center px-4 py-8 ${centred ? "justify-center text-center" : "md:py-14"}`}>
        {back && (
          <p className="mb-4 w-full max-w-115 text-sm">
            <Link href={back.href} className={`inline-flex min-h-11 items-center gap-1 ${linkClass}`}>
              <Icon path={backIcon} className="size-4.5" />
              {back.label}
            </Link>
          </p>
        )}
        <PageTitle long={longTitle} className="max-w-full text-center [overflow-wrap:anywhere]">{title}</PageTitle>
        {line && <p className="mt-3 max-w-85 text-center text-muted [overflow-wrap:anywhere]">{line}</p>}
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

/** On the right of the top bar (#479, DESIGN "The portal"): the customers' "Sign in" (#491), which leads agents on to theirs, or a signed-in customer's menu. */
async function SignInOrMenu() {
  const customer = await customerHere();
  if (customer) return <CustomerMenu name={customer.name} initials={customer.initials} email={customer.email} signOut={signOutCustomerAction} />;
  return (
    <ButtonLink href="/portal/sign-in" look="outline" size="app" className="ml-auto shrink-0">
      Sign in
    </ButtonLink>
  );
}
