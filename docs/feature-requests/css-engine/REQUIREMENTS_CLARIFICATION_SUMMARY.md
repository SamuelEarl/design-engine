# CSS engine requirements clarification summary

Source: `docs/feature-requests/css-engine/FEATURE_REQUEST.md`
Engine: `apps/admin/src/css-engine`
Date: 2026-10-13

## Problem

The CSS engine has three gaps the feature request asks to close.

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
- **Switching.** `prefers-color-scheme` follows the OS. A toggle saves an override and sets `<html data-theme="...">`. An inline script in `index.html` applies it before first paint to avoid a flash of the wrong theme. `color-scheme` makes native controls and scrollbars match.
- **Theme file shape across design systems.** Panda, Chakra v3, and StyleX `defineVars` put light and dark values side by side per token. GitHub Primer, Material 3, Radix Colors, and shadcn/Tailwind setups use separate objects or blocks per mode. Separate objects scale better past two themes.

## Decisions

### 1. Validation: TypeScript types plus a build-time check

- `csstype` types `css()` arguments in the editor. It catches unknown keys and non-string values.
- The `css-tree` lexer validates every resolved declaration and every selector in the Vite plugin, and the build fails on any error.
- A dev-only runtime check in `css()` runs the same validation on inline `css()` calls. The plugin can't see those calls until source scanning (TODOS item 2) exists.
- No ESLint plugin in this feature. A linter may come later, only for policy rules such as requiring theme tokens.

Rejected: types plus a linter only, because a linter can't see resolved theme values. Also rejected: building a linter from the start.

### 2. Standard CSS property names only

- Delete `propertyAliases` and `propertyExpansions` from `mappings.ts`.
- Replace `padding/margin: { v, h }` with `paddingBlock`, `paddingInline`, `marginBlock`, and `marginInline`. These are standard CSS that all browsers support, and csstype and css-tree already know them. Note that `*Inline` follows writing direction, so start and end swap in right-to-left text.
- Engine-specific keys that remain and need custom types: `base`, `_`-prefixed pseudo-states, `@`-prefixed breakpoints, and `&` selectors in `global.ts`.

### 3. Values accept any valid CSS string

Types require `string`, and css-tree checks validity. Raw values like `"100%"` or `"#282c34"` are allowed. Using theme tokens stays a convention. Rejected: tokens-only typing, because composite strings and `calc()` would all need an escape-hatch wrapper.

### 4. Light/dark: palette plus semantic tokens as CSS variables, with a light/dark/system toggle

- The palette is shared across modes. Semantic tokens change per mode.
- The plugin emits `:root` variables for light, a `[data-theme="dark"]` block, and a `@media (prefers-color-scheme: dark)` block for System.
- In style objects, semantic tokens resolve to `var(--colors-<name>)`. Class names stay the same across modes, for example `backgroundColor_canvas` with `background-color: var(--colors-canvas)`.
- An inline script in `index.html` applies the saved choice before first paint. `color-scheme` is set per mode.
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

Trade-off: a token's light and dark values sit in two places, so comparing contrast means checking both. A build-time contrast check can cover this later.

### 6. Toggle UI: icon button in the nav bar with a Light / Dark / System menu

- The icon shows the current mode (sun, moon, or monitor). Clicking it opens a menu with three options.
- Signed-in only, in `LayoutRoot`'s `<nav>`.
- `AuthShell` has no toggle. It follows the saved mode, or the OS mode if nothing is saved, because the pre-paint script runs on every page.

