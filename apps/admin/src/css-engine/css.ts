import { createEngine, isConditionKey } from "./engine";
import { shorthands } from "./shorthands.generated";
import { theme } from "./theme";
import type { ClassNames, StyleObject } from "./types";

// css() skips a falsy argument, so `condition && styles` works.
type CSSArgument = StyleObject | false | null | undefined;

const { generateAtomicRules, sortRules } = createEngine(theme, shorthands);

let styleEl: HTMLStyleElement | null = null;
const injected = new Set<string>();

function getStyleEl(): HTMLStyleElement {
  if (!styleEl) {
    styleEl = document.createElement("style");
    document.head.appendChild(styleEl);
  }
  return styleEl;
}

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

// Merges the arguments and returns one class per condition and property.
export function css(...args: CSSArgument[]): ClassNames {
  const rules = generateAtomicRules([mergeStyles(args)]);

  if (typeof document !== "undefined") {
    const el = getStyleEl();
    // Shorthands go in before their longhands, as in the generated stylesheet. Rules that an earlier call
    // injected keep their place, so the order only holds within one call.
    for (const rule of sortRules([...rules])) {
      if (!injected.has(rule.cls)) {
        const decl = `${rule.selector}{${rule.property}:${rule.value}}`;
        el.textContent += rule.mediaQuery ? `${rule.mediaQuery}{${decl}}` : decl;
        injected.add(rule.cls);
      }
    }
  }

  return rules.map(rule => rule.cls).join(" ") as ClassNames;
}
