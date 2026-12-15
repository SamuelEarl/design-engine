// virtual-module.ts only declares an ambient module, so it can't be imported. The reference lets an app's tsc see the
// virtual:design-engine types, both through the workspace link and from the published dist/css.d.ts. tsc drops a
// reference from the .d.ts it writes unless it has preserve="true", and it points it at dist/virtual-module.d.ts only
// when the file is a .ts source that it compiles too: a .d.ts source would stay a reference into src/, which isn't published.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="./virtual-module.ts" preserve="true" />
import { buildError, classNames, shorthands } from "virtual:design-engine";
import { missingClassEvent } from "./dev-events.ts";
import type { MissingClassData } from "./dev-events.ts";
import { docsLinks, seeDocs } from "./docs-links.ts";
import { describeValue, isFirstThatWorks } from "./first-that-works.ts";
import { createEngine } from "./engine.ts";
import type { CSSRule, EngineTheme, ShorthandTable } from "./engine.ts";
import type { ClassNames, StyleObject, StyleObjectFor } from "./types.ts";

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
  // The last dev build's error, or null after a good build. A failed build leaves the class list from the last good
  // build, so a class the app added since then has no rule, and css()'s error names the build error as the cause.
  buildStatus?: BuildStatus;
};

export type BuildStatus = { error: string | null };

// Returns a css() that merges its arguments and returns one class per condition and property. It writes no
// CSS, because generated.css already has a rule for every class the build found. createCSS passes it the copies
// of the virtual module, and tests pass their own.
export function createCSSFunction({ theme, shorthands, classNames, buildStatus }: CSSFunctionOptions): (...args: CSSArgument[]) => ClassNames {
  const { generateAtomicRules } = createEngine(theme);

  // The merge key of a rule with no condition.
  const plainMergeKey = JSON.stringify([[], "&"]);

  // Merges the arguments like plain CSS with every declaration written into one rule in argument order. Each argument
  // becomes rules first, so a key written flat and the same chain written nested merge, at any depth. A later rule
  // replaces an earlier one with the same merge key and property, and its class keeps the later argument's form. A
  // shorthand drops the longhands that came before it under the same merge key, from earlier arguments or earlier in
  // the same argument. A longhand never drops a shorthand, because the shorthand still sets the other longhands. A
  // value of undefined or null makes no rule, so it never replaces or drops an earlier value. This follows StyleX's
  // application-order mode.
  function mergeRules(args: CSSArgument[]): CSSRule[] {
    // Merge key → property as written → rule. Both maps keep the order each key was first set.
    const groups = new Map<string, Map<string, CSSRule>>([[plainMergeKey, new Map()]]);
    for (const arg of args) {
      if (!arg) continue;
      for (const rule of generateAtomicRules([arg])) {
        const group = groups.get(rule.mergeKey) ?? new Map<string, CSSRule>();
        groups.set(rule.mergeKey, group);
        if (Object.hasOwn(shorthands, rule.key)) {
          for (const longhand of shorthands[rule.key]) group.delete(longhand);
        }
        group.set(rule.key, rule);
      }
    }
    return [...groups.values()].flatMap(group => [...group.values()]);
  }

  return (...args) => {
    const classes = mergeRules(args).map(rule => rule.cls);

    // A class with no rule means the build couldn't read this call, usually because a value is only known at
    // runtime. The page would show the element unstyled, so css() throws instead. It checks the classes left
    // after the merge, because only those reach the page. A production build replaces import.meta.env.DEV with
    // false, so it drops this branch and the error text.
    const missing = import.meta.env.DEV && classNames && classes.find(cls => !classNames.has(cls));
    if (missing) {
      // A fallback shows as its call, such as "firstThatWorks(100dvh, 100vh)". JSON.stringify alone would show it as
      // {"values":[...]}.
      const readable = (_key: string, value: unknown) => (isFirstThatWorks(value) ? describeValue(value) : value);
      const call = args.map(arg => (arg ? JSON.stringify(arg, readable) : String(arg))).join(", ");
      const buildFailure = buildStatus?.error
        ? [
          `design-engine: class "${missing}" has no rule, because the last build of the generated stylesheet failed:`,
          ...buildStatus.error.split("\n").map(line => `    ${line}`),
          "  Fix that error and save. Once a build succeeds, css() checks the class against the new stylesheet.",
        ]
        : [`design-engine: class "${missing}" has no rule in the generated stylesheet.`];
      const message = [
        ...buildFailure,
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
  buildStatus?: BuildStatus;
};

// Refills the copies a css() from createCSS reads, in place, from a new version of the virtual module. The
// css() keeps the same objects, so it sees the new class list, shorthand entries and build error on its next call.
export function refillRuntimeCopies(
  copies: RuntimeCopies,
  mod: { classNames: string[]; shorthands: ShorthandTable; buildError: string | null },
): void {
  if (copies.buildStatus) copies.buildStatus.error = mod.buildError;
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
const devBuildStatus: BuildStatus | undefined = devClassNames && { error: buildError };

if (import.meta.hot) {
  import.meta.hot.accept("virtual:design-engine", (mod) => {
    if (!mod) return;
    refillRuntimeCopies(
      { shorthands: runtimeShorthands, classNames: devClassNames, buildStatus: devBuildStatus },
      { classNames: mod.classNames, shorthands: mod.shorthands, buildError: mod.buildError },
    );
  });
}

// Returns the app's css() for its theme. The app's barrel calls it once: `export const css = createCSS(theme)`.
export function createCSS<Theme extends EngineTheme>(theme: Theme): CSSFunction<Theme> {
  return createCSSFunction({ theme, shorthands: runtimeShorthands, classNames: devClassNames, buildStatus: devBuildStatus });
}
