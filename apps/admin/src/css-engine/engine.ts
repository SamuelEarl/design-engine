import { pseudoSelectors } from "./mappings";
import { theme } from "./theme";

export type CSSRule = {
  cls: string;
  selector: string;
  property: string;
  value: string;
  mediaQuery?: string;
};

// Node-safe CSS.escape polyfill — browser css() uses the real CSS.escape.
export function cssEscape(str: string): string {
  return str.replace(/([^a-zA-Z0-9_-])/g, "\\$1");
}

// Reverse map: raw CSS value → human-readable token name.
// First-write-wins so short names from colors/sizes always beat longer paths.
function buildTokenMap(): Map<string, string> {
  const map = new Map<string, string>();

  function walk(obj: Record<string, unknown>, prefix: string): void {
    for (const [key, val] of Object.entries(obj)) {
      const path = prefix ? `${prefix}-${key}` : key;
      if (typeof val === "string") {
        if (!map.has(val)) map.set(val, path);
      } else if (typeof val === "object" && val !== null && !Array.isArray(val)) {
        walk(val as Record<string, unknown>, path);
      }
    }
  }

  walk(theme.colors as Record<string, unknown>, "");
  for (const [key, val] of Object.entries(theme.sizes)) {
    if (!map.has(val)) map.set(val, `size-${key}`);
  }
  for (const [topKey, topVal] of Object.entries(theme)) {
    if (topKey === "colors" || topKey === "sizes") continue;
    if (typeof topVal === "object" && topVal !== null && !Array.isArray(topVal)) {
      walk(topVal as Record<string, unknown>, topKey);
    }
  }

  return map;
}

const tokenMap = buildTokenMap();

// "@mdMin" → "@media (min-width: 768px)", "@xsMax" → "@media (max-width: 639px)", etc.
const mediaQueryMap = new Map<string, string>();
for (const [key, value] of Object.entries(theme.mediaQueries)) {
  const dimension = key.endsWith("Min") ? "min-width" : "max-width";
  mediaQueryMap.set(key, `@media (${dimension}: ${value})`);
}

export function toCSSProperty(prop: string): string {
  return prop.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);
}

export function toClassName(prop: string, value: string, pseudoName?: string): string {
  const tokenName = tokenMap.get(value) ?? `[${value.replace(/ /g, "-")}]`;
  const base = `${prop}_${tokenName}`;
  return pseudoName ? `${pseudoName}__${base}` : base;
}

// Turns a declarations object into [property, value] pairs. Null and undefined values are
// skipped so conditional styles emit nothing. Object and array values throw.
export function flattenEntries(obj: Record<string, unknown>): [string, string][] {
  return Object.entries(obj).flatMap(([key, val]): [string, string][] => {
    if (val === null || val === undefined) return [];
    if (typeof val === "object") {
      throw new Error(
        `css-engine: "${key}" has an object or array value. Use standard CSS properties with string values, such as paddingBlock and paddingInline instead of { v, h }.`,
      );
    }
    return [[key, String(val)]];
  });
}

