import type { AtRule } from "csstype";
import { callText, cssOrder, type FirstThatWorks, isFirstThatWorks } from "./first-that-works.js";
import { startingStylePattern } from "./mappings.js";

// The parts of a theme the engine reads. Other top-level groups (borders, boxShadows, ...)
// only feed the token map, so any extra keys are allowed.
export type EngineTheme = {
  colors: Record<string, unknown>;
  sizes: Record<string, string | FirstThatWorks>;
  // Alias → full at-rule, such as "@md": "@media (width >= 768px)". The "@" keys of a style object are aliases.
  atRuleAliases: Record<string, string>;
  [group: string]: unknown;
};

// Maps each shorthand to every longhand it covers, fully expanded, in camelCase.
// shorthands.ts builds it from mdn-data.
export type ShorthandTable = Record<string, readonly string[]>;

export type CSSRule = {
  cls: string;
  // The class as a CSS selector, escaped, such as ".\&\:hover__color_\[red\]".
  classSelector: string;
  selector: string;
  // The property as written in the style object, such as "marginTop".
  key: string;
  property: string;
  // The values in CSS order. A plain value has one. A firstThatWorks() value has one per argument, the preferred value
  // last, so the browser keeps the last one it understands.
  values: string[];
  // The at-rules that wrap the rule, outermost first, such as ["@media (width >= 768px)"]. Only alias rules have any.
  atRules: string[];
  // The "&" selector template or "@" key the rule came from. Plain rules have none.
  condition?: string;
  // The alias keys above the rule, in the order written, such as ["@md", "@reducedMotion"].
  aliases: string[];
  // The at-rules and the selector template, with "&" for the atomic class. Rules with the same merge key and property
  // set the same thing, so css() keeps only the last. A pseudo-element key and an alias key in either order make one
  // merge key, because nested declarations match the parent's pseudo-elements (CSS Nesting §5).
  mergeKey: string;
};

// A key the engine can't turn into rules. `path` holds the keys above it, outermost first.
export type StyleProblem = { path: string[]; key: string; reason: string };

// What walkStyle returns for one style object.
export type StyleWalk = { rules: CSSRule[]; problems: StyleProblem[] };

// Returns a walk's rules, or throws on its first problem.
export function rulesOrThrow({ rules, problems }: StyleWalk): CSSRule[] {
  const [problem] = problems;
  if (problem) {
    const keys = [...problem.path, problem.key].map(key => `"${key}"`).join(" > ");
    throw new Error(`design-engine: ${keys}: ${problem.reason}.`);
  }
  return rules;
}

// Where the walk is in a style object.
type Scope = {
  // The keys above, as written.
  path: string[];
  // The finished class prefix parts: each alias, and each run of "&" keys before an alias.
  prefix: string[];
  // The run of "&" keys since the last alias, as one template, such as "&:hover::before". It ends the class prefix.
  part?: string;
  // The selector of every "&" key above, with "&" standing for the atomic class.
  selector?: string;
  // The at-rules of the aliases above, outermost first.
  atRules: string[];
  // The alias keys above, outermost first.
  aliases: string[];
  // The last "&" template or alias above.
  condition?: string;
};

// Node-safe CSS.escape polyfill — browser css() uses the real CSS.escape.
export function cssEscape(str: string): string {
  return str.replace(/([^a-zA-Z0-9_-])/g, "\\$1");
}

type TokenMaps = { plain: Map<string, string>; fallback: Map<string, string> };

// The fallback token map's key for a firstThatWorks() value's normalized values.
function fallbackKey(values: readonly string[]): string {
  return JSON.stringify(values);
}

// A theme value that can be a token: a string or a firstThatWorks() value.
function isTokenValue(value: unknown): value is string | FirstThatWorks {
  return typeof value === "string" || isFirstThatWorks(value);
}

// Reverse map: raw CSS value, with its whitespace normalized → human-readable token name.
// First-write-wins so short names from colors/sizes always beat longer paths.
// colors holds var(--colors-<name>) values, so a color class takes its token's name.
// keyframes is skipped. Its values are frame declarations, not tokens, so `opacity: "0"` in a keyframe would
// otherwise name every class whose value is "0".
// firstThatWorks() tokens have their own map, keyed by their normalized values as JSON, so "100dvh, 100vh" in a theme
// never names a firstThatWorks("100dvh", "100vh") class, or the other way round.

