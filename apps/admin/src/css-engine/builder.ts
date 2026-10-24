import type { AtRule } from "csstype";
import { collectFontFaces, collectGlobalRules, collectKeyframes, createEngine, serializeFontFaces, serializeGlobalRules, serializeKeyframes } from "./engine";
import type { DeclarationBlock, EngineTheme, KeyframesBlock, ShorthandTable } from "./engine";
import type { GlobalStyles, Keyframes, StyleObject } from "./types";
import { buildShorthandTable, pickShorthands } from "./shorthands";
import { colorVariableName } from "./utils";
import { validate } from "./validator";
import type { Declaration, FontFaceInput, SelectorInput, ValidationError } from "./validator";

export type BuildInput = {
  // fontFaces become @font-face rules. The first name in each fontFamilies stack must be one of their
  // font-family names or a generic family. A stack can be undefined, such as an optional monospace stack.
  theme: EngineTheme & {
    keyframes: Keyframes;
    fontFaces?: AtRule.FontFace[];
    fontFamilies?: Record<string, string | undefined>;
  };
  // colorModes.light holds the raw value of each color token, and becomes the :root variables. It is separate
  // from theme, so styles can't read a raw color through theme.
  colorModes?: { light: Record<string, string> };
  global: GlobalStyles;
  // Keyed by where each style came from, such as "elementSizes.md". Error messages use the key.
  styles: Record<string, StyleObject>;
};

// The table doesn't depend on the theme, so every engine shares one.
const shorthandTable = buildShorthandTable();

// One engine per theme object, so dev rebuilds don't rebuild the token and media query maps.
const engines = new WeakMap<EngineTheme, ReturnType<typeof createEngine>>();

function engineFor(theme: EngineTheme): ReturnType<typeof createEngine> {
  let engine = engines.get(theme);
  if (!engine) {
    engine = createEngine(theme, shorthandTable);
    engines.set(theme, engine);
  }
  return engine;
}

function globalSource(selector: string): string {
  return `global selector "${selector}"`;
}

function globalDeclarations(blocks: DeclarationBlock[]): Declaration[] {
  return blocks.flatMap(({ selector, declarations }) =>
    declarations.map(([property, value]) => ({ property, value, source: globalSource(selector) })),
  );
}

function keyframeDeclarations(blocks: KeyframesBlock[]): Declaration[] {
  return blocks.flatMap(({ name, stops }) =>
    stops.flatMap(({ selector, declarations }) =>
      declarations.map(([property, value]) => ({ property, value, source: `keyframe "${name}" at "${selector}"` })),
    ),
  );
}

function keyframeStops(blocks: KeyframesBlock[]): SelectorInput[] {
  return blocks.flatMap(({ name, stops }) =>
    stops.map(({ selector }) => ({ selector, source: `keyframe "${name}" stop "${selector}"` })),
  );
}

// Error messages name a font face by its family and its position in theme.fontFaces, because the latin and
// latin-ext files of one font share a family name.
function fontFaceInputs(fontFaces: [string, string][][]): FontFaceInput[] {
  return fontFaces.map((descriptors, index) => {
    const family = descriptors.find(([name]) => name === "font-family")?.[1];
    const label = family === undefined ? "font face" : `font face "${family}"`;
    return { source: `${label} (fontFaces[${index}])`, descriptors };
  });
}

function fontStackDeclarations(fontFamilies: Record<string, string | undefined>): Declaration[] {
  return Object.entries(fontFamilies).flatMap(([key, value]) =>
    value === undefined ? [] : [{ property: "font-family", value, source: `font stack "${key}"` }],
  );
}

// Styles hold var(--colors-<name>), which the validator skips, so this checks each raw token value as a color.
function colorTokenDeclarations(tokens: Record<string, string>): Declaration[] {
  return Object.entries(tokens).map(([name, value]) => ({ property: "color", value, source: `color token "${name}"` }));
}

// A token name goes into a variable name and a class name as is, and the validator skips custom properties, so a
// name such as "fill color" would write broken CSS. Letters, digits, "-" and "_" need no escaping.
const colorTokenName = /^[A-Za-z0-9_-]+$/;

function colorTokenNameErrors(tokens: Record<string, string>): ValidationError[] {
  return Object.keys(tokens)
    .filter(name => !colorTokenName.test(name))
    .map(name => ({
      source: `color token "${name}"`,
      reason: "A color token name can only use letters, digits, \"-\", and \"_\".",
    }));
}

// One custom property per color token, such as ":root{--colors-textColor:oklch(...)}". No tokens give no rule.
function serializeColorTokens(tokens: Record<string, string>): string {
  const declarations = Object.entries(tokens).map(([name, value]) => `${colorVariableName(name)}:${value}`);
  return declarations.length > 0 ? `:root{${declarations.join(";")}}` : "";
}

