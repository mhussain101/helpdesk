// The browser tests' helpers (#459): one that two test files need is in one place, the driver of its screen. So no two files
// among the browser tests (the test files, the drivers and helpers.ts) define the same name at their top level.
import ts from "typescript";
import type { SourceFile } from "./test-scripts.mts";

/** "a, b and c" */
const inWords = new Intl.ListFormat("en-GB");

/** What is wrong, as one line per name; empty when no name is defined in two files. */
export function checkHelpers(files: SourceFile[]): string[] {
  const definedIn = new Map<string, string[]>();
  for (const source of files) {
    for (const name of topLevelNames(source)) definedIn.set(name, [...(definedIn.get(name) ?? []), source.file]);
  }
  return [...definedIn]
    .filter(([, where]) => where.length > 1)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(
      ([name, where]) =>
        `${name} is defined in ${inWords.format(where)}: put it in the screen's driver, or use the one that is there ` +
        '(docs/test-scripts/README.md, "Where a helper goes")',
    );
}

/** The functions, values and types that a file defines at its top level, each once. What it imports isn't among them. */
function topLevelNames({ file, text }: SourceFile): Set<string> {
  const names = ts.createSourceFile(file, text, ts.ScriptTarget.Latest).statements.flatMap((statement) => {
    if (ts.isVariableStatement(statement)) return statement.declarationList.declarations.flatMap(({ name }) => namesIn(name));
    const defines =
      ts.isFunctionDeclaration(statement) ||
      ts.isClassDeclaration(statement) ||
      ts.isTypeAliasDeclaration(statement) ||
      ts.isInterfaceDeclaration(statement) ||
      ts.isEnumDeclaration(statement);
    return defines && statement.name ? [statement.name.text] : [];
  });
  return new Set(names);
}

/** One name, or each of those in `const { a, b: [c] } = …`. */
const namesIn = (name: ts.BindingName): string[] =>
  ts.isIdentifier(name) ? [name.text] : name.elements.flatMap((element) => (ts.isOmittedExpression(element) ? [] : namesIn(element.name)));
