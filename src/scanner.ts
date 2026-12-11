import ts from "typescript";
import { docsLinks, seeDocs } from "./docs-links.ts";
import { firstThatWorks, inStringMessage, isFirstThatWorks } from "./first-that-works.ts";
import type { StyleObject } from "./types.ts";

export type ScanInput = {
  source: string;
  // The file's path relative to the Vite root, such as "src/App.tsx". Results and errors use it.
  file: string;
  // The modules a style may import from, keyed by the path resolveImport returns, with their real exports.
  // The plugin passes the Design Engine's index, for `theme`, and every style module.
  modules: Record<string, Record<string, unknown>>;
  // Turns an import specifier into a path in the same form as the `modules` keys, or undefined for a package.
  resolveImport: (specifier: string, importer: string) => string | undefined;
  // The app's theme file, in the same form as the `modules` keys, such as "src/design-engine/styles/theme.ts".
  // The plugin loads it so files inside the Design Engine can import `theme` from it. Styles can't read its other
  // exports.
  themeFile: string;
};

export type ScannedStyle = {
  style: StyleObject;
  line: number;
  column: number;
};

export type ScanResult = {
  styles: ScannedStyle[];
  errors: string[];
};

// A value only known at runtime, such as a prop or a signal. `node` is the expression it depends on. `fromProp`
// is true for a function parameter and anything read from one, such as `props.cssOverrides`.
class Dynamic {
  readonly node: ts.Node;
  readonly fromProp: boolean;
  constructor(node: ts.Node, fromProp = false) {
    this.node = node;
    this.fromProp = fromProp;
  }
}

// A value the scanner already reported an error for. Anything built from it is dropped without a second error.
class Reported {}

// Where a name gets its value. A const has its declaration, and the keys a destructuring pattern reads from it.
// An import has its specifier, and the export it reads, or no export for `import * as`. A parameter, and a
// runtime name such as a `let` or a loop variable, only have values at runtime.
type Binding =
  | { kind: "const"; declaration: ts.VariableDeclaration; path: string[] }
  | { kind: "import"; specifier: string; exportName?: string }
  | { kind: "parameter" }
  | { kind: "runtime" };

// One entry of an object literal, in source order. A spread has no key.
type ObjectEntry = { key?: string; values: unknown[] };

// The package's own name. firstThatWorks() imported from it runs at build time.
const packageName = "@thega/design-engine";

