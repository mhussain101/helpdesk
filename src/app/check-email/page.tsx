import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Form } from "@/components/form";
import { AuthCard, ButtonLink, linkClass, Notice, TextLink } from "@/components/ui";
import { signOutAction } from "@/features/auth/actions";
import { changeEmailOfferForRequest, emailBouncedForRequest, holdingPageForRequest, resendStatusForRequest } from "@/features/auth/current-user";
import { supportEmail } from "@/features/auth/support-email";
import { BounceWatch } from "./bounce-watch";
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
  // Said to nobody else, as it is news of someone's email (#274).
  const bounced = view.action === "sign-out" && (await emailBouncedForRequest());
  // For everyone on this page, signed in or not (D82). Read per request, so a new SUPPORT_EMAIL needs no new build.
  const support = supportEmail();
  return (
    <AuthCard title="Check your email">
      {bounced ? (
        <Notice tone="danger" role="alert">
          Our email to <span className="font-semibold break-all">{view.email}</span> couldn&apos;t be delivered.
          {change?.state === "offered" && " Check the address is right, or use a different one."}
        </Notice>
      ) : (
        <>
          <p className="mb-1">We sent a link to</p>
          <p className="mb-4 font-semibold break-all">{view.email}</p>
          <p className="mb-6 text-muted">The link works for 24 hours.</p>
        </>
      )}
      {resend && !bounced && <BounceWatch key={resend.state === "wait" ? resend.until.toISOString() : ""} />}
      {/* After a bounce the 3-emails line goes: it says to look in the spam folder. */}
      {resend && !(bounced && resend.state === "limit") && (
        <ResendButton
          bounced={bounced}
          initial={resend.state === "wait" ? { state: "wait", until: resend.until.toISOString() } : { state: resend.state }}
        />
      )}
      {change?.state === "offered" && (
        <ButtonLink href="/change-email" look="outline" className="mb-6 w-full">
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
        <Form action={signOutAction} answer="no-refusals">
          <button type="submit" className={linkClass}>
            Sign out
          </button>
        </Form>
      ) : (
        <TextLink href={view.signInHref}>Sign in to continue</TextLink>
      )}
    </AuthCard>
  );
}
