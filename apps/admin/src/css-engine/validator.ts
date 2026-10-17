// Checks resolved CSS against the CSS grammar with css-tree. It knows nothing about the theme,
// the builder, or the plugin. css-tree runs only in Node, so nothing in the browser imports this file.
import { lexer, parse } from "css-tree";

// `property` is the CSS name (kebab-case). `source` says where the declaration came from.
export type Declaration = { property: string; value: string; source: string };

// A selector, or a keyframe stop such as "from" or "0%, 50%".
export type SelectorInput = { selector: string; source: string };

// `reason` is css-tree's message, or ours for the checks css-tree doesn't make.
// A declaration error has `property` and `value`, a selector or keyframe stop error has `selector`.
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

// Returns every error: declarations, then selectors, then keyframe stops, then media queries, then
// breakpoint order, each group in input order. Media queries must be in theme order.
export function validate(input: {
  declarations: Declaration[];
  selectors: SelectorInput[];
  keyframeStops?: SelectorInput[];
  mediaQueries?: Declaration[];
}): ValidationError[] {
  const mediaQueries = input.mediaQueries ?? [];
  return [
    ...input.declarations.map(checkDeclaration),
    ...input.selectors.map(checkSelector),
    ...(input.keyframeStops ?? []).map(checkKeyframeStop),
    ...mediaQueries.map(checkMediaQuery),
    ...checkMediaQueryOrder(mediaQueries),
  ].filter((error): error is ValidationError => error !== undefined);
}
