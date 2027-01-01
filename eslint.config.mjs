import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Workspace routing (#75): only src/features/workspaces opens a workspace database. Pages and actions call
  // requireWorkspace(), which opens the signed-in person's own, and customers' pages requirePublicWorkspace(), which
  // gives the subdomain's (#141). Elsewhere (tests aside) only types may be imported.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/db/**", "src/features/workspaces/**", "src/test/**", "src/**/*.test.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/db/workspaces", "**/db/workspaces", "@/db/workspaces.ts", "**/db/workspaces.ts"],
              allowTypeImports: true,
              message: "Reach a workspace database through requireWorkspace() in @/features/workspaces/require-workspace, or on a customer's page requirePublicWorkspace() in @/features/workspaces/public-workspace.",
            },
          ],
        },
      ],
    },
  },
  // Every form is the shared one (#455, docs/DESIGN.md "Forms"), so none has to remember where the cursor goes after a refusal, or to keep what was typed.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/components/form.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...["JSXOpeningElement[name.name='form']", "CallExpression:matches([callee.name='createElement'], [callee.property.name='createElement'])[arguments.0.value='form']", "ImportDeclaration[source.value='next/form']"].map((selector) => ({
          selector,
          message: "Use Form from @/components/form: after a refusal it puts the cursor in the first bad field and keeps what was typed.",
        })),
      ],
    },
  },
  // Forms that are wrong on purpose: an "eslint-disable" that silences nothing there means that the rule above has stopped working.
  { files: ["src/components/form.wrong.tsx"], linterOptions: { reportUnusedDisableDirectives: "error" } },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
