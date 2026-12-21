import { Logo } from "@/components/logo";
import { ButtonLink, PageTitle } from "@/components/ui";

export default function Home() {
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
