// Checks resolved CSS against the CSS grammar with css-tree. It knows nothing about the theme,
// the builder, or the plugin. css-tree runs only in Node, so nothing in the browser imports this file.
import { lexer, parse } from "css-tree";

// `property` is the CSS name (kebab-case). `source` says where the declaration came from.
export type Declaration = { property: string; value: string; source: string };

// A selector, or a keyframe stop such as "from" or "0%, 50%".
export type SelectorInput = { selector: string; source: string };

// `reason` is css-tree's message, or ours for the checks css-tree doesn't make.
// A declaration error has `property` and `value`, a selector or keyframe stop error has `selector`, and a
// missing @font-face descriptor error has `property` only.
export type ValidationError = {
  source: string;
  property?: string;
  value?: string;
  selector?: string;
  reason: string;
};

function checkDeclaration({ property, value, source }: Declaration): ValidationError | undefined {
  const fail = (reason: string): ValidationError => ({ source, property, value, reason });
  // The engine builds class names from values, so it can't support !important.
  if (/!\s*important/i.test(value)) return fail("`!important` is not supported");
  // Custom properties accept any value.
  if (property.startsWith("--")) return undefined;
  // css-tree can't match a value that uses var(), so those values are skipped. The skip only
  // recognizes lowercase var(), so other spellings fail here with a clear reason.
  const varCalls = value.match(/var\(/gi) ?? [];
  if (varCalls.some(call => call !== "var(")) return fail("Write `var()` in lowercase");
  if (varCalls.length > 0) return undefined;
  const { error } = lexer.matchProperty(property, value);
  return error ? fail(error.message) : undefined;
}

// css-tree accepts a combinator with no selector on one side, such as "a > > b" or "a >",
// but browsers drop the whole rule. Only top-level selectors are checked, because a
// relative selector inside :has() can start with a combinator.
function danglingCombinator(selectorList: ReturnType<typeof parse>): string | undefined {
  if (selectorList.type !== "SelectorList") return undefined;
  for (const selector of selectorList.children) {
    if (selector.type !== "Selector") continue;
    const parts = selector.children.toArray();
    for (const [index, part] of parts.entries()) {
      if (part.type !== "Combinator") continue;
      const previous = parts[index - 1];
      const next = parts[index + 1];
      if (!previous || !next || previous.type === "Combinator") {
        return `Combinator "${part.name}" needs a selector on each side`;
      }
    }
  }
  return undefined;
}

function checkSelector({ selector, source }: SelectorInput): ValidationError | undefined {
  const fail = (reason: string): ValidationError => ({ source, selector, reason });
  // css-tree throws on most broken selectors, so those errors come from the catch block.
  let selectorList: ReturnType<typeof parse>;
  try {
    selectorList = parse(selector, { context: "selectorList" });
  }
  catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }
  // css-tree drops a trailing comma, but browsers drop the whole rule.
  if (selector.trim().endsWith(",")) return fail("Selector list ends with a comma");
  const combinatorReason = danglingCombinator(selectorList);
  return combinatorReason ? fail(combinatorReason) : undefined;
}

function isKeyframeStop(stop: string): boolean {
  if (stop === "from" || stop === "to") return true;
  const percentage = /^(\d+(?:\.\d+)?|\.\d+)%$/.exec(stop);
  return percentage !== null && Number(percentage[1]) <= 100;
}

// A stop is from, to, or a percentage from 0% to 100%. Several stops can share a block, separated by commas.
function checkKeyframeStop({ selector, source }: SelectorInput): ValidationError | undefined {
  const badStop = selector.split(",").map(stop => stop.trim()).find(stop => !isKeyframeStop(stop));
  if (badStop === undefined) return undefined;
  return { source, selector, reason: `"${badStop}" is not a keyframe stop. Use from, to, or a percentage from 0% to 100%` };
}

// A breakpoint value goes into "@media (min-width: <value>)", which takes only a length.
// The min-width property also accepts auto and percentages, so it is checked as <length> instead.
// var() doesn't work in a media query, so it fails here too.
function checkMediaQuery({ property, value, source }: Declaration): ValidationError | undefined {
  const { error } = lexer.matchType("length", value);
  if (!error) return undefined;
  return { source, property, value, reason: "A breakpoint must be a length, such as 900px or 40rem" };
}

// The engine writes breakpoint rules in theme order, and a later rule wins, so each breakpoint must be wider
// than the one before it. Widths in different units can't be compared, because a rem or em breakpoint moves
// with the browser's font size setting. So every breakpoint must be a number and one shared unit. 0 needs no unit.
// Values that aren't lengths are already reported by checkMediaQuery and are skipped here.
function checkMediaQueryOrder(mediaQueries: Declaration[]): ValidationError[] {
  const errors: ValidationError[] = [];
  let previous: { width: number; unit: string; source: string; value: string } | undefined;

  for (const mediaQuery of mediaQueries) {
    if (checkMediaQuery(mediaQuery)) continue;
    const { property, value, source } = mediaQuery;
    const match = /^(\d*\.?\d+)([a-z]*)$/i.exec(value);
    if (!match) {
      errors.push({ source, property, value, reason: "A breakpoint must be a number and a unit, such as 900px, so the build can check the breakpoint order" });
      continue;
    }
    const width = Number(match[1]);
    const unit = width === 0 ? "" : match[2].toLowerCase();
    if (previous?.unit && unit && unit !== previous.unit) {
      errors.push({ source, property, value, reason: `Every breakpoint must use the same unit, and ${previous.source} uses ${previous.unit}` });
      continue;
    }
    if (previous && width <= previous.width) {
      errors.push({ source, property, value, reason: `Breakpoints must go from narrowest to widest, and this one is not wider than ${previous.source} (${previous.value})` });
      continue;
    }
    previous = { width, unit: unit || (previous?.unit ?? ""), source, value };
  }

  return errors;
}

