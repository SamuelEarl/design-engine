import type { AtRule } from "csstype";
import { collectFontFaces, collectBaseRules, collectKeyframes, createEngine, serializeFontFaces, serializeBaseRules, serializeKeyframes } from "./engine.js";
import type { DeclarationBlock, EngineTheme, KeyframesBlock, ShorthandTable } from "./engine.js";
import type { BaseStyles, Keyframes, StyleObject } from "./types.js";
import { buildShorthandTable, pickShorthands } from "./shorthands.js";
import { colorVariableName } from "./utils.js";
import { validate } from "./validator.js";
import type { AtRuleAliasInput, Declaration, FontFaceInput, SelectorInput, ValidationError } from "./validator.js";

export type BuildInput = {
  // fontFaces become @font-face rules. The first name in each fontFamilies stack must be one of their
  // font-family names or a generic family. A stack can be undefined, such as an optional monospace stack.
  theme: EngineTheme & {
    keyframes: Keyframes;
    fontFaces?: AtRule.FontFace[];
    fontFamilies?: Record<string, string | undefined>;
  };
  // colorModes holds the raw value of each color token in each mode. light becomes the :root variables, and dark
  // becomes the variables for data-theme="dark" and the OS dark setting. It is separate from theme, so styles
  // can't read a raw color through theme.
  colorModes?: { light: Record<string, string>; dark: Record<string, string> };
  base: BaseStyles;
  // Keyed by where each style came from, such as "elementSizes.md". Error messages use the key.
  styles: Record<string, StyleObject>;
};

// The table doesn't depend on the theme, so every engine shares one.
const shorthandTable = buildShorthandTable();

// One engine per theme object, so dev rebuilds don't rebuild the token map and condition order.
const engines = new WeakMap<EngineTheme, ReturnType<typeof createEngine>>();

function engineFor(theme: EngineTheme): ReturnType<typeof createEngine> {
  let engine = engines.get(theme);
  if (!engine) {
    engine = createEngine(theme, shorthandTable);
    engines.set(theme, engine);
  }
  return engine;
}

function baseSource(selector: string): string {
  return `base selector "${selector}"`;
}