Rejected: a cycle button (users can't see the options), a toggle on the login screen too, and a settings page (none exists).

### 7. Persistence: localStorage now, account later

- **This feature (UI slice):** the choice is saved in `localStorage`, and the pre-paint script reads it. No API or DB work. Stub seam: `localStorage` stands in for the User record. A new device starts on System.
- **Later API + DB slice:** save the choice on the User record and sync it across devices. `localStorage` stays as the pre-paint cache. The rule for when the account value and the local value disagree is settled in that slice.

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

The full syntax is documented in the "Fonts" section of `apps/admin/src/css-engine/README.md`.

### 9. No default monospace font

- Remove `Courier Prime`.
- `fontFamilies.monospace` is optional. Developers who customize `theme.ts` in their own deployment add one by declaring it in `fontFaces`.
- `global.ts` sets `fontFamily` on `pre` and `code` only when `fontFamilies.monospace` exists. Otherwise the browser's built-in monospace font applies.

### 10. The dev runtime check throws

When `css()` finds an invalid key, value, or selector in dev, it throws an error naming the property, the value, and css-tree's reason. Vite's error overlay shows it. The check and css-tree are removed from production builds through `import.meta.env.DEV`.

## Slices

Build in this order. Each slice can merge on its own, and each later slice is checked by the earlier ones.

1. **Standard keys and types.** Add `csstype` as a direct devDependency. Type `css()`, `cssOverrides`, `global.ts`, and `element-styles.ts` with csstype `Properties<string>` plus the engine keys, with values limited to `string`. Delete `propertyAliases` and `propertyExpansions`. Switch to `paddingBlock`, `paddingInline`, `marginBlock`, and `marginInline`. Update the README sections on aliases, expansions, and `{ v, h }`.
2. **Validation.** Add `css-tree`. Validate every resolved declaration and selector in `vite-plugin.ts` `buildAllCSS()` and fail the build. Run the same check inside `css()` behind `import.meta.env.DEV`, and throw.
3. **Fonts.** Add `fontFaces` to `theme.ts` (latin and latin-ext). Generate `@font-face` rules in `engine.ts` and `vite-plugin.ts`. Add the font-stack check. Remove the Fontsource import from `App.tsx`. Make `monospace` optional in `global.ts`.
4. **Palette and semantic split.** Split `theme.ts` colors into `palette` and a `light` semantic object. The plugin emits `:root` variables, and semantic tokens resolve to `var(--colors-<name>)`. Update `buildTokenMap()` in `engine.ts` so those values map to short class names. Repoint `primary` and `secondary` by role. The UI should look unchanged.
5. **Dark mode and toggle.** Add `dark: typeof light`. The plugin emits the `[data-theme="dark"]` and `@media (prefers-color-scheme: dark)` blocks plus `color-scheme`. Add the nav bar icon button and Light/Dark/System menu in `LayoutRoot`. Save the choice in `localStorage`, and add the pre-paint inline script to `index.html`.

## Out of scope

- Source scanning of inline `css()` calls (TODOS item 2)
- A `cva()` equivalent for variants
- Migrating `Button.tsx`, `Card.tsx`, and `AuthShell.tsx` off Panda
- An ESLint plugin
- Saving the theme preference on the User record
- A build-time contrast check

## Verification

- **Slice 1:** `pnpm --filter @headless-horseman/admin typecheck` fails on `backgroundColr` and on an object value like `theme.colors.pageColors`, and passes on the migrated code.
- **Slice 2:** `pnpm build` fails on `width: "10pxx"` in `global.ts` and on a malformed selector. In `pnpm dev`, an invalid inline `css()` value shows Vite's error overlay. Vitest unit tests cover the validator.
- **Slice 3:** the built `dist` folder contains hashed `.woff2` files and `@font-face` rules. DevTools Network shows Inter loading. A `fontFamilies` name with no `fontFaces` entry fails the build.
- **Slice 4:** `generated.css` contains `:root` variables, and classes like `backgroundColor_canvas` use `var(--colors-canvas)`. The UI looks unchanged.
- **Slice 5:** the toggle switches modes in the browser. A reload keeps the choice with no flash. System follows the OS setting. The login screen follows the saved mode.

## Domain docs

No `CONTEXT.md` changes. Every resolved term is a CSS engine detail, not domain language. No ADRs. None of the decisions met all three criteria (hard to reverse, surprising without context, and the result of a real trade-off).
