// The shared form (#455, docs/DESIGN.md "Forms"): a form that forgets the answer fails npm run check, as tsc refuses each line under a
// "@ts-expect-error" that has nothing wrong with it. A plain form fails it too: form.wrong.tsx. What the form does after a refusal needs a
// browser: the test of /components.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Form, FormPart } from "./form";

const nothing = () => {};

describe("the shared form", () => {
  it("must be given the answer its refusals come from, or be said to have none", () => {
    const forgotten = [
      // @ts-expect-error -- no answer
      () => createElement(Form, { action: nothing }),
      // @ts-expect-error -- no answer
      () => createElement(Form, { onSubmit: nothing }),
      // @ts-expect-error -- words, not an answer: the same ones sent again wouldn't move the cursor
      () => createElement(Form, { action: nothing, answer: "Enter a name" }),
      // @ts-expect-error -- no answer
      () => createElement(FormPart, {}),
    ];
    expect(forgotten).toHaveLength(4);
  });

  it("must say what sending it does", () => {
    // @ts-expect-error -- neither action nor onSubmit
    const idle = () => createElement(Form, { answer: undefined });
    expect(idle).toBeTypeOf("function");
  });

  it("leaves it to the app to say what is wrong, not to the browser's own bubbles", () => {
    expect(renderToStaticMarkup(createElement(Form, { action: nothing, answer: undefined }))).toMatch(/^<form\b[^>]* novalidate=""/i);
  });
});
