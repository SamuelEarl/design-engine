---
"@thega/design-engine": patch
---

The theme template has a `breakpoints` token, which holds the breakpoint widths, and its breakpoint aliases are built from it. A style can use a width that matches a breakpoint, such as `"@lg": { maxWidth: theme.breakpoints.lg }`, and a breakpoint's width changes in one place. The Modal uses it: from `@lg` up, its maximum width is `theme.breakpoints.lg` (1024px) instead of `"1023px"`.

To get the token, add `breakpoints` to your app's `styles/theme.ts`, above `atRuleAliases`, build the breakpoint aliases from it, and add it to `theme`:

```ts
// The breakpoint widths. The breakpoint aliases in atRuleAliases are built from them, and a style can use one as a
// width, such as `maxWidth: breakpoints.lg`.
const breakpoints = {
  sm: "640px",
  md: "768px",
  lg: "1024px",
  xl: "1280px",
  xxl: "1536px",
};

export const atRuleAliases = {
  // Breakpoints
  "@sm": `@media (width >= ${breakpoints.sm})`,
  "@md": `@media (width >= ${breakpoints.md})`,
  "@lg": `@media (width >= ${breakpoints.lg})`,
  "@xl": `@media (width >= ${breakpoints.xl})`,
  "@xxl": `@media (width >= ${breakpoints.xxl})`,
  // ...the rest of your aliases
};

export const theme = {
  colors,
  sizes,
  breakpoints,
  // ...the rest of your theme
};
```

Then, in your copy of `modals/Modal.tsx`, after the theme change:

```ts
  "@lg": {
    maxWidth: theme.breakpoints.lg,
  },
```

Once your theme has `breakpoints`, a style that writes one of its widths by hand, such as `maxWidth: "1024px"`, gets the token's class name, `maxWidth_breakpoints-lg`, instead of `maxWidth_[1024px]`. The CSS is the same. Only a test or snapshot that matches the old class name needs updating.

To see the differences between your copies and the master copies:

```sh
pnpm exec dsngn diff templates
pnpm exec dsngn diff modals
```