// An @font-face rule's descriptors as [name, value] pairs, with kebab-case names.
export type FontFaceInput = { source: string; descriptors: [string, string][] };

// A browser drops an @font-face rule that has no font-family or src.
const requiredDescriptors = ["font-family", "src"];

// css-tree checks each descriptor against the @font-face grammar, so a bad font-weight range, a src with a
// typo'd format(), or an unknown descriptor fails. var() doesn't work in @font-face, so css-tree's mismatch
// is the right error for it too.
function checkFontFace({ source, descriptors }: FontFaceInput): ValidationError[] {
  const errors: ValidationError[] = [];
  for (const [property, value] of descriptors) {
    const { error } = lexer.matchAtruleDescriptor("font-face", property, value);
    if (error) errors.push({ source, property, value, reason: error.message });
  }
  for (const property of requiredDescriptors) {
    if (!descriptors.some(([name]) => name === property)) {
      errors.push({ source, property, reason: `An @font-face rule needs a ${property} descriptor` });
    }
  }
  return errors;
}

// The generic families a browser always has a font for. A stack can start with one of these and needs no
// @font-face rule. The set also holds the CSS-wide keywords, because they name no font either.
const familiesWithoutFontFace = new Set([
  "serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "math", "emoji", "fangsong",
  "ui-serif", "ui-sans-serif", "ui-monospace", "ui-rounded",
  "inherit", "initial", "unset", "revert", "revert-layer",
]);

// The first name in a font-family value, without quotes. A quoted name is a family name even when it spells a
// generic family, so `generic` is true only for an unquoted keyword. Returns undefined when the value doesn't
// start with a name.
function firstFamilyName(value: string): { name: string; generic: boolean } | undefined {
  const node = parse(value, { context: "value" });
  if (node.type !== "Value") return undefined;
  const words: string[] = [];
  for (const part of node.children) {
    if (part.type === "String") return { name: part.value, generic: false };
    if (part.type !== "Identifier") break;
    words.push(part.name);
  }
  if (words.length === 0) return undefined;
  const name = words.join(" ");
  return { name, generic: words.length === 1 && familiesWithoutFontFace.has(name.toLowerCase()) };
}

// A stack must be a valid font-family value whose first name is a generic family or a declared font face.
// Otherwise the browser falls back to the next name with no warning. Family names match without case.
function checkFontStack(declared: Set<string>, { property, value, source }: Declaration): ValidationError | undefined {
  const fail = (reason: string): ValidationError => ({ source, property, value, reason });
  // css-tree can't match var(), and the first name must be known to check it against fontFaces.
  if (/var\(/i.test(value)) return fail("A font stack can't use var(), because the build checks its first name against fontFaces");
  const { error } = lexer.matchProperty("font-family", value);
  if (error) return fail(error.message);
  const first = firstFamilyName(value);
  if (!first || first.generic || declared.has(first.name.toLowerCase())) return undefined;
  return fail(`"${first.name}" has no fontFaces entry. Declare it in fontFaces, or start the stack with a generic family such as sans-serif or monospace`);
}

// The family names the font faces declare, lowercased.
function declaredFamilies(fontFaces: FontFaceInput[]): Set<string> {
  return new Set(fontFaces.flatMap(({ descriptors }) =>
    descriptors.flatMap(([name, value]) => {
      if (name !== "font-family") return [];
      const first = firstFamilyName(value);
      return first ? [first.name.toLowerCase()] : [];
    }),
  ));
}

// Returns every error: declarations, then selectors, then keyframe stops, then media queries, then
// breakpoint order, then font faces, then font stacks, each group in input order. Media queries must be in
// theme order.
export function validate(input: {
  declarations: Declaration[];
  selectors: SelectorInput[];
  keyframeStops?: SelectorInput[];
  mediaQueries?: Declaration[];
  fontFaces?: FontFaceInput[];
  fontStacks?: Declaration[];
}): ValidationError[] {
  const mediaQueries = input.mediaQueries ?? [];
  const fontFaces = input.fontFaces ?? [];
  const declared = declaredFamilies(fontFaces);
  return [
    ...input.declarations.map(checkDeclaration),
    ...input.selectors.map(checkSelector),
    ...(input.keyframeStops ?? []).map(checkKeyframeStop),
    ...mediaQueries.map(checkMediaQuery),
    ...checkMediaQueryOrder(mediaQueries),
    ...fontFaces.flatMap(checkFontFace),
    ...(input.fontStacks ?? []).map(stack => checkFontStack(declared, stack)),
  ].filter((error): error is ValidationError => error !== undefined);
}