// Each breakpoint value becomes "@media (min-width: <value>)", as in buildMediaQueryMap in engine.ts.
// The property name only labels the error message. They stay in theme order, so the validator can check
// that they go from narrowest to widest.
function mediaQueryDeclarations(mediaQueries: Record<string, string>): Declaration[] {
  return Object.entries(mediaQueries).map(([key, value]) => ({
    property: "min-width",
    value,
    source: `media query "${key}"`,
  }));
}

function styleDeclarations(styles: Record<string, StyleObject>, engine: ReturnType<typeof createEngine>): Declaration[] {
  return Object.entries(styles).flatMap(([name, style]) =>
    engine.generateAtomicRules([style]).map(({ property, value, condition }) => ({
      property,
      value,
      source: condition ? `style "${name}" (${condition})` : `style "${name}"`,
    })),
  );
}

// The cascade layers, lowest priority first. reset holds the preflight, which main.css imports into it.
// tokens holds the color token variables.
const layers = ["reset", "base", "tokens", "atomic-classes"] as const;
type Layer = typeof layers[number];
const layerOrder = `@layer ${layers.join(", ")};`;

function joinNonEmpty(parts: string[]): string {
  return parts.filter(Boolean).join("\n");
}

// Wraps CSS text in a layer block. Empty text gets no block.
function wrapInLayer(name: Layer, css: string): string {
  return css ? `@layer ${name}{\n${css}\n}` : "";
}

// css-tree's reason can span several lines, so each line is indented under its heading. A selector error has
// no property, and a missing descriptor error has no value, so the heading leaves out the parts an error lacks.
function formatErrors(errors: ValidationError[]): string {
  const entries = errors.map((error) => {
    const heading = [error.source, error.property, error.value].filter(part => part !== undefined).join(": ");
    const reason = error.reason.split("\n").map(line => `    ${line}`).join("\n");
    return `  ${heading}\n${reason}`;
  });
  const noun = errors.length === 1 ? "error" : "errors";
  return [`css-engine: ${errors.length} CSS validation ${noun}`, ...entries].join("\n");
}

// Turns the theme, color modes, global styles, and style objects into the full stylesheet text.
// It reads no files and imports no config, so tests can pass in a small theme.
// It validates every declaration, global selector, keyframe stop, breakpoint value, font face descriptor, font
// stack, and color token name and value after theme values resolve, and throws one error that lists every failure.
// The @font-face rules come first, outside the layers. It writes each src url() as declared, and Vite resolves
// package paths and the @ and ~ aliases when it processes the stylesheet.
export function buildCSS({ theme, colorModes, global, styles }: BuildInput): string {
  const engine = engineFor(theme);
  const globalRules = collectGlobalRules(global);
  const keyframes = collectKeyframes(theme.keyframes);
  const fontFaces = collectFontFaces(theme.fontFaces ?? []);
  const lightTokens = colorModes?.light ?? {};

  const errors = [...colorTokenNameErrors(lightTokens), ...validate({
    declarations: [
      ...colorTokenDeclarations(lightTokens),
      ...globalDeclarations(globalRules),
      ...keyframeDeclarations(keyframes),
      ...styleDeclarations(styles, engine),
    ],
    selectors: globalRules.map(({ selector }) => ({ selector, source: globalSource(selector) })),
    keyframeStops: keyframeStops(keyframes),
    mediaQueries: mediaQueryDeclarations(theme.mediaQueries),
    fontFaces: fontFaceInputs(fontFaces),
    fontStacks: fontStackDeclarations(theme.fontFamilies ?? {}),
  })];
  if (errors.length > 0) throw new Error(formatErrors(errors));

  const globalCSS = serializeGlobalRules(globalRules);
  const keyframesCSS = serializeKeyframes(keyframes);
  const atomicCSS = engine.generateAtomicCSS(Object.values(styles));
  return joinNonEmpty([
    serializeFontFaces(fontFaces),
    layerOrder,
    wrapInLayer("base", joinNonEmpty([globalCSS, keyframesCSS])),
    wrapInLayer("tokens", serializeColorTokens(lightTokens)),
    wrapInLayer("atomic-classes", atomicCSS),
  ]);
}

export type RuntimeData = {
  // Every atomic class in the stylesheet. css() checks its classes against this list in dev.
  classNames: string[];
  // The shorthand table entries for the shorthands that appear in a rule. css() needs them to merge.
  shorthands: ShorthandTable;
};

// Returns the data css() needs in the browser for these styles. It reads the same rules as buildCSS, so every
// class in the list has a rule in the stylesheet. It doesn't validate, because buildCSS does.
export function buildRuntimeData({ theme, styles }: Pick<BuildInput, "theme" | "styles">): RuntimeData {
  const rules = engineFor(theme).generateAtomicRules(Object.values(styles));
  return {
    classNames: [...new Set(rules.map(rule => rule.cls))],
    shorthands: pickShorthands(shorthandTable, rules.map(rule => rule.property)),
  };
}
