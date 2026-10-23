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

// Copies each key of `source` into `target`, but skips a value of undefined or null, so it never
// replaces an earlier value.
function assignDefined(target: Record<string, unknown>, source: object): void {
  for (const [key, value] of Object.entries(source)) {
    if (value !== undefined && value !== null) target[key] = value;
  }
}

// Removes from `target` every longhand that a shorthand in `source` covers, so a later shorthand replaces the
// earlier longhands as it would in plain CSS. A shorthand set to undefined or null removes nothing. A longhand
// never removes a shorthand, because the shorthand still sets the other longhands.
function dropCoveredLonghands(target: Record<string, unknown>, source: object): void {
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined || value === null || !Object.hasOwn(shorthands, key)) continue;
    for (const longhand of shorthands[key]) delete target[longhand];
  }
}

// Merges the arguments with JavaScript spread rules, one level deep. A top-level CSS property from a later
// argument replaces the earlier value. The merge spreads a condition object into the earlier one, so
// overriding `_hover.outlineColor` keeps the other `_hover` properties. The merge skips a value of
// undefined or null at both levels, so it never replaces an earlier value. Before it copies an argument in, it
// drops the earlier longhands that the argument's shorthands cover, separately for each condition. Longhands
// in the same argument stay, and the stylesheet order makes them win.
function mergeStyles(args: CSSArgument[]): StyleObject {
  const merged: Record<string, unknown> = {};
  for (const arg of args) {
    if (!arg) continue;
    // "_" and "@" keys are never shorthands, so this only touches top-level properties.
    dropCoveredLonghands(merged, arg);
    for (const [key, value] of Object.entries(arg)) {
      if (value === undefined || value === null) continue;
      if (isConditionKey(key)) {
        const condition = { ...(merged[key] as object) };
        dropCoveredLonghands(condition, value as object);
        assignDefined(condition, value as object);
        merged[key] = condition;
      }
      else {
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