// Reads every css() call and cssOverrides attribute in a file and returns the style objects they can pass, with
// where each one is written.
export function scanFile({ source, file, modules, resolveImport, themeFile }: ScanInput): ScanResult {
  const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, scriptKind(file));
  const styles: ScannedStyle[] = [];
  const errors: string[] = [];
  // Each const is evaluated once, however many calls use it.
  const constValues = new Map<ts.VariableDeclaration, unknown[]>();
  const { cssNames, namespaceNames } = cssImportNames(sourceFile);
  // The plugin loads every style module into `modules`, and its exports become classes without a css() call.
  const isStyleModule = file in modules;

  function position(node: ts.Node): { line: number; column: number } {
    const { line, character } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
    return { line: line + 1, column: character + 1 };
  }

  // Formats an error as a heading, the file and position, the source text, and the lines that explain it.
  function report(heading: string, node: ts.Node, ...lines: string[]): Reported {
    const { line, column } = position(node);
    const text = node.getText(sourceFile).replace(/\s*\n\s*/g, " ");
    errors.push([`design-engine: ${heading}`, `  ${file}:${line}:${column}`, `  ${text}`, ...lines.map((l) => `  ${l}`)].join("\n"));
    return new Reported();
  }

  // Returns every value the expression can have. A ternary has both branches, and `a && b` has b and false.
  function evaluate(node: ts.Expression): unknown[] {
    if (
      ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node)
      || ts.isNonNullExpression(node) || ts.isTypeAssertionExpression(node)
    ) {
      return evaluate(node.expression);
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text];
    // Style values are strings, so a number is only a lookup key, as in `theme.sizes[2]`.
    if (ts.isNumericLiteral(node)) return [Number(node.text)];
    // css() takes null and false as arguments, as in `props.on ? styles : null`, and skips them.
    if (node.kind === ts.SyntaxKind.NullKeyword) return [null];
    if (node.kind === ts.SyntaxKind.FalseKeyword) return [false];
    if (ts.isTemplateExpression(node)) return evaluateTemplate(node);
    if (ts.isConditionalExpression(node)) return [...evaluate(node.whenTrue), ...evaluate(node.whenFalse)];
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      return [...evaluate(node.right), false];
    }
    // `a || b` and `a ?? b` can be either side, such as `props.cssOverrides ?? { color: "red" }`.
    if (
      ts.isBinaryExpression(node)
      && (node.operatorToken.kind === ts.SyntaxKind.BarBarToken || node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)
    ) {
      return [...evaluate(node.left), ...evaluate(node.right)];
    }
    if (ts.isObjectLiteralExpression(node)) return evaluateObject(node);
    if (ts.isIdentifier(node)) return evaluateIdentifier(node);
    if (ts.isPropertyAccessExpression(node)) {
      return evaluate(node.expression).map((obj) => isUnresolved(obj) ? readFrom(obj, node) : property(obj, node.name.text));
    }
    if (ts.isElementAccessExpression(node)) return evaluateLookup(node);
    if (ts.isCallExpression(node) && isFirstThatWorksCall(node)) return evaluateFirstThatWorks(node);
    if (ts.isCallExpression(node) && isPropsHelper(node)) {
      return [new Dynamic(node, node.arguments.some((argument) => isFromProps(argument)))];
    }
    return [new Dynamic(node)];
  }

  // Solid's merge() and omit() return a live view of the objects passed in, so a result built from props is props
  // too, as in `const p = merge({ size: "md" }, props)`.
  function isPropsHelper(node: ts.CallExpression): boolean {
    if (!ts.isIdentifier(node.expression)) return false;
    const binding = findBinding(node.expression);
    return binding?.kind === "import" && binding.specifier === "solid-js"
      && (binding.exportName === "merge" || binding.exportName === "omit");
  }

  // A call of the package's firstThatWorks(), by any name it's imported as, or through a namespace import.
  function isFirstThatWorksCall(node: ts.CallExpression): boolean {
    const callee = node.expression;
    if (ts.isIdentifier(callee)) {
      const binding = findBinding(callee);
      return binding?.kind === "import" && binding.specifier === packageName && binding.exportName === "firstThatWorks";
    }
    if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== "firstThatWorks" || !ts.isIdentifier(callee.expression)) {
      return false;
    }
    const binding = findBinding(callee.expression);
    return binding?.kind === "import" && binding.specifier === packageName && binding.exportName === undefined;
  }

  // Runs firstThatWorks() at build time, once for every combination of its arguments' values, as evaluateTemplate()
  // does for a template. An argument only known at runtime makes the whole value a runtime value, so the style value
  // reports it. A call that throws, such as one with a single value, is reported here, with the message it throws.
  function evaluateFirstThatWorks(node: ts.CallExpression): unknown[] {
    let combinations: unknown[][] = [[]];
    for (const argument of node.arguments) {
      const values = evaluate(argument);
      const unresolved = values.find(isUnresolved);
      if (unresolved) return [unresolved];
      combinations = combinations.flatMap((before) => values.map((value) => [...before, value]));
    }
    try {
      return combinations.map((values) => firstThatWorks(...(values as [string, string])));
    }
    catch (error) {
      return [report(
        "fix this firstThatWorks() call",
        node,
        (error as Error).message.replace(/^design-engine: /, ""),
        seeDocs(docsLinks.valueFallbacks),
      )];
    }
  }

  // Whether an expression reads from a function parameter. It checks the source without evaluating it, so the
  // other arguments of merge(), such as an event handler in the defaults, don't report errors.
  function isFromProps(node: ts.Expression, seen = new Set<ts.VariableDeclaration>()): boolean {
    if (
      ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node)
      || ts.isNonNullExpression(node) || ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)
    ) {
      return isFromProps(node.expression, seen);
    }
    if (ts.isCallExpression(node)) return isPropsHelper(node) && node.arguments.some((a) => isFromProps(a, seen));
    if (!ts.isIdentifier(node)) return false;
    const binding = findBinding(node);
    if (binding?.kind === "parameter") return true;
    // Follows a const such as `const local = omit(props, "size")`. `seen` ends a const that refers to itself.
    if (binding?.kind !== "const" || !binding.declaration.initializer || seen.has(binding.declaration)) return false;
    seen.add(binding.declaration);
    return isFromProps(binding.declaration.initializer, seen);
  }

  // Builds the string for every combination of span values. Templates in styles rarely have more than one value
  // per span, so the count stays small.
  function evaluateTemplate(node: ts.TemplateExpression): unknown[] {
    let results: unknown[] = [node.head.text];
    for (const span of node.templateSpans) {
      const values = evaluate(span.expression);
      const unresolved = values.find(isUnresolved);
      if (unresolved) return [unresolved];
      // A fallback holds several values, so it can't be part of one string.
      const fallback = values.find(isFirstThatWorks);
      if (fallback) return [report("fix this template string", node, inStringMessage(fallback), seeDocs(docsLinks.valueFallbacks))];
      results = results.flatMap((prefix) => values.map((value) => `${prefix}${value}${span.literal.text}`));
    }
    return results;
  }

  // A key that is only known at runtime, such as `btnVariantStyles[props.variant]`, gives every value of the object.
  function evaluateLookup(node: ts.ElementAccessExpression): unknown[] {
    const keys = evaluate(node.argumentExpression);
    if (keys.some((key) => key instanceof Reported)) return [new Reported()];
    const dynamicKey = keys.some((key) => key instanceof Dynamic);
    return evaluate(node.expression).flatMap((obj) => {
      if (isUnresolved(obj)) return [readFrom(obj, node)];
      if (dynamicKey) return isPlainObject(obj) ? Object.values(obj) : [undefined];
      return keys.map((key) => property(obj, String(key)));
    });
  }

  function evaluateIdentifier(node: ts.Identifier): unknown[] {
    if (node.text === "undefined") return [undefined];
    const binding = findBinding(node);
    if (!binding || binding.kind === "runtime") return [new Dynamic(node)];
    if (binding.kind === "parameter") return [new Dynamic(node, true)];
    if (binding.kind === "import") return [evaluateImport(node, binding)];
    let values = constValues.get(binding.declaration);
    if (!values) {
      // Marks the const while it's evaluated, so a const that refers to itself ends instead of looping.
      constValues.set(binding.declaration, [new Dynamic(node)]);
      values = binding.declaration.initializer ? evaluate(binding.declaration.initializer) : [undefined];
      constValues.set(binding.declaration, values);
    }
    return values.map((value) => binding.path.reduce((obj, key) => isUnresolved(obj) ? obj : property(obj, key), value));
  }

  // Only the modules in `modules` have values at build time: the Design Engine and the style modules.
  function evaluateImport(node: ts.Identifier, { specifier, exportName }: Extract<Binding, { kind: "import" }>): unknown {
    const path = resolveImport(specifier, file);
    const exports = path === undefined ? undefined : modules[path];
    if (!exports) {
      return report(
        "move this style to a `.styles.ts` file",
        node,
        `${node.text} is imported from "${specifier}", which is not a style module.`,
        "The build can only read styles from style modules and theme from the Design Engine.",
        seeDocs(docsLinks.notStyleModule),
      );
    }
    // A style module's imports from theme.ts were checked where they are written, so this doesn't report twice.
    if (path === themeFile && exportName !== "theme") {
      return isStyleModule ? new Reported() : reportThemeImport(node, specifier, exportName);
    }
    return exportName === undefined ? exports : property(exports, exportName);
  }

  // theme.ts also exports the raw colors, such as palette and the color modes. A class built from a raw color
  // keeps that color in dark mode, so a style can only read `theme`. A namespace import fails too, because it
  // reaches every export.
  function reportThemeImport(node: ts.Identifier, specifier: string, exportName: string | undefined): Reported {
    const read = exportName === undefined ? "every export" : `\`${exportName}\``;
    return report(
      "use a color token from `theme.colors`",
      node,
      `${node.text} reads ${read} from "${specifier}", and styles can only read \`theme\` from theme.ts.`,
      "Fix: use a token such as `theme.colors.textColor`, which changes with the color mode.",
      seeDocs(docsLinks.nonThemeImport),
    );
  }

  // The plugin reads a style module's exports without a css() call, so the scan of its css() calls can't see a
  // raw color it exports. Each import from theme.ts other than `theme` fails where it is written instead.
  function checkThemeImports(): void {
    for (const statement of sourceFile.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
      const specifier = statement.moduleSpecifier.text;
      if (resolveImport(specifier, file) !== themeFile) continue;
      for (const { name, exportName } of importedNames(statement)) {
        if (exportName !== "theme") reportThemeImport(name, specifier, exportName);
      }
    }
  }

  // Finds what the identifier refers to, from the innermost scope out, so a parameter, a `let`, a loop or catch
  // variable, or a function with the same name hides a const further out. Returns undefined for a global.
  function findBinding(node: ts.Identifier): Binding | undefined {
    const name = node.text;
    for (let scope: ts.Node | undefined = node.parent; scope; scope = scope.parent) {
      if (ts.isFunctionLike(scope) && scope.parameters.some((p) => bindingPath(p.name, name))) return { kind: "parameter" };
      if (
        (ts.isForStatement(scope) || ts.isForOfStatement(scope) || ts.isForInStatement(scope))
        && scope.initializer && ts.isVariableDeclarationList(scope.initializer)
        && scope.initializer.declarations.some((d) => bindingPath(d.name, name))
      ) {
        return { kind: "runtime" };
      }
      if (ts.isCatchClause(scope) && scope.variableDeclaration && bindingPath(scope.variableDeclaration.name, name)) {
        return { kind: "runtime" };
      }
      if (!ts.isBlock(scope) && !ts.isSourceFile(scope) && !ts.isModuleBlock(scope)) continue;
      for (const statement of scope.statements) {
        if (ts.isImportDeclaration(statement)) {
          const binding = importBinding(statement, name);
          if (binding) return binding;
          continue;
        }
        if (ts.isFunctionDeclaration(statement) && statement.name?.text === name) return { kind: "runtime" };
        if (!ts.isVariableStatement(statement)) continue;
        const isConst = (statement.declarationList.flags & ts.NodeFlags.Const) !== 0;
        for (const declaration of statement.declarationList.declarations) {
          const path = bindingPath(declaration.name, name);
          if (path) return isConst ? { kind: "const", declaration, path } : { kind: "runtime" };
        }
      }
    }
    return undefined;
  }

  // Builds as many objects as the entry with the most values has. Object i takes value i of each entry, or its
  // last value when it has fewer. Every value of every entry lands in at least one object, so every class is
  // generated, without building every combination.
  function evaluateObject(node: ts.ObjectLiteralExpression): Record<string, unknown>[] {
    const entries: ObjectEntry[] = [];
    for (const element of node.properties) {
      // The builder reads a key as written, so a computed key such as `[prop]` would reach it as the text "[prop]".
      if (ts.isPropertyAssignment(element) && ts.isComputedPropertyName(element.name)) {
        report(
          "use a plain key in a style object",
          element,
          `The key ${element.name.getText(sourceFile)} is computed, and the build only reads keys that are written out.`,
          "Fix: write the key out, or choose between whole style objects with a lookup object.",
          seeDocs(docsLinks.computedKey),
        );
      }
      else if (ts.isPropertyAssignment(element)) {
        entries.push({ key: propertyKey(element.name), values: styleValues(element, evaluate(element.initializer)) });
      }
      else if (ts.isShorthandPropertyAssignment(element)) {
        entries.push({ key: element.name.text, values: styleValues(element, evaluate(element.name)) });
      }
      else if (ts.isSpreadAssignment(element)) {
        entries.push({ values: wholeStyles(element, element.expression) });
      }
    }
    const count = Math.max(1, ...entries.map(({ values }) => values.length));
    return Array.from({ length: count }, (_, i) => {
      const obj: Record<string, unknown> = {};
      for (const { key, values } of entries) {
        const value = values[Math.min(i, values.length - 1)];
        if (key === undefined) {
          // A spread prop, such as `...props.cssOverrides`, adds nothing here, as it does in a css() argument.
          if (isKnownObject(value)) Object.assign(obj, value);
        }
        // css() skips undefined and null, and `cond && style` leaves false when the condition is false.
        else if (value !== undefined && value !== null && value !== false && !isUnresolved(value)) {
          obj[key] = value;
        }
      }
      return obj;
    });
  }

  // A value inside a style object must be known at build time, or its class would have no rule.
  function styleValues(property: ts.ObjectLiteralElementLike, values: unknown[]): unknown[] {
    const dynamic = values.find((value) => value instanceof Dynamic);
    if (!dynamic) return values;
    const reported = report(
      "can't resolve a style value at build time",
      property,
      `The value depends on ${dynamic.node.getText(sourceFile)}, which is only known at runtime.`,
      "Fix: use a CSS variable set in `style`, or a lookup object.",
      seeDocs(docsLinks.runtimeValue),
    );
    return values.map((value) => value instanceof Dynamic ? reported : value);
  }

  function propertyKey(name: ts.PropertyName): string {
    if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) return name.text;
    return name.getText(sourceFile);
  }

  // Returns every value a whole style object can be, in a css() argument, a spread, or a cssOverrides attribute.
  // A whole style from a prop, such as `props.cssOverrides`, is allowed: the scan of the file where a parent
  // writes the attribute generates its classes. A whole style from anything else, such as a helper call or a
  // signal, has no file that writes it, so it fails.
  function wholeStyles(reportAt: ts.Node, expression: ts.Expression): unknown[] {
    const values = evaluate(expression);
    const dynamic = values.find((value) => value instanceof Dynamic && !value.fromProp);
    if (!(dynamic instanceof Dynamic)) return values;
    const reported = report(
      "can't resolve a style at build time",
      reportAt,
      `The style depends on ${dynamic.node.getText(sourceFile)}, which is only known at runtime.`,
      "Fix: write the style object in this file, or take it as a prop such as `cssOverrides`.",
      seeDocs(docsLinks.runtimeWholeStyle),
    );
    return values.map((value) => value instanceof Dynamic && !value.fromProp ? reported : value);
  }

  // Adds each object an argument can be. css() skips the falsy ones.
  function addStyles(argument: ts.Expression): void {
    for (const value of wholeStyles(argument, argument)) {
      if (isKnownObject(value)) styles.push({ style: value as StyleObject, ...position(argument) });
    }
  }

  function isCSSCall(node: ts.CallExpression): boolean {
    const callee = node.expression;
    if (ts.isIdentifier(callee)) return cssNames.has(callee.text);
    return ts.isPropertyAccessExpression(callee) && callee.name.text === "css"
      && ts.isIdentifier(callee.expression) && namespaceNames.has(callee.expression.text);
  }

  function visit(node: ts.Node): void {
    if (ts.isCallExpression(node) && isCSSCall(node)) {
      for (const argument of node.arguments) addStyles(argument);
    }
    // The component that receives the attribute passes it to css(), but the scan of this file generates its
    // classes, because this is where its values are written.
    if (
      ts.isJsxAttribute(node) && node.name.getText(sourceFile) === "cssOverrides"
      && node.initializer && ts.isJsxExpression(node.initializer) && node.initializer.expression
    ) {
      addStyles(node.initializer.expression);
    }
    ts.forEachChild(node, visit);
  }
  if (isStyleModule) checkThemeImports();
  visit(sourceFile);

  return { styles, errors };
}

