// One onboarding step (#77, baseline §1e): the centred "Set up your helpdesk" card with its progress bar, the
// step's question and form, and Sign out. A step after the first unfinished one sends the person back to that one;
// once onboarding is finished every step opens the inbox.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { AuthCard, linkClass } from "@/components/ui";
import { signOutAction } from "@/features/auth/actions";
import { requireVerifiedUser } from "@/features/auth/current-user";
import { getOnboarding, onboardingPath, TEAM_SIZES, type Onboarding, type Step } from "@/features/onboarding/onboarding";
import { getWorkspaceDirectory } from "@/features/workspaces/directory";
import { countryFromHeaders, phoneCountries, shownPhone } from "@/lib/phone";
import { NameForm, PhoneForm, TeamSizeForm } from "./forms";

/** The signed-in person's onboarding, and where to send them instead if this step isn't theirs to see yet. */
async function onboardingFor(step: Step): Promise<{ onboarding: Onboarding; redirectTo?: string }> {
  const person = await requireVerifiedUser();
  const onboarding = await getOnboarding({ db: await getDb(), workspaces: await getWorkspaceDirectory() }, person.id);
  if (!onboarding.next) return { onboarding, redirectTo: "/inbox" };
  const { steps, next } = onboarding;
  if (!steps.includes(step) || steps.indexOf(step) > steps.indexOf(next)) return { onboarding, redirectTo: onboardingPath(next) };
  return { onboarding };
}

/** /onboarding itself: the first unfinished step. */
export async function FirstUnfinishedStep(): Promise<null> {
  const { onboarding, redirectTo } = await onboardingFor("name");
  redirect(redirectTo ?? onboardingPath(onboarding.next!));
}

export async function OnboardingStep({ step }: { step: Step }) {
  const { onboarding, redirectTo } = await onboardingFor(step);
  if (redirectTo) redirect(redirectTo);
  const { steps, answers } = onboarding;
  const index = steps.indexOf(step);
  const back = index > 0 ? onboardingPath(steps[index - 1]) : undefined;

  let question: string;
  let form;
  if (step === "name") {
    question = "What's your name?";
    // Each form is keyed by its saved answers: Next.js keeps a page's state when it is shown again (Back), so a
    // form whose answers changed since must start afresh to show them.
    form = <NameForm key={`${answers.firstName}\n${answers.surname}`} firstName={answers.firstName} surname={answers.surname} />;
  } else if (step === "phone") {
    question = `Thanks, ${answers.firstName}. What's your phone number?`;
    const saved = answers.phone ? shownPhone(answers.phone) : null;
    form = (
      <PhoneForm
        key={answers.phone ?? ""}
        back={back!}
        countries={phoneCountries()}
        country={saved?.country ?? countryFromHeaders(await headers())}
        number={saved?.number ?? ""}
      />
    );
  } else {
    question = `How many people will answer customers at ${onboarding.workspaceName}?`;
    form = <TeamSizeForm key={answers.teamSize ?? ""} back={back!} sizes={TEAM_SIZES.map((size) => ({ ...size }))} chosen={answers.teamSize} />;
  }

  return (
    <AuthCard title="Set up your helpdesk">
      <Progress step={index + 1} of={steps.length} />
      <h2 className="mt-5 mb-5 font-display text-[22px] leading-tight font-bold text-ink [overflow-wrap:anywhere]">{question}</h2>
      {form}
      <form action={signOutAction} className="mt-6 text-sm">
        <button type="submit" className={linkClass}>
          Sign out
        </button>
      </form>
    </AuthCard>
  );
}

function Progress({ step, of }: { step: number; of: number }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[13px] text-muted">
        Step {step} of {of}
      </p>
      <div
        role="progressbar"
        aria-label="Setup progress"
        aria-valuemin={1}
        aria-valuemax={of}
        aria-valuenow={step}
        aria-valuetext={`Step ${step} of ${of}`}
        className="h-1.5 overflow-hidden rounded-full bg-line"
      >
        <div className="h-full rounded-full bg-muted" style={{ width: `${(step / of) * 100}%` }} />
      </div>
    </div>
  );
}
