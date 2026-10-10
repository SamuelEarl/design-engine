# CSS Engine

A hand-rolled atomic CSS engine that replaces Panda CSS. It generates class names from style objects and injects the corresponding CSS rules into the document at runtime.

## Files

- `css.ts` — the `css()` function; the public API
- `theme.ts` — design values: colors, sizes, and element definitions
- `mappings.ts` — shorthand key mappings; edit this to add CSS property support
- `index.ts` — re-exports everything

## How css() works

`css()` accepts one or more style objects and returns a space-separated string of class names. Each property-value pair becomes its own atomic class. Later arguments override earlier ones.

```ts
css({ bg: colors.slate[100], padding: { x: sizes[3] } })
// → "bg-oklch(0.968_0.007_247.896) padding-left-0.75rem padding-right-0.75rem"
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

The class name for a pseudo-state property gets the pseudo name as a prefix:

```
_hover: { ol: { width: "1px" } }  →  hover:ol-width-1px
```

The injected CSS rule:

```css
.hover\:ol-width-1px:hover { outline-width: 1px }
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
<property>-<value>
```

Spaces in values become underscores. Special characters (parentheses, dots) are escaped in the CSS selector but kept as-is in the HTML class attribute — the browser handles matching them correctly.

Examples:
- `bg: oklch(0.968 0.007 247.896)` → `bg-oklch(0.968_0.007_247.896)`
- `bd: { width: "1px" }` → `bd-width-1px`
- `padding: { x: "0.75rem" }` → `padding-left-0.75rem padding-right-0.75rem`
- `_hover: { ol: { width: "1px" } }` → `hover:ol-width-1px`
