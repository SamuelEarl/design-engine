# Design Engine Audit: Findings

> Moved from backops-solidjs with the package (backops-solidjs#129). Issue numbers and paths below refer to backops-solidjs at that time. Fanny Pack UI (`packages/fanny-pack-ui`, the `fanny-pack` CLI) is the old name of the Design Engine Components, which the `dsngn` CLI now copies.

This file compares native CSS, StyleX, Panda CSS and the Design Engine, one feature per row. The PRD is #29. Each audit issue adds its own row group:

- **At-rules**: #30 (1a)
- **Selectors and conditions**: #31 (1b)
- **Values, theme and API**: #32 (1c)
- **Key-typing measurements**: #33 (1d). These are measurements, not rows, so they have no verdict.
- **ADR checkpoint**: #36 (1e) added the "Nested and stacked at-rules" row and reworked the `@starting-style` row. The maintainer's decisions are recorded in [ADR 0005](../../adr/0001_DESIGN_ENGINE_CONDITIONS_AND_AT_RULE_ALIASES.md) (accepted 25 Nov 2026), and #36 updated the rows they changed.

Other issues this file refers to by their PRD names: 1d is the key-typing spike (#33), 1e is the ADR checkpoint (#36), issue 2 is `atRuleAliases` replacing `mediaQueries` (#35), and issue 3 is `&` nesting (#37).

Every verdict here was a **proposal** for the ADR checkpoint (1e). The checkpoint decided them all (ADR 0005, section 12), and most were approved as proposed. Where a decision differs or adds something, the row keeps its proposal for the record and adds a **Decision (ADR 0005)** paragraph, and its summary cell starts with "Changed" or "Approved". The changed rows are Nested and stacked at-rules, Value fallbacks (arrays) and Class names from values. Open questions 1, 3 and 6 in "Alias nesting notes for the ADR" changed too, the "Pseudo-elements end the chain" note is corrected, and "Sample class-name lengths" is superseded by ADR section 8.

An **add** marked "covered by #35" needs no follow-up issue of its own: an alias in `atRuleAliases` is all it takes, and #35 builds that. Only an add without that note would get its own issue after the checkpoint (PRD item 4, "One issue per add verdict").

## Audit date and versions

| | |
|---|---|
| Audit date | At-rules (#30): 20 Nov 2026 (Baseline statuses checked on MDN 21 Nov 2026). Selectors and conditions (#31): 21 Nov 2026 (Baseline statuses checked on MDN the same day). Values, theme and API (#32): 23 Nov 2026 (Baseline statuses checked on MDN the same day). Key-typing measurements (#33): 24 Nov 2026. ADR checkpoint rows (#36): 24 Nov 2026. ADR verdicts and the pseudo-state order builds (#36): 25 Nov 2026 |
| StyleX | `@stylexjs/stylex` 0.19.2 (npm latest on the #30–#32 and #36 audit dates; #33 doesn't use it). The #36 scratchpad builds used `@stylexjs/babel-plugin` 0.19.2. Docs: <https://stylexjs.com/llms-full.txt> |
| Panda CSS | `@pandacss/dev` 2.6.0 (npm latest on the #30–#32 and #36 audit dates; #33 doesn't use it). The #36 scratchpad builds added `@pandacss/preset-base` and `@pandacss/preset-panda` 2.6.0. Docs: <https://panda-css.com/llms-full.txt> |
| Design Engine | At-rules: `packages/design-engine` on branch `feature/issue-111` (base commit `0dc5a98`). Selectors and conditions: branch `feature/issue-112` (base commit `9f689eb`). Values, theme and API: branch `feature/issue-113` (base commit `0b270b7`). Key-typing measurements: branch `feature/issue-114` (base commit `dc5f99b`), TypeScript 5.9.3. ADR checkpoint rows: branch `feature/issue-117` (base commit `b4fb80a`), after #35 replaced `mediaQueries` with `atRuleAliases`. Code line numbers (`engine.ts:146` and the like) are as of the base commit of the audit that wrote the row, so some have moved since. ADR 0005 cites current lines |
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
| Reduced motion | Widely | Raw `@media` condition | `_motionReduce` / `_motionSafe` | Global rule in preflight only | Add, covered by #35 | Fits |
| Color scheme | Widely | Raw `@media` condition, `light-dark()` recipe | `_osDark` / `_osLight` | Color tokens + `data-theme` | Add, covered by #35; prefer color tokens | Fits |
| Hover / pointer | Widely | Raw `@media` condition | `_pointerFine` / `_pointerCoarse` / `_anyPointer*` | None | Add, covered by #35 | Fits |
| Print | Widely | Raw `@media` condition | `_print` | None | Add, covered by #35 | Fits |
| Range syntax | Widely ¹ | Raw `@media` string, any syntax | Breakpoints output `width >=` | `min-width` only | Add, covered by #35 | Fits |
| `@container` | Widely | Not in the docs | `@/sm`, `@sidebar/sm`, raw `@container` | None | Add, covered by #35 | Fits with a caveat ⚠️ needs a container on an ancestor |
| `@supports` | Widely | Raw `@supports` condition | Raw `@supports` key | None | Add, covered by #35 | Fits |
| `@starting-style` | Newly | Not in the docs; a build sorts it after every other condition | `_starting`; a build emits it last | #35 rejects the alias and links #36 | Approved: add, accepted by `atRuleAliases`; the engine always sorts it after every other alias and adds `:not(#\#)` so it beats pseudo-state rules. Part of #37 | Fits with a caveat ⚠️ needs a transition |
| Nested and stacked at-rules | Widely ² | Nested condition objects; a build shows the last key written wins | Nested conditions; a build sorts by the outer condition | #35 rejects an alias inside an alias and links #36 | Changed: add, covered by #37; sort by the outer alias (ADR section 10) | Fits |
| `@scope` | Newly | Not in the docs | Not in the docs | None | Handle in global CSS | ⚠️ doesn't fit |
| `@property` | Newly | `stylex.types.*` | `globalVars` | None | Handle in global CSS | ⚠️ doesn't fit |
| Keyframes next to a component | Widely (`@keyframes`) | `stylex.keyframes()` in the same file | `keyframes()` (inline) | `theme.keyframes` only | Skip | ⚠️ doesn't fit |

¹ Range syntax has no MDN page of its own. The status comes from web-features (`media-query-range-syntax`), which MDN's compatibility data links to. See its row.

² Nesting a conditional at-rule inside another (`@media` in `@media`, or `@media` in `@supports`) is CSS Conditional Rules Level 3 and has worked in every browser for years. MDN has no Baseline banner for it, because it's part of `@media` and `@supports` themselves (both Widely). Nesting one inside a style rule is CSS nesting: Newly since 11 Dec 2023, Widely since 11 Jun 2026 (MDN, Nesting selector). See the row.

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
- The app turns off all animations and transitions globally with an `!important` rule in the reset layer (`apps/backoffice-frontend/src/design-engine/css/preflight.css:374-390`).

**Proposed verdict: add, covered by #35 (`atRuleAliases`).** No separate "add" issue. The alias lets a component change *what* moves under reduced motion, like a fade in place of a slide.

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

**Proposed verdict: add, covered by #35 (`atRuleAliases`).** A developer can define `"@osDark": "@media (prefers-color-scheme: dark)"` with no engine change. The docs should still steer developers to color tokens for theme colors. A `prefers-color-scheme` alias follows the OS setting and **ignores the user's explicit theme toggle** (`data-theme`), so it would disagree with the rest of the page whenever the user picks a theme. Keep the alias for things that should follow the OS and not the app theme, which are rare. `light-dark()` already works as a plain value today and does follow the user's theme toggle. It picks its value from the element's `color-scheme`, and the builder sets `color-scheme` in all three color-mode rules (`builder.ts:115-118`, used at `builder.ts:128-130`). So for a one-off color that isn't worth a token, `light-dark()` is a better choice than a `prefers-color-scheme` alias. Shared colors still belong in color tokens, so they stay in one place.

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

**Proposed verdict: add, covered by #35 (`atRuleAliases`)**, with nesting from #37 for the hover-plus-pseudo case. Opt-in hover wrapping is then `"@hoverable": { "&:hover": { … } }`. 1c posts that note on #7, and #7 only has to decide automatic wrapping.

**API sketch and sort position**

```ts
export const atRuleAliases = {
  "@hoverable": "@media (hover: hover) and (pointer: fine)",
  "@coarse": "@media (pointer: coarse)",
};
// css({ "@hoverable": { "&:hover": { backgroundColor: "var(--hover)" } } })
// css({ minHeight: "32px", "@coarse": { minHeight: "44px" } })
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

**Proposed verdict: add, covered by #35 (`atRuleAliases`).**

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

**Proposed verdict: add, covered by #35 (`atRuleAliases`).** Alias values are full at-rule strings, so range syntax comes for free. The width-order check must recognize both `min-width: X` and `width >= X` (PRD "At-rule aliases").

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

**Proposed verdict: add, covered by #35 (`atRuleAliases`).**

**Flag for #35:** today's order check expects every breakpoint to be a width length in one unit, narrow to wide (`validator.ts:86-125`). A container alias like `@container (width >= 400px)` also contains `width >=`. The check must apply only to `@media` width aliases, or `@containerSm` would be checked against `@sm`…`@xxl` and fail. Container aliases get their own order. If the ADR wants a narrow-to-wide check there too, it checks container aliases only against each other.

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

**Proposed verdict: add, covered by #35 (`atRuleAliases`).**

**API sketch and sort position**

```ts
export const atRuleAliases = { "@supportGrid": "@supports (display: grid)" };
// css({ layout: { display: "flex", "@supportGrid": { display: "grid" } } })
```

Rules sort in the at-rule group at the alias's position. The width-order check skips it.

**Atomic fit:** fits.

### `@starting-style`

Reworked in #36. The first version followed a made-up Panda example and planned the sort around a theme without `atRuleAliases`. This version uses the docs and two scratchpad builds.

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

A starting value takes part in the normal cascade. It has the same specificity as the plain rule and wins only because it comes later in the stylesheet. Any later rule for the same property, such as a breakpoint rule, overrides it, and then the element has nothing to transition from.

**StyleX**

The docs never mention `@starting-style`. A full-text search of `llms-full.txt` (24 Nov 2026) finds no match. StyleX accepts it as a condition key anyway, like any `@` rule ("Defining styles > Media queries (and other `@` rules)", `/docs/learn/styling-ui/defining-styles`).

Scratchpad build (#36, `@stylexjs/babel-plugin` 0.19.2, `processStylexRules`), for `opacity: { default: 1, '@starting-style': 0 }`:

```css
.x1hc1fzr{opacity:1}
@starting-style{.x4itv7f.x4itv7f:not(#\#){opacity:0}}
```

The starting rule gets priority 6000, against 3000 for the plain rule and 3200 for a `@media` rule, so it sorts after every other condition. It also gets a `:not(#\#)` boost (an ID in its specificity), so it beats every other rule for the property, whatever the order. StyleX makes the starting value always win.

**Panda CSS**

Built-in `_starting` → `@starting-style` ("Conditional Styles > Reference", `/docs/styling/conditional-styles#reference`). The docs have only the Reference table row and no example:

```md
| \_starting             | `@starting-style`                                                                                |
```

Scratchpad build (#36, `@pandacss/dev` 2.6.0 with `@pandacss/preset-base` and `@pandacss/preset-panda`, `panda cssgen`). Input:

```js
css({ opacity: '1', _starting: { opacity: '0' }, xl: { opacity: '0.5' }, sm: { opacity: '0.8' } });
css({ md: { _starting: { scale: '0.5' } } });
```

Output (`utilities` layer, other rules left out):

```css
.op_1 { opacity: 1; }
@media (width >= 40rem) { .sm\:op_0\.8 { opacity: 0.8; } }
@media (width >= 48rem) {
  @starting-style { .md\:starting\:scale_0\.5 { scale: 0.5; } }
}
@media (width >= 80rem) { .xl\:op_0\.5 { opacity: 0.5; } }
@container (width >= 400px) { … }
@starting-style { .starting\:op_0 { opacity: 0; } }
```

A top-level `_starting` comes last, after the breakpoints and `@container`. A `_starting` nested in a breakpoint is written inside that breakpoint's block, so a wider breakpoint that sets the same property comes after it and wins.

**Design Engine**

#35 rejects a `@starting-style` alias. The build fails with `@starting-style aliases aren't supported yet. See https://github.com/SamuelEarl/design-engine/issues/36` (`packages/design-engine/src/validator.ts:93-94` and `:122`). The aliases it accepts are `@media`, `@container` and `@supports`, and each needs a condition (`validator.ts:90-91`, `:123-124`).

**Does an alias cover it? Yes, with one engine rule.** `"@starting": "@starting-style"` is a valid alias value: the at-rule takes no prelude. Alias rules already sort after the plain and pseudo-state groups (`engine.ts:207-241`), so a starting value comes after the plain value. What an alias alone doesn't settle is the order against other aliases. Alias rules follow `atRuleAliases` order, so if `"@starting"` isn't listed last, a later breakpoint rule for the same property overrides the starting value (see Native CSS above).

Two ways to fix that, for the ADR to pick:

1. **The engine always sorts starting-style rules after every other alias rule** (recommended). It matches StyleX, which always puts it last, and Panda's top-level `_starting`. The developer can't get it wrong.
2. **A build check that the starting-style alias is listed last** in `atRuleAliases`. This needs no sort change, but it puts a rule on the developer that the engine can enforce for them.

A starting value under a state, such as `[open]` or `:popover-open`, nests the alias in a `&` key: `"&:popover-open": { "@starting": { opacity: "0" } }`. That comes with #37.

**Proposed verdict: add.** `atRuleAliases` accepts `@starting-style`, and the engine sorts it as option 1 above. That needs a small change after the ADR: #35's validator drops the rejection and lets `@starting-style` through without a condition. The theme template gets a `"@starting"` example alias, which needs a comment on #18 (AGENTS.md "Publishing").

**Decision (ADR 0005, section 11):** approved as proposed, with option 1 (the engine sorts it last). It is built as part of #37, not as its own issue. The README adds the caveat that a starting value needs a `transition` on the same element.

Added after the walkthrough: sorting last only decides ties, so a top-level starting value would still lose to a pseudo-state rule such as `"&:popover-open": { opacity: 1 }` ((0,2,0) against (0,1,0)). The engine adds `:not(#\#)` to every starting-style selector, as the StyleX build above does. It matches every element without `id="#"` and adds an ID's specificity, so a starting value always wins, and a nested one still beats a top-level one.

**API sketch and sort position**

```ts
export const atRuleAliases = {
  "@sm": "@media (width >= 640px)",
  // …
  "@starting": "@starting-style",
};
// css({
//   toast: {
//     opacity: "1",
//     transition: "opacity 200ms, display 200ms allow-discrete",
//     "@starting": { opacity: "0" },
//   },
// })
```

Rules sort at the end of the at-rule group, after every other alias, wherever `"@starting"` is listed. A starting-style alias stacked with other aliases (`"@md": { "@starting": … }`) sorts after every rule that has no starting-style alias. Among such rules, the "Nested and stacked at-rules" sort applies to the other aliases.

**Atomic fit:** fits, with a caveat. ⚠️ A starting value does nothing without a `transition` on the same element. The engine emits the two as separate classes and can't check that both are applied. It's the same kind of caveat as `@container`.

### Nested and stacked at-rules

Added in #36. This row covers one alias inside another, such as `"@md": { "@reducedMotion": { … } }`, and how those rules sort against single aliases. The forms that mix an alias and `&` are in "Alias nesting notes for the ADR".

**The test case.** A panel slides with `transition: transform 200ms`, and slower from `@lg` up (`300ms`). From `@md` up, a reduced-motion user gets no transition. At 1200px wide with reduced motion on, all three rules match. The right answer is `transition: none`.

```ts
css({
  panel: {
    transition: "transform 200ms",
    "@lg": { transition: "transform 300ms" },
    "@md": { "@reducedMotion": { transition: "none" } },
  },
})
```

**Native CSS**

```css
@media (width >= 768px) {
  @media (prefers-reduced-motion: reduce) {
    .panel { transition: none; }
  }
}
```

Nested conditional at-rules are part of `@media` and `@supports` themselves (CSS Conditional Rules Level 3), and mixed kinds nest too (`@supports` around `@media`, `@media` around `@container` or `@starting-style`). MDN has no Baseline banner of its own for nesting at-rules inside each other. `@media` and `@supports` are both Baseline **Widely** available (see their rows). An at-rule nested inside a style rule needs CSS nesting: Newly since 11 Dec 2023, Widely since 11 Jun 2026 (MDN, Nesting selector). The engine writes the at-rules outermost, so its output needs only the first.

Native CSS has no "which condition wins" rule. Every nested rule has the selector's specificity, so the rule that comes later in the stylesheet wins. The sort is the engine's choice.

**StyleX**

"Defining styles > Combining conditions" (`/docs/learn/styling-ui/defining-styles`): "Your Style Values can be nested more than one level deep when you need to combine Media Queries and Pseudo Selectors".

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

The docs don't say how a nested media query sorts against a single one. They mention an `enableMediaQueryOrder` option only in a note under `defineConsts` ("`defineConsts` does not currently have `enableMediaQueryOrder` config"). The babel-plugin source turns it on by default. It rewrites sibling `@media` keys at each level so that each earlier key excludes the later ones, which makes the last key written win.

Scratchpad build (#36, `@stylexjs/babel-plugin` 0.19.2), the test case written as StyleX (`'@media (width >= 1024px)'` for `@lg`, and `'@media (width >= 768px)': { default: null, '@media (prefers-reduced-motion: reduce)': 'none' }` for the nested rule):

| Case | `enableMediaQueryOrder` on (default) | Off |
|---|---|---|
| `@lg` written before the nested rule | `@lg` becomes `@media not all` (dead). The nested rule wins. ✅ | Plain 2000, `@lg` 2200, nested 2400. The nested class is repeated three times (`.xb9ibvi.xb9ibvi.xb9ibvi`), against twice for `@lg`, so it wins. ✅ |
| Nesting swapped (`reducedMotion` outside, `md` inside) | `@lg` becomes `(min-width: 1024px) and (not (prefers-reduced-motion: reduce))`. The nested rule wins. ✅ | Same class (`xb9ibvi`) and same CSS as above. StyleX puts the at-rules in a fixed order. ✅ |
| Nested rule written before `@lg` | The nested rule becomes `(min-width: 768px) and (max-width: 1023.98px)`, so at 1200px `@lg` wins and the panel animates. ❌ | Same as the first row. ✅ |

Two sibling breakpoints (`768px` written before `1024px`) with the option on give `@media (min-width: 768px) and (max-width: 1023.98px)` for the first: the last key written wins, so writing breakpoints wide-to-narrow breaks mobile-first. With the option off, the effect is "more conditions win": every extra at-rule level adds 200 to the priority and one more copy of the class. `@supports` around `@media` gets priority 3230 against 3200 for a plain `@media` rule.

**Panda CSS**

"Conditional Styles > Nested condition" (`/docs/styling/conditional-styles`): "Conditions in Panda can be nested, which means you can apply multiple conditions to a single property or another condition."

```jsx
<button
  className={css({
    bg: { base: 'red.500', _hover: { _focus: 'red.700' } }
  })}
>
  Hover me
</button>
```

"Conditions" (`/docs/theming/conditions`), on custom conditions: "Each path from the root down to an `@slot` becomes its own CSS block". The docs don't say how nested at-rules sort.

Scratchpad build (#36, `@pandacss/dev` 2.6.0 with the presets). Input:

```js
css({ transition: 'transform 200ms', lg: { transition: 'transform 300ms' }, md: { _motionReduce: { transition: 'none' } } });
css({ _motionReduce: { md: { color: 'red' } } });
css({ md: { _motionReduce: { color: 'red' } } });
css({ '@supports (display: grid)': { '@media (width >= 768px)': { display: 'grid' } }, '@media (width >= 1024px)': { display: 'flex' } });
```

Output (`utilities` layer, other rules left out):

```css
.trs_transform_200ms { transition: transform 200ms; }
@supports (display: grid) {
  @media (width >= 768px) { .\[\@supports_\(display\:_grid\)\]\:\[\@media_\(width_\>\=_768px\)\]\:d_grid { display: grid; } }
}
@media (width >= 48rem) {
  @media (prefers-reduced-motion: reduce) {
    .md\:motionReduce\:trs_none { transition: none; }
    .motionReduce\:md\:c_red, .md\:motionReduce\:c_red { color: red; }
  }
}
@media (width >= 1024px) { .\[\@media_\(width_\>\=_1024px\)\]\:d_flex { display: flex; } }
@media (width >= 64rem) { .lg\:trs_transform_300ms { transition: transform 300ms; } }
```

- A nested condition is written inside its breakpoint's block, so it sorts by the breakpoint. `lg` comes later, so at 1200px with reduced motion the panel animates. ❌
- Swapped nesting gives the same rule with the breakpoint outermost, but two class names on one selector list (`.motionReduce\:md\:c_red, .md\:motionReduce\:c_red`).
- A raw `@media` key sorts among the breakpoints by width (1024px between `md` at 48rem and `lg` at 64rem). A raw `@supports` key comes before every breakpoint.

**Design Engine**

#35 rejects an alias inside an alias. The build fails with `Nesting one alias inside another ("@md" > "@reducedMotion") isn't supported yet. See https://github.com/SamuelEarl/design-engine/issues/36` (`packages/design-engine/src/builder.ts:142-169`). The style type allows only CSS properties under an alias key (`packages/design-engine/src/types.ts:28-32`). Single alias rules sort in `atRuleAliases` order (`engine.ts:68-74`). The template lists `@sm`, `@md`, `@lg`, `@xl`, `@xxl`, `@reducedMotion`, `@containerSm`, `@supportGrid` (`templates/styles/theme.ts:284-297`).

**The sort options**, run against the test case. With the template order, `@md` is alias 1, `@lg` is 2 and `@reducedMotion` is 5 (counting from 0, so `@sm` is 0).

| Option | Test case at 1200px, reduced motion | Nesting swapped | `atRuleAliases` reordered | Who does it |
|---|---|---|---|---|
| Sort by the outer alias | ❌ the nested rule sorts as `@md`, before `@lg` | Changes the result: as `@reducedMotion`, it comes after `@lg` ✅ | Follows the outer alias | Panda |
| Sort by the innermost alias | ✅ sorts as `@reducedMotion` | Changes the result ❌ | Follows the inner alias | Nobody |
| **Last-listed alias, then condition count** | ✅ sorts as `@reducedMotion` (5), after `@lg` (2) | Same result ✅ | Moving `@reducedMotion` before the breakpoints makes `@lg` win, the same as for a single `@reducedMotion` rule | Nobody, but it extends "a later alias wins" |
| More conditions win | ✅ two conditions beat one | Same result ✅ | Ignored for nested rules. `"@md": { "@lg": … }` beats `@xl`, which breaks mobile-first ❌ | StyleX with `enableMediaQueryOrder` off |

StyleX's default (last key written wins) isn't in the table: the engine's rule order never depends on where in a style a key is written.

**Proposed verdict: add, covered by #37.** The ADR picks the sort and the class name, and #37 builds them with `&` nesting (its acceptance criteria get the nested-alias cases after the ADR is approved). Recommended:

- **Sort:** by the last-listed alias in `atRuleAliases`, then by condition count (more conditions later). It's stable under swapped nesting, gets the test case right, and keeps "a later alias wins".
- **Class name:** the aliases in `atRuleAliases` order, whatever order they're written in, so swapped nesting gives one class (StyleX does the same; Panda gives two names).
- **At-rule order in the CSS:** the aliases nested in `atRuleAliases` order too, so one class has one rule.
- **Depth:** no limit (open question 5).

**Decision (ADR 0005, section 10): changed.** Add, covered by #37, but sorted by the **outer** alias, the one written outside (Panda's approach), not the recommendation above.

- Inside the at-rule group, a rule sorts by the position of its outer alias in `atRuleAliases`.
- Rules with the same outer alias compare their next aliases the same way, in the order written. A rule whose aliases stop sooner comes first, so a nested rule beats its plain parent.
- Then the chain rules apply (ADR section 7).
- **Class name:** the aliases in the order written, so swapped nesting gives two classes. That is right here, because the two nestings sort to different places.
- **At-rules in the CSS:** nested in the order written, outermost first.
- **Depth:** no limit.

For the test case, write `@reducedMotion` outside: `"@reducedMotion": { "@md": { transition: "none" } }` sorts as alias 5, after `@lg`. #37's README explains the sort with examples and adds a Roadmap note that the design may be revisited.

**API sketch and sort position** (updated to the decision)

```ts
css({
  panel: {
    transition: "transform 200ms",
    "@lg": { transition: "transform 300ms" },
    "@reducedMotion": { "@md": { transition: "none" } },
  },
})
// @media (width >= 1024px) { .\@lg__transition_\[transform_300ms\] { transition: transform 300ms } }
// @media (prefers-reduced-motion: reduce) { @media (width >= 768px) { .\@reducedMotion__\@md__transition_none { transition: none } } }
```

Rules sort in the at-rule group by their outer alias, then by the next aliases in the order written, then by the chain rules. A rule with a starting-style alias sorts after every other alias rule (see `@starting-style`). The class names follow ADR section 8.

**Atomic fit:** fits. A nested rule is one property under two at-rules, and each combination is its own class.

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
- Base styles accept selectors and `&` nesting, but no at-rules (`engine.ts:304-336`; scratchpad build 8).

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
- Base styles can't emit at-rules (`engine.ts:304-336`).

**Proposed verdict: handle in global CSS.**

- `@property` is a document-wide registration, not a style on an element. A style object has nowhere to put it.
- The real use (animating a gradient angle or a color stop) is rare in the BackOps dashboard, and a hand-written `@property` block in the app's CSS works today.
- 1c checked whether typed theme variables would give `@property` a home. The `defineVars` / `createTheme` row adds none, so `@property` stays in global CSS. Revisit only if a component needs to animate a variable.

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

- Keyframes live only in `theme.keyframes` (`templates/styles/theme.ts:304-324`: `logo-spin`, `loading-line`, `modal-in`/`modal-out`, `backdrop-in`/`backdrop-out`).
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

## Selectors and conditions

Written by #31 (1b). The PRD already settles all four rows: issue 3 (#37) replaces bare `:` keys with native `&` nesting, and the ADR (#36) picks the rule order for chains. The rows still record every column, as evidence for the ADR. "Ordering notes for the ADR" at the end of this group compares how each library orders competing chained conditions.

Specificities below are written as (ids, classes, types). Every atomic rule starts from one class, so a plain atomic rule is (0,1,0).

### Scratchpad builds (#31)

These continue the numbering of the At-rules builds and use the same method and test theme (`buildCSS` from `packages/design-engine/src/builder.ts`, `mediaQueries: { "@md": "768px" }`). The scripts lived in the session scratchpad and aren't committed. Builds 9–19 are atomic styles, and builds 20–22 are base styles. The type column comes from a separate `tsc --noEmit` check of each key against `StyleObject`.

| # | Style object | Type check | Result |
|---|---|---|---|
| 9 | `{ ":hover:not(:disabled)": { color: "blue" } }` | ❌ fails | `.hover\:not\(\:disabled\)__color_\[blue\]:hover:not(:disabled){color:blue}` |
| 10 | `{ ":hover:not(:disabled)::before": { content: '""' } }` | ❌ fails | `.hover\:not\(\:disabled\)\:\:before__content_\[\"\"\]:hover:not(:disabled)::before{content:""}` |
| 11 | `{ ":checked::before": { content: '"x"' } }` | ✅ passes | `.checked\:\:before__content_\[\"x\"\]:checked::before{content:"x"}` |
| 12 | `{ ":disabled": …, ":hover": …, ":hover:not(:disabled)": …, ":last-child": … }`, all setting `color` | Fails on the chain key | Order out: `:hover:not(:disabled)`, `:last-child`, `:hover`, `:disabled`. The chain and `:last-child` aren't in the order list, so both sort first. |
| 13 | `{ "& > li": { color: "blue" } }` | ❌ fails | Throws `design-engine: "& > li" has an object or array value…` |
| 14 | `{ "label:hover &": { color: "blue" } }` | ❌ fails | Throws the same error for `"label:hover &"` |
| 15 | `{ ":where(label:hover *)": { boxShadow: "0 0 1px red" } }` | ✅ passes | `.where\(label\:hover-\*\)__boxShadow_\[0-0-1px-red\]:where(label:hover *){box-shadow:0 0 1px red}` |
| 16 | `{ ":is(.group:hover *)": { color: "blue" } }` | ✅ passes | `.is\(\.group\:hover-\*\)__color_\[blue\]:is(.group:hover *){color:blue}` |
| 17 | `{ ":has(+ input:checked)": { color: "blue" } }` | ✅ passes | `.has\(\+-input\:checked\)__color_\[blue\]:has(+ input:checked){color:blue}` |
| 18 | `{ ":hover:focus": … }` and `{ ":focus:hover": … }`, same declaration | ❌ fails | Two classes, `hover:focus__color_[blue]` and `focus:hover__color_[blue]`, for the same condition. |
| 19 | `{ ":hover garbage{": { color: "blue" } }` | ❌ fails | No error. Emits broken CSS: `.hover-garbage\{__color_\[blue\]:hover garbage{{color:blue}` |
| 20 | Base style `{ ".card": { "&:hover": { "& > li": … }, "& + &": …, "label:hover &": … } }` | n/a | `.card:hover > li`, `.card + .card`, `label:hover .card`. `&` works at any depth and in any position. |
| 21 | Base style `{ ".card": { "&:hover": { "&:not(:disabled)": { color: "blue" } } } }` | n/a | `.card:hover:not(:disabled){color:blue}`. The nested form gives the flat selector. |
| 22 | Base style `{ "h1, h2": { "& span": { color: "red" } } }` | n/a | `h1, h2 span{color:red}`. Wrong: this styles every `h1`, and misses `h1 span`. Native nesting gives `:is(h1, h2) span`. |

So today:

- The engine already emits any `:` key verbatim, chains included. Only the type (`packages/design-engine/src/types.ts:23,30`) limits keys to one pseudo-class plus one pseudo-element.
- A functional pseudo key (`:where(…)`, `:is(…)`, `:has(…)`) passes the type check with any selector inside, so ancestor and sibling conditions already slip through it (builds 15–17). A chain also passes if it starts with a functional pseudo and ends in `)`, as in `":is(:hover):not(:disabled)"`, because the type is `` `:is(${string})` ``.
- Atomic `:` keys aren't validated. The builder only passes base-style selectors to the validator (`packages/design-engine/src/builder.ts:202`, `packages/design-engine/src/validator.ts:57`), so a typo that gets past the type check makes broken CSS (build 19). #37's "unknown-pseudo detection" test should cover resolved atomic selectors too.
- Build 22 is a bug that predates this audit. `collectBaseRules` resolves `&` by replacing it with the parent's text (`packages/design-engine/src/engine.ts:317-320`), so a selector-list parent loses its grouping. No base style in the templates, master copies or app copies nests `&` under a selector list today, so nothing renders wrong yet. The fix for #37 is in the Nesting row's verdict.

### Summary

| Feature | Native Baseline | StyleX | Panda CSS | Design Engine today | Proposed verdict | Atomic fit |
|---|---|---|---|---|---|---|
| Chained pseudo-classes | Widely | Not in the docs | Nested conditions, or a raw `'&:hover:not(:active)'` key | Works at runtime, fails the type check, sorts first | Add, covered by #37 | Fits |
| Pseudo-states inside breakpoints | Widely | Nested conditions in a property value | Nested conditions (no doc example mixes a breakpoint with a pseudo-state) | Throws | Add, covered by #35 + #37 | Fits |
| Ancestor and sibling conditions | Widely ² | `stylex.when.*` + markers | `_group*`, `_peer*`, raw `&` selectors | `&` keys throw; `:where()`/`:is()`/`:has()` keys work | Add, covered by #37; skip named `group`/`peer`/`when` APIs | `label:hover &`: fits, with a caveat ⚠️ (needs the DOM structure); `& > li`: fits, with a caveat ⚠️ (styles another element) |
| Nesting (`&`, flat vs nested) | Widely ³ | Nested conditions, no `&` | `&` required; nested conditions | Base styles only; atomic nesting throws | Add, covered by #37 | Fits |

² `:has()` became Widely available on 19 Jun 2026; the other selectors in this row have been Widely available for longer. See its row.

³ Native CSS nesting became Widely available on 11 Jun 2026. See its row.

### Chained pseudo-classes

**Native CSS**

```css
.save-button:hover:not(:disabled) { background-color: var(--color-primary-hover); }
.save-button:hover:not(:disabled)::before { opacity: 1; }
```

Baseline **Widely** available. `:hover` and `::before`: Newly since 29 Jul 2015, Widely since 29 Jan 2018. `:not()`: the MDN page banner gives the same dates, and the web-features entry for `:not()` (which includes selector-list arguments such as `:not(:disabled, [aria-disabled])`) is Newly since 21 Jan 2021, Widely since 21 Jul 2023 (MDN, `:hover`, `::before`, `:not()`).

A chain adds the specificity of each part: `.save-button:hover:not(:disabled)` is (0,3,0), so it beats `.save-button:hover` (0,2,0) wherever it appears in the stylesheet. A pseudo-element must come last.

**StyleX**

Pseudo-classes go inside a property value, and pseudo-elements are top-level keys. "Defining styles > Pseudo-classes" and "> Pseudo-elements" (`/docs/learn/styling-ui/defining-styles`):

```tsx
const styles = stylex.create({
  input: {
    // pseudo-element
    '::placeholder': {
      color: '#999',
    },
    color: {
      default: '#333',
      // pseudo-class
      ':invalid': 'red',
    },
  },
});
```

The docs never show a chained pseudo-class key such as `':hover:not(:disabled)'`, or a pseudo-class nested inside another. "Combining conditions" nests a media query inside a pseudo-class only (example in the next row). The docs also don't say how two pseudo-classes on the same property are ordered against each other.

**Panda CSS**

Two ways. A nested condition, from "Conditional Styles > Overview > Nested condition" (`/docs/styling/conditional-styles`):

```jsx
<button
  className={css({
    bg: { base: 'red.500', _hover: { _focus: 'red.700' } }
  })}
>
  Hover me
</button>
```

Or a raw `&` selector, from "Migrating from vanilla-extract > Selectors and at-rules" (that page has no path in `llms-full.txt`):

```ts
css({
  _hover: { color: 'pink' },
  '&:hover:not(:active)': { borderColor: 'aquamarine' },
  'nav li > &': { textDecoration: 'underline' }
})
```

The built-in conditions are already compound selectors: the Reference table on "Conditional Styles" maps `_hover` to `&:is(:hover, [data-hover])` and `_disabled` to `&:is(:disabled, [disabled], [data-disabled], [aria-disabled=true])`.

**Design Engine**

- The type allows one pseudo-class (or functional pseudo) followed by one pseudo-element: `CompoundPseudo` (`packages/design-engine/src/types.ts:23`) in the `StyleObjectFor` key union (`types.ts:30`). `:hover:not(:disabled)` and `:hover:not(:disabled)::before` fail the type check, and `:checked::before` passes.
- At runtime any `:` key works. `isConditionKey` only checks the first character (`packages/design-engine/src/engine.ts:103-106`), and the key is appended verbatim to the class selector (`engine.ts:175-188`). Builds 9 and 10 produce the right selectors.
- The class prefix is the key with its leading colons removed and whitespace replaced with `-` (`engine.ts:177-179`). `:hover:focus` and `:focus:hover` therefore make two classes for the same condition (build 18).
- A chain isn't in the pseudo-selector order list (`packages/design-engine/src/mappings.ts:5-12`), so `sortRules` gives it index -1 and it sorts before every listed pseudo (`engine.ts:141-144`, build 12). It still wins over `:hover` in the browser, because its specificity is higher. Two unlisted keys with equal specificity keep the order they were first seen in.

**Proposed verdict: add, covered by #37 (`&` nesting).** The PRD settles it (stories 2–4). No separate issue.

**API sketch and sort position**

```ts
const styles = css({
  saveButton: {
    backgroundColor: theme.colors.primary,
    "&:hover:not(:disabled)": { backgroundColor: theme.colors.primaryHover },
    // the same rule, nested
    "&:hover": { "&:not(:disabled)": { backgroundColor: theme.colors.primaryHover } },
    "&:hover:not(:disabled)::before": { opacity: "1" },
  },
});
```

Its rules sort in the pseudo group (after plain rules, before at-rule rules), at the rank the ADR picks. See "Ordering notes for the ADR".

**Atomic fit:** fits. One property per class, on the element that has the class.

### Pseudo-states inside breakpoints

**Native CSS**

```css
@media (width >= 768px) {
  .product-card:hover { transform: translateY(-2px); }
}
/* or nested */
.product-card {
  @media (width >= 768px) {
    &:hover { transform: translateY(-2px); }
  }
}
```

Baseline **Widely** available. `@media`: Newly since 29 Jul 2015, Widely since 29 Jan 2018 (MDN, `@media`). The nested form needs CSS nesting: Newly since 11 Dec 2023, Widely since 11 Jun 2026 (MDN, Nesting selector). The range syntax is covered in the At-rules group ("Range syntax").

**StyleX**

Conditions nest inside a property value, from "Defining styles > Combining conditions" (`/docs/learn/styling-ui/defining-styles`):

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

"The `default` case is required when authoring contextual styles." The docs show a media query inside a pseudo-class. They don't show the reverse, a pseudo-class inside a media query.

**Panda CSS**

Breakpoints are conditions ("Conditional Styles > Overview > Built-in conditions" lists "Media Query: `sm`, `md`, `lg`, `xl`, `2xl`"), and conditions nest ("Nested condition", `/docs/styling/conditional-styles`):

```jsx
<button
  className={css({
    bg: { base: 'red.500', _hover: { _focus: 'red.700' } }
  })}
>
  Hover me
</button>
```

No doc example combines a breakpoint with a pseudo-state. The "Responsive Design" page (`/docs/styling/responsive-design`) shows breakpoints as property values only (`fontWeight: { base: 'medium', lg: 'bold' }`).

**Design Engine**

- No form works. A pseudo-state inside a breakpoint, or a breakpoint inside a pseudo-state, throws `design-engine: "…" has an object or array value…` (`flattenEntries`, `packages/design-engine/src/engine.ts:114-124`; At-rules builds 4 and 5).
- `@` keys resolve only against `theme.mediaQueries` as `min-width` queries (`engine.ts:66-73`, `engine.ts:190-205`).
- `mergeStyles` merges only one level deep (see the Nesting row), so nothing deeper would merge anyway.

**Proposed verdict: add, covered by #35 (`atRuleAliases`) and #37 (`&` nesting).** "Alias nesting notes for the ADR" already covers the forms and the class name.

**API sketch and sort position**

```ts
const styles = css({
  productCard: {
    "@md": { "&:hover": { transform: "translateY(-2px)" } },
    // the same rule
    "&:hover": { "@md": { transform: "translateY(-2px)" } },
  },
});
```

Its rules sort in the at-rule group, after plain and pseudo rules (PRD story 32), by alias first, then by the chain rank the ADR picks (open question 2 in "Alias nesting notes for the ADR"). The rule is `@media (width >= 768px) { .md__hover__transform_…:hover { … } }`, which is (0,2,0) inside the media query, so it beats the unconditional `&:hover` rule (also (0,2,0)) at that width because it comes later.

**Atomic fit:** fits. One property per class, wrapped in the media query.

### Ancestor and sibling conditions

**Native CSS**

```css
/* ancestor state */
label:hover .checkbox { box-shadow: var(--shadow-hover); }
:where(label:hover) .checkbox { box-shadow: var(--shadow-hover); } /* (0,1,0) */
/* child, and adjacent sibling */
.size-list > li { padding-block: 0.25rem; }
.product-card + .product-card { margin-block-start: 1rem; }
/* previous-sibling state */
.size-label:has(+ input:checked) { font-weight: 600; }
/* nested forms */
.checkbox { label:hover & { box-shadow: var(--shadow-hover); } }
.product-card { & + & { margin-block-start: 1rem; } }
```

Baseline status, all from MDN:

- Descendant, child (`>`), next-sibling (`+`) and subsequent-sibling (`~`) combinators: **Widely**. Newly since 29 Jul 2015, Widely since 29 Jan 2018.
- `:is()` and `:where()`: **Widely**. Newly since 21 Jan 2021, Widely since 21 Jul 2023.
- `:has()`: **Widely**. Newly since 19 Dec 2023, Widely since 19 Jun 2026.
- The nested forms need CSS nesting: **Widely**. Newly since 11 Dec 2023, Widely since 11 Jun 2026.

**StyleX**

Ancestor and sibling conditions need a marker on the observed element. "stylex.when.* > Using markers" (`/docs/api/javascript/when`):

```tsx
const styles = stylex.create({
  foo: {
    backgroundColor: {
      default: 'blue',
      [stylex.when.ancestor(':hover')]: 'red',
    },
  },
});

<div {...stylex.props(stylex.defaultMarker())}>
  <div {...stylex.props(styles.foo)}>Some content</div>
</div>;
```

- The five selectors are `ancestor`, `descendant`, `anySibling`, `siblingBefore` and `siblingAfter`. Each takes one pseudo-class or attribute selector, plus an optional named marker (`stylex.defineMarker()`).
- The page says the lookahead selectors (`siblingAfter`, `anySibling`, `descendant`) "rely on the CSS `:has()` selector, which does not yet have wide browser support". MDN now lists `:has()` as Widely (since 19 Jun 2026), so that note is out of date.
- There are no child or adjacent-sibling selectors that style *another* element. "Variables for descendant styles" (`/docs/learn/recipes/descendant-styles`): "StyleX doesn't allow arbitrary selectors or "styling at a distance". However, variables can be used to achieve the same results in a safe and composable way."

**Panda CSS**

Marker classes, from "Conditional Styles > Group Selectors" and "> Sibling Selectors" (`/docs/styling/conditional-styles`):

```jsx
<div className="group">
  <p className={css({ _groupHover: { bg: 'red.500' } })}>Hover me</p>
</div>

<div>
  <p className="peer">Hover me</p>
  <p className={css({ _peerHover: { bg: 'red.500' } })}>I'll change by bg</p>
</div>
```

The Reference table maps `_groupHover` to `.group:is(:hover, [data-hover]) &` and `_peerHover` to `.peer:is(:hover, [data-hover]) ~ &`. "This only works for when the element marked with `peer` is a previous siblings".

Raw `&` selectors also work, from "Conditional Styles > Arbitrary selectors":

```tsx
css({
  '&[data-state=closed]': { color: 'red.300' },
  '& > *': { margin: '2' }
})
```

"Writing Styles > Nested Styles > Native CSS Nesting" (`/docs/styling/writing-styles`) warns: "We recommend not using descendant selectors as they can lead to specificity issues when managing style overrides."

**Design Engine**

- `&` keys in atomic styles throw: `"& > li"` and `"label:hover &"` hit the object-value error (builds 13, 14). They also fail the type check.
- A functional pseudo key already gives ancestor and sibling conditions on the element itself, and passes the type check (builds 15–17). The checkbox uses one: `":where(label:hover *)"` in `checkableStyles` (`packages/design-engine/templates/styles/elements.styles.ts:87`, and the same line in the Fanny Pack UI master copy and both app copies). Its comment explains why `:where()` was used: "`:where()` adds no specificity, so the `:disabled` rule still wins." The rule is (0,1,0), and it sorts in the pseudo group, so it beats the plain `boxShadow` rule and loses to `:disabled` (0,2,0).
- Base styles accept `&` in any position and at any depth (`collectBaseRules`, `packages/design-engine/src/engine.ts:309-330`; build 20).

**Proposed verdict: add, covered by #37 (`&` nesting); skip a named `group`/`peer`/`stylex.when` API.** The PRD settles both (stories 6 and 7, and "Out of scope"). A plain selector needs no marker class and works for previous siblings, and `:has()` covers next siblings and descendants now that it is Widely.

**Specificity trap for the checkbox migration.** #37 replaces the checkbox's hand-written key. The obvious rewrite, `"label:hover &"`, resolves to `label:hover .cls`, which is (0,2,1). That beats `.cls:disabled` (0,2,0), so a disabled checkbox inside a hovered label would get the hover shadow back. The rewrite has to keep zero added specificity: `":where(label:hover) &"` (0,1,0), or the mechanical `"&:where(label:hover *)"`, which gives the same CSS as today.

**API sketch and sort position**

```ts
const styles = css({
  checkbox: {
    ":where(label:hover) &": { boxShadow: theme.boxShadows.hover },
  },
  sizeList: {
    "& > li": { paddingBlock: theme.sizes[1] },
  },
  productCard: {
    "& + &": { marginBlockStart: theme.sizes[4] },
  },
  sizeLabel: {
    "&:has(+ input:checked)": { fontWeight: "600" },
  },
});
```

These rules sort in the pseudo group, at the rank the ADR picks. Notes for #37:

- In atomic styles, both `&`s in `"& + &"` resolve to the *declaration's* class (`.cls + .cls`), not a component class. It matches when the previous sibling has the same declaration class, which is the case for repeated elements styled by the same `css()` call.
- An ancestor condition such as `:where(label:hover) &` keeps the class on the styled element. A child selector such as `& > li` puts the class on the parent and styles the children.

**Atomic fit**

- Ancestor and sibling *state* (`label:hover &`, `&:has(…)`): fits, with a caveat. ⚠️ One property per class on the styled element, but it depends on DOM structure the engine can't check.
- Child and descendant *targets* (`& > li`, `& span`): fits, with a caveat. ⚠️ One property per class, but the class styles a different element. `.cls > li` is (0,1,1), so it beats every plain and breakpoint atomic class on the `li` itself (0,1,0). This is the "specificity issues" Panda warns about, and the "styling at a distance" StyleX forbids. Recommendation for the README in #37: put the class on the child when you can, and keep `& > li` for children you don't render (such as slotted or third-party markup).

### Nesting (`&`, flat vs nested)

**Native CSS**

```css
.save-button {
  &:hover:not(:disabled) { color: blue; }       /* flat */
  &:hover { &:not(:disabled) { color: blue; } } /* nested, same selector */
  :hover { color: red; }                        /* no &: means .save-button :hover */
}
```

Baseline **Widely** available. Newly since 11 Dec 2023, Widely since 11 Jun 2026 (MDN, Nesting selector).

- The flat and nested forms give the same selector.
- A nested selector without `&` is relative and means a descendant. That is why the PRD makes bare `:` keys an error (story 11).
- `&` stands for `:is(<parent>)`, so a selector-list parent keeps its grouping (`h1, h2 { & span {} }` is `:is(h1, h2) span`).

**StyleX**

No `&`. Conditions nest inside a property value, any depth, and each level needs `default`. "Defining styles > Combining conditions" (`/docs/learn/styling-ui/defining-styles`):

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

Pseudo-elements are top-level keys only ("Pseudo-elements").

**Panda CSS**

`&` is required, from "Writing Styles > Nested Styles > Native CSS Nesting" (`/docs/styling/writing-styles`): "**Important:** It is required to use the "&" character when nesting styles."

```jsx
<div
  className={css({
    bg: 'red.400',
    '&:hover': {
      bg: 'orange.400'
    }
  })}
/>
```

Conditions also nest inside each other ("Merging Styles > Spreading `css.raw` objects > Nested conditions", `/docs/styling/merging-styles`):

```js
const card = css({
  _hover: {
    ...interactive,
    _dark: { ...interactive, color: 'white' }
  }
})
```

"Writing Styles > Overlapping selectors" recommends nesting to break ties: "nesting produces `[data-state][data-state="open"]`, which always wins". "Conditional Styles > Pseudo Elements > Notes" requires the condition before the pseudo-element (quoted in "Alias nesting notes for the ADR").

**Design Engine**

- Base styles: `&` keys nest at any depth, and the nested form gives the flat selector (`collectBaseRules`, `packages/design-engine/src/engine.ts:309-330`; `BaseStyle` type, `packages/design-engine/src/types.ts:36-39`; builds 20, 21). `&` is replaced as text, so a selector-list parent resolves wrong (build 22).
- Atomic styles: no `&` and no nesting. A nested object under any key throws (`flattenEntries`, `engine.ts:114-124`; builds 13, 14 and At-rules builds 4–7). `mergeStyles` merges one level deep per condition key (`packages/design-engine/src/css.ts:57-75`).
- A bare `:` key means "on this element" (`engine.ts:175-188`), which is not what it means in native nesting (a descendant).

**Proposed verdict: add, covered by #37.** The PRD settles flat and nested forms, any depth, and the bare-key error (stories 2–5, 11). One addition from this audit: #37 should resolve `&` against a selector-list parent as `:is(…)`, as native nesting does (build 22), because base and atomic styles will share that code.

**API sketch and sort position**

```ts
const styles = css({
  saveButton: {
    "&:hover:not(:disabled)": { color: theme.colors.primaryHover }, // flat
    "&:hover": { "&:not(:disabled)": { color: theme.colors.primaryHover } }, // nested, same class
  },
});
// ":hover": { … } fails the type check and the build: write "&:hover", or "& :hover" for a descendant.
```

Both forms resolve to one selector and one class, so they sort as one rule: in the pseudo group, or in the at-rule group when an alias is anywhere in the path.

**Atomic fit:** fits. Each leaf declaration becomes one class with the fully resolved selector.

### Ordering notes for the ADR

#36 picks the rule order for chains. The PRD's options: (a) keep the pseudo-selector order list, ranking a chain by its highest listed pseudo, then by its condition count; (b) rank by computed specificity only.

**What each library does**

| | Order of competing conditions | Source |
|---|---|---|
| Native CSS | Specificity first, then the later rule wins. `.x:hover:not(:disabled)` (0,3,0) beats `.y:hover` (0,2,0) wherever it is. | CSS cascade |
| StyleX | Fixed priority levels per kind of condition, not written order. `stylex.when.*` ranks below "regular pseudo-classes or media queries", and among themselves `ancestor` < `descendant` < `anySibling` < `siblingBefore` < `siblingAfter` ("stylex.when.* > Specificity ranking"). The docs don't give the order between two pseudo-classes, or document chains. Between style objects, `styleResolution: 'application-order'` (the default) means "The last style applied wins" (`/docs/api/configuration/babel-plugin`). | StyleX docs |
| Panda CSS | Specificity, then selector text. "Upgrading to v2 > Selector ties sort by text, not source order" (`/docs/get-started/upgrading-to-v2`): "When two selector conditions have the same specificity, they sort by selector text", and "If one condition has to win, nest it." The `extraction-diagnostics` lint rule warns when this reverses written order. | Panda docs |
| Design Engine today | Three groups: plain, pseudo, at-rule (`packages/design-engine/src/engine.ts:246`). Inside the pseudo group, the order list (`mappings.ts:5-12`: hover, focus, focus-visible, active, disabled, placeholder); an unlisted key, including every chain, sorts first, and ties keep first-seen order (`engine.ts:137-144`; build 12). | Source, build 12 |

**Findings**

1. **The order only matters between rules of equal specificity.** The browser compares specificity before order, so no engine sort can make a (0,2,0) rule beat a (0,3,0) one. A chain like `&:hover:not(:disabled)` already beats `&:hover` today, even though it sorts first (build 12). (It never competes with `&:disabled`, because no element matches both.) Both options only decide ties.
2. **Option (b) still needs a tiebreak, and an alphabetical one breaks disabled-over-hover.** `&:hover`, `&:focus`, `&:active` and `&:disabled` are all (0,2,0), so "specificity only" leaves them tied. A selector-text tiebreak like Panda's would order them active, disabled, focus, focus-visible, hover, which puts `:hover` after `:disabled`: a hovered disabled button would show the hover style. So (b) has to keep a list for ties, or define a different tiebreak. This is an inference: Panda's docs show the text sort only for raw selectors (`&[data-z]` against `&[data-a]`). They don't say whether built-in conditions such as `_hover` (`&:is(:hover, [data-hover])`) and `_disabled` sort the same way, or how a hovered disabled element resolves. The point about (b) holds either way, because any alphabetical tiebreak puts `:disabled` before `:hover`.
3. **First-seen order isn't stable across apps today.** Two unlisted keys with equal specificity, such as `:hover:not(:disabled)` and `:focus-visible:not(:disabled)` (both (0,3,0)), keep the order the scanner met them in (`engine.ts:137-144`). That order depends on which file is read first, which is the problem Panda v2's text sort was made to fix. Whichever option the ADR picks should leave no tie unresolved.
4. **Option (a) needs a rule for pseudos inside functional pseudos.** In `&:hover:not(:disabled)`, the "highest listed pseudo" could be `:disabled` (listed last) if `:not()`'s argument counts, or `:hover` if only the top level counts. Counting only top-level pseudos is one option to put to the ADR, because `:not(:disabled)` means "not disabled"; counting every pseudo is the other.
5. **`:where()` adds no specificity, so the group order still matters.** `&:where(label:hover *)` is (0,1,0), the same as a plain atomic rule. It wins over the plain `boxShadow` rule only because the pseudo group comes after the plain group. Under (b) it would tie with plain rules. Either option must keep pseudo rules after plain rules.
6. **Same condition written in two orders.** `&:hover:focus` and `&:focus:hover` make two classes (build 18), and they tie in both options. Normalizing the order of the pseudos in the class name isn't safe in general (`::before` must stay last, and `:not()` arguments are selectors). Leaving them as two classes costs only CSS size. The ADR can either accept that or ask #37 to warn on it.

**Pseudo-state order (#36 scratchpad builds)**

The order list (`mappings.ts:5-12`) has six entries, so most pseudo-states sort first. #36 measured how StyleX and Panda order every pseudo-state, to extend the list. The scripts lived in the session scratchpad and aren't committed.

- **StyleX** (`@stylexjs/babel-plugin` 0.19.2). Each pseudo-class gets a number priority, and a higher number sorts later. The build compiled `{ color: { default: "blue", "<pseudo>": "red" } }` once per pseudo and read the priority from the compiler's output.
  - A pseudo-class StyleX doesn't rank gets the default priority, 3040. A made-up `:zzz-fake` compiles to 3040, and so do `:focus-visible`, `:user-valid` and `:open`, so none of the three has a rank of its own.
  - That puts `:focus-visible` (3040) below `:hover` (3130). So in StyleX `:hover` beats `:focus-visible` in a tie, the opposite of the Design Engine today.
  - `:disabled` is 3092, also below `:hover`. So in StyleX `:hover` beats `:disabled` in a tie, unlike the Design Engine's "`:disabled` last" (ADR 0005 section 6).
  - `:checked` and `:indeterminate` share 3101, so a tie between them falls back to written order.
- **Panda** (`@pandacss/dev` 2.6.0 with the presets). The build applied every built-in condition to the same declaration (`all.css`). Panda wrote them in its condition order: the structural ones as separate rules, and the rest merged into one selector list in the same order:

  ```text
  first firstOfType last lastOfType only onlyOfType even odd
  target visited ltr rtl
  enabled optional readWrite default autofill empty focusWithin disabled
  required readOnly placeholderShown inRange outOfRange checked indeterminate
  valid invalid userValid userInvalid
  open fullscreen
  hover focus focusVisible active
  ```

  - Its data-attribute conditions (`currentPage`, `expanded`, `selected` and others) come before these and aren't pseudo-states.
  - Most conditions also match a data or ARIA attribute: `_hover` is `&:is(:hover, [data-hover])`, and `_disabled` is `&:is(:disabled, [disabled], [data-disabled], [aria-disabled=true])`. A ranking rule for `:is()` has to look inside it to put `_hover` in hover's place.
  - `:disabled` comes before the interaction states, so a hovered disabled element shows the hover style in a tie.
  - The build has no condition for several pseudo-states: `:root`, `:scope`, `:nth-child()` with an argument (only `even` and `odd`), `:nth-last-child()`, `:nth-of-type()`, `:link`, `:any-link`, `:target-within`, `:lang()`, `:blank`, `:defined`, `:modal`, `:picture-in-picture`, `:paused`, `:playing`, `:past` and `:future`. `:has()` is written as a raw selector.

**Decision (ADR 0005, sections 6 and 7).** Option (a), with an ordered list extended to every pseudo-state. It is based on Panda's order with `:disabled` moved last, and the pseudo-states Panda lacks go next to their closest neighbours, using StyleX's grouping. `:is()` and `:where()` rank by their highest-listed argument, `:not()` sorts first, and `:has()` keeps a fixed place. A chain then ranks by its condition count, then shorthands before longhands (as today), then by selector text, so no tie stays in first-seen order. The same condition in two orders stays two classes, with no warning. The full list is in ADR section 6.

---

## Values, theme and API

Written by #32 (1c). These rows cover values (custom properties, fallbacks, `!important`), theme variables, and two API questions with their own issues: recipes (backops-solidjs#20) and dynamic values (backops-solidjs#24). The last row covers the gaps listed in the Design Engine TODOS, mainly how class names come from values.

### Scratchpad builds (#32)

These continue the numbering of the earlier builds and use the same method (`buildCSS` from `packages/design-engine/src/builder.ts`). The test theme adds one color token (`ink`) and one shadow, `boxShadows: { card: "0px 2px 4px 0px var(--colors-ink)" }`. The scripts lived in the session scratchpad and aren't committed. The type column comes from a separate `tsc --noEmit` check against `CSSProperties` (`packages/design-engine/src/types.ts:5-7`).

| # | Style object | Type check | Result |
|---|---|---|---|
| 23 | `{ "--progress": "40%" }` | ❌ fails | `.--progress_\[40\%\]{--progress:40%}` |
| 24 | `{ "--myVar": "1px" }` | ❌ fails | `.--myVar_\[1px\]{--my-var:1px}`. Wrong: the property is renamed, so `var(--myVar)` never sees it. |
| 25 | `{ ":hover": { "--childColor": "blue" } }` | ❌ fails | `.hover__--childColor_\[blue\]:hover{--child-color:blue}`. Renamed the same way. |
| 26 | `{ width: "var(--progress)" }` (Fix A) | ✅ passes | `.width_\[var\(--progress\)\]{width:var(--progress)}` |
| 27 | `{ minHeight: ["100vh", "100dvh"] }` | ❌ fails | Throws `design-engine: "minHeight" has an object or array value…` |
| 28 | `{ color: "red !important" }` | ✅ passes | Build fails: `` `!important` is not supported ``. #42 later added the reason to the message, with one reason for `css()` styles and others for base styles, keyframes, and color tokens. |
| 29 | `{ boxShadow: theme.boxShadows.card }` | ✅ passes | `.boxShadow_boxShadows-card{box-shadow:0px 2px 4px 0px var(--colors-ink)}` |
| 30 | `{ boxShadow: "var(--colors-ink) 0px 2px 4px 0px" }` (color first) | ✅ passes | `.boxShadow_\[var\(--colors-ink\)-0px-2px-4px-0px\]{…}`. Valid CSS, but no token name. |
| 31 | `{ boxShadow: "0px  2px 4px 0px var(--colors-ink)" }` (two spaces) | ✅ passes | `.boxShadow_\[0px-2px-4px-0px-var\(--colors-ink\)\]{…}`. Valid CSS, but no token name. |
| 32 | Two styles: `{ fontFamily: "Open Sans" }` and `{ fontFamily: "Open-Sans" }` | ✅ passes | One class, `.fontFamily_\[Open-Sans\]{font-family:Open Sans}`, and no error. The second style gets the first style's value. |
| 33 | `{ color: "light-dark(black, white)" }` | ✅ passes | `.color_\[light-dark\(black\,-white\)\]{color:light-dark(black, white)}` |

So today:

- A custom property key works at build time but fails the type check, and any capital letter in its name is turned into `-` plus the lowercase letter (builds 24–25). `toCSSProperty` (`packages/design-engine/src/engine.ts:108-110`) kebab-cases every key, and custom property names are case-sensitive. No template or app style sets a `--` key today, so nothing renders wrong yet.
- Two values that differ only in whitespace, or in a space against a `-`, make the same class (build 32). The first rule wins and the second is dropped with no error (`engine.ts:229-238`). The check there only fails the build when two *pseudo-states* collide. Identical values written with different spacing (build 31 against the canonical string) are harmless, because both mean the same CSS. Build 32 is a bug that predates this audit.

### Summary

| Feature | Native Baseline | StyleX | Panda CSS | Design Engine today | Proposed verdict | Atomic fit |
|---|---|---|---|---|---|---|
| Custom property keys | Widely | `[vars.x]` keys; `--` keys in `defineVars` | `'--x'` keys, `globalVars` | Builds, fails the type check, camelCase renamed | Add (own issue) | Fits |
| Value fallbacks (arrays) | n/a ⁴ | `stylex.firstThatWorks()` | `firstThatWorks()`; arrays mean breakpoints | Throws | Changed: add (own issue) as `firstThatWorks()`, preferred value first; one class with both declarations; plain arrays stay an error | Fits |
| `!important` | n/a ⁴ | Lint rule rejects it by default | `'red !important'` or `'red!'` | Rejected by the validator | Approved: skip; add the reason to the error message | Fits with a caveat ⚠️ reverses layer order |
| `defineVars` / `createTheme` | Widely (custom properties), Widely (`light-dark()`) ⁵ | `defineVars`, `createTheme`, `types.*` | `semanticTokens`, `themes`, `globalVars` | Color tokens as variables, light and dark modes | Skip a new API; keep `colorModes` | ⚠️ doesn't fit (theme-level, not a class) |
| Recipes (backops-solidjs#20) | n/a | No API; the "Variants" lookup pattern | `cva`, `sva`, config recipes | Lookup objects + `css()` merge (Fix B) | Approved: skip; re-scope backops-solidjs#20 as a docs issue | Fits |
| Dynamic values (backops-solidjs#24) | Widely (custom properties) | Function styles set a variable at runtime | Not supported; `staticCss` or `token()` + `style` | Build error + Fix A / Fix B | Skip; close backops-solidjs#24 | Fits |
| Class names from values (README and TODOS gaps) | Widely (`box-shadow`) | Not in the docs | Value in the class name | Exact token match, whitespace collapsed | Changed: a lossless class-name encoding, part of #37; skip `boxShadow` reordering | Fits |

⁴ No Baseline banner on MDN: `!important`'s page has an empty `baseline` field, and repeated declarations (the native fallback) have no page of their own. Both are part of CSS 1 and work in every browser.

⁵ `light-dark()` became Widely available on 13 Nov 2026. See its row.

### Custom property keys

**Native CSS**

```css
.sidebar { --child-color: black; }
.sidebar:hover { --child-color: blue; }
.sidebar a { color: var(--child-color); }
```

Baseline **Widely** available. Newly since 5 Apr 2017, Widely since 5 Oct 2019 (MDN, `--*` and `var()`, web-features `custom-properties`). Names are case-sensitive, so `--myVar` and `--my-var` are two properties.

**StyleX**

A variable from `defineVars` is used as a key in `create`. "Variables for descendant styles > Step 2" (`/docs/learn/recipes/descendant-styles`):

```tsx
const styles = stylex.create({
  parent: {
    [vars.childColor]: {
      default: 'black',
      ':hover': 'blue',
    },
  },
});
```

A `--` key in `defineVars` keeps its name instead of being hashed. "stylex.defineVars" (`/docs/api/javascript/defineVars`):

```tsx
export const colors = stylex.defineVars({
  accent: 'blue',
  line: 'gray',
  '--background': 'black',
});
```

The docs show no raw `'--x'` string key inside `create`.

**Panda CSS**

A `'--x'` key goes straight into `css()`, and `globalVars` lists the names so the editor suggests them. "Writing Styles > Global vars" (`/docs/styling/writing-styles`):

```ts
const className = css({
  '--button-color': 'colors.red.300',
  // ^^^^^^^^^^^^  will be suggested

  backgroundColor: 'var(--button-color)'
  //                ^^^^^^^^^^^^^^^^^^  will be suggested
})
```

**Design Engine**

- `CSSProperties` comes from `csstype` and has no `--` keys, so a `--` key fails the type check (`packages/design-engine/src/types.ts:5-7`, builds 23–25).
- At build time a `--` key is treated like any property: `isConditionKey` only reserves `:` and `@` keys (`engine.ts:104-106`). The validator accepts any value for it (`packages/design-engine/src/validator.ts:27`).
- `toCSSProperty` kebab-cases the name (`engine.ts:108-110`), so `--myVar` becomes `--my-var` (build 24). The class name keeps `--myVar`, so the class and its rule disagree.
- Today a component sets a variable only in `style` (README "Dynamic values > Fix A uses a CSS variable set in `style`").

**Proposed verdict: add, as its own issue after the checkpoint.**

- A `--` key is the clean way to write the StyleX descendant pattern (set a variable on `:hover`, read it in a child) without `&` selectors that style another element.
- It also lets a component set a default for a variable that Fix A overrides in `style`.
- The fix is small: type `` `--${string}` `` keys with string values, and leave a name that starts with `--` as written in `toCSSProperty`. The camelCase bug should be fixed in the same issue even if the type part is dropped. 1d (the key-typing spike) can check the type next to the alias and `&` keys.

**API sketch and sort position**

```ts
export const sidebarStyles = {
  "--childColor": colors.textColor,
  "&:hover": { "--childColor": colors.primaryFillColor },
} satisfies StyleObject;
// child: css({ color: "var(--childColor)" })
// .--childColor_textColor{--childColor:var(--colors-textColor)}
```

A `--` key sorts like a longhand with no shorthand: in the plain group (or the pseudo or at-rule group under a condition), in first-seen order. A custom property covers no other property, so the shorthand-to-longhand order doesn't apply.

**Atomic fit:** fits. One custom property per class.

### Value fallbacks (arrays)

**Native CSS**

```css
.hero {
  min-height: 100vh;
  min-height: 100dvh;
}
```

Repeating a declaration is core CSS parsing: the browser drops a value it can't parse and keeps the last one it can. It has no Baseline banner (see ⁴).

**StyleX**

"Defining styles > Fallback styles" (`/docs/learn/styling-ui/defining-styles`) and "stylex.firstThatWorks" (`/docs/api/javascript/firstThatWorks`):

```tsx
const styles = stylex.create({
  header: {
    position: stylex.firstThatWorks('sticky', '-webkit-sticky', 'fixed'),
  },
});
```

**Panda CSS**

`firstThatWorks()`, with the wanted value first. "Value Fallbacks > Usage" (`/docs/styling/first-that-works`):

```ts
css({
  minHeight: firstThatWorks('100dvh', '100vh'),
})
```

```css
.min-h_firstThatWorks\(100dvh\,_100vh\) {
  min-height: 100vh;
  min-height: 100dvh;
}
```

An array means something else in Panda: one value per breakpoint. "Responsive Design > The Array syntax" (`/docs/styling/responsive-design`):

```jsx
css({
  fontWeight: ['medium', undefined, undefined, 'bold']
})
```

**Design Engine**

- An array value throws `design-engine: "minHeight" has an object or array value…` (`engine.ts:114-124`, build 27), and fails the type check.
- Vendor prefixes don't need fallbacks. Both apps set `css.transformer: "lightningcss"` (`apps/backoffice-frontend/vite.config.ts:43`, `apps/storefront/vite.config.ts:48`), and LightningCSS adds vendor prefixes for the configured browser targets.

**Proposed verdict: skip.**

- A fallback is only needed for a value some target browsers lack, so the case is rare.
- A `@supports` alias from #35 covers it, and says what it's for: `{ minHeight: "100vh", "@supportsDvh": { minHeight: "100dvh" } }` with `"@supportsDvh": "@supports (height: 100dvh)"`. That is two classes instead of one, but no new API.
- An array would clash with Panda's meaning (breakpoints), which could confuse people coming from Panda.

**Decision (ADR 0005, section 12, row 18): changed.** Add, as its own issue, as a `firstThatWorks()` function, the name StyleX and Panda use.

- The preferred value comes first, and each later argument is a fallback for the ones before it. The engine writes the declarations in reverse, in CSS order, so the browser keeps the last value it understands.
- One class holds every declaration. Theme tokens can hold the same call.
- A plain array stays an error. So `padding: [sizes[2], sizes[6]]` still fails the build instead of silently becoming `padding: 2; padding: 6`, and the message points to `firstThatWorks()`.
- The issue adds a README section with examples of both.

The walkthrough first chose an array in CSS order. It changed to the function because of that `padding` trap.

**API sketch and sort position** (from the decision; the issue settles the details)

```ts
css({ minHeight: firstThatWorks("100dvh", "100vh") })

// theme.ts
sizes: { screenHeight: firstThatWorks("100dvh", "100vh") },
css({ minHeight: theme.sizes.screenHeight })
```

```css
.minHeight_\[firstThatWorks\(100dvh\,_100vh\)\] {
  min-height: 100vh;
  min-height: 100dvh;
}
/* the token form: .minHeight_sizes-screenHeight, same declarations */
```

Proposed class name: the call as written, in brackets, with #37's lossless encoding. The shorter `minHeight_[100dvh,_100vh]` would collide: `fontFamily: "Inter, Arial"` (one declaration) and `fontFamily: firstThatWorks("Inter", "Arial")` (two) would share `fontFamily_[Inter,_Arial]`. No CSS value contains `firstThatWorks(`, so the longer name stays lossless.

The rule sorts like any other single-property rule.

**Atomic fit:** fits. One property with two declarations in one rule would still be one atomic class.

### `!important`

**Native CSS**

```css
.x { color: red !important; }
```

Supported in every browser since CSS 1. MDN's page has no Baseline banner (see ⁴). In cascade layers the order is reversed for important declarations: an `!important` in an earlier layer beats one in a later layer.

**StyleX**

No style API. The `@stylexjs/valid-shorthands` lint rule rejects it unless `allowImportant` is set. "@stylexjs/eslint-plugin > `@stylexjs/valid-shorthands` rule" (`/docs/api/configuration/eslint-plugin`):

```ts
type Options = {
  // Whether `!important` is allowed
  //
  // Default: false
  allowImportant: boolean;
};
```

**Panda CSS**

Written like CSS, or with `!`. "Writing Styles > Important styles" (`/docs/styling/writing-styles`):

```js
css({
  color: 'red !important'
})

css({
  color: 'red!'
})
```

**Design Engine**

- The validator rejects it with `` `!important` is not supported `` (`validator.ts:24-25`, build 28). The type check lets it through, because the value is a string.
- The README says the same (`packages/design-engine/README.md:146`).
- The engine already decides which rule wins without it: the `atomic-classes` layer comes last (`packages/design-engine/src/builder.ts:157`), and `css()` keeps one class per property, with the last argument winning (README "Merging and overrides").

**Proposed verdict: skip.**

- `css()` merging already makes the last argument win, so there is nothing to force.
- Because important declarations reverse layer order, an `!important` atomic class would *lose* to an `!important` rule in `reset` or `base`. That is the opposite of what a developer expects. The preflight reduced-motion rule is one such rule (see the Reduced motion row and "Alias nesting notes for the ADR", open question 6).
- Keep the validator error. It could also say why ("`css()` already makes the last argument win").

**Decision (ADR 0005, section 12, row 19):** approved: skip. Keep the error and add the reason to its message, as its own small issue.

**API sketch and sort position:** none (not an add).

**Atomic fit:** fits with a caveat ⚠️. It would be one class, but its win depends on the reversed layer order, which the engine can't check.

### `defineVars` / `createTheme`

**Native CSS**

```css
:root { --accent: blue; }
.brand { --accent: purple; }
:root { color-scheme: light dark; --surface: light-dark(white, black); }
```

Custom properties: Baseline **Widely** available (see the Custom property keys row). `light-dark()`: Baseline **Widely** available. Newly since 13 May 2024, Widely since 13 Nov 2026 (MDN, `color_value/light-dark`; the banner has an asterisk for partial support). `@property`: Baseline **Newly** available since 9 Jul 2024 (see its At-rules row).

**StyleX**

`defineVars` makes a set of variables, and `createTheme` overrides them on a subtree. "stylex.createTheme" (`/docs/api/javascript/createTheme`):

```ts
const theme = stylex.createTheme(colors, {
  accentColor: 'red',
  backgroundColor: 'gray',
  lineColor: 'purple',
  textPrimaryColor: 'black',
  textSecondaryColor: 'brown',
});

function App() {
  return (
    <div {...stylex.props(theme /* , ... */)}>
      <ContentToBeThemed />
    </div>
  );
}
```

For light and dark, the docs suggest `light-dark()` over three themes. "Light and Dark Themes > Using the `light-dark()` CSS function" (`/docs/learn/recipes/light-dark-themes`):

```tsx
export const vars = stylex.defineVars({
  primaryColor: 'light-dark(black, white)',
  ...
});
```

`stylex.types.*` adds `@property` rules (see the `@property` row).

**Panda CSS**

Semantic tokens carry both modes, and `themes` overrides them behind an attribute. "Multiple Themes > Semantic tokens" and "> Themes" (`/docs/theming/multiple-themes`):

```ts
semanticTokens: {
  colors: {
    canvas: { value: { base: '{colors.gray.50}', _dark: '{colors.gray.900}' } },
    accent: { value: { base: '{colors.blue.600}', _dark: '{colors.blue.300}' } }
  }
}

themes: {
  matcha: {
    semanticTokens: {
      colors: { accent: { value: { base: '{colors.green.700}', _dark: '{colors.green.300}' } } },
    }
  }
}
```

```html
<html data-panda-theme="gothic"></html>
```

`globalVars` adds plain variables or `@property` rules (see the `@property` row).

**Design Engine**

- `colorModes` holds each color token's light and dark value. The builder writes them as `--colors-<name>` variables in the `tokens` layer: light on `:root`, dark under `[data-theme="dark"]` and under the OS dark setting unless `data-theme="light"` is set, each with its `color-scheme` (`builder.ts:114-132`).
- `colorVariables` turns each token into `var(--colors-<name>)` for styles (`packages/design-engine/src/utils.ts:10-14`), and the class takes the token's name (`engine.ts:52`).
- Other theme groups (sizes, fonts, shadows) are inlined as raw values, not variables. They only name classes (`engine.ts:37-64`).
- There is no subtree theme like `createTheme`, and no typed variables.

**Proposed verdict: skip a `defineVars`/`createTheme` API; keep `colorModes`.**

- BackOps needs light and dark, and `colorModes` already gives both, with a toggle and the OS setting. There is no plan for brand or per-customer themes.
- A subtree theme can already be written in global CSS: a selector that sets `--colors-*` variables, such as `[data-theme="dark"]` today.
- `light-dark()` is now Widely available, so `colorModes` could later emit one `:root` block with `light-dark(light, dark)` values and let `color-scheme` pick the mode. That is a simplification, not a feature, and it only works for colors. Not proposed here.
- **The `@property` revisit from 1a:** no typed theme variables are added, so `@property` stays "handle in global CSS". Revisit only if a component needs to animate a variable.

**API sketch and sort position:** none (not an add).

**Atomic fit:** ⚠️ doesn't fit. Theme variables are declared on `:root` or a theme selector, not on an atomic class.

### Recipes (backops-solidjs#20)

**Native CSS**

No native equivalent. A recipe is an API that picks styles from props.

**StyleX**

No recipe API. The docs use lookup objects. "Variants > Example: Button Variants" (`/docs/learn/recipes/variants`): "Some other styling solutions provide an explicit API for defining variants. In StyleX, you can define variants with a simple pattern instead."

```tsx
const colorVariants = stylex.create({
  primary: {
    backgroundColor: {
      default: 'blue',
      ':hover': 'darkblue',
    },
    color: 'white',
  },
  secondary: {
    backgroundColor: {
      default: 'gray',
      ':hover': 'darkgray',
    },
    color: 'white',
  },
});
```

**Panda CSS**

`cva` (atomic recipes), `sva` (slot recipes) and config recipes. "Thinking in Panda > Step 2: Promote to a recipe when variants appear" (`/docs/get-started/thinking-in-panda`):

```tsx
const button = cva({
  base: {
    display: 'inline-flex',
    alignItems: 'center',
    rounded: 'md',
    fontWeight: 'semibold'
  },
  variants: {
    size: {
      sm: { px: '3', py: '1.5', fontSize: 'sm' },
      lg: { px: '5', py: '3', fontSize: 'md' }
    },
    visual: {
      solid: { bg: 'blue.500', color: 'white', _hover: { bg: 'blue.600' } },
      outline: { borderWidth: '1px', borderColor: 'blue.500', color: 'blue.500' }
    }
  },
  defaultVariants: {
    size: 'sm',
    visual: 'solid'
  }
})
```

**Design Engine**

- `Button` already uses the StyleX pattern. `btnVariantStyles` is a lookup object keyed by variant (`packages/fanny-pack-ui/src/components/buttons/Button.styles.ts:26`), and sizes come from the shared `elementStyles.buttonSizes` (`packages/fanny-pack-ui/src/design-engine/styles/elements.styles.ts:93`).
- `css()` merges them in order, so a later argument wins, and `cssOverrides` goes last (`packages/fanny-pack-ui/src/components/buttons/Button.tsx:38-47`, README "Merging and overrides").
- The scanner generates every key of a lookup object (README "Dynamic values > Fix B uses a lookup object"; `packages/design-engine/src/scanner.ts:156`).
- A compound variant is a conditional argument, such as `props.hollow && hollowBtnStyles[variant()]`.

**Proposed verdict: skip.**

- The lookup pattern already gives typed variants (`keyof typeof btnVariantStyles`), default values in the component, compound variants, and full scanner coverage. StyleX, which the engine follows for merging, made the same choice.
- A `cva()` API would add a second way to write the same thing, and its `variants` object would pull styles like `buttonSizes` out of the shared `elementStyles`, which the maintainer wants to keep (backops-solidjs#20).
- What `cva` adds is mostly bookkeeping: `defaultVariants` and a generated props type. Both are one line each with lookup objects.
- If backops-solidjs#20 stays open, it could become a README section, "Variants", that documents the lookup pattern with `Button` as the example.

**Decision (ADR 0005, section 12, row 21):** approved: skip. The findings go in a comment on backops-solidjs#20, and backops-solidjs#20 is re-scoped as a docs issue for that README "Variants" section.

**API sketch and sort position:** none (not an add).

**Atomic fit:** fits. A variant is a group of atomic styles, and each one is still a one-property class.

### Dynamic values (backops-solidjs#24)

**Native CSS**

```html
<div class="bar" style="--progress: 37%"></div>
<style>.bar { width: var(--progress); }</style>
```

Custom properties: Baseline **Widely** available (see the Custom property keys row).

**StyleX**

A style can be a function. The compiler writes one static rule that reads a variable, and `stylex.props()` sets the variable in `style`. "Defining styles > Dynamic styles" (`/docs/learn/styling-ui/defining-styles`), under a "Use sparingly" warning:

```tsx
const styles = stylex.create({
  // Function arguments must be simple identifiers
  // -- No destructuring or default values
  bar: (height) => ({
    height,
    // The function body must be an object literal
    // -- { return {} } is not allowed
  }),
});

function MyComponent() {
  // The value of `height` cannot be known at compile time.
  const [height, setHeight] = useState(10);

  return <div {...stylex.props(styles.bar(height))} />;
}
```

**Panda CSS**

Runtime values don't work, and the `no-dynamic-styling` lint rule flags them. The fixes are `staticCss` or a variable set in `style`. "Dynamic styling > Runtime values > Using `token()`" (`/docs/styling/dynamic-styling`):

```tsx
<div
  className={css({
    // ✅ Good: Store the value in a CSS custom property
    color: 'var(--color)'
  })}
  style={{
    // ✅ Good: Handle the runtime value in the style attribute
    '--color': token(`colors.${props.color}`)
  }}
>
```

**Design Engine**

- The scanner fails the build on a runtime value. The error names the file, the line and both fixes: "Fix: use a CSS variable set in `style`, or a lookup object." (`scanner.ts:314`, README "Dynamic values").
- Fix A is the same as Panda's `token()` example and what StyleX compiles to (build 26). Fix B is the lookup object from the Recipes row.
- In `pnpm dev`, a class with no rule makes `css()` throw, and the message ends with `See "Dynamic values" in the @thega/design-engine README.` (`packages/design-engine/src/css.ts:85-90`).
- The README explains why there is no `staticCss` list ("Dynamic values > Why there's no staticCss list").

**Proposed verdict: skip, and close backops-solidjs#24.**

backops-solidjs#24 asks whether the error and the docs are enough. They are:

- The build error says what is wrong, where, and both fixes. The dev check points to the right README section.
- Fix A is one class plus one `style` entry. StyleX's helper saves writing the variable name twice, and nothing else.
- The helper's cost is large: `css()` would return a class *and* a style, so every call site changes, and `cssOverrides` merging would have to merge styles too. StyleX itself says to use it sparingly.
- Fix A works with SSR, because the server renders the `style` attribute (README "Fix A").
- Fix A has one rough edge: the variable name is a plain string in two places. The Custom property keys add would let the type check catch a `--` key in `css()`, but not a typo between `css()` and `style`. That is not enough to justify the helper.

**API sketch and sort position:** none (not an add).

**Atomic fit:** fits. Fix A is one static class that reads a variable.

### Class names from values (README and TODOS gaps)

The Design Engine TODOS list one value gap: "Should I update the logic for class name generation so `boxShadow` classes are generated correctly no matter what order the values are passed in the string format?" The shorthand and longhand item there is already handled (README "Shorthands and longhands"): a later shorthand drops the earlier longhands it covers, and a later longhand keeps the earlier shorthand but wins because longhand rules sort after shorthands within each condition (`sortRules`, `engine.ts:137-144`).

The Design Engine README lists no other value gaps. Its stated limits are design choices or are covered by other rows:

- `css()` takes only style objects, not a class string, because a class name doesn't say which property it sets (`packages/design-engine/README.md:179`). A design choice that the merge depends on.
- `!important` isn't supported (`README.md:146`). See the `!important` row.
- A value known only at runtime fails the build (README "Dynamic values"). See the Dynamic values (backops-solidjs#24) row.
- A style can't read a raw color from `palette` or `colorModes` (`README.md:263`). A design choice, so that dark mode can change every class; see the `defineVars` / `createTheme` row.
- A style object can't nest one pseudo-state inside another (`README.md:582`). Covered by `&` nesting (#37) in the Selectors and conditions group.
- A style object declared in a `const` skips TypeScript's unknown-key check unless it uses `satisfies` (`README.md:647`). That belongs to 1d, the key-typing spike.
- The build doesn't check that a font's `src` file exists (`README.md:728`). A build check, not a CSS feature, so it's outside this audit.

Keys already have the check this row proposes for values: two keys that differ only in whitespace and dashes fail the build (`README.md:616`).

**Native CSS**

```css
.card { box-shadow: 0 2px 4px 0 rgb(0 0 0 / 0.1); }
.card { box-shadow: rgb(0 0 0 / 0.1) 0 2px 4px 0; } /* same shadow */
```

`box-shadow`: Baseline **Widely** available. Newly since 29 Jul 2015, Widely since 29 Jan 2018 (MDN, `box-shadow`). The color can come first or last, and spacing doesn't matter.

**StyleX**

Not in the docs. The StyleX docs don't show the class names the compiler writes, so there is no example to quote.

**Panda CSS**

The value goes into the class name, escaped. "Value Fallbacks > Usage" (`/docs/styling/first-that-works`) shows one:

```css
.min-h_firstThatWorks\(100dvh\,_100vh\) {
  min-height: 100vh;
  min-height: 100dvh;
}
```

**Design Engine**

- `toClassName` uses the theme's token name when the value matches a theme value exactly, and otherwise the value in brackets with each run of whitespace turned into `-` (`engine.ts:146-150`).
- So a `boxShadow` written out by hand in another order or spacing gets a bracket class instead of the token name (builds 30–31). The CSS is still right. Using `theme.boxShadows.surface` always gives the token name (build 29), and every template style that uses a theme shadow reads it from `theme.boxShadows` (for example `Button.styles.ts:33`). The hand-written shadows in `Checkbox.tsx:42` and `RadioButton.tsx:44` aren't copies of a theme value, so they aren't affected.
- The comment above `boxShadows` in the theme template (`packages/design-engine/templates/styles/theme.ts:244-248`) says the string must follow "h-offset v-offset blur spread color" "to ensure that the class names are generated correctly". That overstates it: the order only affects whether a hand-written copy of the string matches the token. `serializeBoxShadow` (`utils.ts:19-23`) always writes that order.
- Values that differ only in spacing or dashes share one class, and the second is dropped silently (build 32, `engine.ts:229-238`).

**Proposed verdict:**

- **Skip reordering `boxShadow` values.** Normalizing would mean parsing every shadow layer, and it only helps a hand-written copy of a theme value, which should use the theme value instead. Reword the template comment to say that, as part of the follow-up below (a template change, so it also gets a #18 comment).
- **Add a value collision check (own issue after the checkpoint).** When two different values for the same property and condition make one class, fail the build the way the pseudo-state check does: `design-engine: the values "Open Sans" and "Open-Sans" both make the class "fontFamily_[Open-Sans]".` This is a bug fix, not a feature.

**API sketch and sort position**

No new API. The check runs in `generateAtomicCSS` before grouping, so sort order doesn't change:

```ts
// engine.ts, next to the pseudo-state collision check
if (seen.has(rule.cls)) {
  const first = seenValue.get(rule.cls);
  if (first !== rule.value && normalize(first) !== normalize(rule.value)) throw new Error(/* values collide */);
  continue;
}
```

`normalize` trims and collapses whitespace the way `toClassName` does, so `"0px  2px"` and `"0px 2px"` still share a class without an error.

**Decision (ADR 0005, section 12, row 23): changed.** A lossless class-name encoding replaces the value collision check proposed above, as part of #37.

- A run of whitespace becomes `_`, a literal `\` becomes `\\`, and a literal `_` becomes `\_` (Tailwind's approach). Whitespace collapses, except inside quoted strings, where each space becomes `_` and any other whitespace character fails the build (ADR section 8).
- Different values can't share a class, so build 32's silent drop can't happen.
- The existing duplicate-class check stays as a safety net (PRD story 34). #37 widens it from pseudo-state conditions to the whole rule, so a missed gap in the encoding fails the build instead of dropping a rule.
- The token lookup collapses whitespace first, so a hand-written copy of a theme shadow with extra spaces still gets the token name.
- No `boxShadow` reordering. The template comment is reworded (#18 comment).

```ts
{ fontFamily: "Open Sans" }  // .fontFamily_[Open_Sans]
{ fontFamily: "Open-Sans" }  // .fontFamily_[Open-Sans], a different class
{ gridArea: "main_area" }    // .gridArea_[main\_area]
```

The same encoding applies to selectors in class names (ADR section 8).

**Atomic fit:** fits.

---

## Key-typing measurements

Written by #33 (1d). The ADR (#36, 1e) reads this section to pick the key typing. The numbers are recorded with no verdict: the maintainer decides at the checkpoint.

### Setup

| | |
|---|---|
| Date | 24 Nov 2026 |
| Branch | `feature/issue-114` (base commit `dc5f99b`) |
| Machine | Linux 7.0.14 sandbox, Intel Xeon (12 vCPUs), 15 GB RAM |
| Node | v22.22.1 |
| TypeScript | 5.9.3 (the workspace `typescript`, `tsc` and `tsserver`) |
| Project | `apps/backoffice-frontend` with its own `tsconfig.json`: 567 files, about 10,750 lines of TypeScript |

**Method.** Each variant is a scratchpad copy of `apps/backoffice-frontend` and `packages/design-engine/src`, with the frontend's `node_modules` symlinked in and `tsconfig.json` `paths` pointing `@thega/design-engine` at the copied engine. Only `types.ts` differs between variants. The copies aren't committed. The baseline copy gives the same counts as `tsc --noEmit --extendedDiagnostics` on the real app (567 files, 116,861 types, 2,544,630 instantiations), so the copy adds no cost of its own.

In the Option 1 and Option 2 copies, every bare `:` / `::` style key in the frontend (63 keys, plus 3 `fieldStyles[":…"]` reads in `elements.styles.ts`) is rewritten to `&:` / `&::`, so each variant type-checks with **0 errors**. The `@ts-expect-error` tests in `types.test-d.ts` keep their bare keys and still fail as expected.

### The key types measured

**Baseline** (today, `packages/design-engine/src/types.ts:20-31`): single pseudos, functional pseudos and the compound pseudo key, one level deep.

```ts
type CompoundPseudo = `${PseudoClass | FunctionalPseudo}${PseudoElement}`;
export type StyleObjectFor<Theme> = CSSProperties & {
  [K in SimplePseudos | FunctionalPseudo | CompoundPseudo | Breakpoint<Theme>]?: CSSProperties;
};
```

**Option 1**: the `&` pattern plus alias keys, recursive so nesting works at any depth. The build-time unknown-pseudo check this option relies on is runtime code. It doesn't change the `tsc` numbers, so it wasn't prototyped.

```ts
type ConditionKey = `${string}&${string}`;
export type StyleObjectFor<Theme> = CSSProperties & {
  [K in ConditionKey | Breakpoint<Theme>]?: StyleObjectFor<Theme>;
};
```

**Option 2**: Option 1 plus generated csstype keys. The generated keys **must be in their own mapped type**. In one union with `` `${string}&${string}` ``, TypeScript drops every string literal that the pattern already matches, so `"&:hover"` disappears and autocomplete shows nothing ("Option 2, naive" below).

```ts
type GeneratedPseudoKey = `&${SimplePseudos}` | `&${FunctionalPseudo}`;
export type StyleObjectFor<Theme> = CSSProperties & {
  [K in GeneratedPseudoKey]?: StyleObjectFor<Theme>;
} & {
  [K in ConditionKey | Breakpoint<Theme>]?: StyleObjectFor<Theme>;
};
```

**Key union sizes** (counted with the TypeScript checker on csstype as installed):

| Type | Members |
|---|---|
| `SimplePseudos` | 130 literals (80 pseudo-classes, 50 pseudo-elements) |
| `FunctionalPseudo` | 28 patterns |
| `CompoundPseudo` | 5,400 (4,000 literals, 1,400 patterns): 108 pseudo-classes × 50 pseudo-elements |
| Baseline pseudo keys | **5,558**. The PRD estimated about 3,000. |
| Option 1 pseudo keys | 1 pattern |
| Option 2 pseudo keys | 1 pattern + 130 literals + 28 patterns |

### `tsc --noEmit --extendedDiagnostics` (median of 3)

| Variant | Instantiations | Types | Check time | Memory used | Total time | Errors |
|---|---|---|---|---|---|---|
| Baseline | 2,544,630 | 116,861 | 30.72 s | 1,051,298K | 33.35 s | 0 |
| Option 1 | 491,721 | 110,996 | 4.81 s | 404,902K | 7.31 s | 0 |
| Option 2 | 494,660 | 111,493 | 5.14 s | 409,330K | 7.61 s | 0 |
| *Option 2, naive (one union; no autocomplete)* | *493,432* | *111,483* | *4.42 s* | *411,174K* | *6.65 s* | *0* |
| *Baseline without `CompoundPseudo` (1 run)* | *493,630* | *116,875* | *5.01 s* | | | *4* ⁶ |

⁶ The 4 errors are the compound keys in use (`":checked::before"` ×3, `":is([data-closing])::backdrop"`), which fail as expected.

Each column's median is taken on its own, so one row can mix values from different runs. The two italic rows are extra variants run for context: they show why Option 2 needs its own mapped type, and how much of the baseline's cost the compound key causes.

<details>
<summary>All runs</summary>

| Variant | Run | Instantiations | Types | Check time | Memory used | Total time |
|---|---|---|---|---|---|---|
| Baseline | 1 | 2,544,630 | 116,861 | 30.45 s | 1,052,849K | 32.85 s |
| Baseline | 2 | 2,544,630 | 116,861 | 30.72 s | 1,051,298K | 33.35 s |
| Baseline | 3 | 2,544,630 | 116,861 | 31.13 s | 1,046,361K | 33.48 s |
| Option 1 | 1 | 491,721 | 110,996 | 4.65 s | 404,902K | 7.31 s |
| Option 1 | 2 | 491,721 | 110,996 | 4.81 s | 409,153K | 7.16 s |
| Option 1 | 3 | 491,721 | 110,996 | 5.20 s | 403,986K | 7.65 s |
| Option 2 | 1 | 494,660 | 111,493 | 5.27 s | 410,020K | 7.74 s |
| Option 2 | 2 | 494,660 | 111,493 | 5.14 s | 409,263K | 7.61 s |
| Option 2 | 3 | 494,660 | 111,493 | 5.00 s | 409,330K | 7.53 s |
| Option 2, naive | 1 | 493,432 | 111,483 | 4.42 s | 411,489K | 6.65 s |
| Option 2, naive | 2 | 493,432 | 111,483 | 4.42 s | 402,903K | 6.58 s |
| Option 2, naive | 3 | 493,432 | 111,483 | 4.49 s | 411,174K | 6.67 s |

The real app (not the copy) measured 29.24 s and 29.59 s check time on two runs, with the same counts.
</details>

Notes:

- **The compound pseudo key causes about 80% of today's instantiations and about 26 s of check time.** Removing only `CompoundPseudo` from the baseline brings it to Option 1's level. Both options remove it (PRD story 38).
- **Option 1 and Option 2 differ by 0.6% in instantiations (2,939).** Their check times overlap within run-to-run noise (4.65–5.20 s against 5.00–5.27 s).
- Both options are recursive (nesting at any depth) and still cost about a fifth of the baseline's flat type.

### Editor completion latency (tsserver)

A scratchpad Node script starts `tsserver`, opens a probe file in each copy and sends `completionInfo` at three positions:

- **A**: an empty key, `css({ "|" })`
- **B**: after the condition prefix, `css({ "&:|" })` (baseline: `":|"`)
- **C**: a property key inside a condition, `css({ "&:hover": { col| } })` (baseline: `":hover"`)

The first request includes loading the project. Each later request follows an edit (insert and remove a space), as when typing. tsserver is already running, but the edit makes it check the file's types again, so these are not cached ("warm") answers: they are what a developer waits for while typing. A request with no edit before it is fast in every variant (baseline: 116–127 ms), because tsserver keeps the checked types. Each position got 1 first request + 5 after-edit requests, and the whole script ran 3 times. The table gives the median of the 3 rounds' after-edit medians.

| Variant | First request (project load) | A: empty key | B: after `&:` | C: property in a condition | Entries offered |
|---|---|---|---|---|---|
| Baseline | 9,973 ms | 5,077 ms | 5,125 ms | 4,986 ms | 4,992 at A/B (every pseudo and compound key, plus properties); 857 at C |
| Option 1 | 5,088 ms | 81 ms | 52 ms | 55 ms | 862 (CSS properties and alias keys) |
| Option 2 | 5,277 ms | 94 ms | 69 ms | 68 ms | 992 (Option 1's 862 plus 130 `&:`/`&::` keys) |

<details>
<summary>All rounds (after-edit median per round, ms)</summary>

| Variant | Round | First | A | B | C |
|---|---|---|---|---|---|
| Baseline | 1 | 9,973 | 4,951 | 4,951 | 4,910 |
| Baseline | 2 | 10,197 | 5,551 | 5,132 | 5,058 |
| Baseline | 3 | 9,479 | 5,077 | 5,125 | 4,986 |
| Option 1 | 1 | 4,799 | 80 | 51 | 54 |
| Option 1 | 2 | 5,131 | 82 | 63 | 55 |
| Option 1 | 3 | 5,088 | 81 | 52 | 55 |
| Option 2 | 1 | 5,347 | 94 | 59 | 65 |
| Option 2 | 2 | 4,998 | 81 | 69 | 69 |
| Option 2 | 3 | 5,277 | 98 | 71 | 68 |
</details>

These are rough numbers from a script, not from an editor. VS Code adds its own overhead and also asks for diagnostics after each edit.

### Autocomplete behavior

| Variant | After `"` / `"&:` | Typo `"&:hovr"` | Bare `":hover"` |
|---|---|---|---|
| Baseline | Offers `:hover`, `:focus-visible` and every compound such as `:-khtml-any-link::-moz-placeholder` (4,992 entries) | n/a (`&` keys don't exist yet) | Accepted |
| Option 1 | **No pseudo keys offered.** Only properties and alias keys | **Accepted by the types**; only the build check catches it | Rejected |
| Option 2 | Offers all 130 `&:`/`&::` keys (`&:hover`, `&:focus-visible`, `&::before`, …), also inside nested objects. Functional pseudos (`&:not(…)`, `&:nth-child(…)`) are patterns and aren't listed. No chains (`&:hover:not(:disabled)`) are listed | **Accepted by the types** (it matches the pattern); only the build check catches it | Rejected |
| Option 2, naive | Same as Option 1: the pattern absorbs the literals | Accepted | Rejected |

In both options, the types also accept nested keys at any depth (`"&:hover": { "&:not(:disabled)": { "@md": … } }`) and `"label:hover &"`. They reject an unknown alias (`"@tablet"`) and an unknown property inside a nested key (`"&:hover": { colr: … }`). So in either option the build-time unknown-pseudo check (PRD story 13) is the only guard against typos. Option 2 only adds discovery.

### Sample class-name lengths

> **Superseded by ADR 0005, section 8.** Both formats below were written before #35's QA change, which made class prefixes keep their key's `:` or `@` (`:hover__…`, `@md__…`), and both collapse whitespace to `-`. The ADR chose neither. The class is the condition path in the order written, keeping every key character including the leading `&`, with whitespace as `_` and a literal `_` as `\_`. The same samples in that format:
>
> | Sample | Class name | Class | Selector |
> |---|---|---|---|
> | Short | `&:hover__color_primaryFillColor` | 31 | 40 |
> | Typical | `@md__&:hover:not(:disabled)__boxShadow_boxShadows-surface` | 57 | 86 |
> | Checkbox | `&:where(label:hover_*)__boxShadow_boxShadows-surface` | 52 | 80 |
> | Long | `@md__@reducedMotion__label:hover_&:not(:disabled)::before__transform_[scale(1)]` | 79 | 129 |
>
> The #33 text below is kept as the record.

The PRD format: the alias, then the resolved selector with an `&` marker and whitespace collapsed to dashes, then `prop_token` (`toClassName`, `packages/design-engine/src/engine.ts:146`). The PRD's own example, `md__hover-not(disabled)__…`, has no marker for a leading `&`. So these samples read the spec as: a leading `&` (the common case, `"&:hover"`) is dropped, and an `&` anywhere else stays in the class name as the marker (the long sample). #37 decides the exact escaping, so two candidates are shown for the selector part:

- **Format 1**: drop a leading `&` together with the `:` or `::` right after it, collapse whitespace to `-`, and keep the rest as written (today's rule for `:` keys, `engine.ts:178`). A leading `&` followed by anything other than a colon, such as the space in `"& :hover"`, is kept.
- **Format 2**: drop any leading `&`, turn every `:` / `::` into `-`, collapse whitespace and repeated dashes to one `-`, drop a `-` right after `(`, and trim a leading `-`. This matches the PRD example.

The tokens are the app theme's: `primaryFillColor`, and `boxShadows-surface` for `theme.boxShadows.surface`. "Selector" is the escaped rule selector in the stylesheet (`cssEscape`, `engine.ts:28`).

| Sample | Style key path | Format | Class name | Class length | Selector length |
|---|---|---|---|---|---|
| Short | `"&:hover"` → `color` | 1, 2 | `hover__color_primaryFillColor` | 29 | 36 |
| Typical | `"@md"` → `"&:hover:not(:disabled)"` → `boxShadow` | 1 | `md__hover:not(:disabled)__boxShadow_boxShadows-surface` | 54 | 80 |
| | | 2 | `md__hover-not(disabled)__boxShadow_boxShadows-surface` | 53 | 77 |
| Real (checkbox) | `"&:where(label:hover *)"` → `boxShadow` | 1 | `where(label:hover-*)__boxShadow_boxShadows-surface` | 50 | 76 |
| | | 2 | `where(label-hover-*)__boxShadow_boxShadows-surface` | 50 | 75 |
| Long | `"@md"` → `"@reducedMotion"` → `"label:hover &:not(:disabled)::before"` → `transform: "scale(1)"` | 1 | `md__reducedMotion__label:hover-&:not(:disabled)::before__transform_[scale(1)]` | 77 | 125 |
| | | 2 | `md__reducedMotion__label-hover-&-not(disabled)-before__transform_[scale(1)]` | 75 | 118 |

For comparison, today's `":hover"` → `color` class is 29 characters (selector 36), and the checkbox's `":where(label:hover *)"` class is 50 (selector 76). The short sample matches today's format in both formats. The real sample matches it in Format 1 only: Format 2 turns `label:hover` into `label-hover`, so its selector is 75 characters, not 76.

Notes for #37:

- **Format 2 can collide.** `"& :hover"` (descendant) and `"&:hover"` both become `hover`: the `&` is dropped, the space and the colon both become `-`, and the leading `-` is trimmed. Format 1 keeps them apart (`&-:hover` vs `hover`), because it drops the `&` only when a colon follows it. The duplicate-class build error would catch a collision, but format 2 would make it reachable from ordinary keys.
- A raw value (not a token) adds its own length: `[scale(1)]` is 10 characters here, and a raw `boxShadow` value would add far more. Class names grow with every nesting level and alias, and there's no depth limit (open question 5 in "Alias nesting notes for the ADR").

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

- **The first two forms produce the same rule.** PRD story 9 already requires them to resolve to the same class, so this is settled. What is still open is swapped order of two *aliases* (`"@md": { "@reducedMotion": … }` against `"@reducedMotion": { "@md": … }`): PRD "Class names" leaves that to issue 3 (#37). See open question 3.
- **Alias inside alias** can be written two ways: nested at-rules (as above), or joined into one at-rule when both are `@media` (`@media (width >= 768px) and (prefers-reduced-motion: reduce)`). Nested at-rules are valid CSS and need no parsing of the alias strings, so the engine should nest them. Joining only works for two `@media` aliases, and not for `@media` + `@container` or `@supports`.
- **Mixed at-rule kinds nest fine.** `@container` inside `@media`, or `@starting-style` inside `@media`, are both valid nested at-rules.
- **Pseudo-elements end the chain.** Nothing can be nested inside a pseudo-element. A *selector* condition after a pseudo-element, like `&::before { &:hover { … } }`, is invalid. An at-rule nested in one, like `&::placeholder { @md { … } }`, doesn't apply either, because `&` can't represent a pseudo-element (MDN, "& nesting selector > Cannot represent pseudo-elements"). *Corrected by #36: this note first said the at-rule form was fine.* Write the at-rule outside instead: `@md { &::placeholder { … } }`. *Corrected again in #37 planning (ADR 0005, section 14, A3): the at-rule form is fine after all. CSS Nesting §5 says a nested declarations rule "matches the exact same elements and pseudo-elements as its parent style rule", so `&::placeholder { @md { … } }` styles the placeholder at `@md`. MDN's wording predates that. Only a selector nested under a pseudo-element matches nothing, so the engine allows an alias there and keeps the error for a selector key.* Panda documents the same rule ("Conditional Styles > Pseudo Elements > Notes", `/docs/styling/conditional-styles`):

  ```jsx
  css({
    // This works ✅
    _dark: { _backdrop: { color: 'red' } }
    // This doesn't work ❌
    _backdrop: { _dark: { color: 'red' } }
  })
  ```

  The PRD says "A condition nested inside a pseudo-element is an error" (story 12, `"&::before": { "&:hover": … }`). **Proposed narrowing for 1e to approve:** apply that error to selector conditions only, and still allow an alias inside a pseudo-element key (`"&::placeholder": { "@md": … }`), because the at-rule wraps the rule and the result is valid CSS that matches. If 1e keeps the PRD rule as written, the developer writes `"@md": { "&::placeholder": … }` instead, which gives the same CSS.

  **Decision (ADR 0005, section 3): no narrowing.** The proposed narrowing rested on the wrong reading above. Any key nested in a pseudo-element fails the build, aliases included, and the alias error says to write `"@md": { "&::placeholder": … }`.
- **StyleX** nests conditions inside a property value, any depth, any order ("Defining styles > Combining conditions"; example in the Hover / pointer row). Each level needs a `default`.

### What the Design Engine does today

None of the three forms work. Every nested object under a condition key throws `design-engine: "<key>" has an object or array value…`, and `&` keys aren't accepted in atomic styles at all (scratchpad builds 4–6 for nested conditions, 7 for `&` keys). `css.ts` merges one level deep per condition key (`packages/design-engine/src/css.ts:57-75`), and `engine.ts:221-247` sorts rules into three flat groups: plain, pseudo, breakpoints.

### Open questions for 1e and issue 3

1. **Sort order of stacked aliases.** `"@md": { "@reducedMotion": … }` and `"@reducedMotion": { "@md": … }` are the same condition. Proposal: sort a stacked rule by the position of its **last-listed** alias in `atRuleAliases`, then by condition count, so a rule under more conditions comes after a rule under fewer. That matches "a later alias wins" for single aliases. **Decision (ADR 0005, section 10): changed.** Sort by the **outer** alias, the one written outside. Rules with the same outer alias compare their next aliases the same way, and a rule whose aliases stop sooner comes first. Then the chain rules apply.
2. **Sort order of an alias with a `&` chain inside**, against a plain `&` chain. Proposal: the at-rule group still comes after the plain and pseudo groups (PRD story 32), whatever the `&` chain is. Inside the at-rule group, sort by alias first, then by the `&` chain rule the ADR picks for pseudos. **Decision:** approved. Aliases first (outer alias), then the chain rules (ADR sections 7 and 10).
3. **Class name for stacked aliases.** The PRD format is alias, then resolved selector (`md__hover…__color_…`). Stacked aliases would be `md__reducedMotion__…`. If swapped order must give one class, aliases in the name are written in `atRuleAliases` order, not source order. **Decision (ADR 0005, sections 8 and 10): changed.** The aliases are written in the order written, so swapped nesting gives two classes. That follows from the outer-alias sort: the two nestings sort to different places. The class names keep the `@` (`@md__@reducedMotion__…`).
4. **Should base styles accept aliases?** Today base styles allow only `&` nesting (`engine.ts:304-335`), so a global reduced-motion or print rule still has to be hand-written CSS. Allowing alias keys in `theme.base` would cover the "handle in global CSS" rows (`@scope` donut boundaries aside) without raw at-rules. That isn't in the PRD, so 1e decides whether to take it. **Decision:** approved: add, as its own issue after #37 (ADR section 2).
5. **Depth limit.** Native nesting has none. A depth limit isn't needed for correctness. Proposal: no limit, but the class name grows with every level, and 1d records sample lengths. **Decision:** approved: no limit (ADR section 10).
6. **The global reduced-motion rule and the `@reducedMotion` alias.** The preflight rule (`apps/backoffice-frontend/src/design-engine/css/preflight.css:374-390`) forces every duration to `0.01ms !important`, so no component-level reduced-motion transition can run (see the Reduced motion row). Options: keep it (the alias only changes which properties animate), narrow it to animations, or drop it once components use the alias. 1e decides. **Decision (ADR 0005, section 9): changed.** Narrow it now, as its own issue. The issue drops the transition lines from the preflight rule and adds `@reducedMotion` styles to the Fanny Pack UI components in the same change (a template change, so it gets a #18 comment). The README Roadmap note then says to write `@reducedMotion` at the outer level.
