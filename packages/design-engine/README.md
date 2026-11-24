# Design Engine

A hand-rolled atomic Design Engine that replaces Panda CSS. It generates class names from style objects, and the build writes the matching CSS rules into `css/generated.css`.

## Getting started

### Install

```sh
pnpm add @thega/design-engine
```

The package needs `vite` and `typescript` in the app. Inside this monorepo, apps depend on it with `"@thega/design-engine": "workspace:*"`, so edits to the engine show up without publishing.

### Copy the templates with `init`

Run this in the app root, next to `vite.config.ts`:

```sh
pnpm exec design-engine init
```

`init` copies the templates into the app's Design Engine folder (`src/design-engine` unless `design-engine.config.ts` names another one):

- `index.ts`: the local barrel (see [The local barrel](#the-local-barrel))
- `css/main.css` and `css/preflight.css`
- `styles/theme.ts`, `styles/base.ts` and `styles/elements.styles.ts`

It writes `design-engine.config.ts` only when the app doesn't have one, and then prints the next steps.

The copies belong to the app, the same way shadcn components do: edit them freely. The package never rewrites them. If any of the files already exists, `init` lists them, writes nothing and exits with code 1. To replace them with the current templates, run `init --force`. `--force` never overwrites `design-engine.config.ts`.

In this monorepo the `design-engine` command runs the TypeScript source through `tsx`, so it needs no build. The published package runs the compiled `dist/cli.js` instead.

### Register the Vite plugin

```ts
// vite.config.ts
import { defineConfig } from "vite";
import { designEnginePlugin } from "@thega/design-engine/vite";

export default defineConfig({ plugins: [designEnginePlugin()] });
```

Then import `css/main.css` once in the app's entry file, such as `import "./design-engine/css/main.css";` in `src/App.tsx`. The plugin writes `css/generated.css` on every build and dev rebuild. See [Configuration](#configuration) for `design-engine.config.ts`.

### The local barrel

Components import from the app's own `src/design-engine/index.ts`, not from the package, usually through a `@/design-engine` alias:

```ts
import { css, theme } from "@/design-engine";
```

The barrel builds the app's `css()` from the app's theme with `createCSS(theme)`, and re-exports the package's types with the app's `theme`, `base` and `elementStyles`. Because it's a copy, an app can add its own exports to it.

### Update the templates with `init --diff`

The package never updates the app's copies, so after upgrading it, merge any template changes by hand. To see how the app's copies differ from the current templates, run this in the app root:

```sh
pnpm exec design-engine init --diff
```

It prints a unified diff for each template file that differs from the app's copy. Lines starting with `-` are in the app's copy, and lines starting with `+` are in the template. It also lists any template file the app doesn't have, and ignores files that only the app has, such as `css/generated.css`. Merge the changes you want by hand. `--diff` never writes anything, so it can't be combined with `--force`.

## Core Principles

- Design Engine uses a TypeScript representation of standard CSS.
    - Property keys are standard CSS property names in camelCase (`backgroundColor`, `paddingBlock`). The engine has no aliases or shorthand keys of its own.
    - All property values evaluate to strings.
- The `theme.ts` file holds the entire theme for a project, which is composed of reusable tokens (the TypeScript equivalent of CSS variables).
    - As a best practice, `theme.ts` should only hold reusable styles.
    - Any styles that are only used in a single component should be defined in that component and should reference the reusable styles in the `theme.ts` file.
- Style objects are used to define the styles for an element.
    - Style objects are passed inline to elements through a `css()` function:
    ```ts
    import { css, theme } from "@/design-engine";

    <button
      class={css({
        backgroundColor: theme.colors.primaryFillColor,
        color: theme.colors.primaryTextColor,
        border: theme.borders.primaryBorder,
        outline: theme.outlines.primaryOutline,
      })}
    />
    ```
    - Each value in a style object references a token from the `theme.ts` file.
- Colors come in two parts. See [Color tokens](#color-tokens).
- Every TypeScript propery key/value pair in a style object must convert to its CSS equivalent. 
    - Property Keys: Any property keys that are normally written in kebab-case in CSS must be written in camelCase in TypeScript (e.g. `background-color` > `backgroundColor`, `font-family` > `fontFamily`) so that the TypeScript version can be converted to the correct CSS equivalent. All other property keys (that are not written in kebab-case) must be written as they are normally written in CSS.
    - Property Values: All values must be written as strings. References to anything other than a string (e.g. object, array, Boolean) will cause errors.
    - The style types in `types.ts` check property keys and value types. See [Style types](#style-types).
- If a reference to a theme token returns something other than a string, then a TypeScript error will occur. For example, `theme.borders` is an object, so `backgroundColor: theme.borders` throws a TypeScript error. The value reference needs to chain another nested reference to the end (e.g. `theme.borders.surfaceInternalBorder`).
- Generated atomic class names use this syntax: `propertyKey_propertyValue`.
- When customizing the tokens in the `theme.ts` file, it is recommended to name all parent objects with a plural form and the actual token value with a singular form. This will help you to identify whether you have set a string value in your style objects (required for CSS class generation) or an object value (throws a TypeScript error). For example: `theme.fontFamilies.body`, `theme.colors.canvasBackgroundColor`

## Grid System

This theme uses an 8px baseline grid system in most places, but also uses a 4px variant along with a few 2px sizes.

**8px Grid System**

A design layout method that uses the number 8 and its multiples (8, 16, 24, 32, 48, etc.) to size and space elements on a digital screen.

**The 4px Variant**

For smaller details like tight icon padding or borders, designers often use a 4px half-step while staying compatible with the overall grid.

**Baseline Grid** 

Consists of horizontal lines or rows at even intervals. They create consistency and rhythm and make sure your vertical spacing is consistent.

**8px Baseline Grid** 

You position elements relative to the baseline. The vertical spacing between elements is always a multiple of 8 (e.g. 8px, 16px, 24px, 32px, 40px). Where an 8px grid system dictates the sizing and spacing dimensions using multiples of 8 (e.g., 8, 16, 24), an 8px baseline grid system adds a strict horizontal row structure (often aligned to 4 or 8 points) to govern the vertical rhythm (i.e. alignment) of text lines.

**Why is 8 the base spacer (i.e. the base size)?**

Most breakpoints are multiples of 8. So the space within a breakpoint divides evenly by 8.

**Font sizes and line heights**

The type (font) sizes are rounded to the nearest whole number that is a multiple of 8 (e.g. 8px, 16px, 24px, 32px, 40px). The same is true for line heights, but the line height (i.e. line-height) should be the next multiple above the font size. For example, if the font size is 16px, then the line height should be 24px.

## Configuration

The plugin (see [Register the Vite plugin](#register-the-vite-plugin)) and `init` read the Design Engine folder from `design-engine.config.ts` in the app root. Without that file, it uses `src/design-engine`.

```ts
// design-engine.config.ts
import { defineConfig } from "@thega/design-engine";

export default defineConfig({ designEngineDirectory: "src/design-engine" });
```

`designEngineDirectory` is relative to the app root and has no leading slash. It must be a folder inside the app, not the app root itself (`"."`, `"./"`, or `""`), because the default style module glob would then scan `node_modules`. The folder must hold `index.ts`, `styles/theme.ts`, and `styles/base.ts`. The build fails with a clear error when any of these rules is broken. The plugin writes `css/generated.css` inside the folder. Saving `design-engine.config.ts` takes a dev server restart.

## Files

- `css.ts` holds the `css()` function, which is the public API. It returns class names and writes no CSS. `createCSS(theme)` builds the app's `css()`, which reads the shorthand entries and, for the dev check, the class list from the `virtual:design-engine` module. The app's `index.ts` exports it as `css`
- `engine.ts` — core class name and CSS generation logic; `createEngine(theme, shorthands)` binds class names and the at-rule aliases to a theme, and uses the shorthand table to order rules
- `shorthands.ts` builds the shorthand table from the `computed` lists in `mdn-data`, plus hand-written entries for the logical longhands (`margin` covers `marginInline`) and reset-only longhands (`border` covers `borderImage`, and `font` covers `fontKerning`). It also fixes mdn-data's wrong entries for the logical border sides, and adds the longhands of `fontVariant`, `fontSynthesis`, and `whiteSpace`, which mdn-data doesn't list. `pickShorthands` keeps the entries for the shorthands the generated rules use. It runs only in Node, so mdn-data never reaches the browser bundle
- `builder.ts` has `buildCSS({ theme, colorModes, base, styles })`, which returns the full generated CSS text and reads no files. `styles` is keyed by where each style came from, such as `src/design-engine/styles/elements.styles.ts#elementSizes.md`. It validates every declaration and base selector after theme values resolve, every alias in `theme.atRuleAliases` and every `@` key in a style, and every font face descriptor, font stack, and color token name and value. It writes the `@font-face` rules first, outside the layers. On failure it throws one error that lists every problem. `pnpm build` then fails, and `pnpm dev` shows the error in the terminal and in Vite's error overlay. `buildRuntimeData({ theme, styles })` returns the class list and the shorthand entries for the `virtual:design-engine` module
- `validator.ts` — checks declarations with the css-tree lexer and selectors with the css-tree parser. It skips custom properties and values that use `var()`, which css-tree can't match. It also catches what css-tree lets through: `!important` (not supported), `var()` not written in lowercase, a selector list ending in a comma, a combinator with no selector on one side (`a > > b`), and keyframe stops other than `from`, `to`, or 0% to 100%. It checks `@font-face` descriptors with the css-tree lexer, requires `font-family` and `src`, and checks that the first name in each font stack is a declared font face or a generic family. It checks each alias in `theme.atRuleAliases`: the name is `@` followed by letters and digits, and the value is one `@media`, `@container`, or `@supports` rule with a condition and no block, which css-tree parses. A width alias, an `@media` alias whose whole condition is `(min-width: X)` or `(width >= X)`, must use a length such as `900px` or `40rem`, because a media query rejects `auto` and percentages. The width aliases must also use one unit and go from narrowest to widest, because at-rule rules come out in alias order (see "Layers"). Other aliases skip the width check. It runs only in Node, so css-tree never reaches the browser bundle
- `scanner.ts` reads every `css()` call and `cssOverrides` attribute in a source file with the TypeScript compiler, and returns the styles they can pass with their line and column, or errors. It runs only in Node (see [Inline styles](#inline-styles))
- `styles/elements.styles.ts` holds the shared element styles: `disabledStyles`, `fieldStyles`, `checkableStyles`, `buttonSizes`, `fieldSizes`, and `widthStyles`. It is a style module (see [Style modules](#style-modules))
- `styles/base.ts` exports `base`, the selector styles for elements such as `body`, headings, lists, and tables
- `css/main.css` — entry point imported by `App.tsx`; imports `preflight.css` into the `reset` layer, then `generated.css`
- `css/generated.css` — build-time generated CSS output; do not edit by hand
- `css/preflight.css` — CSS reset/preflight styles
- `styles/theme.ts` — design tokens: colors, sizes, borders, shadows, etc.
- `mappings.ts` holds the pseudo-selector list
- `types.ts` holds the style types and the `ClassNames` type
- `utils.ts` — utility functions (e.g. `serializeBoxShadow`)
- `vite-plugin.ts` is the Vite plugin. It loads the theme and its color modes, base styles, and every style module, scans the source files, calls `buildCSS`, and writes `css/generated.css`. It also serves the `virtual:design-engine` module, which exports `classNames` (every class in `generated.css`) and `shorthands` (the shorthand table entries for the shorthands in the generated rules). It reads the Design Engine folder from `designEngineDirectory` in the app's `design-engine.config.ts`, or `src/design-engine` when there is no config, and loads `styles/theme.ts` and `styles/base.ts` from it on every build. Saving `theme.ts`, `base.ts`, a style module or a scanned source file rebuilds `generated.css` in Vite's `hotUpdate` hook, without a restart. Vite sends a CSS-only update for the new stylesheet. When the class list changed, the new virtual module goes in the same update as the saved file. If the build fails in dev, the server stays up, keeps the last good `generated.css`, and sends the error to every browser that connects. While the last build failed, it answers a missing-class report from `css()` with the build error, because the class list may be empty. In `pnpm build` and `pnpm test` the error stops the run instead
- `dev-events.ts` holds the name and data type of the event `css()` sends to the dev server on a missing class. `css.ts` and `vite-plugin.ts` both import it
- `virtual-module.d.ts` holds the types for `virtual:design-engine`
- `config.ts` holds `defineConfig()` and the `DesignEngineConfig` type for an app's `design-engine.config.ts`
- `init.ts` is the `design-engine init` CLI. It copies `templates/` into the app's Design Engine folder, or with `--diff` prints how the app's copies differ from it. It reads the config with the plugin's own loader. `cli.ts` runs it with the process's arguments. The published `bin` is `dist/cli.js`, and in the workspace `bin/design-engine.js` runs `cli.ts` through `tsx`
- `templates/` holds the files `init` copies into an app: `index.ts`, `css/` and `styles/`
- `index.ts` is the browser entry point (`@thega/design-engine`). It exports what an app's barrel and theme files import. The Vite plugin is exported from `@thega/design-engine/vite`

## How css() works

`css()` accepts one or more style objects and returns a space-separated string of class names with the type `ClassNames`. Each property-value pair becomes its own atomic class.

`css()` merges its arguments with JavaScript spread rules, one level deep. A CSS property in a later argument replaces the earlier value. `css()` spreads a `:` or `@` object into the earlier one, so overriding `outlineColor` under `":hover"` keeps the other `":hover"` properties. `css()` skips an argument of `false`, `null`, or `undefined`, so `props.hollow && hollowStyles` works. It also skips a property set to `undefined` or `null`, so that property keeps its earlier value. A later shorthand drops the earlier longhands it covers. See [Merging and overrides](#merging-and-overrides).

```ts
css(
  { backgroundColor: "black", ":hover": { outlineColor: "black", boxShadow: "none" } },
  { backgroundColor: "red", ":hover": { outlineColor: "red" } },
)
// merges to { backgroundColor: "red", ":hover": { outlineColor: "red", boxShadow: "none" } }
```

`css()` accepts only style objects and falsy values. A `css()` result or other class string isn't a valid argument, because a class name doesn't say which property it sets, so it can't take part in the merge.

A style object has no `base` key. Default-state styles are top-level keys. The types reject `base`, and if untyped code still passes one, `css()` and the build throw an error that says to remove it.

```ts
css({ backgroundColor: colors.canvasBackgroundColor, paddingInline: sizes[3] })
// → "backgroundColor_canvasBackgroundColor paddingInline_size-3"
```

`css()` only returns class names. It writes no CSS. The build writes a rule for every class into `generated.css`, from the style modules and from the `css()` calls the scanner reads. `main.css` loads it, so the page is styled before JavaScript runs. In `pnpm dev`, `css()` throws if a class it returns has no rule. See [Dynamic values](#dynamic-values).

## Layers

`generated.css` puts its rules in cascade layers, lowest priority first:

```css
@layer reset, base, tokens, atomic-classes;
```

- `reset` holds `preflight.css`. `main.css` imports it with `layer(reset)`.
- `base` holds the base styles from `base.ts` and the theme's keyframes.
- `tokens` holds the color token variables for light and dark mode. See [Color tokens](#color-tokens).
- `atomic-classes` holds the atomic classes.

A rule in a later layer beats a rule in an earlier layer, whatever their specificity. So a base selector such as `tbody tr:last-child` can't beat an atomic class. Unlayered CSS beats all layered CSS, so every stylesheet the app loads must go in a layer.

Inside `atomic-classes` the rules come in three fixed groups: plain rules, then pseudo-state rules, then at-rule rules (the `@` keys from `theme.atRuleAliases`). The groups are not sub-layers. Inside one layer the browser compares specificity before source order. `.\:hover__color_blue:hover` has higher specificity than `.\@md__color_green`, so a hover style still wins at every screen size. An at-rule rule and a plain rule have the same specificity, so the at-rule rule wins when its condition matches because it comes later.

Rules inside one group also have the same specificity, so the engine sorts each group by condition. It doesn't use the order in which styles first used a class, because that depends on files unrelated to the element.

- Pseudo-state rules for the keys in `pseudoSelectors` in `mappings.ts` come last, in its order: hover, focus, focus-visible, active, disabled, placeholder. A disabled button still matches `:hover`, so the disabled rule comes after the hover rule and wins. Rules for any other pseudo-state, such as `:last-child`, come before them in the order they were first seen, so a hover style still wins over a `:last-child` style.
- At-rule rules follow the order of `theme.atRuleAliases`, so a later alias wins over an earlier one for the same property. The breakpoints are `width >=` queries, so a wider breakpoint comes later and wins on wide screens. The build fails if the width aliases don't go from narrowest to widest, or if they mix units. A `rem` breakpoint moves with the browser's font size setting, so it can't be ordered against a `px` one. `@reducedMotion` comes after the breakpoints, so a reduced-motion value wins at every screen size. See [Editing `atRuleAliases`](#editing-atrulealiases).
- Within one condition, a shorthand comes before the shorthands and longhands it covers: `margin`, then `marginInline`, then `marginInlineStart`, and `border` before `borderColor`. See [Shorthands and longhands](#shorthands-and-longhands).
- Other rules with the same condition keep the order in which they were first seen.

`generated.css` is the only CSS the engine writes, so this order holds on a live page too. `css()` creates no `<style>` element.

## Color tokens

`theme.ts` splits colors into three objects:

- `palette` holds the raw colors, such as `palette.zinc[200]`. Only the color modes use it. It is not in `theme.colors`, so `colors.zinc[200]` in a style fails the typecheck.
- `light` holds the color tokens. Each token's name says what the color is for and ends in `Color`, such as `canvasBackgroundColor` or `mutedTextColor`. A fill color and the text color that goes on it share a prefix, such as `primaryFillColor` and `primaryTextColor`.
- `dark` holds the dark mode value of each token. It is typed `typeof light`, so a token without a dark value fails the typecheck.

`theme.colors` maps each token to its CSS variable, and the builder writes each `light` value as that variable on `:root`:

```ts
// theme.ts
export const light = { canvasBackgroundColor: palette.zinc[200], /* ... */ };
export const colors = colorVariables(light);
// colors.canvasBackgroundColor === "var(--colors-canvasBackgroundColor)"
```

```css
/* generated.css */
@layer tokens{
:root{color-scheme:light;--colors-canvasBackgroundColor:oklch(0.92 0.004 286.32);...}
[data-theme="dark"]{color-scheme:dark;--colors-canvasBackgroundColor:oklch(0.21 0.006 285.885);...}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){color-scheme:dark;--colors-canvasBackgroundColor:oklch(0.21 0.006 285.885);...}}
}
@layer atomic-classes{
.backgroundColor_canvasBackgroundColor{background-color:var(--colors-canvasBackgroundColor)}
}
```

The class holds the variable, not the raw color. Dark mode only sets the variables to other values, so class names don't change between modes and every class gets the new color.

### Light and dark mode

The `tokens` layer has three blocks:

- `:root` holds the light variables.
- `[data-theme="dark"]` holds the dark variables.
- `@media (prefers-color-scheme: dark)` holds the dark variables too, on `:root:not([data-theme="light"])`. It applies when the OS is set to dark and `data-theme="light"` is not set.

The theme choice sets `data-theme` on `<html>`. System leaves it unset, so the OS setting decides. Light sets `data-theme="light"`, which the media query block skips. Dark sets `data-theme="dark"`. Until the theme toggle exists, you can see dark mode by setting `data-theme="dark"` on `<html>` in DevTools or by switching the OS to dark.

Each block also sets `color-scheme`, so the browser draws native controls, such as checkboxes and date pickers, and the standard scrollbars in the same mode. The `::-webkit-scrollbar` styles in `base.ts` use color tokens, so they follow the mode too.

The dark values are not an inversion of the light ones. The canvas is dark gray rather than black, surfaces are lighter than the canvas so raised parts stand out, the fills use lighter shades, and the text is off-white. Body text needs 4.5:1 contrast against its background and UI parts need 3:1. The build doesn't check contrast yet, so check a new or changed dark value by hand.

`theme.ts` also exports `colorModes`, which holds `light` and `dark`. It is not in `theme`, so a style can't read a raw color as `theme.colorModes.light.textColor`. `vite-plugin.ts` passes it to `buildCSS({ theme, colorModes, base, styles })`.

A style can only read `theme` from `theme.ts`. Importing `palette`, `light`, `dark`, `colorModes`, or any other export of `theme.ts` into a style fails the build, and so does `import * as` of `theme.ts`. A class built from a raw color would keep that color in dark mode. The error says to use a color token from `theme.colors`, and links to this section. In a style module the import itself fails, even with no `css()` call, because the plugin reads the module's exports directly.

To add a token, add a key to `light` and to `dark` with a palette value each, and use `colors.<key>` in a style. The builder checks each token value in both modes as a CSS color, because the validator skips values that use `var()`. A bad value fails the build with an error such as `color token "canvasBackgroundColor": color: oklch(0.9 0`, or `color token "canvasBackgroundColor" (dark): ...` for a dark value. A token name can only use letters, digits, `-`, and `_`, because it goes into the variable name and the class name without escaping.

## Merging and overrides

This section uses `Button` as its running example. `Button` passes its style objects to `css()` in this order:

```tsx
class={css(
  btnBaseStyles,
  btnVariantStyles[props.color],
  props.hollow && hollowBtnStyles[props.color],
  elementStyles.buttonSizes[props.size ?? "md"],
  props.width && elementStyles.widthStyles[props.width],
  props.isLoading && loadingStyles,
  props.cssOverrides,
)}
```

### The merge rule

`css()` merges its arguments with JavaScript spread rules, one level deep. A later top-level property replaces the earlier value, and a `:` or `@` object is spread into the earlier one. The element gets one class per condition and property, so the stylesheet order doesn't decide which value wins.

This table shows the merge for `<Button variant="primary" hollow cssOverrides={{ color: theme.colors.tertiaryFillColor, ":hover": { outlineColor: theme.colors.tertiaryFillColor } }}>`. Each row is a key and each column is an argument. The result is the one class the button gets for that key.

| Key | btnBaseStyles | primary | hollow | overrides | Result |
|---|---|---|---|---|---|
| `backgroundColor` | | primaryFillColor | transparent | | `backgroundColor_[transparent]` |
| `color` | | primaryTextColor | primaryFillColor | tertiaryFillColor | `color_tertiaryFillColor` |
| `outlineColor` | transparent | | | | `outlineColor_[transparent]` |
| `hover:outlineColor` | | primaryFillColor | | tertiaryFillColor | `:hover__outlineColor_tertiaryFillColor` |
| `focus-visible:outlineColor` | | primaryFillColor | | | `:focus-visible__outlineColor_primaryFillColor` |

The class names use the color token names, because `theme.colors.tertiaryFillColor` is `var(--colors-tertiaryFillColor)`. `transparent` is not a token, so its class name wraps the raw value in brackets.

### Conditions merge separately

Overriding `outlineColor` under `":hover"` leaves the plain `outlineColor` and the `":focus-visible"` `outlineColor` alone. Default-state styles are top-level keys in every style object, so an override's `backgroundColor` replaces the variant's `backgroundColor` directly.

### Shorthands and longhands

The merge handles shorthands the same way plain CSS does when every declaration is written into one rule in argument order, and in key order within each argument. This follows the `application-order` mode of StyleX.

A later shorthand drops the earlier longhands it covers, under the same condition. "Earlier" means an earlier argument, or an earlier key in the same argument. The shorthand table in `shorthands.ts` lists every longhand each shorthand covers, so `margin` covers `marginTop` and `marginInline`, and `border` covers `borderColor`, `borderTopColor`, and `borderImage`.

```ts
css({ backgroundColor: "red" }, { background: "blue" })
// → "background_[blue]"
```

A later longhand doesn't drop an earlier shorthand, because the shorthand still sets the other longhands. Both classes stay, and the longhand rule comes after the shorthand rule in the stylesheet, so the longhand wins:

```ts
css({ margin: "0" }, { marginTop: "8px" })
// → "margin_[0] marginTop_[8px]": an 8px top margin, and 0 on the other sides
```

Key order works the same way inside one argument:

```ts
css({ backgroundColor: "red", background: "blue" })
// → "background_[blue]"
css({ background: "blue", backgroundColor: "red" })
// → "background_[blue] backgroundColor_[red]": a red background
```

A physical longhand and a logical longhand never drop each other, because neither covers the other. In right-to-left text they set different sides, so both apply. In left-to-right text `marginLeft` and `marginInlineStart` set the same side, and the logical one always wins, whatever the argument order. Two shorthands cover `marginInlineStart` (`margin` and `marginInline`) but only one covers `marginLeft`, so the `marginInlineStart` rule comes later in the stylesheet:

```ts
css({ marginInlineStart: "4px" }, { marginLeft: "8px" })
// → both classes: a 4px left margin in left-to-right text
```

To avoid this, use either physical or logical properties for a side, not both.

Some shorthands share longhands, but neither covers the other. `borderTop` and `borderColor` both set `borderTopColor`, and `whiteSpace` and `textWrap` both set `textWrapMode`. Neither one drops the other, so both classes apply. The same number of shorthands covers each of them (`border` alone, for `borderTop` and `borderColor`), so their order in the stylesheet depends on which one the build sees first, not on the argument order:

```ts
css({ borderTop: "1px solid red" }, { borderColor: "blue" })
// → both classes: the top border can come out red or blue
```

Don't set two of these shorthands on one element. Set a longhand instead, such as `borderTopColor: "blue"`, which comes after `borderTop` in the stylesheet and always wins.

The loading button is the real case. `btnBaseStyles` sets `":disabled"` to the disabled styles, which include `backgroundColor`. `loadingStyles` comes later and sets `background` under `":disabled"` to a gradient. The `background` shorthand drops the `":disabled"` `backgroundColor`, so a loading button gets `:disabled__background_[...]` and no `:disabled__backgroundColor_*` class. The gradient doesn't depend on which rule comes first.

### Breakpoints beat plain overrides

Atomic classes are in the `atomic-classes` layer, above the base styles, so a base selector such as `tbody tr:last-child` can't beat a class. Breakpoint rules, like every at-rule rule, always come after plain rules (see [Layers](#layers)). So a parent's plain `width` in `cssOverrides` doesn't beat a component's `@md` width on screens where `@md` matches. To override it, the parent sets `@md` too:

```tsx
<Button variant="primary" cssOverrides={{ width: "auto", "@md": { width: "auto" } }}>Save</Button>
```

### Why components pass cssOverrides last

The last argument wins by the merge rule. `Button` passes `props.cssOverrides` last, so a parent's value beats every variant, size, and state style. Every component that accepts `cssOverrides` must do the same.

### How the build finds override values

The scanner in `scanner.ts` does this.

#### The problem from Button's side

When the scanner reads `Button.tsx`, it sees this:

```tsx
class={css(
  btnBaseStyles,
  ...
  props.cssOverrides,   // what's in here?
)}
```

`props.cssOverrides` is a prop. From inside `Button.tsx`, the scanner has no way to know what any parent will pass. If it had to work that out from Button's side, the build would have to find every place that renders `<Button>` and follow each `cssOverrides` value through the props into Button. That cross-file tracing is the hard, fragile part of static extraction, and the scanner doesn't do it.

#### Generate the rules where the values are written

The values aren't unknown. They're written as a literal in the parent's file:

```tsx
// SomePage.tsx
<Button variant="primary" cssOverrides={{ width: "auto" }}>Save</Button>
```

When the scanner reads `SomePage.tsx`, it finds the `cssOverrides={{...}}` attribute, resolves `width: "auto"`, and generates `width_auto` right there. It doesn't need to know which component receives the prop or what that component does with it.

At runtime, Button's `css()` gets `{ width: "auto" }` as its last argument and merges it. The `width_auto` rule is already in the stylesheet, because the scanner generated it from the parent's file.

So two things are true together:

- In Button's file, passing a whole style object like `props.cssOverrides` to `css()` is allowed. Every value it could hold was generated wherever someone wrote it.
- In the parent's file, the override must be scannable: a literal, a same-file `const`, or a style module export. Something like `cssOverrides={{ width: props.w }}` fails the build with the dynamic-value error. Forwarding the prop is fine, as in `<Button cssOverrides={props.cssOverrides} />` inside a wrapper component, because the original literal was generated where it was written.

The dynamic-value rule applies to values inside a style object, not to a whole style object passed through a prop. That's why `props.cssOverrides` doesn't fail while `{ width: props.width }` does.

## Style modules

Any file that matches the plugin's `styleModulesGlob` is a style module. The glob is relative to the Vite root. It takes one glob or a list, and defaults to `src/**/*.styles.ts` plus `<designEngineDirectory>/**/*.styles.ts`, so a new `*.styles.ts` file needs no registration, even when the Design Engine folder is outside `src`. Setting the option replaces both defaults. In `pnpm dev` the plugin rebuilds the CSS when a style module is added, saved, or deleted, or when a file that a style module imports is saved. It also rebuilds when a scanned source file is added, saved, or deleted. See [Inline styles](#inline-styles). Saving any other file, such as a test, doesn't rebuild.

```ts
designEnginePlugin({ styleModulesGlob: ["src/**/*.styles.ts", "src/design-engine/**/*.styles.ts"] })
```

The plugin imports each style module in Node and walks its exports. An object with a CSS property set to a string, or with a `:` or `@` key, is a style, and the plugin generates its rules. Any other object is a group, and the walk looks inside it, at any depth. The walk skips arrays and values that aren't objects.

```ts
// elements.styles.ts
export const disabledStyles = { backgroundColor: colors.disabledBackgroundColor, pointerEvents: "none" }; // style
export const fieldStyles = { color: colors.fieldTextColor, ":focus": { ... } };                  // style
export const elementSizes = { sm: { ... }, md: { ... }, lg: { ... } };                        // group
```

The builder validates style module values like every other style. An error names the file and the export path, such as `style "src/design-engine/styles/elements.styles.ts#elementSizes.md"`.

`theme.ts` and `base.ts` keep their names and their place in `styles/`, because the plugin imports them by path.

## Inline styles

The plugin scans every file that matches `sourceGlob` and no `sourceExclude` glob. It reads the styles in each `css()` call and each `cssOverrides={{...}}` attribute, generates their rules, and validates them like style module styles. An error names the file and position, such as `style "src/App.tsx:30:20"`.

```ts
designEnginePlugin({
  sourceGlob: "src/**/*.{ts,tsx}",
  sourceExclude: ["**/*.test.{ts,tsx}", "**/*.test-d.ts", "**/*.d.ts", "**/*.fixture.{ts,tsx}"],
})
```

These are the defaults. The plugin skips tests and fixtures, because some hold invalid styles on purpose.

The scanner works out every value a style can have at build time. A style can use:

- string and number literals, and template strings built from them
- `theme.*`, with `theme` imported from the Design Engine
- exports of style modules
- `const` values declared in the same file, including destructured ones
- ternaries, `&&`, `||`, and `??`. The scanner generates every branch.
- a lookup on an object literal or a same-file `const`, such as `btnVariantStyles[props.color]`. A key that is only known at runtime generates every key of the object.

The scanner doesn't follow other imports or calls to helper functions. The build fails on:

- A value inside a style that depends on a prop, a signal, or another runtime value. Use a CSS variable set in `style`, or a lookup object. See [Dynamic values](#dynamic-values).
- A whole style that comes from a call or a signal. A whole style from a prop, such as `props.cssOverrides`, is allowed, and so is one from props passed through Solid's `merge()` or `omit()`. See [Whole styles and `cssOverrides`](#whole-styles-and-cssoverrides).
- A style imported from a file that isn't a style module. Move it to a `.styles.ts` file. See [Style modules](#style-modules).
- A computed key, such as `[prop]: "red"`. Write the key out. See [Fix B uses a lookup object](#fix-b-uses-a-lookup-object).

Each error names the file, line, column, and expression, says how to fix it, and links to the section of this README that explains the fix. The links go to the package's [npm page](https://www.npmjs.com/package/@thega/design-engine), which doesn't exist until the package is published (#86), so each error also names the section in plain text:

```
design-engine: can't resolve a style value at build time
  src/components/ProgressBar.tsx:4:28
  width: `${pct()}%`
  The value depends on pct(), which is only known at runtime.
  Fix: use a CSS variable set in `style`, or a lookup object.
  See "Dynamic values" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#dynamic-values
```

`pnpm build` and `pnpm test` fail on an error. `pnpm dev` shows it in the terminal and in Vite's error overlay.

## Dynamic values

The scanner reads the source files at build time. It can't see a value that only exists while the page runs, such as a progress bar's percentage:

```tsx
export function ProgressBar(props: { value: number }) {
  const pct = () => props.value * 100;

  return <div class={css({ width: `${pct()}%` })} />;
}
```

`css()` would return `width_[37%]` at 37% and `width_[38%]` at 38%. The build can't write a rule for every number, so it fails:

```
design-engine: can't resolve a style value at build time
  src/components/ProgressBar.tsx:4:28
  width: `${pct()}%`
  The value depends on pct(), which is only known at runtime.
  Fix: use a CSS variable set in `style`, or a lookup object.
  See "Dynamic values" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#dynamic-values
```

Fix A and Fix B below handle a value. A whole style object has its own rules, in [Whole styles and `cssOverrides`](#whole-styles-and-cssoverrides). A dynamic style helper is planned in [#24](https://github.com/SamuelEarl/backops-solidjs/issues/24). Until it ships, use one of these fixes.

### Fix A uses a CSS variable set in `style`

Use this for values with no fixed list, such as percentages, pixel positions, and colors a user picks. The style sets the property to a CSS variable, and the `style` attribute sets the variable:

```tsx
<div class={css({ width: "var(--progress)" })} style={{ "--progress": `${pct()}%` }} />
```

The build writes one rule, `width: var(--progress)`. The browser reads the variable from the element's `style` attribute, which updates when `pct()` changes. The server renders the `style` attribute too, so this works with SSR.

### Fix B uses a lookup object

Use this when the value comes from a fixed set. This helper fails the build, because the scanner doesn't follow calls to helper functions:

```tsx
function paddingFor(density: "compact" | "spacious") {
  return density === "compact" ? theme.sizes[2] : theme.sizes[4];
}

<td class={css({ padding: paddingFor(props.density) })} />
```

Write each choice as a style in an object, and look it up by key. The scanner generates every key of the object, because the key is only known at runtime:

```tsx
const cellPadding = {
  compact: { padding: theme.sizes[2] },
  spacious: { padding: theme.sizes[4] },
};

<td class={css(cellPadding[props.density])} />
```

To share the object between files, move it to a style module. `widthStyles` in `elements.styles.ts` is a lookup object that `Button` and `TextInput` share.

### Whole styles and `cssOverrides`

A whole style object passed to `css()`, spread into a style, or passed as `cssOverrides` is only allowed when the build can see where it was written. A whole style from a helper call or a signal fails, because no file writes it out, so nothing generates its classes:

```tsx
const [style] = createSignal({ color: "red" });

<div class={css(sized(props.w))} />
<p class={css({ ...style() })} />
```

```
design-engine: can't resolve a style at build time
  src/components/Box.tsx:3:17
  sized(props.w)
  The style depends on sized(props.w), which is only known at runtime.
  Fix: write the style object in this file, or take it as a prop such as `cssOverrides`.
  See "Whole styles and cssOverrides" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#whole-styles-and-cssoverrides
```

The spread of `style()` fails the same way, with its own error.

A whole style from a prop, such as `props.cssOverrides`, is allowed, and so is one from props passed through Solid's `merge()` or `omit()`. The parent writes the object in its own file, and the scan of that file generates its classes. See [How the build finds override values](#how-the-build-finds-override-values). The values inside the parent's object must still be known at build time, so `cssOverrides={{ width: props.w }}` fails with the runtime value error.

To fix the error, do one of these:

- Write the style object in this file, or in a style module, and pass it to `css()`.
- Choose between whole styles with a lookup object, as in [Fix B](#fix-b-uses-a-lookup-object): `css(sizeStyles[props.size])`.
- Take the style as a prop, such as `cssOverrides`, so the parent writes it.

### Why there's no staticCss list

Panda has a `staticCss` option that lists values to generate whether or not the code uses them. This engine has no such list. With one, a call like `` css({ width: `${pct()}%` }) `` would work for the listed values and render unstyled for the rest, and the call itself wouldn't say which. Fix A and Fix B keep every value next to the code that uses it, and the scanner checks them on every build.

### The dev check

In `pnpm dev`, `css()` checks each class it returns against `classNames` in the `virtual:design-engine` module, which lists every class in `generated.css`. If a class has no rule, `css()` throws:

```
design-engine: class "width_[37%]" has no rule in the generated stylesheet.
  css({"width":"37%"})
  See "The dev check" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#the-dev-check
```

The error shows in the browser console, in the terminal, and in Vite's error overlay. The scanner fails the build on every runtime value it reads, so this error means a style reached `css()` from somewhere the scanner doesn't read, such as a file that matches a `sourceExclude` glob.

`pnpm build` drops the check and the class list from the bundle. Unit tests skip the check, because component tests pass styles from test files, which the scanner skips. `css.test.ts` tests the check through `createCSS`.

## Style object shapes

### Flat

Pass an object of CSS properties with string values.

```ts
css({ backgroundColor: "red", borderWidth: "1px", borderStyle: "solid" })
```

A nested object as a value, such as `padding: { v: "1rem", h: "2rem" }`, is not valid CSS, and the engine throws an error that names the property. Use the standard block and inline properties instead:

| Instead of | Write |
| ---------- | ----- |
| `padding: { v: x, h: y }` | `paddingBlock: x, paddingInline: y` |
| `margin: { v: x, h: y }` | `marginBlock: x, marginInline: y` |
| `bg`, `fg` | `backgroundColor`, `color` |
| `bd-width`, `ol-color`, ... | `borderWidth`, `outlineColor`, ... |

`paddingInline` and `marginInline` follow writing direction. In left-to-right text, inline start is the left side and inline end is the right side. In right-to-left text they swap.

### With pseudo-states and at-rule aliases

Default-state styles are top-level keys of the object. The engine reads any `:`-prefixed key as a pseudo-state and any `@`-prefixed key as an alias from `theme.atRuleAliases`, such as a breakpoint. Every other key is a CSS property.

```ts
import { fieldStyles } from "@/design-engine/styles/elements.styles";

css(fieldStyles)
// top-level properties apply in the default state
// ":hover" styles apply on :hover
// ":focus-visible" styles apply on :focus-visible
// ":disabled" styles apply on :disabled
```

You can pass more style objects after it to override its values:

```ts
css(fieldStyles, { width: "100%" })
```

## Pseudo-states

A pseudo-state key is the CSS pseudo-class or pseudo-element itself, written as a quoted string, such as `":hover"`, `":last-child"`, or `"::before"`. The `StyleObject` type accepts any standard pseudo-class or pseudo-element from csstype's `SimplePseudos` and `AdvancedPseudos` types, and rejects a typo such as `":hovr"` or `":nth-chld(2)"`. A pseudo-class that takes an argument, such as `":nth-child(2n + 1)"`, `":not(:last-child)"`, or `":has(> img)"`, is checked by its name only. TypeScript accepts any text inside the parentheses, so the browser drops a rule with an invalid argument.

A key can also be a pseudo-class followed by a pseudo-element, such as `":checked::before"` or `":not(:disabled)::after"`. CSS only allows a pseudo-element at the end of a selector, so `"::before:checked"` fails the typecheck. A style object can't nest one pseudo-state inside another, so write the two together in one key:

```ts
css({
  "::before": { content: '""', transform: "scale(0)" },
  ":checked::before": { transform: "scale(1)" },
})
```

A compound key isn't in `pseudoSelectors`, so its rules come out with the other unlisted keys, in the order the build first sees them. If two compound keys set the same property on one element, such as `":checked::before"` and `":disabled::before"`, add the one that must win to `pseudoSelectors`. See [Ordering a pseudo-state](#ordering-a-pseudo-state).

`pseudoSelectors` in `mappings.ts` sets the cascade order of the pseudo-states that compete with each other on one element. See [Layers](#layers):

```ts
":hover"
":focus"
":focus-visible"
":active"
":disabled"
"::placeholder"
```

The class name for a pseudo-state property gets the key, colons included, as a prefix, separated by `__`:

```
":hover": { outlineWidth: "4px" }  →  :hover__outlineWidth_[4px]
```

A class name can't contain whitespace, so the engine replaces each run of whitespace in the key with a dash, as it does in a value:

```
":nth-child(2n + 1)": { color: "red" }  →  :nth-child(2n-+-1)__color_[red]
```

Two keys that differ only in whitespace and dashes, such as `":has(.a .b)"` and `":has(.a-.b)"`, would make the same class name for the same property and value. The build fails in that case and names both keys.

The injected CSS rule:

```css
.\:hover__outlineWidth_\[4px\]:hover { outline-width: 4px }
```

## Editing `atRuleAliases`

`theme.atRuleAliases` in your app's `styles/theme.ts` maps each `@` key a style can use to a full at-rule:

```ts
export const atRuleAliases = {
  // Breakpoints
  "@sm": "@media (width >= 640px)",
  "@md": "@media (width >= 768px)",
  "@lg": "@media (width >= 1024px)",
  "@xl": "@media (width >= 1280px)",
  "@xxl": "@media (width >= 1536px)",
  // Reduced Motion
  "@reducedMotion": "@media (prefers-reduced-motion: reduce)",
  // Containers
  "@containerSm": "@container (width >= 400px)",
  // Supports
  "@supportGrid": "@supports (display: grid)",
};
```

```ts
css({
  transition: theme.transitions.transform,
  "@md": { paddingInline: sizes[6] },
  "@reducedMotion": { transition: "none" },
})
// → @media (width >= 768px) { .\@md__paddingInline_size-6 { padding-inline: 1.5rem } }
// → @media (prefers-reduced-motion: reduce) { .\@reducedMotion__transition_\[none\] { transition: none } }
```

- **You can change the aliases any time.** Add, rename, reorder or remove one, and `css()` and `cssOverrides` follow without engine changes. The allowed `@` keys come from `typeof theme`, and saving `theme.ts` rebuilds the generated CSS in dev.
- **Aliases are fixed at build time.** All CSS is generated at build time, so aliases can't be added or computed while the app runs.
- **Edit your app's own copy** of `theme.ts`, not the template in the package. The template is only what `design-engine init` copies into a new app.
- **Don't annotate the object** as `Record<string, string>`. The types read alias names from the object's literal keys. With that annotation, every `@` key passes the type check, and only the build catches an unknown one.
- **Order matters.** Rules sort in alias order, so a later alias wins over an earlier one for the same property. Moving any alias, not just a breakpoint, can change which style wins. See [Layers](#layers).
- **Width aliases must go from narrow to wide in one unit**, or the build fails. A width alias is an `@media` alias whose whole condition is `(min-width: X)` or `(width >= X)`. Other aliases (reduced motion, `@container`, `@supports`, `max-width`, combined queries, …) skip this check and can go anywhere.
- **Renaming or removing an alias breaks every style that uses it.** You get a type error and a build error at each use. Renaming also changes class names, because the alias, `@` included, is the class-name prefix.

An alias name is `@` followed by letters and digits, such as `@md` or `@reducedMotion`. Its value is one `@media`, `@container`, or `@supports` rule with a condition and no block. The build fails on anything else, such as an old breakpoint value like `"768px"`, and suggests the at-rule to write instead. `@starting-style` aliases aren't supported yet (see [#117](https://github.com/SamuelEarl/backops-solidjs/issues/117)).

A style uses one alias per key. A raw at-rule key such as `"@media (width >= 768px)"` fails the types and the build: add an alias for it instead. An alias nested inside another alias, such as `"@md": { "@reducedMotion": { … } }`, also fails both, because how nested aliases sort isn't decided yet (see [#117](https://github.com/SamuelEarl/backops-solidjs/issues/117)).

### Using a `@container` alias

A `@container` alias such as `"@containerSm": "@container (width >= 400px)"` checks the width of a container, not the width of the screen. A container is an ancestor element that has `container-type` set. The browser finds the nearest ancestor that is a container and checks its width. An element can't be its own container, so the `container-type` goes on a parent or another ancestor, never on the element that uses `"@containerSm"`.

**If no ancestor has `container-type`, the `"@containerSm"` styles never apply.** Nothing tells you about it: the types and the build pass, the rule is in the generated CSS, and the browser shows no error. The build can't check this, because it can't know which elements will be ancestors of which on the page.

To use a `@container` alias:

1. Pick the element whose width should decide the layout, such as a product card's wrapper or a sidebar.
2. Give that element `containerType: "inline-size"` in its style. `inline-size` measures the width (in a left-to-right or right-to-left language) and leaves the height to the content, which is what you want almost every time. Don't use `"size"` unless the element has a fixed height: it also contains the height, so an element with no set height collapses to zero height.
3. Use the alias in the style of an element inside it.

```ts
// The wrapper is the container. Its width, not the screen's, decides the card's layout.
const productGridItemStyles = {
  containerType: "inline-size",
} satisfies StyleObject;

// The card is inside the wrapper, so "@containerSm" checks the wrapper's width.
const productCardStyles = {
  display: "flex",
  flexDirection: "column",
  gap: sizes[2],
  "@containerSm": { flexDirection: "row", gap: sizes[4] },
} satisfies StyleObject;
```

```tsx
<li class={css(productGridItemStyles)}>
  <article class={css(productCardStyles)}>Trail Running Shoes</article>
</li>
```

When the `<li>` is 400px wide or wider, the card puts its image and text side by side, even on a narrow screen with a wide grid column. When the `<li>` is narrower, the card stacks, even on a wide screen with a narrow column.

To check that it works, open the browser's dev tools, select the element that uses the alias, and widen and narrow its container. If the `@container` styles never apply at any width, no ancestor is a container. In Chrome, an element with `container-type` has a `container` badge in the Elements panel, so you can see which ancestor (if any) is the container.

A container alias can also name a container, such as `"@sidebarWide": "@container sidebar (width >= 400px)"`. It then checks only the nearest ancestor with `containerName: "sidebar"` (and a `containerType`), and skips other containers in between. Use a name when containers are nested and the nearest one isn't the one you mean.

Width aliases must go from narrow to wide (see the list above), but `@container` aliases skip that check. If you add more than one `@container` alias, put them from narrowest to widest yourself, because a later alias wins over an earlier one.

### Checking an alias in JavaScript

A JavaScript check of the same condition, such as `window.matchMedia`, takes the query without `@media`:

```ts
const isDesktop = window.matchMedia(theme.atRuleAliases["@xl"].replace(/^@media\s+/, "")).matches;
```

## Style types

`types.ts` defines the types that style objects use. Property keys and value keywords come from [csstype](https://github.com/frenic/csstype), so the editor autocompletes standard CSS properties.

| Type | Used by | Accepts |
| ---- | ------- | ------- |
| `CSSProperties` | every type below | standard CSS properties with string values |
| `StyleObject` | `css()`, `cssOverrides`, style modules | `CSSProperties`, plus standard `:` pseudo-state keys, a pseudo-class followed by a pseudo-element, and the `@` keys in `theme.atRuleAliases` |
| `BaseStyles` | `base.ts` | CSS selectors mapped to `CSSProperties`, plus nested selector keys that contain `&` |
| `Keyframes` | `theme.keyframes` | animation names mapped to stops (`from`, `to`, `50%`, `0%, 100%`), and each stop to `CSSProperties`. Other stop names fail the typecheck. |
| `ClassNames` | the return value of `css()` | a branded string. A plain string isn't assignable to it. |

These mistakes fail the typecheck:

```ts
css({ backgroundColr: colors.textColor })               // unknown property
css({ backgroundColor: theme.borders })                 // object value
css({ backgroundColor: colors.zinc[100] })              // raw palette color; use a color token
css({ fontWeight: 600 })                                // number value; write "600"
css({ ":hovr": { color: colors.textColor } })           // unknown pseudo-state
css({ "@tablet": { color: colors.textColor } })         // not in atRuleAliases
css({ "@media (width >= 768px)": { color: colors.textColor } }) // raw at-rule; use an alias
css({ "@md": { "@reducedMotion": { color: colors.textColor } } }) // alias nested inside an alias
```

The build fails on the same three mistakes and names the style, so a style the types don't check is still caught.

TypeScript checks unknown keys only in an object literal written where the type is expected. A style object declared in a `const` and passed to `css()` later can skip that check. TypeScript still rejects the object if none of its keys are CSS properties, but `{ color, backgroundColr }` passes. Add `satisfies` to the declaration:

```ts
export const fieldStyles = {
  color: colors.fieldTextColor,
  ":hover": { ... },
} satisfies StyleObject;
```

`satisfies` also keeps keyword values such as `"solid"` from widening to `string`, which some properties (`outlineStyle`, `position`, `textAlign`) reject.

The type tests are in `types.test-d.ts`. Vitest runs them through `tsc` because `typecheck.enabled` is on in `vite.config.ts`.

## Fonts

Fonts follow the same rule as style objects: TypeScript that mirrors CSS one-to-one.

### Declaring a font in theme.ts

Each `@font-face` rule is an object with camelCase descriptor keys. csstype's `AtRule.FontFace` type catches key typos in the editor.

```ts
import type { AtRule } from "csstype";

const inter = {
  fontFamily: "Inter Variable",
  fontStyle: "normal",
  fontWeight: "100 900",
  fontDisplay: "swap",
} satisfies AtRule.FontFace;

export const fontFaces: AtRule.FontFace[] = [
  {
    ...inter,
    src: "url(@fontsource-variable/inter/files/inter-latin-wght-normal.woff2) format('woff2-variations')",
    unicodeRange: "U+0000-00FF,U+0131,U+0152-0153,...",
  },
  {
    ...inter,
    src: "url(@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2) format('woff2-variations')",
    unicodeRange: "U+0100-02BA,U+02BD-02C5,...",
  },
];
```

The admin app loads the latin and latin-ext files. Together they cover English and Western and Central European accented letters. Other alphabets render in the fallback font. Copy the exact `unicodeRange` values from the package's `index.css`.

### Using a font

Build each font stack from the declared family name, so the name is typed in one place:

```ts
const fontFamilies = {
  heading: `'${inter.fontFamily}', sans-serif`,
  body:    `'${inter.fontFamily}', sans-serif`,
};
```

Style objects then use `theme.fontFamilies.body` like any other token.

### Monospace font

The theme ships without a monospace font. `<pre>` and `<code>` use the browser's built-in monospace font until you add one. To add one, declare its files in `fontFaces` and add a `monospace` stack:

```ts
const fontFamilies = {
  heading: `'${inter.fontFamily}', sans-serif`,
  body:    `'${inter.fontFamily}', sans-serif`,
  monospace: `'${jetBrainsMono.fontFamily}', monospace`,
};
```

`base.ts` sets `fontFamily` on `pre` and `code` only when `fontFamilies.monospace` exists.

### What the engine does

1. The Vite plugin writes each `fontFaces` entry as an `@font-face` rule at the top of `css/generated.css`.
2. `generated.css` is imported through `main.css`, so Vite processes its `url(...)` paths. The plugin writes each `src` as declared. Vite resolves a package path such as `url(@fontsource-variable/inter/files/...)` and a project path through the `@` or `~` alias such as `url(@/fonts/my-font.woff2)`, copies each file into the build with a hashed name, and rewrites the URL. Vite serves a file in `public`, referenced as `url(/fonts/my-font.woff2)`, as is.
3. css-tree validates each descriptor value, the same as style values. A bad `font-weight` range such as `100-900`, a `src` with a typo such as `formt('woff2')`, or an unknown descriptor fails the build. So does a font face with no `fontFamily` or `src`. css-tree doesn't know `tech()` or unquoted `format(woff2)`, so quote the format and leave out `tech()`.
4. The build fails if the first name in a `fontFamilies` stack has no matching `fontFaces` entry and isn't a generic family (`serif`, `sans-serif`, `monospace`, `ui-monospace`, `system-ui`, ...). Names match without case. A quoted generic name such as `'sans-serif'` is a family name, so it needs an entry. A stack can't use `var()`, because the build can't read its first name.

The build doesn't check that a `src` file exists. Vite leaves a path it can't resolve unchanged and logs a warning.

Fontsource packages stay installed only as the source of the font files. Do not also import them in `App.tsx`, or the font is declared twice.

### The CSS being generated

A browser loads a custom font through an `@font-face` rule:

```css
@font-face {
  font-family: 'Inter Variable';
  font-style: normal;
  font-weight: 100 900;          /* variable font: every weight in one file */
  font-display: swap;            /* show fallback text until the font loads */
  src: url(./files/inter-latin-wght-normal.woff2) format('woff2-variations');
  unicode-range: U+0000-00FF, U+0131, ...;   /* only download for these characters */
}
```

Fontsource packages split a font into one file per alphabet (latin, latin-ext, cyrillic, greek, ...). The `unicode-range` descriptor tells the browser to download a file only when the page uses those characters. Each file needs its own `@font-face` rule.

## Ordering a pseudo-state

Style keys are standard CSS property names and pseudo-states, so a new CSS property or pseudo-state needs no engine change. Write the key in a style object and the build emits its rules.

Add a pseudo-state to `pseudoSelectors` in `mappings.ts` only when it competes with another pseudo-state on the same element and needs to win. Rules for a key in the list come after rules for every key that isn't, and a later entry in the list wins:

```ts
// mappings.ts
export const pseudoSelectors = [
  ":hover",
  ":focus",
  ":disabled",
  // add new pseudo-states here:
  // ":checked",
] as const;
```

The style object is the same whether or not the key is in the list:

```ts
export const fieldStyles = {
  color: colors.fieldTextColor,
  ":hover": { ... },
  ":checked": { outlineWidth: "2px" },
} satisfies StyleObject;
```

## Class name format

```
{propertyKey}_{propertyValue}
```

The property key and value are separated by a single underscore.

**Property key**

- Stays camelCase: `backgroundColor`, `outlineWidth`, `paddingInline`.

**Property value**

- If the value matches a theme token, it is replaced with the token name. Token path segments are joined with hyphens: `size-4`, `boxShadows-surface`. A color token uses its own name, such as `canvasBackgroundColor`, because `theme.colors` holds `var(--colors-canvasBackgroundColor)`.
- If the value has no matching token, it is wrapped in square brackets with each run of whitespace (spaces, tabs, or newlines) replaced by one hyphen: `[0.25rem-0.75rem]`. Leading and trailing whitespace is dropped, so a value written across several lines in a template string gets a valid class name.

**Variants**

- Pseudo-state classes are prefixed with the key, colons included, and a double underscore: `:hover__`, `:focus-visible__`, `::placeholder__`, `:checked::before__`.
- At-rule classes are prefixed with the alias name, `@` included, and a double underscore: `@md__`, `@lg__`, `@reducedMotion__`.
- The prefix keeps the `:` or `@` so that no two keys can make the same class. `":hover"` and an alias named `"@hover"` make `:hover__…` and `@hover__…`, and `":before"` and `"::before"` make `:before__…` and `::before__…`. The prefix also matches the key you wrote, so a class in dev tools shows which key it came from.
- `:`, `@`, `(`, `[` and the like are valid in an HTML `class` attribute. In the generated CSS the engine escapes them with a backslash, so the selector for `:hover__outlineWidth_[4px]` is `.\:hover__outlineWidth_\[4px\]:hover`: the escaped `\:`, `\[` and `\]` are part of the class name, and the plain `:hover` at the end is the pseudo-class. If your own JavaScript looks up one of these classes with `querySelector`, escape it with `CSS.escape()` first.

Examples from the project:

| Style object property | Class name |
| --------------------- | ---------- |
| `backgroundColor: colors.canvasBackgroundColor` | `backgroundColor_canvasBackgroundColor` |
| `outlineWidth: theme.sizes[0]` | `outlineWidth_size-0` |
| `borderRadius: theme.borders.borderRadius` | `borderRadius_borders-borderRadius` |
| `boxShadow: theme.boxShadows.surface` | `boxShadow_boxShadows-surface` |
| `paddingBlock: theme.sizes[1], paddingInline: theme.sizes[3]` | `paddingBlock_size-1 paddingInline_size-3` |
| `paddingTop: sizes[1], paddingLeft: sizes[3]` | `paddingTop_size-1 paddingLeft_size-3` |
| `` padding: `${theme.sizes[1]} ${theme.sizes[3]}` `` | `padding_[0.25rem-0.75rem]` |
| `":hover": { outlineWidth: "1px" }` | `:hover__outlineWidth_borders-borderWidth` |
| `":focus-visible": { backgroundColor: "transparent" }` | `:focus-visible__backgroundColor_[transparent]` |
| `"@md": { paddingInline: sizes[6] }` | `@md__paddingInline_size-6` |

*NOTE: The `tokenMap` uses first-write-wins, so `"1px"` enters the map via `borders.borderWidth` before `outlines.outlineWidth` is processed. Writing `outlineWidth: "1px"` and `outlineWidth: theme.outlines.outlineWidth` both produce `outlineWidth_borders-borderWidth` — same value, same class name.* 

### Two ways that class names are generated

There are two ways that class names are generated:

1. `{propertyKey}_{propertyValueRawString}`
2. `{propertyKey}_{propertyValueThemeToken}`

To illustrate when each of these versions is generated, let's say that you want to use an `image-set()` to style a hero image. You can do that in two different ways:

1. Define the `image-set()` directly in the `css()` function (or define it higher up in the component and reference it in the `css()` function):

```jsx
// Define `image-set()` directly in `css()`
<div
  class={css({
    backgroundImage: `image-set(
      url("@/assets/images/hero.avif") type("image/avif"),
      url("@/assets/images/hero.webp") type("image/webp"),
      url("@/assets/images/hero.jpg") type("image/jpeg")
    )`,
  })}
>
```

```jsx
// Define `image-set()` higher up in the component and reference it in `css()`
const heroImage = `image-set(
  url("@/assets/images/hero.avif") type("image/avif"),
  url("@/assets/images/hero.webp") type("image/webp"),
  url("@/assets/images/hero.jpg") type("image/jpeg")
)`;

<div
  class={css({
    backgroundImage: heroImage,
  })}
>
```

This will generate a class name in the `generated.css` file that is based on the raw property value string and that is difficult to read:

```css
.backgroundImage_\[image-set\(-url\(\"\@\/assets\/images\/hero\.avif\"\)-type\(\"image\/avif\"\)\,-url\(\"\@\/assets\/images\/hero\.webp\"\)-type\(\"image\/webp\"\)\,-url\(\"\@\/assets\/images\/hero\.jpg\"\)-type\(\"image\/jpeg\"\)-\)\] {
  background-image: -webkit-image-set(url("/src/assets/images/hero.avif") 1x type("image/avif"), url("/src/assets/images/hero.webp") 1x type("image/webp"), url("/src/assets/images/hero.jpg") 1x type("image/jpeg"));
  background-image: image-set("/src/assets/images/hero.avif" 1x type("image/avif"), "/src/assets/images/hero.webp" 1x type("image/webp"), "/src/assets/images/hero.jpg" 1x type("image/jpeg"));
}
```

You can see this by opening DeveloperTools, clicking the "Sources" tab, then clicking the `(index)` file and searching for the class name.

2. Define the `image-set()` in the `theme.ts` file and reference it in the `css()` function:

```ts
// theme.ts
const images = {
  heroImageSet: `image-set(
    url("@/assets/images/hero.avif") type("image/avif"),
    url("@/assets/images/hero.webp") type("image/webp"),
    url("@/assets/images/hero.jpg") type("image/jpeg")
  )`,
};
```

```jsx
<div
  class={css({    
    backgroundImage: theme.images.heroImageSet,
  })}
>
```

This will generate a class name in the `generated.css` file that is based on the theme token that is referenced in the `theme.ts` file and that is easy to read:

```css
.backgroundImage_images-heroImageSet {
  background-image: -webkit-image-set(url("/src/assets/images/hero.avif") 1x type("image/avif"), url("/src/assets/images/hero.webp") 1x type("image/webp"), url("/src/assets/images/hero.jpg") 1x type("image/jpeg"));
  background-image: image-set("/src/assets/images/hero.avif" 1x type("image/avif"), "/src/assets/images/hero.webp" 1x type("image/webp"), "/src/assets/images/hero.jpg" 1x type("image/jpeg"));
}
```

Both class name options will work, but it might be easier to inspect classes if you define them as a token in the `theme.ts` file and then reference them in the `css()` function.