function buildTokenMap(theme: EngineTheme): TokenMaps {
  const maps: TokenMaps = { plain: new Map(), fallback: new Map() };

  function addToken(value: string | FirstThatWorks, name: string): void {
    const [map, key] = isFirstThatWorks(value)
      ? [maps.fallback, fallbackKey(value.values.map(normalizeWhitespace))]
      : [maps.plain, normalizeWhitespace(value)];
    if (!map.has(key)) map.set(key, name);
  }

  function walk(obj: Record<string, unknown>, prefix: string): void {
    for (const [key, val] of Object.entries(obj)) {
      const path = prefix ? `${prefix}-${key}` : key;
      if (isTokenValue(val)) addToken(val, path);
      else if (typeof val === "object" && val !== null && !Array.isArray(val)) {
        walk(val as Record<string, unknown>, path);
      }
    }
  }

  walk(theme.colors, "");
  for (const [key, val] of Object.entries(theme.sizes)) {
    if (isTokenValue(val)) addToken(val, `size-${key}`);
  }
  for (const [topKey, topVal] of Object.entries(theme)) {
    if (topKey === "colors" || topKey === "sizes" || topKey === "keyframes") continue;
    if (typeof topVal === "object" && topVal !== null && !Array.isArray(topVal)) {
      walk(topVal as Record<string, unknown>, topKey);
    }
  }

  return maps;
}

// "&" keys are nested selectors, ":" keys are pseudo-states and "@" keys are at-rule aliases. Every other key in a
// style object is a CSS property, and no CSS property name contains "&".
export function isConditionKey(key: string): boolean {
  return key.includes("&") || key.startsWith(":") || key.startsWith("@");
}

// A key such as "@media (width >= 900px)" or "@media(width>=900px)": an at-rule name followed by its condition.
const rawAtRuleKey = /^@[a-z-]+[\s(]/i;

// Why an "@" key that isn't in atRuleAliases fails, and what to write instead.
function unknownAliasReason(key: string, atRuleAliases: Record<string, string>): string {
  return rawAtRuleKey.test(key)
    ? `A style can't use an at-rule as a key. Add an alias for it to atRuleAliases in theme.ts, such as "@md": "${key}", and use the alias`
    : `"${key}" is not in atRuleAliases. Use one of ${Object.keys(atRuleAliases).join(", ")}, or add it to atRuleAliases in theme.ts`;
}

// Why an "@" key can't be used, or undefined when it is an alias in atRuleAliases. Style objects and base styles share
// it, so both give the same error. Object.hasOwn keeps a key such as "@toString" from reading the prototype.
function aliasProblem(key: string, atRuleAliases: Record<string, string>): string | undefined {
  return Object.hasOwn(atRuleAliases, key) ? undefined : unknownAliasReason(key, atRuleAliases);
}

// True when one of a rule's at-rules is @starting-style.
export function isStartingStyle(atRules: string[]): boolean {
  return atRules.some(atRule => startingStylePattern.test(atRule));
}

// Wraps a rule's text in its at-rules, outermost first, as in @media (width >= 768px){@media print{…}}. The atomic
// classes and the base styles both use it, so their at-rules nest the same way.
export function wrapInAtRules(atRules: string[], rule: string): string {
  return atRules.reduceRight((inner, atRule) => `${atRule}{${inner}}`, rule);
}

// The order of alias rules for an atRuleAliases, shared by the atomic classes and the base styles (ADR 0005, sections
// 10 and 11). Starting-style rules sort after every other rule, so their aliases don't take part in the alias order.
export function createAliasOrder(atRuleAliases: Record<string, string>): (aliasesA: string[], aliasesB: string[]) => number {
  const aliasIndex = new Map(Object.keys(atRuleAliases).map((alias, index) => [alias, index]));
  const startingAliases = new Set(
    Object.entries(atRuleAliases).filter(([, value]) => startingStylePattern.test(value)).map(([alias]) => alias),
  );

  // Compares two alias lists, leaving out the starting-style aliases: by the place of each alias in atRuleAliases,
  // outer alias first, and a list that stops sooner comes first (the tie rule).
  return (aliasesA, aliasesB) => {
    const a = aliasesA.filter(alias => !startingAliases.has(alias));
    const b = aliasesB.filter(alias => !startingAliases.has(alias));
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const difference = (aliasIndex.get(a[i]) ?? -1) - (aliasIndex.get(b[i]) ?? -1);
      if (difference !== 0) return difference;
    }
    return a.length - b.length;
  };
}

