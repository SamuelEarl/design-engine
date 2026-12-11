// Checks resolved CSS against the CSS grammar with css-tree. It knows nothing about the theme,
// the builder, or the plugin. css-tree runs only in Node, so nothing in the browser imports this file.
import { createRequire } from "node:module";
import { generate, lexer, parse, walk } from "css-tree";
import type { Atrule, CssNode } from "css-tree";
import { forgivingPseudoClasses, pseudoSelectors, startingStylePattern } from "./mappings.ts";

// mdn-data has no JSON module exports, so it is read with require, as css-tree reads it.
const require = createRequire(import.meta.url);
const mdnSelectors = require("mdn-data/css/selectors.json") as Record<string, unknown>;

// `property` is the CSS name (kebab-case). `source` says where the declaration came from, for the error. `origin` says
// what kind of input it came from, which picks the `!important` reason. Leave it out for a css() style.
export type Declaration = { property: string; value: string; source: string; origin?: DeclarationOrigin };

export type DeclarationOrigin = "base" | "keyframe" | "colorToken";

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

// CSS drops comments when it reads a value, so whitespace and closed comments can sit between "!" and "important".
const importantPattern = /^!(?:\s|\/\*[\s\S]*?\*\/)*important/i;

// Why !important isn't needed, for each kind of input. A css() style doesn't need it, because css() already makes the
// last argument win. A base style mustn't have it: !important reverses the layer order, so an !important rule in the
// base layer would beat every atomic class. Browsers ignore an !important declaration in a keyframe. A color token is
// only a color.
function importantReason(origin: DeclarationOrigin | undefined): string {
  switch (origin) {
    case "base":
      return "`!important` is not supported in base styles: an `!important` base rule would beat every atomic class, so no `css()` style could override it";
    case "keyframe":
      return "`!important` is not supported in a keyframe: browsers ignore a declaration with `!important` in a keyframe";
    case "colorToken":
      return "`!important` is not supported in a color token: write only the color, such as \"oklch(0.2 0 0)\"";
    default:
      return "`!important` is not supported: `css()` already makes the last argument win, so pass the override as a later argument";
  }
}

// A custom property name: "--" and then letters, digits, "-", "_" or non-ASCII characters. "--" alone is reserved.
const customPropertyName = /^--[\w\u{80}-\u{10FFFF}-]+$/u;

// What is wrong with a custom property, or undefined. css-tree can't check its value, because a custom property accepts
// almost any value. But the value must stay inside its declaration: a ";", "{" or "}" outside quotes would end it, or
// the rule, and write CSS that the class name doesn't describe. Each "(" and "[" must close, in order, for the same
// reason, and so must each quote and "/*" comment. A "\" escapes the next character, inside quotes or out, so a value
// can't end with one: it would escape the "}" that closes the rule. A string can't hold a raw newline, because CSS ends
// the string there and the rest of the line starts a new one. A comment is skipped, so a quote or ";" in it is fine.
// "!important" fails outside quotes and comments, as in any other value, and is fine inside them, where it is only text.
function customPropertyProblem(property: string, value: string, origin: DeclarationOrigin | undefined): string | undefined {
  if (!customPropertyName.test(property)) {
    return "A custom property name is \"--\" and then letters, digits, \"-\", \"_\" or non-ASCII characters, such as \"--childColor\"";
  }
  const unbalanced = "A custom property value needs each \"(\" and \"[\" closed, in order, as in \"calc((1px + 2px) * 2)\"";
  const closers: string[] = [];
  let quote: string | undefined;
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    if (char === "\\") {
      if (i === value.length - 1) return "A custom property value can't end with \"\\\", because it would escape the \"}\" that closes the rule";
      i++;
    }
    else if (quote) {
      if (/[\n\r\f]/.test(char)) return "A custom property value can't hold a newline inside quotes. Write it as the CSS escape \"\\a \"";
      quote = char === quote ? undefined : quote;
    }
    else if (char === "/" && value[i + 1] === "*") {
      const end = value.indexOf("*/", i + 2);
      if (end === -1) return "A custom property value has a \"/*\" comment with no closing \"*/\"";
      i = end + 1;
    }
    else if (char === "\"" || char === "'") quote = char;
    else if (char === "!" && importantPattern.test(value.slice(i))) return importantReason(origin);
    else if (char === ";" || char === "{" || char === "}") {
      return `A custom property value can't hold "${char}" outside quotes, because it ends the declaration or the rule`;
    }
    else if (char === "(") closers.push(")");
    else if (char === "[") closers.push("]");
    else if ((char === ")" || char === "]") && closers.pop() !== char) return unbalanced;
  }
  if (quote) return "A custom property value has a quote with no closing quote";
  return closers.length > 0 ? unbalanced : undefined;
}

