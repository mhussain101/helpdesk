import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Workspace routing (#75): only src/features/workspaces opens a workspace database. Pages and actions call
// requireWorkspace(), which opens the signed-in person's own, and customers' pages requirePublicWorkspace(), which
// gives the subdomain's (#141). Elsewhere (tests aside) only types may be imported.
const workspaceDatabases = {
  group: ["@/db/workspaces", "**/db/workspaces", "@/db/workspaces.ts", "**/db/workspaces.ts"],
  allowTypeImports: true,
  message: "Reach a workspace database through requireWorkspace() in @/features/workspaces/require-workspace, or on a customer's page requirePublicWorkspace() in @/features/workspaces/public-workspace.",
};

// Handing over an email (#465, spec #457): only ChatNow email and customer email do, so that no email misses its tries, its mark or its count.
// Elsewhere (tests aside) only types may be imported, and what reads from the mail service without handing it an email.
const USE_THE_MODULE =
  "Send an email of ChatNow's own through ChatNow email, liveChatNowMail() in @/features/chatnow-email/live, and one to a customer through customer email, @/features/customer-email/customer-email. They do the tries, the mark and the count.";
const handingOver = [
  { regex: "(^|/)(mailer|hand-over)(\\.ts)?$", allowTypeImports: true, message: USE_THE_MODULE },
  { regex: "(^|/)mail-service(\\.ts)?$", allowTypeImports: true, allowImportNames: ["mailDomains", "readWebhook"], message: USE_THE_MODULE },
];

const TESTS = ["src/test/**", "src/**/*.test.ts", "scripts/**/*.test.mts"];
const OPEN_WORKSPACE_DATABASES = ["src/db/**", "src/features/workspaces/**"];
const HAND_OVER_EMAILS = [
  "src/features/chatnow-email/**",
  "src/features/customer-email/**",
  // The mail code itself. domain-service.ts asks mail-service.ts which service is in use.
  "src/lib/{mailer,hand-over,mail-service,domain-service}.ts",
];

// Every form is the shared one (#455, docs/DESIGN.md "Forms"), so none has to remember where the cursor goes after a refusal, or to keep what was typed.
const plainForms = ["JSXOpeningElement[name.name='form']", "CallExpression:matches([callee.name='createElement'], [callee.property.name='createElement'])[arguments.0.value='form']", "ImportDeclaration[source.value='next/form']"].map((selector) => ({
  selector,
  message: "Use Form from @/components/form: after a refusal it puts the cursor in the first bad field and keeps what was typed.",
}));
// The rule on imports doesn't see await import(…), which nobody needs for these (#465).
const laterHandOver = { selector: "ImportExpression[source.value=/\\b(mailer|hand-over|mail-service)(\\.ts)?$/]", message: USE_THE_MODULE };
// A test never empties tables itself (#472): a list of them misses the next table. Only the SQL statement, as sql`…` or as text given to
// what runs it. A delete() of one table in the middle of a test is right, and can't be told from one that isn't.
const TRUNCATE = "/(^|;)\\s*truncate\\s/i";
const RUNS_SQL = "CallExpression[callee.property.name=/^(raw|execute|query|exec)$/]";
const tableLists = [
  "TaggedTemplateExpression[tag.name='sql'] > TemplateLiteral > TemplateElement[value.raw=" + TRUNCATE + "]",
  RUNS_SQL + " > TemplateLiteral.arguments > TemplateElement[value.raw=" + TRUNCATE + "]",
  RUNS_SQL + " > Literal.arguments[value=" + TRUNCATE + "]",
].map((selector) => ({
  selector,
  message: "Use cleanAcmeEachTest() from @/test/acme, or cleanAcme() in the middle of a test: it empties every table of the schema, so a new one is never missed.",
}));

const refuseImports = (...patterns) => ({ "@typescript-eslint/no-restricted-imports": ["error", { patterns }] });
const refuseSyntax = (...refused) => ({ "no-restricted-syntax": ["error", ...refused] });

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // The rule keeps one set of options for each file, the last that matches. So every file gets both restrictions, and then the few that
  // may do one of the two get the other alone. No file may do both.
  { files: ["src/**/*.{ts,tsx}"], ignores: TESTS, rules: refuseImports(workspaceDatabases, ...handingOver) },
  { files: OPEN_WORKSPACE_DATABASES, ignores: TESTS, rules: refuseImports(...handingOver) },
  { files: HAND_OVER_EMAILS, ignores: TESTS, rules: refuseImports(workspaceDatabases) },
  // Scripts open databases themselves, and email nobody.
  { files: ["scripts/**/*.mts"], ignores: TESTS, rules: refuseImports(...handingOver) },
  // This rule too keeps one set of options a file, the last that matches, so a test's has what every file's has.
  { files: ["src/**/*.{ts,tsx}"], ignores: ["src/components/form.tsx"], rules: refuseSyntax(...plainForms, laterHandOver) },
  { files: ["src/**/*.test.ts", "src/**/*.wrong.{ts,tsx}"], rules: refuseSyntax(...plainForms, laterHandOver, ...tableLists) },
  { files: ["scripts/**/*.test.mts"], rules: refuseSyntax(...tableLists) },
  // Code that is wrong on purpose (forms, imports that go round a module, and table lists): an "eslint-disable" that silences nothing there means that a rule
  // above has stopped working.
  { files: ["src/**/*.wrong.{ts,tsx}"], linterOptions: { reportUnusedDisableDirectives: "error" } },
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
