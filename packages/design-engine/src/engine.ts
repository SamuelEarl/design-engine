import type { AtRule } from "csstype";
import { pseudoSelectors } from "./mappings.js";

// The parts of a theme the engine reads. Other top-level groups (borders, boxShadows, ...)
// only feed the token map, so any extra keys are allowed.
export type EngineTheme = {
  colors: Record<string, unknown>;
  sizes: Record<string, string>;
  // Alias → full at-rule, such as "@md": "@media (width >= 768px)". The "@" keys of a style object are aliases.
  atRuleAliases: Record<string, string>;
  [group: string]: unknown;
};

// Maps each shorthand to every longhand it covers, fully expanded, in camelCase.
// shorthands.ts builds it from mdn-data.
export type ShorthandTable = Record<string, readonly string[]>;

export type CSSRule = {
  cls: string;
  selector: string;
  property: string;
  value: string;
  // The at-rule that wraps the rule, such as "@media (width >= 768px)". Only alias rules have one.
  atRule?: string;
  // The ":" or "@" key the rule came from. Plain rules have none.
  condition?: string;
};

// Node-safe CSS.escape polyfill — browser css() uses the real CSS.escape.
export function cssEscape(str: string): string {
  return str.replace(/([^a-zA-Z0-9_-])/g, "\\$1");
}

// Reverse map: raw CSS value → human-readable token name.
// First-write-wins so short names from colors/sizes always beat longer paths.
// colors holds var(--colors-<name>) values, so a color class takes its token's name.
// keyframes is skipped. Its values are frame declarations, not tokens, so `opacity: "0"` in a keyframe would
// otherwise name every class whose value is "0".
function buildTokenMap(theme: EngineTheme): Map<string, string> {
  const map = new Map<string, string>();

  function walk(obj: Record<string, unknown>, prefix: string): void {
    for (const [key, val] of Object.entries(obj)) {
      const path = prefix ? `${prefix}-${key}` : key;
      if (typeof val === "string") {
        if (!map.has(val)) map.set(val, path);
      }
      else if (typeof val === "object" && val !== null && !Array.isArray(val)) {
        walk(val as Record<string, unknown>, path);
      }
    }
  }

  walk(theme.colors, "");
  for (const [key, val] of Object.entries(theme.sizes)) {
    if (!map.has(val)) map.set(val, `size-${key}`);
  }
  for (const [topKey, topVal] of Object.entries(theme)) {
    if (topKey === "colors" || topKey === "sizes" || topKey === "keyframes") continue;
    if (typeof topVal === "object" && topVal !== null && !Array.isArray(topVal)) {
      walk(topVal as Record<string, unknown>, topKey);
    }
  }

  return map;
}

// ":" keys in pseudo-selector list order, then "@" keys in atRuleAliases order. generateAtomicCSS sorts each
// group by this, so a later alias or pseudo-state wins no matter which style used its class first. A ":" key
// that isn't in the list isn't in the map.
function buildConditionOrder(theme: EngineTheme): Map<string, number> {
  const keys = [...pseudoSelectors, ...Object.keys(theme.atRuleAliases)];
  return new Map(keys.map((key, index) => [key, index]));
}

// CSS property → the number of shorthands that cover it, so margin is 0, margin-inline is 1, and
// margin-inline-start is 2. A property no shorthand covers is 0. The table is fully expanded, so a property
// always has more covering shorthands than any shorthand that covers it, and sorting by this count puts every
// shorthand before its longhands.
function buildDepthMap(shorthands: ShorthandTable): Map<string, number> {
  const map = new Map<string, number>();
  for (const longhands of Object.values(shorthands)) {
    for (const longhand of longhands) {
      const property = toCSSProperty(longhand);
      map.set(property, (map.get(property) ?? 0) + 1);
    }
  }
  return map;
}

function serializeRule(rule: CSSRule): string {
  const decl = `${rule.selector}{${rule.property}:${rule.value}}`;
  return rule.atRule ? `${rule.atRule}{${decl}}` : decl;
}

// ":" keys are pseudo-states and "@" keys are at-rule aliases. Every other key in a style object is a CSS property.
export function isConditionKey(key: string): boolean {
  return key.startsWith(":") || key.startsWith("@");
}

export function toCSSProperty(prop: string): string {
  return prop.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);
}

// Turns a declarations object into [property, value] pairs. Null and undefined values are
// skipped so conditional styles emit nothing. Object and array values throw.
export function flattenEntries(obj: Record<string, unknown>): [string, string][] {
  return Object.entries(obj).flatMap(([key, val]): [string, string][] => {
    if (val === null || val === undefined) return [];
    if (typeof val === "object") {
      throw new Error(
        `design-engine: "${key}" has an object or array value. Use standard CSS properties with string values, such as paddingBlock and paddingInline instead of { v, h }.`,
      );
    }
    return [[key, String(val)]];
  });
}

