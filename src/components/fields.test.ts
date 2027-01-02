// The shared form fields (#223, docs/DESIGN.md "Forms"): what a screen reader is told about each one's help and error, that
// two of the same field can share a page, that a field which can't be used is off, and that an error needs the answer it came from (#435).
// Their looks are on /components, where a browser test checks that an error goes once its field is changed.
import { createElement, type ComponentType, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmailField } from "./email-field";
import { FilesField } from "./files-field";
import { CheckboxField, DateField, Field, SelectField, TextAreaField } from "./fields";
import { PasswordField } from "./password-field";
import { PhoneField } from "./phone-field";
import { SubdomainField } from "./subdomain-field";
import { Switch } from "./switch";
import { TimezoneField } from "./timezone-field";

type Shared = { id?: string; hint?: string; error?: string; disabled?: boolean };

const nothing = () => {};
function draw<P extends object>(component: ComponentType<P>, props: P) {
  return function sample(shared: Shared) {
    return createElement(component, { ...props, ...shared });
  };
}

/** Every field, by the tag of the control that carries its help and error. */
const fields: [name: string, tag: string, field: (shared: Shared) => ReactElement][] = [
  ["Field", "input", draw(Field, { label: "Text", name: "text" })],
  ["TextAreaField", "textarea", draw(TextAreaField, { label: "Long text", name: "long" })],
  ["SelectField", "select", draw(SelectField, { label: "Dropdown", name: "choice", options: [{ value: "a", label: "A" }] })],
  [
    "PhoneField",
    "input",
    draw(PhoneField, { countries: [{ value: "GB", label: "United Kingdom (+44)", code: "+44" }], country: "GB", number: "" }),
  ],
  ["DateField", "input", draw(DateField, { label: "Date", name: "date" })],
  ["CheckboxField", "input", draw(CheckboxField, { label: "Checkbox", name: "tick" })],
  ["Switch", "input", draw(Switch, { label: "Switch", name: "switch", checked: true, onChange: nothing })],
  ["EmailField", "input", draw(EmailField, { label: "Email", defaultValue: "" })],
  ["PasswordField", "input", draw(PasswordField, { label: "New password", answer: undefined })],
  [
    "SubdomainField",
    "input",
    // Its error is the last submit's, about the subdomain sent.
    ({ error, ...shared }) =>
      createElement(SubdomainField, {
        ...{ label: "Subdomain", name: "subdomain", domain: "chatnow.help", value: "", onChange: nothing, check: async () => ({ error: null }) },
        ...shared,
        refused: { subdomain: "", error },
      }),
  ],
  ["TimezoneField", "select", draw(TimezoneField, { timezones: ["Europe/London"], value: "", onChange: nothing })],
];

const html = (...elements: ReactElement[]) => renderToStaticMarkup(createElement("div", null, ...elements));
const control = (page: string, tag: string) => page.match(new RegExp(`<${tag}\\b[^>]*>`))![0];
const attribute = (element: string, name: string) => element.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
const ids = (page: string) => [...page.matchAll(/ id="([^"]*)"/g)].map((match) => match[1]);
/** The words of the element with this ID. */
const wordsOf = (page: string, id: string) => {
  const [, tag, rest] = page.match(new RegExp(`<(\\w+) id="${id}"[^>]*>([\\s\\S]*)`))!;
  return rest.split(`</${tag}>`)[0].replace(/<[^>]*>/g, "");
};
const described = (page: string, tag: string) =>
  (attribute(control(page, tag), "aria-describedby")?.split(" ") ?? []).map((id) => wordsOf(page, id));

