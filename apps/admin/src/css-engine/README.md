# CSS Engine

A hand-rolled atomic CSS engine that replaces Panda CSS. It generates class names from style objects and injects the corresponding CSS rules into the document at runtime.

## Core Principles

- CSS Engine uses a TypeScript representation of standard CSS.
    - Hyphenated property keys are camelCased. This is similar to the syntax found in CSS-in-JS libraries.
    - All property values evaluate to strings.
- The `theme.ts` file holds the entire theme for a project, which is composed of reusable tokens (the TypeScript equivalent of CSS variables).
    - As a best practice, `theme.ts` should only hold reusable styles.
    - Any styles that are only used in a single component should be defined in that component and should reference the reusable styles in the `theme.ts` file.
- Style objects are used to define the styles for an element.
    - Style objects are passed inline to elements through a `css()` function:
    ```ts
    import { css, theme } from "@/css-engine";

    <button
      class={css({
        backgroundColor: theme.colors.primary,
        color: theme.colors.secondary,
        border: theme.borders.primaryBorder,
        outline: theme.outlines.primaryOutline,
      })}
    />
    ```
    - Each value in a style object references a token from the `theme.ts` file.
- Every TypeScript propery key/value pair in a style object must convert to its CSS equivalent. 
    - Property Keys: Any property keys that are normally written in kebab-case in CSS must be written in camelCase in TypeScript (e.g. `background-color` > `backgroundColor`, `font-family` > `fontFamily`) so that the TypeScript version can be converted to the correct CSS equivalent. All other property keys (that are not written in kebab-case) must be written as they are normally written in CSS.
    - Property Values: All values must be written as strings. References to anything other than a string (e.g. object, array, Boolean) will cause errors.
    - I will create a linter to check for proper key and value names as well as other selectors (e.g. "& [id]", "h1, h2, h3, h4, h5, h6"). Or maybe Panda CSS already has one that will work for this project that I can copy and tweak.
- If a reference to a theme token returns something other than a string, then a TypeScript error will occur. For example, if `theme.colors.light` returns an object, then TypeScript will throw an error, which indicates that the value reference needs to chain another nested reference to the end (e.g. `theme.colors.light.canavasSurface`).
- Generated atomic class names use this syntax: `propertyKey_propertyValue`.
- When customizing the tokens in the `theme.ts` file, it is recommended to name all parent objects with a plural form and the actual token value with a singular form. This will help you to identify whether you have set a string value in your style objects (required for CSS class generation) or an object value (throws a TypeScript error). For example: `theme.fontFamilies.body`, `theme.colors.pageColors.canvasBackgroundColor`

## Files

- `css.ts` — the `css()` function; the public API
- `engine.ts` — core class name and CSS generation logic
- `element-styles.ts` — element style objects used at build time
- `global.ts` — global and base CSS styles
- `css/main.css` — entry point imported by `App.tsx`; imports `preflight.css` and `generated.css`
- `css/generated.css` — build-time generated CSS output; do not edit by hand
- `css/preflight.css` — CSS reset/preflight styles
- `theme.ts` — design tokens: colors, sizes, borders, shadows, etc.
- `mappings.ts` — property aliases, expansions, and pseudo-selectors
- `utils.ts` — utility functions (e.g. `serializeBoxShadow`)
- `vite-plugin.ts` — vite plugin that writes `css/generated.css` at build time
- `index.ts` — re-exports everything

## How css() works

`css()` accepts one or more style objects and returns a space-separated string of class names. Each property-value pair becomes its own atomic class. Later arguments override earlier ones.

```ts
css({ bg: colors.slate[100], padding: { h: sizes[3] } })
// → "bg_slate-100 paddingLeft_size-3 paddingRight_size-3"
```

The class names are injected into a single `<style>` element in `<head>`. A rule is only written once, no matter how many times the same class is generated.

## Style object shapes

### Flat

Pass any object whose values are strings or nested objects of strings. Nested keys are joined with hyphens.

```ts
css({ bg: "red", bd: { width: "1px", style: "solid" } })
```

### Structured (theme element objects)

Pass an element object that has a `base` key. The engine uses `base` for the base styles and any `_`-prefixed key as a pseudo-state.

```ts
import { fieldStyles } from "@/css-engine/element-styles";

css(fieldStyles)
// base styles come from fieldStyles.base
// _hover styles apply on :hover
// _focusVisible styles apply on :focus-visible
// _disabled styles apply on :disabled
```

You can mix a structured object with additional overrides:

```ts
css(fieldStyles, { width: "100%" })
```

## Pseudo-states

Keys prefixed with `_` map to CSS pseudo-classes. The mapping is in `mappings.ts`:

