"use client";
import { useState, type ReactNode } from "react";

/**
 * What an error came from: the state that the form's action gave, or any object that is a new one for each answer. "as-typed": the error is worked
 * out again at every change and says what is wrong now, as Subdomain's does, so it stays.
 */
type Answer = object | undefined | "as-typed";

// The names are what tsc shows a form that leaves the answer out.
interface ErrorWithTheAnswerItCameFrom {
  /** Usually words; may hold a link too, e.g. "Another customer has that email." with the way to that customer. */
  error: ReactNode;
  /** The state the error is from. The field hides the error itself once it is changed, until there is another answer. */
  answer: Answer;
}
interface NoError {
  error?: undefined;
  answer?: undefined;
}

/** What a field takes for its error. A form that leaves out the answer fails the typecheck (#435), so it can't forget that a message goes when its field is changed. */
export type FieldErrorProps = NoError | ErrorWithTheAnswerItCameFrom;

/**
 * A field's error until the field is changed (docs/decisions.md 103). Every field that draws a FieldLayout gets its error through this and gives it
 * `listen`, which hears what is typed or picked. changed: for a change that `listen` can't hear, as the browser sends no event for it: a suggestion
 * filled in, or a file taken off.
 */
export function useFieldError<E extends ReactNode>({ error, answer }: { error: E; answer: Answer }) {
  const [changedSince, setChangedSince] = useState<Answer | null>(null);
  const changed = () => setChangedSince(answer);
  return {
    error: answer !== "as-typed" && changedSince === answer ? undefined : error,
    changed,
    /**
     * React's onChange misses a change back to what was there before the form was emptied, such as the same password filled in again by a
     * password manager, so onInput. But not for a list: drawn again between the two, it would go back to its old choice before its onChange.
     */
    listen: {
      onInput: ({ target }: { target: EventTarget }) => {
        if (!(target instanceof HTMLSelectElement)) changed();
      },
      onChange: changed,
    },
  };
}
