import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Workspace routing (#75): only src/features/workspaces opens a workspace database. Pages and actions call
  // requireWorkspace(), which opens the signed-in person's own. Elsewhere (tests aside) only types may be imported.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/db/**", "src/features/workspaces/**", "src/**/*.test.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/db/workspaces", "**/db/workspaces", "@/db/workspaces.ts", "**/db/workspaces.ts"],
              allowTypeImports: true,
              message: "Reach a workspace database through requireWorkspace() in @/features/workspaces/require-workspace.",
            },
          ],
        },
      ],
    },
  },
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