// Calls onChar for each character of a selector that is outside quotes, isn't escaped, and isn't a parenthesis or
// bracket, with how deep in parentheses and brackets it sits.
function forEachUnquoted(selector: string, onChar: (char: string, index: number, depth: number) => void): void {
  let depth = 0;
  let quote: string | undefined;
  for (let i = 0; i < selector.length; i++) {
    const char = selector[i];
    if (char === "\\") i++;
    else if (quote) {
      if (char === quote) quote = undefined;
    }
    else if (char === "\"" || char === "'") quote = char;
    else if (char === "(" || char === "[") depth++;
    else if (char === ")" || char === "]") depth--;
    else onChar(char, i, depth);
  }
}

// Calls onChar for each character of a selector that is outside quotes, parentheses, and brackets, so a comma or
// "::" inside ":is(...)", "[data-x]", or a quoted string doesn't count.
function forEachTopLevel(selector: string, onChar: (char: string, index: number) => void): void {
  forEachUnquoted(selector, (char, index, depth) => {
    if (depth === 0) onChar(char, index);
  });
}

// The indexes of the nesting selectors in a key: each "&" that isn't in a quoted string or escaped, so the "&" in
// "[data-size='S&M']" stays a character of the value.
function nestingSelectorIndexes(key: string): number[] {
  const indexes: number[] = [];
  forEachUnquoted(key, (char, index) => {
    if (char === "&") indexes.push(index);
  });
  return indexes;
}

function hasNestingSelector(key: string): boolean {
  return nestingSelectorIndexes(key).length > 0;
}

// Replaces each nesting selector in a key, and leaves an "&" in a quoted string or escaped as written.
function replaceNestingSelector(key: string, replacement: string): string {
  return nestingSelectorIndexes(key).reduceRight((text, index) => text.slice(0, index) + replacement + text.slice(index + 1), key);
}

// Splits a selector list at its top-level commas.
function splitSelectorList(selector: string): string[] {
  const commas: number[] = [];
  forEachTopLevel(selector, (char, index) => {
    if (char === ",") commas.push(index);
  });
  return [-1, ...commas].map((start, i) => selector.slice(start + 1, commas[i] ?? selector.length).trim());
}

// True when a selector is one compound selector: no top-level comma and no combinator (whitespace, ">", "+", "~").
function isSingleCompound(selector: string): boolean {
  let single = true;
  forEachTopLevel(selector.trim(), (char) => {
    if (/[\s,>+~]/.test(char)) single = false;
  });
  return single;
}

// Replaces "&" in a nested key with its parent, as native nesting does: "&" means :is(<parent>). Around one compound
// selector :is() changes nothing, so the plain parent is written then.
function resolveNested(parent: string, key: string): string {
  const replacement = isSingleCompound(parent) ? parent : `:is(${parent})`;
  return replaceNestingSelector(key, replacement);
}

// The index of the first top-level "::" in a selector, or -1 when it has no pseudo-element.
function pseudoElementIndex(selector: string): number {
  let found = -1;
  forEachTopLevel(selector, (char, index) => {
    if (found === -1 && char === ":" && selector[index + 1] === ":") found = index;
  });
  return found;
}

// Native CSS reads a nested item without "&" as a descendant of the parent. The engine asks for the "&", because the
// item could as well mean an ancestor or the element itself. Returns the reason, or undefined when every item has one.
// A key with one item, such as "[data-x='a&b']", whose only "&" is in a quoted string, needs one too.
function nestingSelectorProblem(key: string): string | undefined {
  const items = splitSelectorList(key);
  const item = items.find(listItem => !hasNestingSelector(listItem));
  if (item === undefined) return undefined;
  const needs = items.length > 1 ? "Every item in a list key needs \"&\"" : "A selector key needs \"&\" outside quotes";
  return `${needs}. Write "& ${item}" for a descendant (what native CSS assumes), "${item} &" for an ancestor, or "&${item}" for the element itself`;
}