function baseDeclarations(blocks: DeclarationBlock[]): Declaration[] {
  return blocks.flatMap(({ selector, declarations }) =>
    declarations.map(([property, value]) => ({ property, value, source: baseSource(selector) })),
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

type ColorModes = NonNullable<BuildInput["colorModes"]>;
type ColorMode = keyof ColorModes;

// Each mode with its tokens, light first, so errors list the light tokens before the dark ones.
function colorModeEntries(colorModes: BuildInput["colorModes"]): [ColorMode, Record<string, string>][] {
  if (!colorModes) return [];
  return (["light", "dark"] as const).map(mode => [mode, colorModes[mode]]);
}

// Error messages name a light token as `color token "textColor"` and a dark one as `color token "textColor" (dark)`.
function colorTokenSource(name: string, mode: ColorMode): string {
  return mode === "light" ? `color token "${name}"` : `color token "${name}" (${mode})`;
}

// Styles hold var(--colors-<name>), which the validator skips, so this checks each raw token value as a color.
function colorTokenDeclarations(tokens: Record<string, string>, mode: ColorMode): Declaration[] {
  return Object.entries(tokens).map(([name, value]) => ({ property: "color", value, source: colorTokenSource(name, mode) }));
}

// A token name goes into a variable name and a class name as is, and the validator skips custom properties, so a
// name such as "fill color" would write broken CSS. Letters, digits, "-" and "_" need no escaping.
const colorTokenName = /^[A-Za-z0-9_-]+$/;

function colorTokenNameErrors(tokens: Record<string, string>, mode: ColorMode): ValidationError[] {
  return Object.keys(tokens)
    .filter(name => !colorTokenName.test(name))
    .map(name => ({
      source: colorTokenSource(name, mode),
      reason: "A color token name can only use letters, digits, \"-\", and \"_\".",
    }));
}

// The color-scheme and one custom property per color token, such as "color-scheme:dark;--colors-textColor:oklch(...)".
// color-scheme makes the browser draw native controls and scrollbars in the same mode.
function colorModeDeclarations(tokens: Record<string, string>, mode: ColorMode): string {
  const variables = Object.entries(tokens).map(([name, value]) => `${colorVariableName(name)}:${value}`);
  return [`color-scheme:${mode}`, ...variables].join(";");
}

// Light mode is on :root. Dark mode applies under data-theme="dark", and under the OS dark setting unless
// data-theme="light" is set. The theme toggle sets data-theme on <html>, and leaves it unset for the System choice.
// No color modes give no rules.
function serializeColorModes(colorModes: ColorModes | undefined): string {
  if (!colorModes) return "";
  const dark = colorModeDeclarations(colorModes.dark, "dark");
  return joinNonEmpty([
    `:root{${colorModeDeclarations(colorModes.light, "light")}}`,
    `[data-theme="dark"]{${dark}}`,
    `@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${dark}}}`,
  ]);
}

// The aliases stay in theme order, so the validator can check that the width aliases go from narrowest to widest.
function atRuleAliasInputs(atRuleAliases: Record<string, string>): AtRuleAliasInput[] {
  return Object.entries(atRuleAliases).map(([name, value]) => ({ name, value, source: `at-rule alias "${name}"` }));
}

// A key such as "@media (width >= 900px)" or "@media(width>=900px)": an at-rule name followed by its condition.
const rawAtRuleKey = /^@[a-z-]+[\s(]/i;

// Until the ADR in #117 decides how a nested alias sorts and names its class, nesting is an error.
const nestedAliasesIssue = "https://github.com/SamuelEarl/backops-solidjs/issues/117";

// The engine skips an "@" key that isn't an alias, so the build reports it here. The engine would throw on an
// alias nested inside another alias, so that is reported here too, with both aliases.
function styleKeyErrors(name: string, style: StyleObject, atRuleAliases: Record<string, string>): ValidationError[] {
  const errors: ValidationError[] = [];
  for (const [key, value] of Object.entries(style)) {
    if (!key.startsWith("@")) continue;
    if (!Object.hasOwn(atRuleAliases, key)) {
      const source = `style "${name}"`;
      const reason = rawAtRuleKey.test(key)
        ? `A style can't use an at-rule as a key. Add an alias for it to atRuleAliases in theme.ts, such as "@md": "${key}", and use the alias`
        : `"${key}" is not in atRuleAliases. Use one of ${Object.keys(atRuleAliases).join(", ")}, or add it to atRuleAliases in theme.ts`;
      errors.push({ source, property: key, reason });
      continue;
    }
    if (typeof value !== "object" || value === null) continue;
    for (const nestedKey of Object.keys(value).filter(nested => nested.startsWith("@"))) {
      errors.push({
        source: `style "${name}" (${key})`,
        property: nestedKey,
        reason: `Nesting one alias inside another ("${key}" > "${nestedKey}") isn't supported yet. See ${nestedAliasesIssue}`,
      });
    }
  }
  return errors;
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
  return [`design-engine: ${errors.length} CSS validation ${noun}`, ...entries].join("\n");
}

// Turns the theme, color modes, base styles, and style objects into the full stylesheet text.
// It reads no files and imports no config, so tests can pass in a small theme.
// It validates every declaration, base selector, keyframe stop, at-rule alias, style "@" key, font face
// descriptor, font stack, and color token name and value after theme values resolve, and throws one error that
// lists every failure.
// The @font-face rules come first, outside the layers. It writes each src url() as declared, and Vite resolves
// package paths and the @ and ~ aliases when it processes the stylesheet.
export function buildCSS({ theme, colorModes, base, styles }: BuildInput): string {
  const engine = engineFor(theme);
  const baseRules = collectBaseRules(base);
  const keyframes = collectKeyframes(theme.keyframes);
  const fontFaces = collectFontFaces(theme.fontFaces ?? []);
  const colorTokens = colorModeEntries(colorModes);

  // A style with a bad "@" key is left out of the value checks, which would throw on a nested alias.
  const styleEntries = Object.entries(styles).map(([name, style]) => ({ name, style, keyErrors: styleKeyErrors(name, style, theme.atRuleAliases) }));
  const keyErrors = styleEntries.flatMap(entry => entry.keyErrors);
  const checkedStyles = Object.fromEntries(
    styleEntries.filter(entry => entry.keyErrors.length === 0).map(({ name, style }) => [name, style]),
  );

  const errors = [...colorTokens.flatMap(([mode, tokens]) => colorTokenNameErrors(tokens, mode)), ...keyErrors, ...validate({
    declarations: [
      ...colorTokens.flatMap(([mode, tokens]) => colorTokenDeclarations(tokens, mode)),
      ...baseDeclarations(baseRules),
      ...keyframeDeclarations(keyframes),
      ...styleDeclarations(checkedStyles, engine),
    ],
    selectors: baseRules.map(({ selector }) => ({ selector, source: baseSource(selector) })),
    keyframeStops: keyframeStops(keyframes),
    atRuleAliases: atRuleAliasInputs(theme.atRuleAliases),
    fontFaces: fontFaceInputs(fontFaces),
    fontStacks: fontStackDeclarations(theme.fontFamilies ?? {}),
  })];
  if (errors.length > 0) throw new Error(formatErrors(errors));

  const baseCSS = serializeBaseRules(baseRules);
  const keyframesCSS = serializeKeyframes(keyframes);
  const atomicCSS = engine.generateAtomicCSS(Object.values(styles));
  return joinNonEmpty([
    serializeFontFaces(fontFaces),
    layerOrder,
    wrapInLayer("base", joinNonEmpty([baseCSS, keyframesCSS])),
    wrapInLayer("tokens", serializeColorModes(colorModes)),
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