// The names a file calls css() by: `css`, any name it imports css as, such as `import { css as cx }`, and the
// namespace imports it could call `engine.css()` through.
function cssImportNames(sourceFile: ts.SourceFile): { cssNames: Set<string>; namespaceNames: Set<string> } {
  const cssNames = new Set(["css"]);
  const namespaceNames = new Set<string>();
  for (const statement of sourceFile.statements) {
    const bindings = ts.isImportDeclaration(statement) ? statement.importClause?.namedBindings : undefined;
    if (bindings && ts.isNamespaceImport(bindings)) namespaceNames.add(bindings.name.text);
    if (bindings && ts.isNamedImports(bindings)) {
      for (const element of bindings.elements) {
        if ((element.propertyName ?? element.name).text === "css") cssNames.add(element.name.text);
      }
    }
  }
  return { cssNames, namespaceNames };
}

// Returns the binding an import declaration makes for `name`, if it makes one.
function importBinding(statement: ts.ImportDeclaration, name: string): Binding | undefined {
  const clause = statement.importClause;
  if (!clause || clause.isTypeOnly || !ts.isStringLiteral(statement.moduleSpecifier)) return undefined;
  const specifier = statement.moduleSpecifier.text;
  if (clause.name?.text === name) return { kind: "import", specifier, exportName: "default" };
  const bindings = clause.namedBindings;
  if (bindings && ts.isNamespaceImport(bindings) && bindings.name.text === name) return { kind: "import", specifier };
  if (bindings && ts.isNamedImports(bindings)) {
    const element = bindings.elements.find((e) => !e.isTypeOnly && e.name.text === name);
    if (element) return { kind: "import", specifier, exportName: (element.propertyName ?? element.name).text };
  }
  return undefined;
}