// A selector key under a pseudo-element matches nothing in native CSS, because "&" can't stand for a pseudo-element
// (CSS Nesting §4). Returns the reason, with a fix, or undefined when the parent has no pseudo-element.
function pseudoElementParentProblem(parentSelector: string, key: string): string | undefined {
  const items = splitSelectorList(parentSelector);
  const pseudoElementItem = items.find(item => pseudoElementIndex(item) !== -1);
  if (!pseudoElementItem) return undefined;
  if (items.length > 1) {
    return `A selector key can't go inside a list key with a pseudo-element item ("${pseudoElementItem}"), because "&" can't stand for a pseudo-element. Split the list into one key per item`;
  }
  const reason = "A selector key can't go inside a pseudo-element key, because \"&\" can't stand for a pseudo-element, so the rule would match nothing";
  // A key such as "&:hover" can join the parent's chain, before or after the pseudo-element.
  if (/^&:[^&]*$/.test(key)) {
    const suffix = key.slice(1);
    const at = pseudoElementIndex(parentSelector);
    const pseudoElement = parentSelector.slice(at);
    return `${reason}. Write one key instead: "${parentSelector.slice(0, at)}${suffix}${pseudoElement}" styles the ${pseudoElement} of an element that matches ${suffix}, and "${parentSelector}${suffix}" styles a ${pseudoElement} that matches ${suffix}`;
  }
  return `${reason}. Put the selector key outside the pseudo-element key, as in { "& span": { "&::before": ... } }`;
}

// A quoted string, with any escaped characters in it, or a closed comment. split() keeps it, so these are the odd items.
// A comment is matched so that a quote inside it, as in "/* it's */", doesn't start a string. Its text is outside quotes.
const quotedStringOrComment = /("(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\/\*[\s\S]*?\*\/)/;

// Splits text into [part, isQuoted] pairs. A comment counts as outside quotes.
function splitQuoted(text: string): [string, boolean][] {
  return text.split(quotedStringOrComment).map((part, i) => [part, i % 2 === 1 && !part.startsWith("/*")]);
}

// Collapses each whitespace run outside quotes into one space and trims the ends, so values that differ only in
// whitespace make one rule and one class.
function normalizeWhitespace(text: string): string {
  return splitQuoted(text).map(([part, isQuoted]) => (isQuoted ? part : part.replace(/\s+/g, " "))).join("").trim();
}

const quotedWhitespaceReason = "A quoted string in a class name can hold spaces but no other whitespace. Write the character as a CSS escape, such as \"\\9 \" for a tab";

// Encodes a key or a value for a class name, so that different texts make different classes (ADR 0005, section 8).
// Outside quotes a whitespace run becomes one "_", and inside quotes each space does. A literal "\" becomes "\\" and then
// a literal "_" becomes "\_", so "__" outside quotes only joins class parts. Returns undefined when a quoted string
// holds whitespace other than a space, which has no encoding.
function encodeClassText(text: string): string | undefined {
  const parts = splitQuoted(normalizeWhitespace(text));
  if (parts.some(([part, isQuoted]) => isQuoted && /[^\S ]/.test(part))) return undefined;
  return parts.map(([part]) => part.replace(/[\\_]/g, char => `\\${char}`).replace(/ /g, "_")).join("");
}

// A camelCase property becomes kebab-case. A custom property, such as "--childColor", stays as written, because its
// name is case-sensitive and var(--childColor) must find it.
export function toCSSProperty(prop: string): string {
  if (prop.startsWith("--")) return prop;
  return prop.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);
}

// Turns a declarations object into [property, value] pairs. Null and undefined values are
// skipped so conditional styles emit nothing. A firstThatWorks() value passes through. Other object and array values throw.
export function flattenEntries(obj: Record<string, unknown>): [string, string | FirstThatWorks][] {
  return Object.entries(obj).flatMap(([key, val]): [string, string | FirstThatWorks][] => {
    if (val === null || val === undefined) return [];
    if (isFirstThatWorks(val)) return [[key, val]];
    if (Array.isArray(val)) {
      throw new Error(
        `design-engine: "${key}" has an array value. For a fallback, use firstThatWorks(), such as minHeight: firstThatWorks("100dvh", "100vh"). For a value per side, use longhands, such as paddingBlock and paddingInline.`,
      );
    }
    if (typeof val === "object") {
      throw new Error(
        `design-engine: "${key}" has an object value. Use standard CSS properties with string values, such as paddingBlock and paddingInline instead of { v, h }.`,
      );
    }
    return [[key, String(val)]];
  });
}

