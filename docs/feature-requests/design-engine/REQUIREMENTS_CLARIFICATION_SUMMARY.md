Session Date: 14 Oct 2026

# Design Engine requirements clarification summary

> Moved from backops-solidjs with the package (backops-solidjs#129). Issue numbers and paths below refer to backops-solidjs at that time.

Source: `docs/feature-requests/design-engine/FEATURE_REQUEST.md`
Engine: `apps/admin/src/design-engine`

*Superseded (19 Nov 2026) by reorganize-monorepo D15/D16/D18: the engine code is in `packages/design-engine/src`, and each app has its own copy of the templates (`index.ts`, `css/`, `styles/`) in `src/design-engine`, e.g. `apps/backoffice-frontend/src/design-engine`.*

PRD: [#17](https://github.com/SamuelEarl/backops-solidjs/issues/17)

This file covers four sessions:
- **Session 1 (13 Oct 2026)** set the original scope: validation, standard property names, dark mode, and theme fonts. PRD #17 was written from it.
- **Session 2 (14 Oct 2026)** brought source scanning into scope, so all CSS is generated at build time. It replaces a few session 1 decisions. Each one is marked **Replaced in session 2** where it appears. PRD #17 was rewritten in place from it.
- **Session 3 (15 Oct 2026)** added shorthand and longhand handling to the merge in slice 3. PRD #17 was updated in place.
- **Session 4 (17 Oct 2026)** simplified the `css()` API while building #31: only style objects, no `base` key, and a one-level deep merge. It replaces a few earlier decisions. Each one is marked **Replaced in session 4** where it appears.

Where sessions conflict, the later session wins.

# Session 1 (13 Oct 2026)

## Problem

The Design Engine has three gaps the feature request asks to close.

1. **No checking of style objects.** `css()` and `cssOverrides` are typed `Record<string, unknown>`. A typo'd property (`backgroundColr`), an invalid value (`width: "10pxx"`), an object where a string belongs (`theme.colors.pageColors`), or a broken selector in `global.ts` all pass silently. The browser drops them with no error.
2. **No dark mode.** `theme.ts` has one set of colors. Atomic classes hold literal color values, so a class can't change its color when the mode changes.
3. **Fonts live outside the theme.** `App.tsx` imports `@fontsource-variable/inter`, and `theme.fontFamilies` holds only name strings. Nothing connects the two. The `monospace` stack names `Courier Prime`, which nothing loads, so `<pre>` and `<code>` fall back to the system font without any warning.

## Findings from the codebase

- `csstype@3.2.3` is already in the pnpm store as a transitive dependency.
- The alias keys in `mappings.ts` (`bg`, `fg`, `bd-*`, `ol-*`) are unused. The only matches are in `components/links/LinkOLD.tsx` and `components/colors-and-sizes-OLD.ts`.
- Nested `padding: { v, h }` and `margin: { v, h }` are used in `global.ts` and `element-styles.ts`.
- The README says "all property values evaluate to strings", but the engine also accepts nested objects through `propertyExpansions`.
- `App.tsx` `LayoutRoot` renders the only shared signed-in chrome: a `<nav>` bar with links, the user name, and Sign out. Signed-out users see `AuthShell` with no nav.
- `css/generated.css` is imported through `css/main.css`, so Vite processes `url()` paths in it.
- `@fontsource-variable/inter` ships one `.woff2` file per alphabet (latin, latin-ext, cyrillic, greek, vietnamese, ...), each with its own `@font-face` rule and `unicode-range`.

## Background the decisions rely on

### csstype

A types-only npm package generated from MDN's CSS data. Solid, React, Vue, Panda, and StyleX use it to type styles. Its `Properties` interface lists every CSS property in camelCase, so unknown keys fail `tsc`. Its value types list known keywords plus `(string & {})`, so any string passes. It catches wrong keys and wrong value types, not bad string contents. It also has `AtRule.FontFace` for `@font-face` descriptors.

### css-tree

A CSS parser used by CSSO, SVGO, and stylelint. Its lexer knows the official grammar of every CSS property and can check a value against it:

```ts
import { lexer, parse } from "css-tree";

const check = (prop: string, value: string) =>
  lexer.matchProperty(prop, parse(value, { context: "value" })).error;

check("width", "10px");    // null (valid)
check("width", "10pxx");   // error
check("display", "flexx"); // error
```

It also parses selectors. Running it in the Vite plugin checks the final values after every `theme.*` reference has resolved to a string. A linter can't do that, because it sees `theme.colors.primary` and not the resolved value.

### Light and dark theme practice

- **Two color layers.** The palette (primitive tokens) holds raw colors named by appearance (`slate[200]`, `brand[600]`) and is the same in every mode. Brand colors live here. Semantic tokens are named by job (`canvas`, `surface`, `text`, `primary`) and point at palette colors. Only semantic tokens change per mode, and components use only semantic tokens.
- **Dark mode is not inverted light mode.** Use dark gray instead of pure black. Show elevation with lighter surfaces instead of shadows. Use a lighter shade of brand colors on dark backgrounds. Use off-white text. Check WCAG contrast in both modes (4.5:1 body text, 3:1 UI parts).
- **Switching.** `prefers-color-scheme` follows the OS. A toggle saves an override and sets `<html data-theme="...">`. An inline script applies it before first paint to avoid a flash of the wrong theme. `color-scheme` makes native controls and scrollbars match.
- **Theme file shape across design systems.** Panda, Chakra v3, and StyleX `defineVars` put light and dark values side by side per token. GitHub Primer, Material 3, Radix Colors, and shadcn/Tailwind setups use separate objects or blocks per mode. Separate objects scale better past two themes.

## Decisions

### 1. Validation: TypeScript types plus a build-time check

- `csstype` types `css()` arguments in the editor. It catches unknown keys and non-string values.
- The `css-tree` lexer validates every resolved declaration and every selector in the Vite plugin, and the build fails on any error.
- ~~A dev-only runtime check in `css()` runs the same validation on inline `css()` calls. The plugin can't see those calls until source scanning (TODOS item 2) exists.~~ **Replaced in session 2.** The scanner lets the plugin see every `css()` call, so the build validates everything, and css-tree never ships to the browser. See session 2, decision 6.
- No ESLint plugin in this feature. A linter may come later, only for policy rules such as requiring theme tokens.

Rejected: types plus a linter only, because a linter can't see resolved theme values. Also rejected: building a linter from the start.

### 2. Standard CSS property names only

- Delete `propertyAliases` and `propertyExpansions` from `mappings.ts`.
- Replace `padding/margin: { v, h }` with `paddingBlock`, `paddingInline`, `marginBlock`, and `marginInline`. These are standard CSS that all browsers support, and csstype and css-tree already know them. Note that `*Inline` follows writing direction, so start and end swap in right-to-left text.
- ~~Engine-specific keys that remain and need custom types: `base`, `_`-prefixed pseudo-states, `@`-prefixed breakpoints, and `&` selectors in `global.ts`.~~ **Replaced in session 4:** `base` is gone. The engine keys are `_`-prefixed pseudo-states, `@`-prefixed breakpoints, and `&` selectors in `global.ts`.

### 3. Values accept any valid CSS string

Types require `string`, and css-tree checks validity. Raw values like `"100%"` or `"#282c34"` are allowed. Using theme tokens stays a convention. Rejected: tokens-only typing, because composite strings and `calc()` would all need an escape-hatch wrapper.

Session 2 adds a limit: a value can't come from a prop or signal. See session 2, decision 3.

### 4. Light/dark: palette plus semantic tokens as CSS variables, with a light/dark/system toggle

- The palette is shared across modes. Semantic tokens change per mode.
- The plugin emits `:root` variables for light, a `[data-theme="dark"]` block, and a `@media (prefers-color-scheme: dark)` block for System.
- In style objects, semantic tokens resolve to `var(--colors-<name>)`. Class names stay the same across modes, for example `backgroundColor_canvas` with `background-color: var(--colors-canvas)`.
- An inline script applies the saved choice before first paint. `color-scheme` is set per mode. **Replaced in session 2:** the script goes in `apps/admin/src/Document.tsx`, not `index.html`. There is no `index.html`, and `Document.tsx` renders the HTML shell.
- `primary: black` and `secondary: white` describe appearance, not job. Rename or repoint them by role.

Rejected: `light-dark()` values, because the function works only for colors, produces long class names, and is harder to read in DevTools.

### 5. theme.ts shape: separate `light` and `dark` objects

The two objects have the same keys, and `dark: typeof light` makes TypeScript fail if a key is missing. A future theme, such as high contrast, is one more object. Prototype from the interview:

```ts
const palette = { slate: {...}, brand: {...} };

const light = {
  canvas:  palette.slate[200],
  surface: palette.white,
  text:    palette.slate[800],
  primary: palette.brand[600],
};

const dark: typeof light = {
  canvas:  palette.slate[900],
  surface: palette.slate[800],
  text:    palette.slate[100],
  primary: palette.brand[400],
};

// In components:
css({ backgroundColor: theme.colors.canvas });
// resolves to "var(--colors-canvas)"
```

Trade-off: a token's light and dark values sit in two places, so comparing contrast means checking both. A build-time contrast check can cover this later (#23).

### 6. Toggle UI: icon button in the nav bar with a Light / Dark / System menu

- The icon shows the current mode (sun, moon, or monitor). Clicking it opens a menu with three options.
- Signed-in only, in `LayoutRoot`'s `<nav>`.
- `AuthShell` has no toggle. It follows the saved mode, or the OS mode if nothing is saved, because the pre-paint script runs on every page.

Rejected: a cycle button (users can't see the options), a toggle on the login screen too, and a settings page (none exists).

### 7. Persistence: localStorage now, account later

- **This feature (UI slice):** the choice is saved in `localStorage`, and the pre-paint script reads it. No API or DB work. Stub seam: `localStorage` stands in for the User record. A new device starts on System.
- **Later API + DB slice (#18):** save the choice on the User record and sync it across devices. `localStorage` stays as the pre-paint cache. The rule for when the account value and the local value disagree is settled in that slice.

### 8. Fonts: theme.ts declares `@font-face` rules and the plugin generates them

- `theme.ts` exports `fontFaces`, an array of `AtRule.FontFace` objects with camelCase descriptor keys.
- Each Inter entry points at a `.woff2` file in the Fontsource package.
- Load the **latin and latin-ext** subsets, which means two entries per font. They cover English and Western and Central European accented letters. Other alphabets render in the fallback font.
- `fontFamilies` stacks are built from the declared name (`` `'${inter.fontFamily}', sans-serif` ``), so the name is typed in one place.
- The plugin writes the `@font-face` rules at the top of `generated.css`. Vite copies the font files into the build with hashed names. If Vite can't resolve a package path inside `url()`, the plugin resolves it to a file path first.
- css-tree validates descriptor values.
- The build fails if the first name in a `fontFamilies` stack has no matching `fontFaces` entry and isn't a generic family.
- Remove `import "@fontsource-variable/inter"` from `App.tsx`. The package stays installed as the source of the files.

Rejected: keeping the Fontsource imports (fonts defined in two places), and Bunny Fonts CDN (adds a third-party request).

The full syntax is documented in the "Fonts" section of `apps/admin/src/design-engine/README.md`.

### 9. No default monospace font

- Remove `Courier Prime`.
- `fontFamilies.monospace` is optional. Developers who customize `theme.ts` in their own deployment add one by declaring it in `fontFaces`.
- `global.ts` sets `fontFamily` on `pre` and `code` only when `fontFamilies.monospace` exists. Otherwise the browser's built-in monospace font applies.

### 10. ~~The dev runtime check throws~~ (replaced in session 2)

~~When `css()` finds an invalid key, value, or selector in dev, it throws an error naming the property, the value, and css-tree's reason. Vite's error overlay shows it. The check and css-tree are removed from production builds through `import.meta.env.DEV`.~~

**Replaced in session 2** by the class-exists check. See session 2, decision 6.

## Slices

**Replaced in session 2.** See session 2, decision 8 for the current seven-slice order. Session 1's five slices map onto it as follows:

| Session 1 slice | Session 2 slice | Change |
|---|---|---|
| 1. Standard keys and types | 1 | Adds the branded `ClassNames` return type |
| 2. Validation | 2 | Drops the runtime css-tree check in `css()` |
| (none) | 3. Merge and layers | New |
| (none) | 4. Static extraction | New |
| 3. Fonts | 5 | Unchanged |
| 4. Palette and semantic split | 6 | Unchanged |
| 5. Dark mode and toggle | 7 | Pre-paint script in `Document.tsx` |

## Out of scope (session 1, updated)

- ~~Source scanning of inline `css()` calls (TODOS item 2)~~ **Now in scope** as session 2's slice 4. #19 is closed.
- A `cva()` equivalent for variants (#20)
- ~~Migrating `Button.tsx`, `Card.tsx`, and `AuthShell.tsx` off Panda~~ **Stale.** All three already import `css` from `@/design-engine`. Removing `pandacss()` from the Vite config is in session 2's slice 3. #21 is closed.
- An ESLint plugin (#22)
- Saving the theme preference on the User record (#18)
- A build-time contrast check (#23)

Session 2 adds:
- A StyleX-style helper for dynamic values (#24)
- Compiling style objects to class names at build time, the StyleX approach (#25)

## Verification (session 1 slice numbers)

- **Slice 1:** `pnpm --filter @backops/admin typecheck` fails on `backgroundColr` and on an object value like `theme.colors.pageColors`, and passes on the migrated code.
- **Slice 2:** `pnpm build` fails on `width: "10pxx"` in `global.ts` and on a malformed selector. Vitest unit tests cover the validator. ~~In `pnpm dev`, an invalid inline `css()` value shows Vite's error overlay.~~ **Replaced in session 2:** in `pnpm dev`, an invalid inline value fails the plugin on save, and the class-exists check covers anything the scanner missed.
- **Slice 3 (now 5):** the built `dist` folder contains hashed `.woff2` files and `@font-face` rules. DevTools Network shows Inter loading. A `fontFamilies` name with no `fontFaces` entry fails the build.
- **Slice 4 (now 6):** `generated.css` contains `:root` variables, and classes like `backgroundColor_canvas` use `var(--colors-canvas)`. The UI looks unchanged.
- **Slice 5 (now 7):** the toggle switches modes in the browser. A reload keeps the choice with no flash. System follows the OS setting. The login screen follows the saved mode.

## Domain docs

No `CONTEXT.md` changes. Every resolved term is a Design Engine detail, not domain language. No ADRs. None of the decisions met all three criteria (hard to reverse, surprising without context, and the result of a real trade-off).

# Session 2 (14 Oct 2026)

## Goal

Bring source scanning of inline `css()` calls (formerly enhancement #19) into PRD #17. All CSS should come from one generated stylesheet in dev and prod, so styles behave the same in every environment and work with SSR. The session also answered how Panda and StyleX get CSS into the browser and how they handle dynamic values.

## Decisions

### 1. All CSS is generated at build time

`css()` never writes CSS rules in the browser, in dev or prod. The plugin writes every rule into `generated.css`. In dev it rewrites the file on save, and Vite sends a CSS-only update. This also fixes the TODOS limit where editing an inline style in a root component like `App.tsx` needed a full reload.

Rejected:
- **Running the app to collect the CSS from each `css()` call.** It only collects code paths that ran, so any branch that didn't run during collection ships unstyled with no error. Scanning over-collects, which costs a few bytes. Running the code under-collects, which breaks UI.
- **Keeping rules written in the browser plus SSR collection** (the Emotion approach). It's simpler, but it isn't one static file and it doesn't validate inline calls at build time.
- **A scanner with a runtime fallback.** It means two systems, and dev, prod, and SSR could differ again.
- **vanilla-extract-style modules for all styles.** The user wants to keep inline `css()` and `cssOverrides`.

### 2. Two sources of styles

**Inline styles: the literal-only scanner.** It reads every `.ts` and `.tsx` file under `src/` and covers:
- object literals and string literals in `css()` calls
- `cssOverrides={{...}}` JSX attributes, read where the parent writes them
- `const` objects in the same file that those calls use, such as `btnStyles` in `Button.tsx`

Allowed expressions are literals, `theme.*` references, ternaries, `&&`, and lookups by key on an object literal or a same-file `const`. Every branch and every key is generated.

The scanner doesn't follow imports, with two exceptions:
- `theme` from `@/design-engine` resolves to its real values.
- Exports of style modules resolve to their real values, because the plugin has already run those modules.

Calls to local helper functions aren't followed. A `css()` call that uses an object imported from any other kind of file fails the build with "move this style to a `.styles.ts` file".

The scanner uses the TypeScript compiler API, which is already a devDependency and gives file and line numbers. The theme is evaluated by running it, not by reading its source, so helpers like `serializeBoxShadow()` keep working (this is the hybrid approach from the session). StyleX uses similar limits: its style objects may contain only literals and simple constants.

**Shared styles: style modules.**
- Any file matching a glob is a style module. The glob is a plugin option and defaults to `src/**/*.styles.ts`. In dev the plugin watches for new files.
- The plugin imports each style module in Node and walks all its exports.
- ~~An object is a **style** if it has a CSS property key with a string value, or an engine key (`base`, `_`-prefixed pseudo-states, `@`-prefixed breakpoints). Otherwise it's a **group**, and the walk looks inside it. This replaces today's check for a `base` key, which skips `disabledStyles` because it has no `base`.~~ **Replaced in session 4:** the same rule without `base`. An object is a style if it has a CSS property key with a string value, or a `_` or `@` key. #31 moved this rule into today's `element-styles.ts` walk, because the walk can't find styles by `base` any more.
- Rename `element-styles.ts` to `elements.styles.ts`.
- `theme.ts` and `global.ts` keep their names. They are config files the plugin loads by name. `theme.ts` holds tokens, and `global.ts` holds selector rules written into the `base` layer.
  *Superseded (19 Nov 2026) by reorganize-monorepo D16/D17: the files are `styles/theme.ts` and `styles/base.ts` (the base styles). The plugin still loads them by fixed name, from the folder that `designEngineDirectory` in the app's `design-engine.config.ts` names (default `src/design-engine`).*

Prototype from the session, showing how the walk classifies exports:

```ts
// elements.styles.ts
export const disabledStyles = { backgroundColor: colors.slate[100], pointerEvents: "none" }; // style
export const fieldStyles = { base: { ... }, _focus: { ... } };                              // style
export const elementSizes = { sm: { ... }, md: { ... }, lg: { ... } };                       // group
```

**Replaced in session 4.** `fieldStyles` has no `base` key. Its default-state properties are top-level keys, as in `{ color: ..., _focus: { ... } }`.

### 3. Dynamic values

A prop or signal in a style value fails the build. The error names the file, the line, the expression, and the two fixes. There are no exceptions, and there's no `staticCss` list. A `staticCss` list would need a way to mark a call as covered, which brings the confusion back.

Example error from the session:

```
design-engine: can't resolve a style value at build time
  src/components/ProgressBar.tsx:8:28
  width: `${pct()}%`
  The value depends on pct(), which is only known at runtime.
  Fix: use a CSS variable set in `style`, or a lookup object.
```

**Fix A: a CSS variable in `style`.** Use it for open-ended values such as percentages, pixel positions, and colors a user picks. It works with SSR because the server renders the `style` attribute.

```tsx
<div class={css({ width: "var(--progress)" })} style={{ "--progress": `${pct()}%` }} />
```

**Fix B: a lookup object.** Use it when the value comes from a fixed set. `satisfies` makes the typecheck fail if the union gains a value with no style.

```ts
// elements.styles.ts, shared by Button and Input
export const widthStyles = {
  "auto":        { width: "auto" },
  "100%":        { width: "100%" },
  "fit-content": { width: "fit-content" },
} satisfies Record<Width, Style>;

// Button.tsx and Input.tsx replace `props.width ? { width: props.width } : {}` with:
css(..., props.width && widthStyles[props.width])
```

**The README gets a "Dynamic values" section in slice 4.** The user asked for this explicitly because dynamic values are confusing. It covers:
- why the scanner can't see runtime values, using the progress-bar example
- the build error
- Fix A, with an example
- Fix B, with the `paddingFor()` helper rewritten as a `cellPadding` lookup object
- why there's no `staticCss`
- the dev check as a backstop

### 4. Merge: last argument wins

`css()` merges its arguments by property and condition before it computes class names. The last argument wins for each property and condition. `_hover.outlineColor` and the plain `outlineColor` merge separately. `css()` returns a branded `ClassNames` string and accepts falsy arguments (`false`, `undefined`, `null`) ~~and `ClassNames` values~~ alongside style objects. **Replaced in session 4:** `css()` accepts only style objects and falsy values.

This fixes a bug in today's engine. `css()` returns every class (`[...new Set(rules.map(r => r.cls))]`) and never drops earlier classes for the same property. A hollow button gets both `backgroundColor_primary` and `backgroundColor_transparent`, and whichever rule comes later in the stylesheet wins, not the later argument. Today that depends on which component rendered first. With a static file it would depend on which file the scanner read first.

`css()` still runs in the browser. It merges and computes class names, so the theme and naming code still ship. This is the Panda approach. The StyleX approach, which compiles style objects to class-name maps at build time, is filed as #25 with a full comparison.

### 5. `cssOverrides`

- The parent writes a literal: `<Input cssOverrides={{ width: "auto" }} />`.
- The scanner generates its rules at the parent call site. The build doesn't need to link an override to a component instance.
- The component passes the prop to `css()` last, so the parent's values win by the merge rule. StyleX recommends the same order for styles passed as props.
- Passing a class string from `css()` instead was discussed but not adopted. It only becomes needed if #25 is built.

### 6. Dev check

This replaces session 1's decision 10. In dev, `css()` checks that each class it returns has a rule in the generated stylesheet, and throws if one doesn't. Vite's error overlay shows the class and the call. The plugin sends the list of generated class names to the browser as a virtual module. Production builds leave the check out.

The plugin validates every value at build time, and in dev on save, so css-tree never ships to the browser.

### 7. `@layer`

```css
@layer reset, base, tokens, atomic-classes;
/* reset:          preflight.css
   base:           global.ts
   tokens:         :root and dark-mode variables
   atomic-classes: atomic classes in fixed groups: plain, then pseudo-states, then breakpoints */
```

*Superseded (19 Nov 2026) by reorganize-monorepo D16/D17: the `base` layer comes from `styles/base.ts`, not `global.ts`.*

- `@font-face` stays outside the layers.
- Layers fix global selectors that beat atomic classes. For example, `global.ts`'s `"tbody tr:last-child"` has a specificity of 0,1,2 and beats any single class at 0,1,0.
- The fixed groups make a breakpoint rule beat a plain rule for the same property when its media query matches.
- Unlayered CSS beats all layered CSS, so remove `pandacss()` from `apps/admin/vite.config.ts` and the Panda layer line in `apps/admin/src/App.css`. `App.css` is currently commented out in `App.tsx`.

### 8. Slice order (replaces session 1's slices)

Each slice can merge on its own.

1. **Standard keys and types.** Session 1's slice 1, plus the branded `ClassNames` return type.
2. **Validation.** The CSS builder (`buildCSS({ theme, global, recipes })` with the plugin as a thin wrapper) and the css-tree validator. The build fails on errors. There's no runtime css-tree check.
3. **Merge and layers.** Last-argument-wins merge in `css()`, `@layer`, fixed rule groups, and removing Panda from the Vite config and `App.css`.
4. **Static extraction.**
   - the literal-only scanner and style modules, including the rename to `elements.styles.ts`
   - styles recognized by their keys
   - `css()` stops writing rules
   - the dev check
   - Fix B migrations (`widthStyles`)
   - the README "Dynamic values" section
5. **Fonts.** Session 1's slice 3.
6. **Palette and semantic split.** Session 1's slice 4.
7. **Dark mode and toggle.** Session 1's slice 5, with the pre-paint script in `Document.tsx`.

### 9. Test seams

The seams from PRD #17 stay. They are the CSS builder, `css()`, type tests, `LayoutRoot`, and the pre-paint script. New tests at those seams:

- **The CSS builder or the scanner, given source text:**
  - a prop or signal in a value fails with the file and line
  - every branch and key of a lookup is generated
  - a `cssOverrides` literal is generated
  - an import from a file that isn't a style module fails
  - style modules are found by the glob
  - the walk generates `disabledStyles`
  - the layer order and rule groups are correct
- **`css()`:**
  - last argument wins for each property and condition
  - falsy arguments are skipped
  - the dev check throws on a class with no rule

New verification for the new slices:
- **Slice 3:** a hollow button renders with a transparent background whatever order its rules have in the stylesheet. A `tbody tr:last-child` rule no longer beats an atomic class.
- **Slice 4:** no `<style>` element is created by `css()` in dev or prod. `pnpm build` fails on `` css({ width: `${pct()}%` }) `` with the file and line. Every class in the rendered pages has a rule in `generated.css`.

## Current state

- **No code changed in either session.** This feature is still at the requirements stage. The UI → API → DB plan is unchanged: the theme toggle (slice 7) uses `localStorage` as the stub for the User record, and #18 tracks the API and DB passes that replace it.
- ~~PRD #17 still has session 1's content. It needs updating in place with session 2's decisions.~~ **Done.** #17 was rewritten in place on 14 Oct 2026.
- Corrections to facts in PRD #17:
  - `Button`, `Card`, and `AuthShell` already import `css` from `@/design-engine`.
  - There's no `index.html`.
  - SSR is off (`ssr: true` isn't set in `vite.config.ts`). The static stylesheet works with SSR once it's on, and no SSR work is in scope.
- No `CONTEXT.md` changes. Every term is a Design Engine detail. No ADRs: the scanner can be replaced later (#25 describes one alternative), so it isn't hard to reverse.

## Open questions

None blocking. Smaller points for the PRD or the implementation:
- the exact name and shape of the plugin option for the style-module glob
- the name of the virtual module that sends generated class names to the browser
- whether the scanner caches results per file in dev to keep saves fast

## Next steps

1. Run `/requirements-to-prd` with this file and **edit issue #17 in place** (`gh issue edit 17 --body-file ...`). Don't create a new issue. Keep its labels (`category:prd`, `status:ready-to-create-issues`) and its Ready column on project board #13.
2. Update #17's Out of Scope list:
   - remove source scanning
   - remove the Panda migration
   - add #24 and #25
3. Don't recreate the enhancement issues listed below.

## Suggested skills

- `requirements-to-prd`, to update #17 in place
- `tdd`, when implementation starts

## References

- PRD: https://github.com/SamuelEarl/backops-solidjs/issues/17
- Open enhancements:
  - #18: save the theme choice on the User record (API and DB passes)
  - #20: variant recipes (a `cva()` equivalent)
  - #22: ESLint policy rules
  - #23: a build-time contrast check
  - #24: a StyleX-style dynamic style helper
  - #25: compiling styles to class names at build time, with a StyleX vs Panda comparison
- Closed in session 2: #19 (now slice 4) and #21 (stale, with the rest in slice 3)
- Session 1 version of this file: commit `5c568d5`
- Feature request: `docs/feature-requests/design-engine/FEATURE_REQUEST.md`
- Engine: `apps/admin/src/design-engine/` (`vite-plugin.ts`, `engine.ts`, `css.ts`, `element-styles.ts`, `theme.ts`, `global.ts`, `README.md`, `TODOS.md`)
  *Superseded (19 Nov 2026) by reorganize-monorepo D15/D16/D18: the code, `README.md` and `TODOS.md` are in `packages/design-engine` (code in `src/`). The templates are in `packages/design-engine/templates` (`styles/theme.ts`, `styles/base.ts`, `styles/elements.styles.ts`), and the app copies are in `apps/backoffice-frontend/src/design-engine`.*
- Panda docs on static extraction: https://panda-css.com/llms.txt/styling
- StyleX docs: https://stylexjs.com/docs/learn/styling-ui/defining-styles/ and https://stylexjs.com/docs/learn/styling-ui/using-styles/

# Session 3 (15 Oct 2026)

## Goal

Work out how `cssOverrides` uses the last-argument-wins merge, using `Button` as the example, and close a gap the walkthrough found: the merge matched exact property names, so shorthands and longhands could still conflict.

## The gap

The session 2 merge keys entries by condition plus property name. It doesn't know that `background` covers `backgroundColor`, so both classes stay on the element and the stylesheet order decides. `Button` already has a case: the disabled styles set `_disabled.backgroundColor`, and the loading styles set `_disabled.background`. The same happens when a parent overrides `{ border: "none" }` on a component whose base sets `borderColor`.

## Decisions

### 1. Plain CSS behavior for shorthands: options 1 and 2 together

Two parts, each covering the case the other misses:

| Order of arguments | Part that handles it |
|---|---|
| Longhand, then a shorthand | **Option 1, in the merge.** A later shorthand drops the earlier longhands it covers, for the same condition only. |
| Shorthand, then a longhand | **Option 2, in the stylesheet.** Both classes stay, because the shorthand still sets the other longhands. Within each group, rules are sorted by shorthand depth (`margin`, then `marginInline`, then `marginInlineStart`), so the longhand wins. |

```ts
css({ backgroundColor: "red" }, { background: "blue" }); // "background_blue"
css({ margin: "0" }, { marginTop: "8px" });               // "margin_0 marginTop_8px", top is 8px
```

The result matches plain CSS with every declaration written into one rule in argument order.

Rejected:
- **StyleX's default, `property-specificity`.** A longhand always beats a shorthand whatever the order, and shorthands like `background`, `border`, and `animation` throw. The StyleX source says this mode exists for React Native compatibility, which this app doesn't need. StyleX's other mode, `application-order`, is the approach chosen here: it compiles each shorthand with `null` for every longhand it covers.
- **Option 3, banning overlapping shorthands in the types.** It's strict and adds noise, and it isn't needed once options 1 and 2 are in place.

### 2. The shorthand table

- It maps each shorthand to every longhand it covers, fully expanded.
- It's built at build time from the `computed` lists in `mdn-data`, which css-tree depends on. This was checked against `mdn-data@2.12.2`.
- Hand-written entries fill three gaps in that data:
  - **Logical longhands.** `margin` lists only `margin-top`, `margin-right`, `margin-bottom`, and `margin-left`. It must also cover `marginBlock`, `marginInline`, and their start and end longhands, which slice 1 migrates to.
  - **Nested shorthands.** `border` lists `border-color`, which is itself a shorthand, so the table expands entries recursively.
  - **Reset-only longhands.** `border` also resets `border-image`, which the data doesn't list.
- The plugin sends the browser only the entries for shorthands that appear in the generated rules, in the same virtual module as the class list. In slice 3, before that module exists, the table ships as a module the engine imports.
- The builder uses the same table to sort rules by depth.

### 3. Known difference from plain CSS

Each condition merges separately, and breakpoint rules always come last. A parent's plain `width` doesn't beat a component's `@mdMin` width at that breakpoint. To change it at every size, the parent overrides `@mdMin` too. Pseudo-states match plain CSS, because `.x:hover` has higher specificity than `.x`. Panda and StyleX behave the same way.

## How `cssOverrides` uses the merge

`Button` passes `props.cssOverrides` to `css()` last. The scanner generates the parent's literal at the parent's call site, and `css()` keeps one class per key, so the parent's values win. Example from the session, for `<Button variant="primary" hollow cssOverrides={{ color: theme.colors.tertiary, _hover: { outlineColor: theme.colors.tertiary } }}>`:

| Key | 1. btnBaseStyles | 2. primary | 3. hollow | 7. overrides | Result |
|---|---|---|---|---|---|
| `backgroundColor` | | primary | transparent | | `backgroundColor_transparent` |
| `color` | | secondary | primary | tertiary | `color_tertiary` |
| `hover:outlineColor` | | primary | | tertiary | `hover__outlineColor_tertiary` |
| `focusVisible:outlineColor` | | primary | | | `focusVisible__outlineColor_primary` |

~~`base` isn't a condition, so `btnStyles.primary.base.backgroundColor` and a top-level `backgroundColor` in an override share one key.~~ **Replaced in session 4:** there is no `base` key. `btnStyles.primary.backgroundColor` and an override's `backgroundColor` are the same top-level key, so the override replaces it.

### 4. How the build finds override values

From inside `Button.tsx`, `props.cssOverrides` is unknown. The scanner doesn't trace the prop into the component. It generates the rules from the `cssOverrides={{...}}` literal in the file where the parent writes it. So:
- A component passing `props.cssOverrides` to `css()` is allowed. The dynamic-value rule applies to values inside a style object, not to a whole style object passed through a prop.
- Forwarding the prop through a wrapper, as in `<Button cssOverrides={props.cssOverrides} />`, is allowed, because the original literal was generated where it was written.
- `cssOverrides={{ width: props.w }}` fails the build with the dynamic-value error.

### 5. README "Merging and overrides" section

The user asked for the session's explanation to go in the README. It uses `Button` and the merge table above, and covers the merge rule, conditions, shorthands, layers, why `cssOverrides` goes last, and decision 4. Slice 3 writes it, and slice 4 adds the part on how the build finds override values.

## Current state

- No code changed. The feature is still at the requirements stage, and the UI → API → DB plan is unchanged.
- PRD #17 was updated in place with these decisions:
  - seven new user stories, renumbered to 90
  - plainer wording for the `cssOverrides` story, plus stories for forwarding and for a dynamic `cssOverrides` value
  - the README "Merging and overrides" section
  - the shorthand table module
  - the merge and depth-sort rules
  - slice 3's scope
  - new tests
  - a manual check for the loading button
  - notes on StyleX's modes
- No new enhancement issues, no `CONTEXT.md` changes, and no ADRs.

## Next steps

1. Break PRD #17 into issues, one per slice.
2. When slice 3 is built, check each hand-written table entry against MDN's page for that shorthand.

## References

- PRD: https://github.com/SamuelEarl/backops-solidjs/issues/17
- StyleX `styleResolution` setting: https://stylexjs.com/docs/api/configuration/babel-plugin/
- StyleX `application-order.js`: https://github.com/facebook/stylex/blob/main/packages/%40stylexjs/babel-plugin/src/shared/preprocess-rules/application-order.js
- StyleX `property-specificity.js`: https://github.com/facebook/stylex/blob/main/packages/%40stylexjs/babel-plugin/src/shared/preprocess-rules/property-specificity.js

# Session 4 (17 Oct 2026)

## Goal

Simplify the `css()` API while building #31 (slice 3, last argument wins).

## Why

The #31 review found that `ClassNames` arguments couldn't take part in the merge. A class string doesn't say which property or condition it sets, so `css(css({ color: "red" }), { color: "blue" })` kept both classes. The user also found the `base` key confusing, because `cssOverrides` never used it, so a style object had two shapes.

## Decisions

1. **`css()` accepts only style objects and falsy values.** `css()` skips `false`, `null`, and `undefined` arguments, so `props.hollow && hollowStyles` works. A `css()` result or other string isn't a valid argument, and the types reject it.
2. **No `base` key.** Default-state styles are top-level keys, the same as in `cssOverrides`. `StyleObject` is `CSSProperties` plus the `_` and `@` keys. Button's shared styles moved from `btnStyles.base` to `btnBaseStyles`.
3. **The merge follows JavaScript spread rules, one level deep.** A top-level CSS property from a later argument replaces the earlier value. The merge spreads a `_` or `@` object into the earlier one, so overriding `_hover.outlineColor` keeps the other `_hover` properties. Conditions hold only CSS properties, so one level is enough. Each condition and property is one key path in the merged object, so the result matches session 2's per-key merge.

   ```ts
   css(
     { backgroundColor: "black", _hover: { outlineColor: "black", boxShadow: "none" } },
     { backgroundColor: "red", _hover: { outlineColor: "red" } },
   )
   // merges to { backgroundColor: "red", _hover: { outlineColor: "red", boxShadow: "none" } }
   ```

4. **The merge skips a later `undefined` or `null`.** It means "don't override", at the top level and inside a condition. `css({ color: "red" }, { color: undefined })` returns `color_[red]`.
5. **The `ClassNames` brand stays as the return type of `css()`.** A plain string still can't be passed where a `css()` result is expected, such as a component's `class` prop.
6. **This change is part of #31.** The style recognition rule from session 2 (CSS property keys or `_` and `@` keys) moved into today's `element-styles.ts` walk, because the walk found styles by their `base` key. #33 later moves the walk to the style-module glob.

Session 3's shorthand handling still applies. #32 adds it inside the same merge loop: before a shorthand is set at one level, the merge deletes the longhands it covers at that level.
