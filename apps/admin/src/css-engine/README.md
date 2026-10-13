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
        color: theme.colors.white,
        border: theme.borderPrimary,
        outline: theme.outlinePrimary,
      })}
    />
    ```
    - Each value in a style object references a token from the `theme.ts` file.
- Since CSS values are strings, every property value that is passed to `css()` should return a string instead of a Boolean, object, array, etc.
- If a reference to a theme token returns something other than a string, then a TypeScript error will occur. For example, if `theme.colors.light` returns an object, then TypeScript will throw an error, which indicates that the value reference needs to chain another nested reference to the end (e.g. `theme.colors.light.canavasSurface`).
- Generated atomic class names use this syntax: `css_property_key-reference_path_of_css_property_value`. This means that all values in the style object (which is passed to the `css()` function) have to be references to a token in the `theme.ts` file. In other words, property values cannot be string literals. If you need to use a value that is not defined in `theme.ts`, then define a new property value in `theme.ts` and reference it in your style object.
- When customizing the tokens in the `theme.ts` file, it is recommended to name all parent objects with a plural form and the actual token value with a singular form. This will help you to identify whether you have set a string value in your style objects (required for CSS class generation) or an object value (throws a TypeScript error). For example: `theme.fontFamilies.body`, `theme.colors.backgroundColors.canvasBackgroundColor`

## Files

- `css.ts` — the `css()` function; the public API
- `theme.ts` — design values: colors, sizes, and element definitions
- `mappings.ts` — shorthand key mappings; edit this to add CSS property support
- `index.ts` — re-exports everything

## How css() works

`css()` accepts one or more style objects and returns a space-separated string of class names. Each property-value pair becomes its own atomic class. Later arguments override earlier ones.

```ts
css({ bg: colors.slate[100], padding: { x: sizes[3] } })
// → "bg-slate-100 padding-left-size-3 padding-right-size-3"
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
css(theme.elements.fields)
// base styles come from theme.elements.fields.base
// _hover styles apply on :hover
// _focus styles apply on :focus
// _disabled styles apply on :disabled
```

You can mix a structured object with additional overrides:

```ts
css(theme.elements.fields, { width: "100%" })
```

## Pseudo-states

Keys prefixed with `_` map to CSS pseudo-classes. The mapping is in `mappings.ts`:

```ts
_hover   → :hover
_focus   → :focus
_disabled → :disabled
```

The class name for a pseudo-state property gets the pseudo name as a prefix, separated by `--`:

```
_hover: { ol: { width: "1px" } }  →  hover--ol-width-1px
```

The injected CSS rule:

```css
.hover--ol-width-1px:hover { outline-width: 1px }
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
  "padding-x": ["padding-left", "padding-right"],
  "padding-y": ["padding-top", "padding-bottom"],
  // add new expansions here:
  // "gap-x": ["column-gap"],
  // "gap-y": ["row-gap"],
};
```

The key is the flattened theme key (e.g. `padding-x`, which comes from `{ padding: { x: ... } }`). The value is an array of CSS property names to expand into.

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
<property>-<token-name-or-value>
```

Theme token values (colors and sizes) are replaced with their token name. Raw values not in the token map have spaces replaced with underscores.

Examples:
- `bg: colors.slate[100]` → `bg-slate-100`
- `fg: colors.slate[800]` → `fg-slate-800`
- `padding: { y: sizes[1] }` → `padding-top-size-1 padding-bottom-size-1`
- `bd: { width: "1px" }` → `bd-width-1px`
- `_hover: { ol: { width: "1px" } }` → `hover--ol-width-1px`