describe.each(fields)("%s", (name, tag, field) => {
  it("is described by its help", () => {
    const page = html(field({ id: "one", hint: "Some help" }));
    expect(described(page, tag)).toContain("Some help");
    expect(attribute(control(page, tag), "aria-invalid")).toBeUndefined();
  });

  it("is described by its error, which takes the help's place", () => {
    const page = html(field({ id: "one", hint: "Some help", error: "Some error" }));
    expect(described(page, tag)).toContain("Some error");
    expect(page).not.toContain("Some help");
    expect(attribute(control(page, tag), "aria-invalid")).toBe("true");
  });

  it("shares no ID with another one on the page", () => {
    for (const state of [{ hint: "Some help" }, { error: "Some error" }]) {
      const all = ids(html(field({ id: "one", ...state }), field({ id: "two", ...state })));
      expect(new Set(all).size).toBe(all.length);
    }
  });

  it("can't be used while it is unavailable", () => {
    const controls = (shared: Shared) => html(field({ id: "one", ...shared })).match(/<(?:input|select|textarea)\b[^>]*>/g)!;
    for (const each of controls({ disabled: true })) expect(each).toContain(' disabled=""');
    for (const each of controls({})) expect(each).not.toContain(' disabled=""');
  });
});

describe("the new password field", () => {
  it("keeps its rule list linked, beside its help or its error", () => {
    for (const message of [{ hint: "Some help" }, { error: "Some error" }]) {
      const texts = described(html(createElement(PasswordField, { label: "New password", id: "one", answer: undefined, ...message })), "input");
      expect(texts).toHaveLength(2);
      expect(texts[0]).toContain("At least 10 characters");
    }
  });
});

describe("the date field", () => {
  it("is the browser's own, and takes and gives YYYY-MM-DD", () => {
    const input = control(html(createElement(DateField, { label: "Date", name: "date", defaultValue: "2026-12-26" })), "input");
    expect(attribute(input, "type")).toBe("date");
    expect(attribute(input, "value")).toBe("2026-12-26");
  });
});

// npm run check fails on a form that forgets, as tsc refuses each line under a "@ts-expect-error" that has nothing wrong with it (#435).
describe("a field given an error", () => {
  const error = "Some error" as string | undefined;
  const answer = { error };
  const choices = { options: [{ value: "a", label: "A" }] };
  const phone = { countries: [{ value: "GB", label: "United Kingdom (+44)", code: "+44" }], country: "GB", number: "" };

  it("must be given the answer it came from", () => {
    const forgotten = [
      // @ts-expect-error -- no answer
      () => createElement(Field, { label: "Text", name: "text", error }),
      // @ts-expect-error -- no answer
      () => createElement(TextAreaField, { label: "Long text", name: "long", error }),
      // @ts-expect-error -- no answer
      () => createElement(SelectField, { label: "Dropdown", name: "choice", ...choices, error }),
      // @ts-expect-error -- no answer
      () => createElement(DateField, { label: "Date", name: "date", error }),
      // @ts-expect-error -- no answer
      () => createElement(CheckboxField, { label: "Checkbox", name: "tick", error }),
      // @ts-expect-error -- no answer
      () => createElement(Switch, { label: "Switch", name: "switch", checked: true, onChange: nothing, error }),
      // @ts-expect-error -- no answer
      () => createElement(PhoneField, { ...phone, error }),
      // @ts-expect-error -- no answer
      () => createElement(EmailField, { label: "Email", defaultValue: "", error }),
      // @ts-expect-error -- no answer
      () => createElement(PasswordField, { label: "New password", error }),
      // @ts-expect-error -- no answer
      () => createElement(TimezoneField, { timezones: ["Europe/London"], value: "", onChange: nothing, error }),
      // @ts-expect-error -- no answer
      () => createElement(FilesField, { label: "Files", hint: "", errorsOf: () => [], files: [], sending: false, onChange: nothing, errors: ["Some error"] }),
    ];
    expect(forgotten).toHaveLength(11);
  });

  it("can't be given the words themselves as the answer: the same ones sent again would stay hidden", () => {
    // @ts-expect-error -- words, not an answer
    const words = () => createElement(Field, { label: "Text", name: "text", error, answer: error });
    expect(words).toBeTypeOf("function");
  });

  it("shows it", () => {
    const page = html(createElement(Field, { label: "Text", name: "text", error, answer }));
    expect(described(page, "input")).toEqual(["Some error"]);
  });

  it("needs no answer without one", () => {
    expect(html(createElement(Field, { label: "Text", name: "text" }))).not.toContain("aria-invalid");
  });
});