// Each value name an import declares, with the export it reads, or no export for `import * as`. Type imports
// declare no values, so they are left out.
function importedNames(statement: ts.ImportDeclaration): { name: ts.Identifier; exportName?: string }[] {
  const clause = statement.importClause;
  if (!clause || clause.isTypeOnly) return [];
  const names: { name: ts.Identifier; exportName?: string }[] = [];
  if (clause.name) names.push({ name: clause.name, exportName: "default" });
  const bindings = clause.namedBindings;
  if (bindings && ts.isNamespaceImport(bindings)) names.push({ name: bindings.name });
  if (bindings && ts.isNamedImports(bindings)) {
    for (const element of bindings.elements) {
      if (!element.isTypeOnly) names.push({ name: element.name, exportName: (element.propertyName ?? element.name).text });
    }
  }
  return names;
}

function isUnresolved(value: unknown): value is Dynamic | Reported {
  return value instanceof Dynamic || value instanceof Reported;
}

// Reading from a runtime value gives a runtime value, and the error names the whole read, such as `props.w`.
// A read from a prop is still from a prop.
function readFrom(value: Dynamic | Reported, node: ts.Node): Dynamic | Reported {
  return value instanceof Dynamic ? new Dynamic(node, value.fromProp) : value;
}

// Returns the keys a binding reads to reach `name`: [] for `const name = ...`, ["colors"] for
// `const { colors } = ...`. Returns undefined if the binding doesn't declare `name`.
function bindingPath(binding: ts.BindingName, name: string): string[] | undefined {
  if (ts.isIdentifier(binding)) return binding.text === name ? [] : undefined;
  for (const [index, element] of binding.elements.entries()) {
    if (ts.isOmittedExpression(element)) continue;
    const path = bindingPath(element.name, name);
    if (!path) continue;
    const key = ts.isArrayBindingPattern(binding)
      ? String(index)
      : element.propertyName && !ts.isComputedPropertyName(element.propertyName)
        ? element.propertyName.text
        : element.name.getText();
    return [key, ...path];
  }
  return undefined;
}

// Reads an own property, so a key such as "constructor" doesn't reach Object.prototype.
function property(obj: unknown, key: string): unknown {
  return obj !== null && typeof obj === "object" && Object.hasOwn(obj, key)
    ? (obj as Record<string, unknown>)[key]
    : undefined;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// An object whose values the scanner knows, so it's a style it can generate.
function isKnownObject(value: unknown): value is Record<string, unknown> {
  return isPlainObject(value) && !isUnresolved(value);
}

function scriptKind(file: string): ts.ScriptKind {
  return file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
}
