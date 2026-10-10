import { propertyAliases, propertyExpansions, pseudoSelectors } from "./mappings";
import { colorPalette, sizes } from "./theme";

// Builds a reverse map from raw CSS values to their theme token names.
// "oklch(0.968 0.007 247.896)" → "slate-100", "0.25rem" → "size-1", etc.
// Used in toClassName() so class names read as "bg-slate-100" instead of "bg-oklch(...)".
function buildTokenMap(): Map<string, string> {
  const map = new Map<string, string>();

  function walk(obj: Record<string, unknown>, prefix: string): void {
    for (const [key, val] of Object.entries(obj)) {
      const path = prefix ? `${prefix}-${key}` : key;
      if (typeof val === "string") {
        map.set(val, path);
      } else if (typeof val === "object" && val !== null) {
        walk(val as Record<string, unknown>, path);
      }
    }
  }

  walk(colorPalette as Record<string, unknown>, "");
  for (const [key, val] of Object.entries(sizes)) {
    map.set(val, `size-${key}`);
  }

  return map;
}

const tokenMap = buildTokenMap();

// Tracks the single <style> element we inject rules into.
let styleEl: HTMLStyleElement | null = null;

// Tracks which class names have already been injected so we don't add duplicate rules.
const injected = new Set<string>();

// Lazily creates the <style> element on first use.
function getStyleEl(): HTMLStyleElement {
  if (!styleEl) {
    styleEl = document.createElement("style");
    document.head.appendChild(styleEl);
  }
  return styleEl;
}

// Resolves a flattened theme key to its CSS property name.
// Falls back to camelCase-to-kebab-case conversion for any key not in propertyAliases.
function toCSSProperty(prop: string): string {
  if (prop in propertyAliases) return propertyAliases[prop];
  return prop.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);
}

// Generates a class name from a property-value pair.
// Theme token values are replaced with their token name: "oklch(0.968 0.007 247.896)" → "slate-100".
// Raw values not in the token map have spaces replaced with underscores.
// Pseudo names use "--" as the separator: "hover--bg-slate-100".
function toClassName(prop: string, value: string, pseudoName?: string): string {
  const tokenName = tokenMap.get(value) ?? value.replace(/ /g, "_");
  const base = `${prop}-${tokenName}`;
  return pseudoName ? `${pseudoName}--${base}` : base;
}

// Recursively flattens a nested style object into [prop, value] pairs.
// Nested keys are joined with hyphens using the parent key as a prefix.
// Example: { bd: { width: "1px" } } → [["bd-width", "1px"]]
// Expansion keys like "padding-x" produce multiple entries: [["padding-left", val], ["padding-right", val]]
function flattenEntries(
  obj: Record<string, unknown>,
  prefix = "",
): [string, string][] {
  return Object.entries(obj).flatMap(([key, val]) => {
    const fullKey = prefix ? `${prefix}-${key}` : key;
    if (typeof val === "object" && val !== null) {
      return flattenEntries(val as Record<string, unknown>, fullKey);
    }
    const strVal = String(val);
    if (fullKey in propertyExpansions) {
      return propertyExpansions[fullKey].map(expanded => [expanded, strVal] as [string, string]);
    }
    return [[fullKey, strVal]];
  });
}

// Injects a single atomic CSS rule for a class name if it hasn't been injected yet.
// Guards against SSR environments where document is not available.
// CSS.escape() handles special characters in class names (e.g. parentheses in oklch values).
// pseudoCSS (e.g. ":hover") is appended to the selector when provided.
function inject(cls: string, prop: string, value: string, pseudoCSS?: string): void {
  if (injected.has(cls)) return;
  if (typeof document === "undefined") return;
  const el = getStyleEl();
  const selector = pseudoCSS
    ? `.${CSS.escape(cls)}${pseudoCSS}`
    : `.${CSS.escape(cls)}`;
  el.textContent += `${selector}{${toCSSProperty(prop)}:${value}}`;
  injected.add(cls);
}

// Processes a flat style object into class names, injecting CSS rules as it goes.
// pseudoName is the class name prefix (e.g. "hover"); pseudoCSS is the selector suffix (e.g. ":hover").
function processStyleObj(
  obj: Record<string, unknown>,
  pseudoName?: string,
  pseudoCSS?: string,
): string[] {
  return flattenEntries(obj).map(([prop, value]) => {
    const cls = toClassName(prop, value, pseudoName);
    inject(cls, prop, value, pseudoCSS);
    return cls;
  });
}

// Accepts one or more style objects, merges them (later args win), and returns a
// space-separated string of atomic CSS class names. Each property-value pair gets
// its own class. Duplicate class names are removed to keep the output lean.
//
// Supports two object shapes:
//   Flat:       css({ bg: "red", padding: { x: "1rem" } })
//   Structured: css(theme.elements.fields)
//               where the object has a "base" key for base styles and "_"-prefixed
//               keys for pseudo-states: { base: {...}, _hover: {...}, _focus: {...} }
export function css(...styleObjs: Record<string, unknown>[]): string {
  const allClassNames: string[] = [];

  for (const obj of styleObjs) {
    // Base styles
    const baseObj = "base" in obj
      ? (obj.base as Record<string, unknown>)
      : Object.fromEntries(Object.entries(obj).filter(([k]) => !k.startsWith("_")));
    allClassNames.push(...processStyleObj(baseObj));

    // Pseudo-state styles
    for (const [key, val] of Object.entries(obj)) {
      if (!key.startsWith("_")) continue;
      const pseudoCSS = pseudoSelectors[key];
      if (!pseudoCSS) continue;
      allClassNames.push(...processStyleObj(
        val as Record<string, unknown>,
        key.slice(1),
        pseudoCSS,
      ));
    }
  }

  return [...new Set(allClassNames)].join(" ");
}
