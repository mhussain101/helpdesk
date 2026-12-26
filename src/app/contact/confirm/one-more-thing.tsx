"use client";
// "One more thing" (#146, docs/DESIGN.md "What customers see"): a second card under "Request sent", asking a customer
// with no phone number for one. No thanks only takes the card away: opening the link again brings it back.
import { useActionState, useState } from "react";
import { PhoneField, type PhoneCountry } from "@/components/phone-field";
import { Card, Notice, SubmitButton, textButtonClass } from "@/components/ui";
import { saveRequestPhoneAction, type RequestPhoneState } from "@/features/web-form/actions";

/**
 * ask: whether they have no number yet. Drawn without it too, for the thanks: a press before the page's script has
 * loaded saves the number and loads the page again, which by then no longer asks.
 */
export function OneMoreThing({ ask, token, countries, country }: { ask: boolean; token: string; countries: PhoneCountry[]; country: string }) {
  const [state, formAction, pending] = useActionState(saveRequestPhoneAction, {
    values: { country, number: "" },
  } satisfies RequestPhoneState);
  const [declined, setDeclined] = useState(false);
  return (
    <>
      {ask && !declined && !state.done && (
        <Card className="mt-4">
          <h2 className="mb-4 text-xl leading-tight font-bold">One more thing</h2>
          <form action={formAction} className="flex flex-col gap-5" noValidate>
            {/* Not bound to the action: a bound one never finishes drawing the page after a press before its script has loaded. */}
            <input type="hidden" name="token" value={token} />
            <PhoneField
              optional
              countries={countries}
              country={state.values.country}
              number={state.values.number}
              error={state.error}
              hint="In case our emails don't reach you, we'll call or message you instead."
            />
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <SubmitButton pending={pending} busyLabel="Saving">
                  Save number
                </SubmitButton>
              </div>
              <button type="button" onClick={() => setDeclined(true)} className={`${textButtonClass} shrink-0`}>
                No thanks
              </button>
            </div>
          </form>
        </Card>
      )}
      {/* Always on the page, so a screen reader hears the thanks. */}
      <div role="status" className="mt-4 w-full max-w-115">
        {state.done === "saved" && <Notice tone="success">Thanks, we&apos;ve saved your number.</Notice>}
      </div>
    </>
  );
}
