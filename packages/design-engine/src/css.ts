// virtual-module.d.ts only declares an ambient module, so it can't be imported. The reference lets an app's tsc,
// which type-checks this source through the workspace link, see the virtual:design-engine types.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="./virtual-module.d.ts" />
import { classNames, shorthands } from "virtual:design-engine";
import { missingClassEvent } from "./dev-events.js";
import type { MissingClassData } from "./dev-events.js";
import { docsLinks, seeDocs } from "./docs-links.js";
import { createEngine, isConditionKey } from "./engine.js";
import type { EngineTheme, ShorthandTable } from "./engine.js";
import type { ClassNames, StyleObject, StyleObjectFor } from "./types.js";

// css() skips a falsy argument, so `condition && styles` works.
type CSSArgument<Style = StyleObject> = Style | false | null | undefined;

// The css() an app's barrel exports. Its style objects allow the "@" keys from the theme's atRuleAliases.
export type CSSFunction<Theme> = (...args: CSSArgument<StyleObjectFor<Theme>>[]) => ClassNames;

export type CSSFunctionOptions = {
  // The app's theme. Its atRuleAliases name the "@" keys.
  theme: EngineTheme;
  // The shorthand table entries the merge uses to drop the longhands a shorthand covers.
  shorthands: ShorthandTable;
  // Every class with a rule in generated.css. When given, css() throws in dev on a class that isn't in it.
  classNames?: ReadonlySet<string>;
};

// Returns a css() that merges its arguments and returns one class per condition and property. It writes no
// CSS, because generated.css already has a rule for every class the build found. createCSS passes it the copies
// of the virtual module, and tests pass their own.
export function createCSSFunction({ theme, shorthands, classNames }: CSSFunctionOptions): (...args: CSSArgument[]) => ClassNames {
  const { generateAtomicRules } = createEngine(theme, shorthands);

  // If `key` is a shorthand, removes from `target` every longhand it covers, so the shorthand replaces the
  // earlier longhands as it would in plain CSS. A longhand never removes a shorthand, because the shorthand still
  // sets the other longhands. ":" and "@" keys are never shorthands, so they remove nothing.
  function dropCoveredLonghands(target: Record<string, unknown>, key: string): void {
    if (!Object.hasOwn(shorthands, key)) return;
    for (const longhand of shorthands[key]) delete target[longhand];
  }

  // Copies each key of `source` into `target` in key order, after dropping the longhands it covers. It skips a
  // value of undefined or null, so that key never replaces or drops an earlier value.
  function assignDeclarations(target: Record<string, unknown>, source: object): void {
    for (const [key, value] of Object.entries(source)) {
      if (value === undefined || value === null) continue;
      dropCoveredLonghands(target, key);
      target[key] = value;
    }
  }

  // Merges the arguments with JavaScript spread rules, one level deep. A top-level CSS property from a later
  // argument replaces the earlier value. The merge spreads a condition object into the earlier one, so
  // overriding `":hover"` `outlineColor` keeps the other `":hover"` properties. The merge skips a value of
  // undefined or null at both levels, so it never replaces an earlier value. It copies keys in argument order and
  // then key order, and a shorthand drops the longhands that came before it, from earlier arguments or earlier
  // in the same argument, separately for each condition. This follows StyleX's application-order mode.
  function mergeStyles(args: CSSArgument[]): StyleObject {
    const merged: Record<string, unknown> = {};
    for (const arg of args) {
      if (!arg) continue;
      for (const [key, value] of Object.entries(arg)) {
        if (value === undefined || value === null) continue;
        if (isConditionKey(key)) {
          const condition = { ...(merged[key] as object) };
          assignDeclarations(condition, value as object);
          merged[key] = condition;
        }
        else {
          dropCoveredLonghands(merged, key);
          merged[key] = value;
        }
      }
    }
    return merged as StyleObject;
  }

  return (...args) => {
    const classes = generateAtomicRules([mergeStyles(args)]).map(rule => rule.cls);

    // A class with no rule means the build couldn't read this call, usually because a value is only known at
    // runtime. The page would show the element unstyled, so css() throws instead. It checks the classes left
    // after the merge, because only those reach the page. A production build replaces import.meta.env.DEV with
    // false, so it drops this branch and the error text.
    const missing = import.meta.env.DEV && classNames && classes.find(cls => !classNames.has(cls));
    if (missing) {
      const call = args.map(arg => (arg ? JSON.stringify(arg) : String(arg))).join(", ");
      const message = [
        `design-engine: class "${missing}" has no rule in the generated stylesheet.`,
        `  css(${call})`,
        `  ${seeDocs(docsLinks.devCheck)}`,
      ].join("\n");
      const error = new Error(message);
      // Sent before the throw, so the error shows in Vite's error overlay. See dev-events.ts.
      const data: MissingClassData = { message, stack: error.stack ?? "" };
      import.meta.hot?.send(missingClassEvent, data);
      throw error;
    }

    return classes.join(" ") as ClassNames;
  };
}

export type RuntimeCopies = {
  shorthands: ShorthandTable;
  classNames?: Set<string>;
};

// Refills the copies a css() from createCSS reads, in place, from a new version of the virtual module. The
// css() keeps the same objects, so it sees the new class list and shorthand entries on its next call.
export function refillRuntimeCopies(copies: RuntimeCopies, mod: { classNames: string[]; shorthands: ShorthandTable }): void {
  if (copies.classNames) {
    copies.classNames.clear();
    for (const cls of mod.classNames) copies.classNames.add(cls);
  }
  for (const key of Object.keys(copies.shorthands)) delete copies.shorthands[key];
  Object.assign(copies.shorthands, mod.shorthands);
}

// Every css() from createCSS reads the class list and the shorthand entries from the plugin's virtual module. It keeps its
// own copies, so a dev update can refill them in place without making every module that imports css() reload.
const runtimeShorthands: ShorthandTable = { ...shorthands };

// The check runs only in dev. A production build replaces import.meta.env.DEV with false, so it drops the class
// list. Vitest runs with DEV true in mode "test". The scanner skips test files, so the styles a
// component test passes have no rule, and the check would throw. css.test.ts tests the check through
// createCSSFunction.
const devClassNames = import.meta.env.DEV && import.meta.env.MODE !== "test" ? new Set(classNames) : undefined;

if (import.meta.hot) {
  import.meta.hot.accept("virtual:design-engine", (mod) => {
    if (!mod) return;
    refillRuntimeCopies(
      { shorthands: runtimeShorthands, classNames: devClassNames },
      { classNames: mod.classNames, shorthands: mod.shorthands },
    );
  });
}

// Returns the app's css() for its theme. The app's barrel calls it once: `export const css = createCSS(theme)`.
export function createCSS<Theme extends EngineTheme>(theme: Theme): CSSFunction<Theme> {
  return createCSSFunction({ theme, shorthands: runtimeShorthands, classNames: devClassNames });
}
