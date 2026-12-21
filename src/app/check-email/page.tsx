import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthCard, ButtonLink, linkClass, TextLink } from "@/components/ui";
import { signOutAction } from "@/features/auth/actions";
import { changeEmailOfferForRequest, holdingPageForRequest, resendStatusForRequest } from "@/features/auth/current-user";
import { supportEmail } from "@/features/auth/support-email";
import { ResendButton } from "./resend-button";

export const metadata: Metadata = { title: "Check your email · ChatNow" };

export default function CheckEmailPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  return (
    <Suspense fallback={null}>
      <CheckEmail searchParams={searchParams} />
    </Suspense>
  );
}

async function CheckEmail({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  const view = await holdingPageForRequest(email);
  if ("redirect" in view) redirect(view.redirect);
  // Offered only to the person the email is for: signed in, or in the browser that signed up.
  const resend = view.action === "sign-out" ? await resendStatusForRequest() : null;
  const change = view.action === "sign-out" ? await changeEmailOfferForRequest() : null;
  // For everyone on this page, signed in or not (D82). Read per request, so a new SUPPORT_EMAIL needs no new build.
  const support = supportEmail();
  return (
    <AuthCard title="Check your email">
      <p className="mb-1">We sent a link to</p>
      <p className="mb-4 font-semibold break-all">{view.email}</p>
      <p className="mb-6 text-muted">The link works for 24 hours.</p>
      {resend && (
        <ResendButton
          initial={resend.state === "wait" ? { state: "wait", until: resend.until.toISOString() } : { state: resend.state }}
        />
      )}
      {change?.state === "offered" && (
        <ButtonLink href="/change-email" variant="outline" className="mb-6 w-full">
          Change email address
        </ButtonLink>
      )}
      {change?.state === "used-up" && (
        <p className="mb-6 text-muted">You&apos;ve changed the address 3 times. To use another address, sign up again.</p>
      )}
      <p className="mb-6 text-muted">
        Need help? Email{" "}
        <a href={`mailto:${support}`} className={`${linkClass} break-all`}>
          {support}
        </a>
      </p>
      {view.action === "sign-out" ? (
        <form action={signOutAction}>
          <button type="submit" className={linkClass}>
            Sign out
          </button>
        </form>
      ) : (
        <TextLink href={view.signInHref}>Sign in to continue</TextLink>
      )}
    </AuthCard>
  );
}
