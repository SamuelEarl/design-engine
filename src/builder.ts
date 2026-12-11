import type { AtRule } from "csstype";
import { createAtomicCSS } from "./atomic-css.ts";
import { collectFontFaces, collectBaseRules, collectKeyframes, createEngine, rulesOrThrow, serializeFontFaces, serializeBaseRules, serializeKeyframes } from "./engine.ts";
import type { BaseBlock, EngineTheme, KeyframesBlock, ShorthandTable, StyleWalk } from "./engine.ts";
import type { BaseStyles, Keyframes, StyleObject } from "./types.ts";
import { buildShorthandTable, pickShorthands } from "./shorthands.ts";
import { colorVariableName } from "./utils.ts";
import { validate } from "./validator.ts";
import type { AtRuleAliasInput, Declaration, FontFaceInput, SelectorInput, ValidationError } from "./validator.ts";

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

// The engine calls the builder makes. Each walks a style object into its rules.
type StyleWalker = Pick<ReturnType<typeof createEngine>, "walkStyle" | "generateAtomicRules">;

// One engine, and one stylesheet writer that uses it, per theme object, so dev rebuilds don't rebuild the token map
// and alias order.
type ThemeTools = { engine: StyleWalker; atomicCSS: ReturnType<typeof createAtomicCSS> };
const themeTools = new WeakMap<EngineTheme, ThemeTools>();

function toolsFor(theme: EngineTheme): ThemeTools {
  let tools = themeTools.get(theme);
  if (!tools) {
    const { walkStyle } = createEngine(theme);
    // A build reads each style object's rules several times: for the key checks, the value checks, the selector
    // checks, the stylesheet and the runtime data. The cache walks each object once. Each dev rebuild imports new style
    // objects, so it never returns an old walk, and the WeakMap lets the old ones go. css() in the browser has no
    // cache, so a style object changed between calls still gets its new classes.
    const walks = new WeakMap<object, StyleWalk>();
    const cachedWalk = (style: Record<string, unknown>): StyleWalk => {
      let walk = walks.get(style);
      if (!walk) {
        walk = walkStyle(style);
        walks.set(style, walk);
      }
      return walk;
    };
    const engine: StyleWalker = {
      walkStyle: cachedWalk,
      generateAtomicRules: styleObjs => styleObjs.flatMap(style => rulesOrThrow(cachedWalk(style))),
    };
    tools = { engine, atomicCSS: createAtomicCSS(theme, shorthandTable, engine) };
    themeTools.set(theme, tools);
  }
  return tools;
}

// Names a base rule in an error: its selector, and its aliases when it has any, as in base selector "html" (@print).
function baseSource({ selector, aliases }: BaseBlock): string {
  const suffix = aliases.length > 0 ? ` (${aliases.join(" ")})` : "";
  return `base selector "${selector}"${suffix}`;
}

function baseDeclarations(blocks: BaseBlock[]): Declaration[] {
  return blocks.flatMap(block =>
    block.declarations.map(([property, value]) => ({ property, value, source: baseSource(block), origin: "base" })),
  );
}

// Checks each base selector once, under the first rule that has it, so a bad selector with aliases is one error, not
// one per alias. The plain rules come first, so a selector with a plain rule is named without its aliases.
function baseSelectors(blocks: BaseBlock[]): SelectorInput[] {
  const seen = new Set<string>();
  const inputs: SelectorInput[] = [];
  for (const block of blocks) {
    if (seen.has(block.selector)) continue;
    seen.add(block.selector);
    inputs.push({ selector: block.selector, source: baseSource(block) });
  }
  return inputs;
}

function keyframeDeclarations(blocks: KeyframesBlock[]): Declaration[] {
  return blocks.flatMap(({ name, stops }) =>
    stops.flatMap(({ selector, declarations }) =>
      declarations.map(([property, value]) => ({ property, value, source: `keyframe "${name}" at "${selector}"`, origin: "keyframe" })),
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
  return Object.entries(tokens).map(([name, value]) => ({ property: "color", value, source: colorTokenSource(name, mode), origin: "colorToken" }));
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

// The problems the engine finds in a style's keys, such as a bare ":hover" key or an "@" key that isn't an alias. The source names the keys above the
// bad key, so a nested one can be found.
function styleProblemErrors(name: string, style: StyleObject, engine: StyleWalker): ValidationError[] {
  return engine.walkStyle(style).problems.map(({ path, key, reason }) => ({
    source: path.length > 0 ? `style "${name}" (${path.join(" > ")})` : `style "${name}"`,
    property: key,
    reason,
  }));
}

function styleDeclarations(styles: Record<string, StyleObject>, engine: StyleWalker): Declaration[] {
  return Object.entries(styles).flatMap(([name, style]) =>
    // A firstThatWorks() rule has one declaration per value, and each is checked.
    engine.generateAtomicRules([style]).flatMap(({ property, values, condition }) => values.map(value => ({
      property,
      value,
      source: condition ? `style "${name}" (${condition})` : `style "${name}"`,
    }))),
  );
}

// The selector of each rule a style makes, once per selector, so the validator checks the "&" keys after they resolve.
function styleSelectors(styles: Record<string, StyleObject>, engine: StyleWalker): SelectorInput[] {
  return Object.entries(styles).flatMap(([name, style]) => {
    const inputs = new Map<string, SelectorInput>();
    for (const { selector, condition } of engine.generateAtomicRules([style])) {
      if (condition && !inputs.has(selector)) inputs.set(selector, { selector, source: `style "${name}" (${condition})` });
    }
    return [...inputs.values()];
  });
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
  const { engine, atomicCSS: atomicCSSWriter } = toolsFor(theme);
  const baseRules = collectBaseRules(base, theme.atRuleAliases);
  const keyframes = collectKeyframes(theme.keyframes);
  const fontFaces = collectFontFaces(theme.fontFaces ?? []);
  const colorTokens = colorModeEntries(colorModes);

  // A style with a bad key is left out of the value checks, because the engine throws on it.
  const styleEntries = Object.entries(styles).map(([name, style]) => ({
    name,
    style,
    keyErrors: styleProblemErrors(name, style, engine),
  }));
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
    selectors: [
      ...baseSelectors(baseRules),
      ...styleSelectors(checkedStyles, engine),
    ],
    keyframeStops: keyframeStops(keyframes),
    atRuleAliases: atRuleAliasInputs(theme.atRuleAliases),
    fontFaces: fontFaceInputs(fontFaces),
    fontStacks: fontStackDeclarations(theme.fontFamilies ?? {}),
  })];
  if (errors.length > 0) throw new Error(formatErrors(errors));

  const baseCSS = serializeBaseRules(baseRules);
  const keyframesCSS = serializeKeyframes(keyframes);
  const atomicCSS = atomicCSSWriter.generateAtomicCSS(Object.values(styles));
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
  const rules = toolsFor(theme).engine.generateAtomicRules(Object.values(styles));
  return {
    classNames: [...new Set(rules.map(rule => rule.cls))],
    shorthands: pickShorthands(shorthandTable, rules.map(rule => rule.property)),
  };
}
