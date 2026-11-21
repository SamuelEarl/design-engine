# Design Engine Audit: Findings

This file compares native CSS, StyleX, Panda CSS and the Design Engine, one feature per row. The PRD is #110. Each audit issue adds its own row group:

- **At-rules**: #111 (1a)
- **Selectors and conditions**: #112 (1b)
- **Values, theme and API**: #113 (1c)

Other issues this file refers to by their PRD names: 1d is the key-typing spike, 1e is the ADR checkpoint (#117), issue 2 is `atRuleAliases` replacing `mediaQueries` (#116), and issue 3 is `&` nesting (#118).

Every verdict here is a **proposal**. The maintainer approves or changes the verdicts at the ADR checkpoint (1e), and no "add" issue is created before then.

An **add** marked "covered by #116" needs no follow-up issue of its own: an alias in `atRuleAliases` is all it takes, and #116 builds that. Only an add without that note would get its own issue after the checkpoint (PRD item 4, "One issue per add verdict").

## Audit date and versions

| | |
|---|---|
| Audit date | 20 Nov 2026 (Baseline statuses checked on MDN 21 Nov 2026) |
| StyleX | `@stylexjs/stylex` 0.19.2 (npm latest on the audit date), docs: <https://stylexjs.com/llms-full.txt> |
| Panda CSS | `@pandacss/dev` 2.6.0 (npm latest on the audit date), docs: <https://panda-css.com/llms-full.txt> |
| Design Engine | `packages/design-engine` on branch `feature/issue-111` (base commit `0dc5a98`) |
| Baseline source | MDN page Baseline banners (the `baseline` field of each page's `index.json`) |

## How to read a row

Each row group starts with a summary table. Then each row gets its own section with the same fields in this order. 1b and 1c use the same structure.

| Field | What it holds |
|---|---|
| **Native CSS** | The syntax, and its Baseline status from MDN: **Widely** (Baseline high), **Newly** (Baseline low) or **Limited**, with dates. |
| **StyleX** | How StyleX supports it: a doc section and a code example copied from the docs. |
| **Panda CSS** | How Panda supports it: a doc section and a code example copied from the docs. |
| **Design Engine** | What the engine does today, citing the source location. When the docs don't settle it, a scratchpad build shows the behavior. |
| **Proposed verdict** | **Add**, **skip** or **handle in global CSS**, with a reason. |
| **API sketch and sort position** | Only for **add**: how a developer writes it, and where its rules sort in the `atomic-classes` layer. |
| **Atomic fit** | **Fits**; **fits with a caveat** (marked ⚠️ caveat) when the class works but depends on something the engine can't check; or **doesn't fit** (marked ⚠️) when the feature can't be a one-property atomic class, with why. |

Doc sections are cited as the page path and heading in each library's docs (StyleX pages live under `https://stylexjs.com`, Panda pages under `https://panda-css.com`).

### Scratchpad build

Where the source didn't settle it, the behavior was checked by calling `buildCSS` from `packages/design-engine/src/builder.ts` with a test theme that has `mediaQueries: { "@md": "768px" }` and `atRuleAliases: { "@md": "@media (width >= 768px)", "@reducedMotion": "@media (prefers-reduced-motion: reduce)" }`. The script lived in the session scratchpad and isn't committed. Results:

| # | Style object | Result |
|---|---|---|
| 1 | `{ color: "red", "@md": { color: "blue" } }` | `@media (min-width: 768px){.md__color_\[blue\]{color:blue}}` |
| 2 | `{ "@reducedMotion": { transitionDuration: "0s" } }` (alias exists only in `atRuleAliases`) | Silently dropped. No rule, no error. |
| 3 | `{ "@media (prefers-reduced-motion: reduce)": { … } }` (raw at-rule key) | Silently dropped. No rule, no error. |
| 4 | `{ ":hover": { "@md": { color: "blue" } } }` | Throws `design-engine: "@md" has an object or array value…` |
| 5 | `{ "@md": { ":hover": { color: "blue" } } }` | Throws the same error for `":hover"` |
| 6 | `{ "@md": { "@reducedMotion": { color: "blue" } } }` | Throws the same error for `"@reducedMotion"` |
| 7 | `{ "&:hover": { color: "blue" } }` | Throws the same error for `"&:hover"` |
| 8 | Base style `{ ".x": { "@media (prefers-reduced-motion: reduce)": { … } } }` | Throws the same error. Base styles allow only `&` nesting. |

So today the engine reads only `theme.mediaQueries`, wraps each value in `@media (min-width: …)`, ignores `atRuleAliases`, and allows no nesting of any condition inside another.

---

## At-rules

### Summary

| Feature | Native Baseline | StyleX | Panda CSS | Design Engine today | Proposed verdict | Atomic fit |
|---|---|---|---|---|---|---|
| Reduced motion | Widely | Raw `@media` condition | `_motionReduce` / `_motionSafe` | Global rule in preflight only | Add, covered by #116 | Fits |
| Color scheme | Widely | Raw `@media` condition, `light-dark()` recipe | `_osDark` / `_osLight` | Color tokens + `data-theme` | Add, covered by #116; prefer color tokens | Fits |
| Hover / pointer | Widely | Raw `@media` condition | `_pointerFine` / `_pointerCoarse` / `_anyPointer*` | None | Add, covered by #116 | Fits |
| Print | Widely | Raw `@media` condition | `_print` | None | Add, covered by #116 | Fits |
| Range syntax | Widely ¹ | Raw `@media` string, any syntax | Breakpoints output `width >=` | `min-width` only | Add, covered by #116 | Fits |
| `@container` | Widely | Not in the docs | `@/sm`, `@sidebar/sm`, raw `@container` | None | Add, covered by #116 | Fits with a caveat ⚠️ needs a container on an ancestor |
| `@supports` | Widely | Raw `@supports` condition | Raw `@supports` key | None | Add, covered by #116 | Fits |
| `@starting-style` | Newly | Not in the docs | `_starting` | None | Add, covered by #116 (an alias is enough) | Fits with a caveat ⚠️ needs a transition |
| `@scope` | Newly | Not in the docs | Not in the docs | None | Handle in global CSS | ⚠️ doesn't fit |
| `@property` | Newly | `stylex.types.*` | `globalVars` | None | Handle in global CSS (revisit with 1c) | ⚠️ doesn't fit |
| Keyframes next to a component | Widely (`@keyframes`) | `stylex.keyframes()` in the same file | `keyframes()` (inline) | `theme.keyframes` only | Skip | ⚠️ doesn't fit |

¹ Range syntax has no MDN page of its own. The status comes from web-features (`media-query-range-syntax`), which MDN's compatibility data links to. See its row.

### Reduced motion

**Native CSS**

```css
@media (prefers-reduced-motion: reduce) {
  .spinner { animation: none; }
}
```

Baseline **Widely** available. Newly since 15 Jan 2020, Widely since 15 Jul 2022 (MDN, `@media/prefers-reduced-motion`).

**StyleX**

There is no named condition. A raw `@media` string goes inside a property value, as in "Defining styles > Media queries (and other `@` rules)" (`/docs/learn/styling-ui/defining-styles`):

```tsx
const styles = stylex.create({
  base: {
    width: {
      default: 800,
      '@media (max-width: 800px)': '100%',
      '@media (min-width: 1540px)': 1366,
    },
  },
});
```

To avoid repeating the string, `stylex.defineConsts` names it (`/docs/api/javascript/defineConsts`; its list of common uses starts with "Media queries"):

```tsx
export const breakpoints = stylex.defineConsts({
  small: '@media (max-width: 600px)',
  medium: '@media (min-width: 601px) and (max-width: 1024px)',
  large: '@media (min-width: 1025px)',
});
// used as: color: { default: 'black', [breakpoints.small]: 'red' }
```

The page notes: "`defineConsts` does not currently have `enableMediaQueryOrder` config support."

**Panda CSS**

Built-in `_motionReduce` and `_motionSafe` conditions. "Conditional Styles > Media Queries > Reduced Motion" (`/docs/styling/conditional-styles`):

```jsx
<div
  className={css({
    _motionReduce: { transition: 'none' },
    _motionSafe: { transition: 'all 0.3s' }
  })}
>
```

The Reference table on the same page maps `_motionReduce` to `@media (prefers-reduced-motion: reduce)`.

**Design Engine**

- No per-style condition. A key that isn't in `theme.mediaQueries` is silently skipped (`packages/design-engine/src/engine.ts:190-192`; scratchpad builds 2 and 3).
- The theme template already has a prototype alias, `"@reducedMotion": "@media (prefers-reduced-motion: reduce)"` (`packages/design-engine/templates/styles/theme.ts:298`). Nothing reads it yet.
- The app turns off all animations and transitions globally with an `!important` rule in the reset layer (`apps/backoffice-frontend/src/design-engine/css/preflight.css:375-392`).

**Proposed verdict: add, covered by #116 (`atRuleAliases`).** No separate "add" issue. The alias lets a component change *what* moves under reduced motion, like a fade in place of a slide.

**Conflict with the global rule.** The preflight rule sets `animation-duration` and `transition-duration` to `0.01ms !important` in the `reset` layer. An `!important` declaration in a lower layer beats a normal declaration in a higher layer (`preflight.css:374-376`), so it also beats every atomic class. While that rule stays, `"@reducedMotion": { transition: "opacity 200ms" }` still runs in 0.01ms, and the fade never shows. The alias can only change which properties animate, not how long they take. See open question 6 in "Alias nesting notes for the ADR".

**API sketch and sort position**

```ts
// theme.ts
export const atRuleAliases = {
  // …breakpoints
  "@reducedMotion": "@media (prefers-reduced-motion: reduce)",
};

// component styles
const styles = css({
  panel: {
    transition: "transform 200ms",
    "@reducedMotion": { transition: "opacity 200ms" },
  },
});
```

Its rules sort in the at-rule group (after plain and pseudo-state rules), at the alias's position in `atRuleAliases`. It is not a width alias, so the width-order check skips it (PRD story 26).

**Atomic fit:** fits. One property per class, wrapped in the media query.

### Color scheme

**Native CSS**

```css
@media (prefers-color-scheme: dark) {
  .card { background: black; }
}
/* or, for colors only: */
.card { color-scheme: light dark; background: light-dark(white, black); }
```

- `prefers-color-scheme`: Baseline **Widely** available. Newly since 15 Jan 2020, Widely since 15 Jul 2022 (MDN, `@media/prefers-color-scheme`).
- `light-dark()`: Baseline **Widely** available. Newly since 13 May 2024, Widely since 13 Nov 2026 (MDN, `color_value/light-dark`).

**StyleX**

Raw `@media` condition, as in "Defining variables > Using Media Queries" (`/docs/learn/theming/defining-variables`):

```tsx
// A constant can be used to avoid repeating the media query
const DARK = '@media (prefers-color-scheme: dark)';

export const colors = stylex.defineVars({
  primaryText: { default: 'black', [DARK]: 'white' },
  secondaryText: { default: '#333', [DARK]: '#ccc' },
});
```

"Light and Dark Themes" (`/docs/learn/recipes/light-dark-themes`) recommends `light-dark()` in modern browsers:

```tsx
export const vars = stylex.defineVars({
  primaryColor: 'light-dark(black, white)',
});
```

**Panda CSS**

Built-in `_osDark` and `_osLight`. "Conditional Styles > Media Queries > Color Scheme" (`/docs/styling/conditional-styles`):

```jsx
<div
  className={css({
    bg: 'white',
    _osDark: { bg: 'black' }
  })}
>
```

**Design Engine**

- Theme colors already follow the color scheme. The builder emits light colors on `:root`, dark colors on `[data-theme="dark"]`, and dark colors inside `@media (prefers-color-scheme: dark){:root:not([data-theme="light"])…}` (`packages/design-engine/src/builder.ts:124-131`). So the OS setting applies unless the user picks a theme.
- There is no per-style color-scheme condition (`engine.ts:190-192`).

**Proposed verdict: add, covered by #116 (`atRuleAliases`).** A developer can define `"@osDark": "@media (prefers-color-scheme: dark)"` with no engine change. The docs should still steer developers to color tokens for theme colors. A `prefers-color-scheme` alias follows the OS setting and **ignores the user's explicit theme toggle** (`data-theme`), so it would disagree with the rest of the page whenever the user picks a theme. Keep the alias for things that should follow the OS and not the app theme, which are rare. `light-dark()` already works as a plain value today and does follow the user's theme toggle. It picks its value from the element's `color-scheme`, and the builder sets `color-scheme` in all three color-mode rules (`builder.ts:115-118`, used at `builder.ts:128-130`). So for a one-off color that isn't worth a token, `light-dark()` is a better choice than a `prefers-color-scheme` alias. Shared colors still belong in color tokens, so they stay in one place.

**API sketch and sort position**

```ts
export const atRuleAliases = { "@osDark": "@media (prefers-color-scheme: dark)" };
// css({ logo: { filter: "none", "@osDark": { filter: "invert(1)" } } })
```

Its rules sort in the at-rule group at the alias's position. The width-order check skips it.

**Atomic fit:** fits.

### Hover / pointer

**Native CSS**

```css
@media (hover: hover) and (pointer: fine) {
  .row:hover { background: var(--hover); }
}
@media (pointer: coarse) { .button { min-height: 44px; } }
```

`hover` and `pointer`: Baseline **Widely** available. Newly since 11 Dec 2018, Widely since 11 Jun 2021 (MDN, `@media/hover` and `@media/pointer`).

**StyleX**

Raw `@media` condition, and conditions nest. "Defining styles > Combining conditions" (`/docs/learn/styling-ui/defining-styles`):

```tsx
const styles = stylex.create({
  button: {
    color: {
      default: 'var(--blue-link)',
      ':hover': {
        default: null,
        '@media (hover: hover)': 'scale(1.1)',
      },
      ':active': 'scale(0.9)',
    },
  },
});
```

**Panda CSS**

Built-ins `_pointerFine`, `_pointerCoarse`, `_anyPointerFine` and `_anyPointerCoarse` ("Conditional Styles > Reference", `/docs/styling/conditional-styles#reference`; `_pointerFine` → `@media (pointer: fine)`). Custom combined conditions use `@slot`. "Conditions > Combining multiple rules under one name" (`/docs/theming/conditions`):

```tsx
export default defineConfig({
  conditions: {
    extend: {
      supportHover: {
        '@media (hover: hover) and (pointer: fine)': {
          '&:hover': '@slot'
        }
      }
    }
  }
})
```

**Design Engine**

- No hover-capability or pointer condition (`engine.ts:190-192`).
- `:hover` is a plain pseudo key, so it applies on touch devices too (`packages/design-engine/src/mappings.ts:5`, `pseudoSelectors`).
- A media condition can't hold a pseudo key, and a pseudo key can't hold a media condition (scratchpad builds 4 and 5).

**Proposed verdict: add, covered by #116 (`atRuleAliases`)**, with nesting from #118 for the hover-plus-pseudo case. Opt-in hover wrapping is then `"@hoverable": { "&:hover": { … } }`. 1c posts that note on #43, and #43 only has to decide automatic wrapping.

**API sketch and sort position**

```ts
export const atRuleAliases = {
  "@hoverable": "@media (hover: hover) and (pointer: fine)",
  "@coarse": "@media (pointer: coarse)",
};
// css({ row: { "@hoverable": { "&:hover": { backgroundColor: "var(--hover)" } } } })
// css({ button: { minHeight: "32px", "@coarse": { minHeight: "44px" } } })
```

Rules sort in the at-rule group at the alias's position. How an alias that holds a `&:hover` key sorts against a plain `&:hover` rule is decided in the ADR (PRD "Merge, order and class names").

**Atomic fit:** fits.

### Print

**Native CSS**

```css
@media print {
  .sidebar { display: none; }
}
```

Baseline **Widely** available. The `print` media type is part of the `@media` feature: Newly since 29 Jul 2015, Widely since 29 Jan 2018 (MDN, `@media`; the page's "Testing for print and screen media types" example).

**StyleX**

There is no print-specific doc or built-in. Any `@media` string works as a condition ("Defining styles > Media queries (and other `@` rules)", `/docs/learn/styling-ui/defining-styles`; example in the Reduced motion row).

**Panda CSS**

Built-in `_print` → `@media print` ("Conditional Styles > Reference", `/docs/styling/conditional-styles#reference`). Use it like any condition:

```jsx
css({ display: 'block', _print: { display: 'none' } })
```

(The docs list `_print` in the Reference table only and have no prose example. The line above follows the `_motionReduce` example in the same section.)

**Design Engine**

No print condition (`engine.ts:190-192`).

**Proposed verdict: add, covered by #116 (`atRuleAliases`).**

**API sketch and sort position**

```ts
export const atRuleAliases = { "@print": "@media print" };
// css({ sidebar: { display: "flex", "@print": { display: "none" } } })
```

Rules sort in the at-rule group at the alias's position. The width-order check skips it.

**Atomic fit:** fits.

### Range syntax

**Native CSS**

```css
@media (width >= 640px) { … }
@media (640px <= width < 1024px) { … }
```

Baseline: MDN covers range syntax in "Using media queries > Targeting media features" (`/en-US/docs/Web/CSS/Guides/Media_queries/Using`) and in the `@media` browser-compatibility table. It has no page of its own, so there is no page-level Baseline banner. The banner for the `width` feature says **Widely** available (Newly since 29 Jul 2015, Widely since 29 Jan 2018), but that dates `width` itself, not the `>=` syntax. MDN's compatibility data (`css.at-rules.media.range_syntax`, BCD 8.1.10, read 21 Nov 2026) gives the browser versions for the syntax itself: Chrome and Edge 104, Firefox 102, Safari and Safari iOS 16.4, Chrome Android 104, Firefox Android 102, no flags. The row is tagged `web-features:media-query-range-syntax`. MDN shows no banner for it, so the status comes from web-features, which runs Baseline (explorer page `web-platform-dx.github.io/web-features-explorer/features/media-query-range-syntax/` and `api.webstatus.dev/v1/features/media-query-range-syntax`, both read 21 Nov 2026): **Widely** available (Newly since 27 Mar 2023, Widely since 27 Sep 2025). Safari and Safari iOS 16.4, released 27 Mar 2023, were the last core browsers to ship it.

**StyleX**

The condition is a raw string, so range syntax works as written. Example from "Defining styles > Media queries (and other `@` rules)" (`/docs/learn/styling-ui/defining-styles`) uses `min-width`/`max-width`:

```tsx
width: {
  default: 800,
  '@media (max-width: 800px)': '100%',
  '@media (min-width: 1540px)': 1366,
},
```

**Panda CSS**

Panda's breakpoints output range syntax. "Dynamic styling > Runtime conditions" (`/docs/styling/dynamic-styling`) shows the generated CSS:

```css
@media (width >= 48rem) {
```

"Responsive Design" (`/docs/styling/responsive-design`) also has range helpers like `mdToXl` and `lgOnly`:

```jsx
css({ fontWeight: { mdToXl: 'bold' } })
```

**Design Engine**

- Breakpoints are bare lengths (`templates/styles/theme.ts:281-287`), and the engine always writes `@media (min-width: ${value})` (`engine.ts:67-73`).
- The validator requires a length, one unit, narrow to wide (`packages/design-engine/src/validator.ts:86-125`).
- The JS breakpoint check builds its own `(min-width: …)` query (`apps/backoffice-frontend/src/App.tsx:34`).

**Proposed verdict: add, covered by #116 (`atRuleAliases`).** Alias values are full at-rule strings, so range syntax comes for free. The width-order check must recognize both `min-width: X` and `width >= X` (PRD "At-rule aliases").

**API sketch and sort position**

```ts
export const atRuleAliases = {
  "@sm": "@media (width >= 640px)",
  "@md": "@media (width >= 768px)",
};
```

Rules sort in the at-rule group in alias order, narrow to wide.

**Atomic fit:** fits.

### `@container`

**Native CSS**

```css
.card-list { container-type: inline-size; }
@container (width >= 400px) {
  .card { flex-direction: row; }
}
```

Baseline **Widely** available. Newly since 14 Feb 2023, Widely since 14 Aug 2025 (MDN, `@container`). Container *style* queries and scroll-state queries are on the same page but are not part of this Baseline status.

**StyleX**

The docs never mention `@container`. "Defining styles" says conditions cover "Media queries (and other `@` rules)" but its examples use `@media` only.

**Panda CSS**

"Conditional Styles > Container queries" (`/docs/styling/conditional-styles#container-queries`): named sizes in the theme, used as `@<name>/<size>`:

```ts
export default defineConfig({
  theme: {
    extend: {
      containerNames: ['sidebar', 'content'],
      containers: { xs: '40em', sm: '60em', md: '80em' }
    }
  }
})
```

```ts
<nav className={css({ containerType: 'inline-size' })}>
  <div className={css({ fontSize: { '@/sm': 'md' } })} />
</nav>
```

Raw `@container` keys also work ("Arbitrary selectors"):

```tsx
'@container (min-width: 10px)': {
  color: 'green.300'
},
```

**Design Engine**

- No container condition (`engine.ts:190-192`).
- The theme template has a prototype `"@containerSm": "@container (width >= 400px)"` (`templates/styles/theme.ts:300`). Nothing reads it yet.
- `containerType` and `containerName` work as plain properties already.

**Proposed verdict: add, covered by #116 (`atRuleAliases`).**

**Flag for #116:** today's order check expects every breakpoint to be a width length in one unit, narrow to wide (`validator.ts:86-125`). A container alias like `@container (width >= 400px)` also contains `width >=`. The check must apply only to `@media` width aliases, or `@containerSm` would be checked against `@sm`…`@xxl` and fail. Container aliases get their own order. If the ADR wants a narrow-to-wide check there too, it checks container aliases only against each other.

**API sketch and sort position**

```ts
export const atRuleAliases = {
  "@containerSm": "@container (width >= 400px)",
  "@sidebarSm": "@container sidebar (width >= 400px)",
};
// css({ list: { containerType: "inline-size" }, card: { flexDirection: "column", "@containerSm": { flexDirection: "row" } } })
```

Rules sort in the at-rule group at the alias's position. The theme template should list container aliases after the media breakpoints, so a container rule wins over a viewport rule for the same property.

**Atomic fit:** fits, with a caveat. ⚠️ The query only matches when an ancestor has `container-type` set. That's a relationship between two elements that the engine can't check, so a missing container fails silently (the rule never applies). The README should say this.

### `@supports`

**Native CSS**

```css
@supports (display: grid) {
  .layout { display: grid; }
}
```

Baseline **Widely** available. Newly since 30 Sep 2015, Widely since 30 Mar 2018 (MDN, `@supports`).

**StyleX**

"Defining variables > Using Media Queries" (`/docs/learn/theming/defining-variables`), after the `DARK` media-query example (quoted in the Color scheme row): "Similarly, `@supports` can be used as well." **The docs have no `@supports` code example**, so this cell can't quote one. "Defining styles > Media queries (and other `@` rules)" (`/docs/learn/styling-ui/defining-styles`) puts `@` rules in the same condition position as `@media`.

**Panda CSS**

Raw `@supports` key. "Conditional Styles > Arbitrary selectors" (`/docs/styling/conditional-styles`) lists the supported at-rules (`@media`, `@layer`, `@container`, `@supports`, `@page`):

```tsx
'@supports (display: flex)': {
  fontSize: '3xl',
  color: 'black'
}
```

**Design Engine**

- No `@supports` condition (`engine.ts:190-192`).
- The theme template has a prototype `"@supportGrid": "@supports (display: grid)"` (`templates/styles/theme.ts:302`). Nothing reads it yet.

**Proposed verdict: add, covered by #116 (`atRuleAliases`).**

**API sketch and sort position**

```ts
export const atRuleAliases = { "@supportGrid": "@supports (display: grid)" };
// css({ layout: { display: "flex", "@supportGrid": { display: "grid" } } })
```

Rules sort in the at-rule group at the alias's position. The width-order check skips it.

**Atomic fit:** fits.

### `@starting-style`

**Native CSS**

```css
.toast {
  opacity: 1;
  transition: opacity 200ms;
}
@starting-style {
  .toast { opacity: 0; }
}
```

Baseline **Newly** available since 6 Aug 2024 (MDN, `@starting-style`). Chrome 117, Firefox 129, Safari 17.5.

**StyleX**

The docs never mention `@starting-style`.

**Panda CSS**

Built-in `_starting` → `@starting-style` ("Conditional Styles > Reference", `/docs/styling/conditional-styles#reference`). The docs list `_starting` in the Reference table only and have no prose example. It's used like the other conditions:

```jsx
css({ opacity: 1, transition: 'opacity 0.2s', _starting: { opacity: 0 } })
```

(The line above follows the `_motionReduce` example in "Conditional Styles > Media Queries > Reduced Motion". It isn't copied from the docs.)

**Design Engine**

No starting-style condition (`engine.ts:190-192`).

**Does an alias cover it? Yes.** An alias value is a full at-rule string, and `"@starting": "@starting-style"` is valid: `@starting-style` takes no prelude. Two things make it work:

1. **Order.** A `@starting-style` rule has the same specificity as the plain rule. It wins only because it comes later in the stylesheet. Alias rules sort after the plain and pseudo-state groups (PRD story 32; today's group order is at `engine.ts:221-247`), so the starting value always comes after the plain value.
2. **Nesting.** For a starting value on a state like `[open]` or `:popover-open`, the alias must nest with `&` keys: `"&:popover-open": { "@starting": { opacity: 0 } }`. That comes with issue 3.

**Proposed verdict: add, covered by #116 (`atRuleAliases`).** It needs no engine code beyond aliases. Document the alias in the README with the transition caveat below, and add `"@starting"` to the theme template's example aliases. That template change needs a comment on #86 when it lands (AGENTS.md "Publishing").

**API sketch and sort position**

```ts
export const atRuleAliases = { "@starting": "@starting-style" };
// css({
//   toast: {
//     opacity: "1",
//     transition: "opacity 200ms, display 200ms allow-discrete",
//     "@starting": { opacity: "0" },
//   },
// })
```

Rules sort in the at-rule group at the alias's position. List `"@starting"` **last** in `atRuleAliases`, after the breakpoints. Then a breakpoint rule for the same property can't come after the starting value and override it.

**Atomic fit:** fits, with a caveat. ⚠️ A starting value does nothing without a `transition` on the same element. The engine emits the two as separate classes and can't check that both are applied. It's the same kind of caveat as `@container`.

### `@scope`

**Native CSS**

```css
@scope (.card) to (.card-content) {
  img { border: 1px solid black; }
}
```

Baseline **Newly** available since 24 Mar 2026 (MDN, `@scope`; matches `api.webstatus.dev/v1/features/scope`, read 21 Nov 2026). web-features dates it from Chrome and Edge 143, Firefox 146, and Safari and Safari iOS 26.4. MDN's compatibility table lists Chrome 118, an earlier version of the feature that web-features doesn't count toward Baseline.

**StyleX**

The docs never mention `@scope`. StyleX styles are applied per element, so scoping comes from where you put the class.

**Panda CSS**

The docs never mention `@scope`. It isn't in the supported at-rules list in "Conditional Styles > Arbitrary selectors" (`@media`, `@layer`, `@container`, `@supports`, `@page`).

**Design Engine**

- No `@scope` support. Atomic classes apply to the element that has the class (`engine.ts:221-247`).
- Base styles accept selectors and `&` nesting, but no at-rules (`engine.ts:309-340`; scratchpad build 8).

**Proposed verdict: handle in global CSS.** No atomic-style API.

- `@scope` styles *other* elements: the descendants between the scope root and the limit. An atomic class styles only the element it's on, so the feature has no target inside a style object.
- Its common uses are already covered. "Style this element based on an ancestor" is an ancestor condition, which 1b audits (`".card &"` through `&` nesting, issue 3). "Keep a component's styles from leaking" is what per-element atomic classes already do.
- Donut scoping (stop at an inner boundary) for markup the app doesn't control, like rendered Markdown, belongs in a global stylesheet. Base styles can't hold at-rules today, so that means the app's own CSS file in the `base` layer, not `theme.base`.

**API sketch and sort position:** none (not an add).

**Atomic fit:** ⚠️ doesn't fit. The rule targets descendants, not the element with the class.

### `@property`

**Native CSS**

```css
@property --angle {
  syntax: "<angle>";
  inherits: false;
  initial-value: 0deg;
}
```

Baseline **Newly** available since 9 Jul 2024 (MDN, `@property`). Chrome 85, Firefox 128, Safari 16.4.

**StyleX**

`stylex.types.*` registers a variable's type when it's defined. "stylex.types.\*" (`/docs/api/javascript/types`): "These functions result in `@property` CSS rules for the variables with the appropriate `syntax` value."

```tsx
export const colors = stylex.defineVars({
  accent: stylex.types.color({
    default: 'blue',
    '@media (prefers-color-scheme: dark)': 'lightblue',
  }),
  sm: stylex.types.length('4px'),
});
```

**Panda CSS**

Config-level `globalVars`. "Global Styles > Custom global variables (`globalVars`)" (`/docs/styling/global-styles`):

```ts
export default defineConfig({
  globalVars: {
    '--button-color': {
      syntax: '<color>',
      inherits: false,
      initialValue: 'blue'
    }
  }
})
```

`optimize.propertyFallback: true` also writes the initial values as plain declarations for browsers without `@property` (same page, "Older browsers").

**Design Engine**

- No `@property` support. Theme colors become plain custom properties in the `tokens` layer (`builder.ts:124-131`).
- Base styles can't emit at-rules (`engine.ts:309-340`).

**Proposed verdict: handle in global CSS for now; revisit with 1c.**

- `@property` is a document-wide registration, not a style on an element. A style object has nowhere to put it.
- The real use (animating a gradient angle or a color stop) is rare in the BackOps dashboard, and a hand-written `@property` block in the app's CSS works today.
- 1c audits custom property keys and `defineVars`/`createTheme`. If that adds typed theme variables, a `syntax` field on a theme variable could emit `@property` the way StyleX's `types.*` does. Decide there, not here.

**API sketch and sort position:** none (not an add).

**Atomic fit:** ⚠️ doesn't fit. It's a global at-rule with no selector.

### Keyframes next to a component

**Native CSS**

```css
@keyframes pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.1); }
}
.badge { animation: pulse 1s infinite; }
```

`@keyframes`: Baseline **Widely** available. Newly since 30 Sep 2015, Widely since 30 Mar 2018 (MDN, `@keyframes`). The row is about *where* keyframes are defined, not the at-rule itself.

**StyleX**

`stylex.keyframes()` (`/docs/api/javascript/keyframes`): "You must declare your keyframes in the same file as where you use them. Duplicate declarations will be deduplicated in the generated CSS output."

```tsx
const pulse = stylex.keyframes({
  '0%': { transform: 'scale(1)' },
  '50%': { transform: 'scale(1.1)' },
  '100%': { transform: 'scale(1)' },
});

const styles = stylex.create({
  pulse: {
    animationName: pulse,
    animationDuration: '1s',
    animationIterationCount: 'infinite',
  },
});
```

**Panda CSS**

`keyframes()` (`/docs/styling/keyframes`): "Use it for an ad-hoc, component-local animation that does not need to live in `theme.keyframes`." It returns a generated name:

```ts
import { css, keyframes } from 'styled-system/css'

const spin = keyframes({
  from: { transform: 'rotate(0deg)' },
  to: { transform: 'rotate(360deg)' }
})
// → "kf_xxx"

css({ animation: `${spin} 1s linear infinite` })
```

Panda also keeps `theme.keyframes` for shared animations.

**Design Engine**

- Keyframes live only in `theme.keyframes` (`templates/styles/theme.ts:319`: `logo-spin`, `loading-line`, `modal-in`/`modal-out`, `backdrop-in`/`backdrop-out`).
- They're collected and serialized from the theme alone (`engine.ts:276-292`) and written to the `base` layer (`builder.ts:191`, `builder.ts:216`).
- Nothing scans component files for keyframes.

**Proposed verdict: skip.** Keep `theme.keyframes`.

- **One place.** Every animation in the app is listed in the theme, so a designer can find and reuse them.
- **Readable names.** `modal-in` shows up as-is in DevTools. Component-local keyframes need generated or prefixed names to avoid clashes (StyleX hashes them, Panda returns `kf_xxx`).
- **Validated.** Theme keyframes go through the same declaration checks as everything else.
- **No new build step.** Supporting component-local keyframes means collecting a second kind of export from component files.
- **Counter-argument:** Fanny Pack UI components are copied into apps, and a copied component that animates depends on the app's theme having its keyframes (e.g. `modal-in`). Local keyframes would make a component self-contained. This is better handled by the Fanny Pack registry listing the theme keyframes a component needs than by a second place to define keyframes.

**API sketch and sort position:** none (not an add).

**Atomic fit:** ⚠️ doesn't fit. `@keyframes` is a named global at-rule, not a style on an element.

---

## Alias nesting notes for the ADR

1e reads this section for the `atRuleAliases` and nesting decisions. Issue 3 builds it.

### Native CSS semantics

Native CSS nesting (`&`): Baseline **Widely** available. Newly since 11 Dec 2023, Widely since 11 Jun 2026 (MDN, Nesting selector). A nested at-rule wraps the rule it's in, and a nested selector attaches to it. So all three forms below are valid and produce flat CSS with no surprises.

| Form | Style object (after issues 2 and 3) | Equivalent native CSS |
|---|---|---|
| Alias inside `&` | `"&:hover": { "@md": { color: "blue" } }` | `.x:hover { @media (width >= 768px) { color: blue } }` → `@media (width >= 768px) { .x:hover { color: blue } }` |
| `&` inside alias | `"@md": { "&:hover": { color: "blue" } }` | `@media (width >= 768px) { .x:hover { color: blue } }` |
| Alias inside alias | `"@md": { "@reducedMotion": { transition: "none" } }` | `@media (width >= 768px) { @media (prefers-reduced-motion: reduce) { .x { transition: none } } }` |

Notes:

- **The first two forms produce the same rule.** PRD story 9 already requires them to resolve to the same class, so this is settled. What is still open is swapped order of two *aliases* (`"@md": { "@reducedMotion": … }` against `"@reducedMotion": { "@md": … }`): PRD "Class names" leaves that to issue 3 (#118). See open question 3.
- **Alias inside alias** can be written two ways: nested at-rules (as above), or joined into one at-rule when both are `@media` (`@media (width >= 768px) and (prefers-reduced-motion: reduce)`). Nested at-rules are valid CSS and need no parsing of the alias strings, so the engine should nest them. Joining only works for two `@media` aliases, and not for `@media` + `@container` or `@supports`.
- **Mixed at-rule kinds nest fine.** `@container` inside `@media`, or `@starting-style` inside `@media`, are both valid nested at-rules.
- **Pseudo-elements end the chain.** A condition can't follow a pseudo-element: `&::placeholder { @md { … } }` is fine in native CSS (the at-rule wraps), but a *selector* condition after a pseudo-element, like `&::before { &:hover { … } }`, is invalid. Panda documents the same rule ("Conditional Styles > Pseudo Elements > Notes", `/docs/styling/conditional-styles`):

  ```jsx
  css({
    // This works ✅
    _dark: { _backdrop: { color: 'red' } }
    // This doesn't work ❌
    _backdrop: { _dark: { color: 'red' } }
  })
  ```

  The PRD says "A condition nested inside a pseudo-element is an error" (story 12, `"&::before": { "&:hover": … }`). **Proposed narrowing for 1e to approve:** apply that error to selector conditions only, and still allow an alias inside a pseudo-element key (`"&::placeholder": { "@md": … }`), because the at-rule wraps the rule and the result is valid CSS that matches. If 1e keeps the PRD rule as written, the developer writes `"@md": { "&::placeholder": … }` instead, which gives the same CSS.
- **StyleX** nests conditions inside a property value, any depth, any order ("Defining styles > Combining conditions"; example in the Hover / pointer row). Each level needs a `default`.

### What the Design Engine does today

None of the three forms work. Every nested object under a condition key throws `design-engine: "<key>" has an object or array value…`, and `&` keys aren't accepted in atomic styles at all (scratchpad builds 4–6 for nested conditions, 7 for `&` keys). `css.ts` merges one level deep per condition key (`packages/design-engine/src/css.ts:57-75`), and `engine.ts:221-247` sorts rules into three flat groups: plain, pseudo, breakpoints.

### Open questions for 1e and issue 3

1. **Sort order of stacked aliases.** `"@md": { "@reducedMotion": … }` and `"@reducedMotion": { "@md": … }` are the same condition. Proposal: sort a stacked rule by the position of its **last-listed** alias in `atRuleAliases`, then by condition count, so a rule under more conditions comes after a rule under fewer. That matches "a later alias wins" for single aliases.
2. **Sort order of an alias with a `&` chain inside**, against a plain `&` chain. Proposal: the at-rule group still comes after the plain and pseudo groups (PRD story 32), whatever the `&` chain is. Inside the at-rule group, sort by alias first, then by the `&` chain rule the ADR picks for pseudos.
3. **Class name for stacked aliases.** The PRD format is alias, then resolved selector (`md__hover…__color_…`). Stacked aliases would be `md__reducedMotion__…`. If swapped order must give one class, aliases in the name are written in `atRuleAliases` order, not source order.
4. **Should base styles accept aliases?** Today base styles allow only `&` nesting (`engine.ts:309-340`), so a global reduced-motion or print rule still has to be hand-written CSS. Allowing alias keys in `theme.base` would cover the "handle in global CSS" rows (`@scope` donut boundaries aside) without raw at-rules. That isn't in the PRD, so 1e decides whether to take it.
5. **Depth limit.** Native nesting has none. A depth limit isn't needed for correctness. Proposal: no limit, but the class name grows with every level, and 1d records sample lengths.
6. **The global reduced-motion rule and the `@reducedMotion` alias.** The preflight rule (`apps/backoffice-frontend/src/design-engine/css/preflight.css:375-392`) forces every duration to `0.01ms !important`, so no component-level reduced-motion transition can run (see the Reduced motion row). Options: keep it (the alias only changes which properties animate), narrow it to animations, or drop it once components use the alias. 1e decides.