// Builds the theme-dependent engine functions. Class names take their token names
// from this theme, and "@" keys resolve against its atRuleAliases. The shorthand table sets the rule order
// within each group.
export function createEngine(theme: EngineTheme, shorthands: ShorthandTable) {
  const tokenMap = buildTokenMap(theme);
  const conditionOrder = buildConditionOrder(theme);
  const depthMap = buildDepthMap(shorthands);

  const byDepth = (a: CSSRule, b: CSSRule) => (depthMap.get(a.property) ?? 0) - (depthMap.get(b.property) ?? 0);

  // Sorts rules in place by condition, then from shorthand to longhand. Plain rules have no condition.
  // A pseudo-state that isn't in the pseudo-selector list sorts before the listed ones, so hover, focus, and
  // disabled still win over a key such as ":last-child". The sort is stable, so ties keep the order they
  // were first seen in.
  function sortRules(rules: CSSRule[]): CSSRule[] {
    const conditionIndex = (rule: CSSRule) => (rule.condition ? conditionOrder.get(rule.condition) ?? -1 : -1);
    return rules.sort((a, b) => conditionIndex(a) - conditionIndex(b) || byDepth(a, b));
  }

  function toClassName(prop: string, value: string, prefix?: string): string {
    const tokenName = tokenMap.get(value) ?? `[${value.trim().replace(/\s+/g, "-")}]`;
    const base = `${prop}_${tokenName}`;
    return prefix ? `${prefix}__${base}` : base;
  }

  function generateAtomicRules(styleObjs: Record<string, unknown>[]): CSSRule[] {
    const rules: CSSRule[] = [];

    for (const obj of styleObjs) {
      // #31 removed the base key. Untyped callers can still pass one, so say so instead of the
      // generic object-value error from flattenEntries.
      if ("base" in obj) {
        throw new Error(
          "design-engine: style objects have no \"base\" key. Remove \"base\" and pass a plain style object, with default-state styles as top-level keys, such as { color: ..., \":hover\": { ... } }.",
        );
      }

      // Every key that isn't a ":" pseudo-state or an "@" alias is a default-state CSS property.
      const plainProps = Object.fromEntries(
        Object.entries(obj).filter(([k]) => !isConditionKey(k)),
      );

      for (const [prop, value] of flattenEntries(plainProps)) {
        const cls = toClassName(prop, value);
        rules.push({ cls, selector: `.${cssEscape(cls)}`, property: toCSSProperty(prop), value });
      }

      for (const [key, val] of Object.entries(obj)) {
        if (key.startsWith(":")) {
          // The class prefix is the key with its colons, so ":before" and "::before" make different classes
          // and none of them can match an "@" alias prefix. A class name can't hold whitespace, so
          // ":nth-child(2n + 1)" → ":nth-child(2n-+-1)", the same as in a value.
          const pseudoName = key.trim().replace(/\s+/g, "-");
          for (const [prop, value] of flattenEntries(val as Record<string, unknown>)) {
            const cls = toClassName(prop, value, pseudoName);
            rules.push({
              cls,
              selector: `.${cssEscape(cls)}${key}`,
              property: toCSSProperty(prop),
              value,
              condition: key,
            });
          }
        }
        else if (key.startsWith("@")) {
          // The build reports a key that isn't an alias, so it is skipped here. Object.hasOwn keeps a key such
          // as "@toString" from reading the prototype.
          if (!Object.hasOwn(theme.atRuleAliases, key)) continue;
          const atRule = theme.atRuleAliases[key];
          for (const [prop, value] of flattenEntries(val as Record<string, unknown>)) {
            // The class prefix keeps the "@", so "@hover" and ":hover" make different classes.
            const cls = toClassName(prop, value, key);
            rules.push({
              cls,
              selector: `.${cssEscape(cls)}`,
              property: toCSSProperty(prop),
              value,
              atRule,
              condition: key,
            });
          }
        }
      }
    }

    return rules;
  }

  // Serialises atomic rules to CSS text, deduplicating by class name.
  // Rules come out in fixed groups: plain rules, then pseudo-states, then at-rule aliases.
  // A pseudo-state selector has higher specificity than an alias rule's selector, so hover and focus
  // styles still win in every at-rule, and an alias value beats a plain value when its at-rule matches.
  // Inside a group the rules have equal specificity, so the later rule wins. Pseudo-states follow the
  // pseudo-selector list (disabled after hover), and alias rules follow atRuleAliases order. Within one
  // condition, a shorthand comes before the longhands it covers (margin, then margin-inline, then
  // margin-inline-start), so a longhand that a later css() argument sets beats an earlier shorthand.
  // Other rules keep the order they were first seen in.
  function generateAtomicCSS(styleObjs: Record<string, unknown>[]): string {
    // Class name → the condition of its rule.
    const seen = new Map<string, string | undefined>();
    const plain: CSSRule[] = [];
    const pseudoStates: CSSRule[] = [];
    const atRules: CSSRule[] = [];

    for (const rule of generateAtomicRules(styleObjs)) {
      if (seen.has(rule.cls)) {
        // Two pseudo-states that differ only in whitespace and dashes, such as ":has(.a .b)" and ":has(.a-.b)",
        // make the same class name. One class can only have one rule, so the build fails instead.
        const condition = seen.get(rule.cls);
        if (condition !== rule.condition) {
          throw new Error(
            `design-engine: the pseudo-states "${condition}" and "${rule.condition}" both make the class "${rule.cls}". Change the whitespace or dashes in one of them.`,
          );
        }
        continue;
      }
      seen.set(rule.cls, rule.condition);
      if (rule.atRule) atRules.push(rule);
      else if (rule.condition) pseudoStates.push(rule);
      else plain.push(rule);
    }

    return [...sortRules(plain), ...sortRules(pseudoStates), ...sortRules(atRules)].map(serializeRule).join("\n");
  }

  return { generateAtomicRules, generateAtomicCSS, sortRules };
}