// A plain value that reads as a firstThatWorks() call would share a class with the call, so it's refused.
const fallbackTextReason = "A value can't be the text \"firstThatWorks(...)\". Import firstThatWorks from \"@thega/design-engine\" and call it, such as minHeight: firstThatWorks(\"100dvh\", \"100vh\")";

const customPropertyFallbackReason = "A custom property accepts any value, so the browser always keeps the last declaration and firstThatWorks() has no effect. Use firstThatWorks() with plain values on the property itself instead, such as minHeight: firstThatWorks(\"100dvh\", \"100vh\")";

// Builds the theme-dependent engine functions. Class names take their token names
// from this theme, and "@" keys resolve against its atRuleAliases. The browser's css() imports this, so it has no
// css-tree. atomic-css.ts writes and sorts the stylesheet in Node.
export function createEngine(theme: EngineTheme) {
  const tokenMaps = buildTokenMap(theme);
  // The class name for a property and its normalized values, as written, after the encoded class prefix parts. A
  // firstThatWorks() value is named by its call, such as "[firstThatWorks(100dvh,_100vh)]", so it never shares a class
  // with a plain value such as "Inter, Arial". Undefined when a value has no encoding.
  function toClassName(prop: string, values: string[], isFallback: boolean, prefix: string[]): string | undefined {
    const tokenName = isFallback ? tokenMaps.fallback.get(fallbackKey(values)) : tokenMaps.plain.get(values[0]);
    const encodedValue = tokenName === undefined ? encodeClassText(isFallback ? callText(values) : values[0]) : tokenName;
    if (encodedValue === undefined) return undefined;
    return [...prefix, `${prop}_${tokenName ?? `[${encodedValue}]`}`].join("__");
  }

  // Walks one style object and returns its rules, and the problems with its keys. Every key that isn't a "&", ":" or
  // "@" key is a CSS property. A "&" key nests a selector, where "&" stands for the parent's selector: the atomic class
  // at the top, or the parent "&" key's selector below it. So "&:hover": { "&::before": ... } has the selector
  // template "&:hover::before", the same as the flat key, and both make the same class, because consecutive "&" keys
  // make one class prefix. An alias key wraps its rules in its at-rule and adds its own part to the class prefix.
  function walkStyle(obj: Record<string, unknown>): StyleWalk {
    // backops-solidjs#31 removed the base key. Untyped callers can still pass one, so say so
    // instead of the generic object-value error from flattenEntries.
    if ("base" in obj) {
      throw new Error(
        "design-engine: style objects have no \"base\" key. Remove \"base\" and pass a plain style object, with default-state styles as top-level keys, such as { color: ..., \"&:hover\": { ... } }.",
      );
    }
    const rules: CSSRule[] = [];
    const problems: StyleProblem[] = [];

    function walk(styles: Record<string, unknown>, scope: Scope): void {
      const props = Object.fromEntries(Object.entries(styles).filter(([k]) => !isConditionKey(k)));
      // The keys were checked on the way down, so their parts always have an encoding.
      const prefix = (scope.part ? [...scope.prefix, scope.part] : scope.prefix).map(part => encodeClassText(part)!);
      for (const [prop, rawValue] of flattenEntries(props)) {
        const isFallback = isFirstThatWorks(rawValue);
        const values = isFallback ? rawValue.values.map(normalizeWhitespace) : [normalizeWhitespace(rawValue)];
        if (isFallback && prop.startsWith("--")) {
          problems.push({ path: scope.path, key: prop, reason: customPropertyFallbackReason });
          continue;
        }
        if (!isFallback && values[0].startsWith("firstThatWorks(")) {
          problems.push({ path: scope.path, key: prop, reason: fallbackTextReason });
          continue;
        }
        const cls = toClassName(prop, values, isFallback, prefix);
        if (cls === undefined) {
          problems.push({ path: scope.path, key: prop, reason: quotedWhitespaceReason });
          continue;
        }
        const classSelector = `.${cssEscape(cls)}`;
        rules.push({
          cls,
          classSelector,
          selector: scope.selector ? replaceNestingSelector(scope.selector, classSelector) : classSelector,
          key: prop,
          property: toCSSProperty(prop),
          values: isFallback ? cssOrder(values) : values,
          atRules: scope.atRules,
          condition: scope.condition,
          aliases: scope.aliases,
          mergeKey: JSON.stringify([scope.atRules, scope.selector ?? "&"]),
        });
      }

      for (const [key, val] of Object.entries(styles)) {
        // A condition set to undefined or null emits nothing, so `{ "&:hover": isActive ? {...} : undefined }` works.
        if (val === undefined || val === null || !isConditionKey(key)) continue;
        const path = [...scope.path, key];
        // A string value under a condition key would otherwise be walked one character at a time. A "--" key with "&" in
        // it is the likely cause, because it reads as a custom property but is a selector.
        if (!key.startsWith(":") && (typeof val !== "object" || Array.isArray(val))) {
          const customPropertyHint = key.startsWith("--") ? ". A custom property name can't hold \"&\"" : "";
          problems.push({ path: scope.path, key, reason: `A key with "&" or "@" is a condition, so its value is a style object, such as { color: "red" }${customPropertyHint}` });
          continue;
        }
        if (key.includes("&")) {
          const problem = (encodeClassText(key) === undefined ? quotedWhitespaceReason : undefined)
            ?? nestingSelectorProblem(key)
            ?? (scope.selector && pseudoElementParentProblem(scope.selector, key));
          if (problem) {
            problems.push({ path: scope.path, key, reason: problem });
            continue;
          }
          // Keys that differ only in whitespace are one selector, so they make one class and merge in css().
          const selectorKey = normalizeWhitespace(key);
          walk(val as Record<string, unknown>, {
            ...scope,
            path,
            part: scope.part ? resolveNested(scope.part, selectorKey) : selectorKey,
            selector: scope.selector ? resolveNested(scope.selector, selectorKey) : selectorKey,
            condition: selectorKey,
          });
        }
        else if (key.startsWith(":")) {
          problems.push({ path: scope.path, key, reason: `A pseudo-class or pseudo-element key needs "&" in front, as in native CSS nesting. Write "&${key}", or "& ${key}" for a descendant` });
        }
        else if (key.startsWith("@")) {
          const aliasReason = aliasProblem(key, theme.atRuleAliases);
          if (aliasReason) {
            problems.push({ path: scope.path, key, reason: aliasReason });
            continue;
          }
          // The alias is its own class part, so a "&" key after it starts a new part. The selector carries on.
          walk(val as Record<string, unknown>, {
            ...scope,
            path,
            prefix: [...scope.prefix, ...(scope.part ? [scope.part] : []), key],
            part: undefined,
            atRules: [...scope.atRules, theme.atRuleAliases[key]],
            aliases: [...scope.aliases, key],
            condition: key,
          });
        }
      }
    }

    walk(obj, { path: [], prefix: [], atRules: [], aliases: [] });
    return { rules, problems };
  }

  function generateAtomicRules(styleObjs: Record<string, unknown>[]): CSSRule[] {
    return styleObjs.flatMap(obj => rulesOrThrow(walkStyle(obj)));
  }

  return { walkStyle, generateAtomicRules };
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

// A firstThatWorks() value writes one declaration per value, in CSS order.
function toDeclarations(props: Record<string, unknown>): [string, string][] {
  return flattenEntries(props).flatMap(([prop, value]) =>
    (isFirstThatWorks(value) ? cssOrder(value.values) : [value]).map((v): [string, string] => [toCSSProperty(prop), v]),
  );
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

// A base rule: its selector, its declarations, and the at-rules of the aliases above it, outermost first.
export type BaseBlock = DeclarationBlock & {
  atRules: string[];
  // The alias keys above the rule, in the order written. Plain base rules have none.
  aliases: string[];
};

// Turns selector-keyed base styles (base.ts) into one block per selector.
// Top-level keys are CSS selectors. Nested keys containing "&" are resolved against the parent selector, and "@" keys
// are aliases from atRuleAliases, which wrap their rules in the alias's at-rule. Everything else is a CSS property.
// A selector with only nested keys still gets a block, with no declarations, so the validator can check it.
// The plain rules come first, in the order written. The alias rules follow, sorted as the atomic alias rules are: by
// their aliases, outer alias first, with starting-style rules last. Rules with the same aliases keep the order written,
// because a later base rule wins a tie.
export function collectBaseRules(baseObj: Record<string, unknown>, atRuleAliases: Record<string, string>): BaseBlock[] {
  const blocks: BaseBlock[] = [];

  function processSelector(selector: string, styles: Record<string, unknown>, atRules: string[], aliases: string[]): void {
    const directProps: Record<string, unknown> = {};
    const nested: [string, Record<string, unknown>][] = [];

    for (const [key, val] of Object.entries(styles)) {
      const isSelector = key.includes("&");
      if (!isSelector && !key.startsWith("@")) {
        directProps[key] = val;
        continue;
      }
      const fail = (reason: string) => new Error(`design-engine: base selector "${selector}": "${key}": ${reason}.`);
      // A string value would otherwise be walked one character at a time. For an "&" key, a "--" key with "&" in it
      // is the likely cause, because it reads as a custom property but is a selector.
      if (typeof val !== "object" || val === null || Array.isArray(val)) {
        const customPropertyHint = key.startsWith("--") ? ". A custom property name can't hold \"&\"" : "";
        const kind = isSelector ? "A key with \"&\" is a nested selector" : "A key with \"@\" is an alias";
        throw fail(`${kind}, so its value is a style object, such as { color: "red" }${customPropertyHint}`);
      }
      if (!isSelector) {
        const problem = aliasProblem(key, atRuleAliases);
        if (problem) throw fail(problem);
      }
      nested.push([key, val as Record<string, unknown>]);
    }

    blocks.push({ selector, declarations: toDeclarations(directProps), atRules, aliases });

    for (const [key, nestedStyles] of nested) {
      if (key.includes("&")) processSelector(resolveNested(selector, key), nestedStyles, atRules, aliases);
      else processSelector(selector, nestedStyles, [...atRules, atRuleAliases[key]], [...aliases, key]);
    }
  }

  for (const [selector, styles] of Object.entries(baseObj)) {
    // An alias or a raw at-rule here would be read as a selector and give a misleading error.
    if (selector.startsWith("@")) {
      throw new Error(
        `design-engine: base selector "${selector}": A top-level key in base styles is a selector, so an "@" key goes inside one, such as nav: { "@print": { display: "none" } }.`,
      );
    }
    processSelector(selector, styles as Record<string, unknown>, [], []);
  }

  const compareAliases = createAliasOrder(atRuleAliases);
  const aliasBlocks = blocks
    .filter(block => block.aliases.length > 0)
    .map(block => ({ block, isStarting: isStartingStyle(block.atRules) }))
    // Array.prototype.sort is stable, so equal blocks keep the order written.
    .sort((a, b) => Number(a.isStarting) - Number(b.isStarting) || compareAliases(a.block.aliases, b.block.aliases))
    .map(({ block }) => block);
  return [...blocks.filter(block => block.aliases.length === 0), ...aliasBlocks];
}

// A base starting-style rule gets ":not(#\\#)" at the end of each selector in its list, before any pseudo-element, as
// an atomic one does after its class (ADR 0005, section 11). It matches the same elements and gains an ID's
// specificity, so a starting value beats a more specific base rule, such as "dialog[open]" over "dialog".
function withStartingBoost(selector: string): string {
  return splitSelectorList(selector).map((item) => {
    const index = pseudoElementIndex(item);
    return index === -1 ? `${item}:not(#\\#)` : `${item.slice(0, index)}:not(#\\#)${item.slice(index)}`;
  }).join(", ");
}

// Generates CSS text for the collected base rules. Skips blocks with no declarations.
// An alias rule is wrapped in its at-rules, outermost first, and a starting-style rule gets the boost above.
export function serializeBaseRules(blocks: BaseBlock[]): string {
  return blocks
    .filter(block => block.declarations.length > 0)
    .map((block) => {
      const selector = isStartingStyle(block.atRules) ? withStartingBoost(block.selector) : block.selector;
      return wrapInAtRules(block.atRules, `${selector}{${serializeDeclarations(block.declarations)}}`);
    })
    .join("\n");
}
