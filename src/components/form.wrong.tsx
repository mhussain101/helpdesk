// Wrong on purpose (#455): plain forms, each of which the lint rule in eslint.config.mjs has to refuse. ESLint reports an "eslint-disable" line that
// has nothing to silence as an error here, so a rule that stops working fails npm run check. Nothing uses this file.
import React, { createElement } from "react";
// eslint-disable-next-line no-restricted-syntax -- a form that isn't ours
import NextForm from "next/form";

export const plainForms = [
  // eslint-disable-next-line no-restricted-syntax -- a plain form
  <form key="element" />,
  // eslint-disable-next-line no-restricted-syntax -- a plain form, written without JSX
  createElement("form", { key: "call" }),
  // eslint-disable-next-line no-restricted-syntax -- the same, called on React
  React.createElement("form", { key: "member" }),
  <NextForm key="next" action="/" />,
];