```ts
_hover        → :hover
_focus        → :focus
_focusVisible → :focus-visible
_active       → :active
_disabled     → :disabled
_placeholder  → ::placeholder
```

The class name for a pseudo-state property gets the pseudo name as a prefix, separated by `__`:

```
_hover: { outlineWidth: "1px" }  →  hover__outlineWidth_1px
```

The injected CSS rule:

```css
.hover__outlineWidth_1px:hover { outline-width: 1px }
```

## Adding CSS property support

All mappings live in `mappings.ts`. There are two types.

### Property aliases

Use these when a theme shorthand key has a direct CSS property equivalent.

```ts
// mappings.ts
export const propertyAliases: Record<string, string> = {
  bg: "background-color",
  fg: "color",
  // add new aliases here:
  // "fs": "font-size",
};
```

The key is the flattened theme key (e.g. `bg`, `bd-width`). The value is the CSS property name.

### Property expansions

Use these when one shorthand key needs to expand into multiple CSS properties.

```ts
// mappings.ts
export const propertyExpansions: Record<string, string[]> = {
  "padding-h": ["paddingLeft", "paddingRight"],
  "padding-v": ["paddingTop", "paddingBottom"],
  "padding-t": ["paddingTop"],
  "padding-b": ["paddingBottom"],
  "padding-l": ["paddingLeft"],
  "padding-r": ["paddingRight"],
  // add new expansions here:
  // "gap-h": ["columnGap"],
  // "gap-v": ["rowGap"],
};
```

The key is the flattened theme key (e.g. `padding-h`, which comes from `{ padding: { h: ... } }`). The value is an array of CSS property names to expand into.

### Adding a new pseudo-state

Add the `_`-prefixed theme key and its CSS pseudo-class to `pseudoSelectors`:

```ts
// mappings.ts
export const pseudoSelectors: Record<string, string> = {
  _hover: ":hover",
  _focus: ":focus",
  _disabled: ":disabled",
  // add new pseudo-states here:
  // _active: ":active",
  // _checked: ":checked",
};
```

Then add the corresponding key to the element definition in `theme.ts`:

```ts
fields: {
  base: { ... },
  _hover: { ... },
  _active: { ol: { width: "2px" } },
}
```

## Class name format

```
{propertyKey}_{propertyValue}
```

The property key and value are separated by a single underscore.

**Property key**

- Stays camelCase: `backgroundColor`, `outlineWidth`, `paddingLeft`.

**Property value**

- If the value matches a theme token, it is replaced with the token name. Token path segments are joined with hyphens: `slate-200`, `size-4`, `boxShadows-surface`.
- If the value has no matching token, it is wrapped in square brackets with spaces replaced by hyphens: `[0.25rem-0.75rem]`.

**Variants**

- Pseudo-state classes are prefixed with the pseudo name and a double underscore: `hover__`, `focusVisible__`.
- Responsive classes (media queries) are prefixed with the breakpoint name and a double underscore: `mdMin__`, `lgMin__`.

Examples from the project:

| Style object property | Class name |
| --------------------- | ---------- |
| `backgroundColor: colors.slate[200]` | `backgroundColor_slate-200` |
| `outlineWidth: theme.sizes[0]` | `outlineWidth_size-0` |
| `borderRadius: theme.borders.borderRadius` | `borderRadius_borders-borderRadius` |
| `boxShadow: theme.boxShadows.surface` | `boxShadow_boxShadows-surface` |
| `padding: { v: theme.sizes[1], h: theme.sizes[3] }` | `paddingTop_size-1 paddingBottom_size-1 paddingLeft_size-3 paddingRight_size-3` |
| `padding: { t: sizes[1], b: sizes[2], l: sizes[3], r: sizes[4] }` | `paddingTop_size-1 paddingBottom_size-2 paddingLeft_size-3 paddingRight_size-4` |
| `` padding: `${theme.sizes[1]} ${theme.sizes[3]}` `` | `padding_[0.25rem-0.75rem]` |
| `_hover: { outlineWidth: "1px" }` | `hover__outlineWidth_borders-borderWidth` |
| `_focusVisible: { backgroundColor: "transparent" }` | `focusVisible__backgroundColor_transparent` |
| `padding: { v: sizes[2] }` (expanded) | `paddingTop_size-2 paddingBottom_size-2` |

*NOTE: The `tokenMap` uses first-write-wins, so `"1px"` enters the map via `borders.borderWidth` before `outlines.outlineWidth` is processed. Writing `outlineWidth: "1px"` and `outlineWidth: theme.outlines.outlineWidth` both produce `outlineWidth_borders-borderWidth` — same value, same class name.*