function checkDeclaration({ property, value, source, origin }: Declaration): ValidationError | undefined {
  const fail = (reason: string): ValidationError => ({ source, property, value, reason });
  // A custom property checks !important itself, because its value can hold the text in quotes or a comment.
  if (property.startsWith("--")) {
    const reason = customPropertyProblem(property, value, origin);
    return reason ? fail(reason) : undefined;
  }
  if (/!\s*important/i.test(value)) return fail(importantReason(origin));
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

// Every pseudo-class and pseudo-element a browser knows, as ":hover", "::before", or ":nth-child()" for a functional
// one: MDN's list, and the pseudo-state order list in case MDN lags behind it.
const knownPseudos = new Set([...Object.keys(mdnSelectors).filter(name => name.startsWith(":")), ...pseudoSelectors]);

// The pseudo-elements that CSS 2 wrote with one colon. Browsers still accept the old spelling, but the engine writes
// pseudo-elements with two colons only, so "&:before" and "&::before" don't make two classes for one rule.
const legacyPseudoElements = new Set(["before", "after", "first-line", "first-letter"]);

const vendorPrefix = /^-(?:webkit|moz|ms)-/;

type PseudoNode = Extract<CssNode, { type: "PseudoClassSelector" | "PseudoElementSelector" }>;

function isPseudoNode(node: CssNode): node is PseudoNode {
  return node.type === "PseudoClassSelector" || node.type === "PseudoElementSelector";
}

// A pseudo as written, such as ":hover", "::before", or ":nth-child()".
function pseudoText(node: PseudoNode): string {
  const colons = node.type === "PseudoElementSelector" ? "::" : ":";
  return `${colons}${node.name.toLowerCase()}${node.children ? "()" : ""}`;
}

// A browser drops a whole rule when it doesn't know one of its pseudos, so an unknown or misspelled one fails the
// build. A vendor-prefixed name passes, because the browsers that don't know it are expected to drop it.
function unknownPseudo(selectorList: CssNode): string | undefined {
  let reason: string | undefined;
  walk(selectorList, (node) => {
    if (reason || !isPseudoNode(node)) return;
    const name = node.name.toLowerCase();
    if (vendorPrefix.test(name) || knownPseudos.has(pseudoText(node))) return;
    if (node.type === "PseudoClassSelector" && legacyPseudoElements.has(name) && !node.children) {
      reason = `":${name}" is the old single-colon spelling of a pseudo-element. Write "::${name}"`;
      return;
    }
    const kind = node.type === "PseudoElementSelector" ? "pseudo-element" : "pseudo-class";
    reason = `"${pseudoText(node)}" is not a known ${kind}. Check the spelling`;
  });
  return reason;
}

// The vendor-prefixed pseudos in one item of a selector list. Those inside :is() and :where() don't count, because
// those two forgive an argument a browser doesn't know. Those inside :not() and :has() do.
function vendorPseudos(item: CssNode): string[] {
  const pseudos: string[] = [];
  walk(item, (node) => {
    if (!isPseudoNode(node)) return;
    const name = node.name.toLowerCase();
    if (node.type === "PseudoClassSelector" && forgivingPseudoClasses.has(name)) return walk.skip;
    if (vendorPrefix.test(name)) pseudos.push(pseudoText(node).replace("()", ""));
  });
  return pseudos;
}

// A browser that doesn't know a vendor-prefixed pseudo drops the whole list it is in, so the other items stop
// working too. A list fails when one item has a vendor-prefixed pseudo and another item has no pseudo with that
// prefix. Items that all share one prefix, such as "::-webkit-scrollbar" and "::-webkit-scrollbar-corner", are fine,
// because they only ever work in the same browsers.
function mixedVendorList(selectorList: CssNode): string | undefined {
  if (selectorList.type !== "SelectorList" || selectorList.children.size < 2) return undefined;
  const items = selectorList.children.toArray().map(vendorPseudos);
  const prefixOf = (pseudo: string) => vendorPrefix.exec(pseudo.replace(/^:+/, ""))![0];
  const pseudo = items.flat().find(name => !items.every(item => item.some(other => prefixOf(other) === prefixOf(name))));
  if (pseudo === undefined) return undefined;
  return `A list with "${pseudo}" in some items and not others is dropped whole by a browser that doesn't know it. Write each item as its own key, or wrap a vendor-prefixed pseudo-class in ":is()", which forgives it`;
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
  const reason = danglingCombinator(selectorList) ?? unknownPseudo(selectorList) ?? mixedVendorList(selectorList);
  return reason ? fail(reason) : undefined;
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

// A theme.atRuleAliases entry, such as name "@md" and value "@media (width >= 768px)".
export type AtRuleAliasInput = { name: string; value: string; source: string };

// The at-rules an alias can be: the conditional at-rules that wrap style rules, and @starting-style, which the engine
// sorts after every other rule (ADR 0005, section 11).
const aliasAtRules = new Set(["media", "container", "supports", "starting-style"]);

// The name, "@" included, is the class-name prefix. A class name can't hold whitespace, and "_" would blur the
// "__" separator, so the name is letters and digits.
const aliasNamePattern = /^@[A-Za-z0-9]+$/;

type ParsedAlias = { atRule: Atrule; error?: undefined } | { atRule?: undefined; error: string };
// An alias with its value parsed once, for both the alias check and the width order check.
type ParsedAliasInput = AtRuleAliasInput & ParsedAlias;

// Parses an alias value as one at-rule followed by an empty block, which the engine adds when it writes a rule.
// The error is css-tree's first message, or ours when the value is something other than one at-rule.
function parseAlias(value: string): ParsedAlias {
  const example = "@media (width >= 768px)";
  // An old breakpoint value such as "900px" gets the at-rule it should become as the example.
  if (!value.trimStart().startsWith("@")) {
    const suggestion = lexer.matchType("length", value).error ? example : `@media (width >= ${value.trim()})`;
    return { error: `An alias must be a full at-rule, such as "${suggestion}"` };
  }
  const oneAtRule = `An alias must be one at-rule with no block, such as "${example}"`;
  // css-tree's message for a block after the alias would be "Selector is expected", which doesn't say what's wrong.
  if (/[{};]/.test(value)) return { error: oneAtRule };
  // Native CSS drops an @starting-style rule with a condition without a word. css-tree's message for it, such as
  // "\")\" is expected", doesn't say what's wrong either.
  if (startingStylePattern.test(value) && value.replace(startingStylePattern, "").trim() !== "") {
    return { error: "@starting-style takes no condition. Write \"@starting-style\", and nest it inside another alias for a condition, such as \"@md\": { \"@starting\": … }" };
  }
  const parseErrors: string[] = [];
  const stylesheet = parse(`${value}{}`, { context: "stylesheet", onParseError: error => parseErrors.push(error.message) });
  if (parseErrors.length > 0) return { error: parseErrors[0] };
  const nodes = stylesheet.type === "StyleSheet" ? stylesheet.children.toArray() : [];
  const [atRule] = nodes;
  if (nodes.length !== 1 || atRule.type !== "Atrule") return { error: oneAtRule };
  const name = atRule.name.toLowerCase();
  if (!aliasAtRules.has(name)) return { error: "An alias must be an @media, @container, @supports or @starting-style at-rule" };
  if (!atRule.prelude && name !== "starting-style") return { error: `An alias needs a condition, such as "${example}"` };
  return { atRule };
}

// The engine writes the alias value as is, around each rule, so it must be one whole at-rule.
function checkAtRuleAlias({ name, value, source, error }: ParsedAliasInput): ValidationError[] {
  const errors: ValidationError[] = [];
  if (!aliasNamePattern.test(name)) errors.push({ source, reason: "An alias name must be \"@\" followed by letters and digits, such as \"@md\"" });
  if (error) errors.push({ source, value, reason: error });
  return errors;
}

// The width of a width alias: an @media alias whose whole condition is (min-width: X) or (width >= X).
// Returns undefined for every other alias, so @container, max-width, width <, and combined queries skip the
// width checks.
function aliasWidth(atRule: Atrule): string | undefined {
  if (atRule.name.toLowerCase() !== "media" || !atRule.prelude || atRule.prelude.type !== "AtrulePrelude") return undefined;
  const [queryList, ...restOfPrelude] = atRule.prelude.children.toArray();
  if (restOfPrelude.length > 0 || queryList?.type !== "MediaQueryList") return undefined;
  const [query, ...otherQueries] = queryList.children.toArray();
  if (otherQueries.length > 0 || query?.type !== "MediaQuery" || query.modifier || query.mediaType) return undefined;
  const [feature, ...rest] = query.condition?.children.toArray() ?? [];
  if (rest.length > 0) return undefined;
  if (feature?.type === "Feature" && feature.name.toLowerCase() === "min-width" && feature.value) return generate(feature.value);
  if (
    feature?.type === "FeatureRange"
    && feature.left.type === "Identifier" && feature.left.name.toLowerCase() === "width"
    && feature.leftComparison === ">=" && feature.right === null
  ) {
    return generate(feature.middle);
  }
  return undefined;
}

// The engine writes alias rules in theme order, and a later rule wins, so each width alias must be wider than
// the one before it. Widths in different units can't be compared, because a rem or em width moves with the
// browser's font size setting. So every width must be a number and one shared unit. 0 needs no unit. var()
// doesn't work in a media query, so it fails the length check. Aliases that aren't widths skip these checks.
function checkAliasWidths(aliases: ParsedAliasInput[]): ValidationError[] {
  const errors: ValidationError[] = [];
  let previous: { width: number; unit: string; source: string; widthText: string } | undefined;

  for (const { value, source, atRule } of aliases) {
    const widthText = atRule && aliasWidth(atRule);
    if (widthText === undefined) continue;
    const fail = (reason: string) => errors.push({ source, value, reason });
    if (lexer.matchType("length", widthText).error) {
      fail("A width must be a length, such as 900px or 40rem");
      continue;
    }
    const match = /^(\d*\.?\d+)([a-z]*)$/i.exec(widthText);
    if (!match) {
      fail("A width must be a number and a unit, such as 900px, so the build can check the width order");
      continue;
    }
    const width = Number(match[1]);
    const unit = width === 0 ? "" : match[2].toLowerCase();
    if (previous?.unit && unit && unit !== previous.unit) {
      fail(`Every width alias must use the same unit, and ${previous.source} uses ${previous.unit}`);
      continue;
    }
    if (previous && width <= previous.width) {
      fail(`Width aliases must go from narrowest to widest, and this one is not wider than ${previous.source} (${previous.widthText})`);
      continue;
    }
    previous = { width, unit: unit || (previous?.unit ?? ""), source, widthText };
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

// Returns every error: declarations, then selectors, then keyframe stops, then at-rule aliases, then font
// faces, then font stacks, each group in input order. Aliases must be in theme order.
export function validate(input: {
  declarations: Declaration[];
  selectors: SelectorInput[];
  keyframeStops?: SelectorInput[];
  atRuleAliases?: AtRuleAliasInput[];
  fontFaces?: FontFaceInput[];
  fontStacks?: Declaration[];
}): ValidationError[] {
  const atRuleAliases = (input.atRuleAliases ?? []).map((alias): ParsedAliasInput => ({ ...alias, ...parseAlias(alias.value) }));
  const fontFaces = input.fontFaces ?? [];
  const declared = declaredFamilies(fontFaces);
  return [
    ...input.declarations.map(checkDeclaration),
    ...input.selectors.map(checkSelector),
    ...(input.keyframeStops ?? []).map(checkKeyframeStop),
    ...atRuleAliases.flatMap(checkAtRuleAlias),
    ...checkAliasWidths(atRuleAliases),
    ...fontFaces.flatMap(checkFontFace),
    ...(input.fontStacks ?? []).map(stack => checkFontStack(declared, stack)),
  ].filter((error): error is ValidationError => error !== undefined);
}