export function generateAtomicRules(styleObjs: Record<string, unknown>[]): CSSRule[] {
  const rules: CSSRule[] = [];

  for (const obj of styleObjs) {
    const hasBaseStyles = (v: unknown) =>
      typeof v === "object" && v !== null && !Array.isArray(v) && "base" in (v as Record<string, unknown>);

    const baseObj = "base" in obj
      ? {
          ...(obj.base as Record<string, unknown>),
          ...Object.fromEntries(
            Object.entries(obj).filter(([k, v]) =>
              k !== "base" && !k.startsWith("_") && !k.startsWith("@") && !hasBaseStyles(v),
            ),
          ),
        }
      : Object.fromEntries(
          Object.entries(obj).filter(([k]) => !k.startsWith("_") && !k.startsWith("@")),
        );

    for (const [prop, value] of flattenEntries(baseObj)) {
      const cls = toClassName(prop, value);
      rules.push({ cls, selector: `.${cssEscape(cls)}`, property: toCSSProperty(prop), value });
    }

    for (const [key, val] of Object.entries(obj)) {
      if (key.startsWith("_")) {
        // At runtime the key can be any "_" string, so the lookup can miss.
        const pseudoCSS: string | undefined = pseudoSelectors[key as keyof typeof pseudoSelectors];
        if (!pseudoCSS) continue;
        const pseudoName = key.slice(1);
        for (const [prop, value] of flattenEntries(val as Record<string, unknown>)) {
          const cls = toClassName(prop, value, pseudoName);
          rules.push({
            cls,
            selector: `.${cssEscape(cls)}${pseudoCSS}`,
            property: toCSSProperty(prop),
            value,
          });
        }
      } else if (key.startsWith("@")) {
        const mediaCSS = mediaQueryMap.get(key);
        if (!mediaCSS) continue;
        const breakpointName = key.slice(1);
        for (const [prop, value] of flattenEntries(val as Record<string, unknown>)) {
          const cls = `${breakpointName}__${toClassName(prop, value)}`;
          rules.push({
            cls,
            selector: `.${cssEscape(cls)}`,
            property: toCSSProperty(prop),
            value,
            mediaQuery: mediaCSS,
          });
        }
      }
    }
  }

  return rules;
}

// Generates @keyframes blocks from the theme keyframes object.
export function generateKeyframesCSS(keyframesObj: Record<string, Record<string, Record<string, unknown>>>): string {
  return Object.entries(keyframesObj)
    .map(([name, frames]) => {
      const stops = Object.entries(frames)
        .map(([stop, props]) => {
          const declarations = flattenEntries(props)
            .map(([prop, value]) => `${toCSSProperty(prop)}:${value}`)
            .join(";");
          return `${stop}{${declarations}}`;
        })
        .join("");
      return `@keyframes ${name}{${stops}}`;
    })
    .join("\n");
}

// Serialises atomic rules to CSS text, deduplicating by class name.
export function generateAtomicCSS(styleObjs: Record<string, unknown>[]): string {
  const seen = new Set<string>();
  const lines: string[] = [];

  for (const rule of generateAtomicRules(styleObjs)) {
    if (seen.has(rule.cls)) continue;
    seen.add(rule.cls);
    const decl = `${rule.selector}{${rule.property}:${rule.value}}`;
    lines.push(rule.mediaQuery ? `${rule.mediaQuery}{${decl}}` : decl);
  }

  return lines.join("\n");
}

// Generates CSS text for selector-keyed global styles (global.ts).
// Top-level keys are CSS selectors. Nested keys containing "&" are resolved
// against the parent selector; everything else is a CSS property.
export function generateGlobalCSS(globalObj: Record<string, unknown>): string {
  const lines: string[] = [];

  function processSelector(selector: string, styles: Record<string, unknown>): void {
    const directProps: Record<string, unknown> = {};
    const nestedSelectors: [string, Record<string, unknown>][] = [];

    for (const [key, val] of Object.entries(styles)) {
      if (key.includes("&")) {
        nestedSelectors.push([
          key.replace(/&/g, selector),
          val as Record<string, unknown>,
        ]);
      } else {
        directProps[key] = val;
      }
    }

    if (Object.keys(directProps).length > 0) {
      const declarations = flattenEntries(directProps)
        .map(([prop, value]) => `${toCSSProperty(prop)}:${value}`)
        .join(";");
      lines.push(`${selector}{${declarations}}`);
    }

    for (const [nestedSelector, nestedStyles] of nestedSelectors) {
      processSelector(nestedSelector, nestedStyles);
    }
  }

  for (const [selector, styles] of Object.entries(globalObj)) {
    processSelector(selector, styles as Record<string, unknown>);
  }

  return lines.join("\n");
}