// A rule as data: a selector or keyframe stop, and its [CSS property, value] pairs.
export type DeclarationBlock = {
  selector: string;
  declarations: [string, string][];
};

export type KeyframesBlock = {
  name: string;
  stops: DeclarationBlock[];
};

// Keyframes keyed by animation name, then by stop.
type KeyframesInput = Record<string, Record<string, Record<string, unknown> | undefined>>;

function toDeclarations(props: Record<string, unknown>): [string, string][] {
  return flattenEntries(props).map(([prop, value]) => [toCSSProperty(prop), value]);
}

function serializeDeclarations(declarations: [string, string][]): string {
  return declarations.map(([property, value]) => `${property}:${value}`).join(";");
}

// Turns the theme keyframes object into one block per animation.
// Stops are optional in the Keyframes type, so a missing stop is skipped.
export function collectKeyframes(keyframesObj: KeyframesInput): KeyframesBlock[] {
  return Object.entries(keyframesObj).map(([name, frames]) => ({
    name,
    stops: Object.entries(frames).flatMap(([stop, props]) =>
      props ? [{ selector: stop, declarations: toDeclarations(props) }] : [],
    ),
  }));
}

// Generates @keyframes blocks from the collected keyframes.
export function serializeKeyframes(blocks: KeyframesBlock[]): string {
  return blocks
    .map(({ name, stops }) => {
      const body = stops.map(stop => `${stop.selector}{${serializeDeclarations(stop.declarations)}}`).join("");
      return `@keyframes ${name}{${body}}`;
    })
    .join("\n");
}

// Turns each theme font face into its kebab-case descriptors, in theme order.
export function collectFontFaces(fontFaces: AtRule.FontFace[]): [string, string][][] {
  return fontFaces.map(face => toDeclarations(face as Record<string, unknown>));
}

// Generates one @font-face rule per font face.
export function serializeFontFaces(fontFaces: [string, string][][]): string {
  return fontFaces.map(descriptors => `@font-face{${serializeDeclarations(descriptors)}}`).join("\n");
}

// Turns selector-keyed base styles (base.ts) into one block per selector.
// Top-level keys are CSS selectors. Nested keys containing "&" are resolved
// against the parent selector; everything else is a CSS property.
// A selector with only nested selectors still gets a block, with no declarations, so the validator can check it.
export function collectBaseRules(baseObj: Record<string, unknown>): DeclarationBlock[] {
  const blocks: DeclarationBlock[] = [];

  function processSelector(selector: string, styles: Record<string, unknown>): void {
    const directProps: Record<string, unknown> = {};
    const nestedSelectors: [string, Record<string, unknown>][] = [];

    for (const [key, val] of Object.entries(styles)) {
      if (key.includes("&")) {
        nestedSelectors.push([
          key.replace(/&/g, selector),
          val as Record<string, unknown>,
        ]);
      }
      else {
        directProps[key] = val;
      }
    }

    blocks.push({ selector, declarations: toDeclarations(directProps) });

    for (const [nestedSelector, nestedStyles] of nestedSelectors) {
      processSelector(nestedSelector, nestedStyles);
    }
  }

  for (const [selector, styles] of Object.entries(baseObj)) {
    processSelector(selector, styles as Record<string, unknown>);
  }

  return blocks;
}

// Generates CSS text for the collected base rules. Skips blocks with no declarations.
export function serializeBaseRules(blocks: DeclarationBlock[]): string {
  return blocks
    .filter(block => block.declarations.length > 0)
    .map(block => `${block.selector}{${serializeDeclarations(block.declarations)}}`)
    .join("\n");
}
