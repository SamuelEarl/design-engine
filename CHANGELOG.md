# @thega/design-engine

## 0.2.0

### Minor Changes

- 8e0978d: **Breaking:** `design-engine.config.ts` is now required, and its three fields have no defaults. The new `dsngn init` command writes it.
  
  ```ts
  // design-engine.config.ts
  import { defineConfig } from "@thega/design-engine";
  
  export default defineConfig({
    imports: "relative",                       // or "alias"
    designEngineDirectory: "src/design-engine",
    componentsDirectory: "src/components",
  });
  ```
  
  - `imports` is how the components that `dsngn copy` copies import the app's folders. `"relative"` gives relative paths, such as `"../../design-engine"` and `"../types"`. `"alias"` gives the `@` alias in `compilerOptions.paths` in the app's `tsconfig.json` that resolves to each folder, such as `"@/design-engine"` and `"@/components/types"`. So an app no longer needs the `@` alias to use the Design Engine Components.
  - `designEngineDirectory` is the Design Engine folder, as before.
  - `componentsDirectory` is the folder `dsngn copy` copies the components into, with their `index.tsx` barrel, in place of the fixed `src/components`. It must be inside the app, and not the same folder as `designEngineDirectory`.
  - Both folders are always paths relative to the app root, with no leading slash and no alias, such as `"src/design-engine"` and `"src/components"`. A value that starts with `@`, such as `"@/components"`, fails in the build and in `dsngn`: only `imports` decides whether the copies import the folders through aliases.
  - `pnpm exec dsngn init` asks for the three fields in a terminal, with the defaults `relative`, `src/design-engine` and `src/components`. Without a terminal, give them as flags: `pnpm exec dsngn init --imports relative --design-engine-directory src/design-engine --components-directory src/components`. It never overwrites an existing config.
  - `dsngn diff` compares the app's copy with the master copy as `dsngn copy` would write it, so the rewritten import lines never show up as differences.
  
  What breaks:
  
  - The Vite plugin fails the build when the app has no `design-engine.config.ts`. It no longer falls back to `src/design-engine`.
  - `dsngn copy` and `dsngn diff` fail with every target when the app has no config.
  - A config without `imports` or `componentsDirectory`, such as the one earlier versions of `dsngn copy templates` wrote, fails in the build and in `dsngn`.
  - `dsngn copy templates` no longer writes the config. Run `pnpm exec dsngn init` first.
  
  To keep an app's existing copies as they are, add both fields to its config. The master copy imports `@/design-engine` and `@/components/...`, so an app with the `@` alias for `src/` keeps those imports with `"alias"`:
  
  ```ts
  // design-engine.config.ts
  import { defineConfig } from "@thega/design-engine";
  
  export default defineConfig({
    imports: "alias",
    designEngineDirectory: "src/design-engine",
    componentsDirectory: "src/components",
  });
  ```
  
  Then check that the app's copies match the master copy:
  
  ```sh
  pnpm exec dsngn diff components
  ```

### Patch Changes

- 0fd8d05: In a server-rendered app, the server now gets the new class list when a save adds a class. Before, the dev server kept the server's old copy of the virtual module, so the server's `css()` threw "has no rule in the generated stylesheet" for the new class and the page failed to render until the dev server restarted.
  
  While the last dev build of `generated.css` failed, the server still takes the update, with the last good class list, so a page reload gets the same code from the server and the browser. The `virtual:design-engine` module now also exports `buildError`, the last dev build's error message or `null`, and when a class has no rule because that build failed, `css()`'s error says so and shows the build error, in place of "has no rule in the generated stylesheet".
- 67a619b: The theme template has a `breakpoints` token, which holds the breakpoint widths, and its breakpoint aliases are built from it. A style can use a width that matches a breakpoint, such as `"@lg": { maxWidth: theme.breakpoints.lg }`, and a breakpoint's width changes in one place. The Modal uses it: from `@lg` up, its maximum width is `theme.breakpoints.lg` (1024px) instead of `"1023px"`.
  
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

## 0.1.1

### Patch Changes

- f02aadd: The class-name encoding error now asks you to report the bug at https://github.com/SamuelEarl/design-engine/issues, not in the old BackOps repository.
- 6b170c5: An app linked to a local clone of design-engine now runs with Vite's default config loader, so it no longer needs the deprecated `--configLoader runner` flag. Linking needs Node 22.18 or later, which runs the clone's TypeScript source directly. The published JavaScript is unchanged; its type files now import `.ts` names, which TypeScript resolves the same way.
- 7d52ede: The published types now include `virtual:design-engine`. In 0.1.0 an app's `tsc` failed on `import { classNames } from "virtual:design-engine"` with "Cannot find module 'virtual:design-engine'", because `dist/css.d.ts` didn't reference `dist/virtual-module.d.ts`. No change is needed in the app. If the app declared `virtual:design-engine` itself to work around this, remove that declaration: it now clashes with the package's.

## 0.1.0

### Minor Changes

- First release of `@thega/design-engine`: an atomic CSS engine with style objects in TypeScript and one stylesheet generated at build time.
  
  The package holds:
  
  - **The engine** (`@thega/design-engine`): `createCSS(theme)` returns the app's `css()`, which turns style objects into atomic class names. Theme values, `&` condition keys and the theme's `atRuleAliases` (`@md`, `@reducedMotion`, `@starting` and the rest) are all type-checked.
  - **The Vite plugin** (`@thega/design-engine/vite`): it scans the app's `css()` calls and style modules at build time, writes `generated.css`, and updates it with HMR in dev. A style it can't resolve at build time fails the build with an error that says how to fix it.
  - **The templates**: the app's own `index.ts`, theme, base styles, element styles, `preflight.css` and `main.css`. `pnpm exec dsngn copy templates` copies them into the app, and the app owns its copy.
  - **The Design Engine Components**: copy-paste Solid 2 components (buttons, checkboxes, field wrappers, inputs, links, modals, radio buttons and tables). Copy them with `pnpm exec dsngn copy <component>` or `pnpm exec dsngn copy components`.
  - **The `dsngn` CLI**: `copy` and `diff` for `templates`, `components` or a component name. `diff` shows how the app's copy differs from the master copy in the installed package.
  
  Install it with `pnpm add @thega/design-engine` (or `npm install @thega/design-engine`), then run `pnpm exec dsngn copy templates`. See the README.
  
  **Template changes since the BackOps copy.** An app that copied the templates or components before this release, from the BackOps workspace, has none of the changes below. Run `pnpm exec dsngn diff templates` and `pnpm exec dsngn diff components` (or `npx dsngn diff …` with npm) to see each one in the app's copy. To make a change by hand, paste the snippet.
  
  1. **Global table rules removed from `styles/base.ts`.**
  
     The `table`, `tr`, `th`, `td`, `.responsive-table` and `tbody tr:last-child` rules are gone from `base.ts`. The table components (`pnpm exec dsngn copy tables`) style tables now. An app that copied the old template keeps its table rules until it deletes them from its `base.ts` by hand.
  
  2. **Breaking: `atRuleAliases` replaces `mediaQueries` in `styles/theme.ts`.**
  
     The `theme.mediaQueries` object (`"@md": "768px"`) is gone. A style's `@` keys now come from `theme.atRuleAliases`, where each alias maps to a full `@media`, `@container`, `@supports` or `@starting-style` rule. Unknown `@` keys, raw at-rule keys and nested aliases fail the typecheck and the build. An old breakpoint value such as `"768px"` fails the build, and the error suggests the at-rule to write instead.
  
     Delete the `mediaQueries` object and its `mediaQueries,` entry in `theme`. Paste this in its place, and list `atRuleAliases,` in `theme`:
  
     ```ts
     // The "@" keys a style can use, each mapped to a full @media, @container, @supports, or @starting-style rule. Rules
     // come out in this order, so a later alias wins over an earlier one for the same property. Width aliases go from
     // narrowest to widest in one unit. See "Editing `atRuleAliases`" in the Design Engine README.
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
       // Starting values for an enter transition. Its rules come after every other rule and always win, wherever it is in
       // this list. It needs a transition on the same element.
       "@starting": "@starting-style",
     };
     ```
  
     Code that read `theme.mediaQueries["@xl"]` for `matchMedia` should strip the at-rule name:
  
     ```ts
     window.matchMedia(theme.atRuleAliases["@xl"].replace(/^@media\s+/, ""));
     ```
  
     In `index.ts`, the comment above `css` now reads:
  
     ```ts
     // The app's css(). Its style objects allow the "@" keys from the theme's atRuleAliases.
     ```
  
  3. **Breaking: condition keys need `&`, as in native CSS nesting.**
  
     A pseudo-state key now needs `&` in front: `":hover"` becomes `"&:hover"`. A bare key fails the typecheck and the build, and the build error says what to write. Selector keys and alias keys nest at any depth. Class names change: `:hover__outlineWidth_[4px]` becomes `&:hover__outlineWidth_[4px]`, and whitespace in a raw value becomes `_` instead of `-` (`padding_[0.25rem_0.75rem]`). See "Pseudo-states" and "Class name format" in the README.
  
     In `styles/elements.styles.ts`, add `&` to every condition key and to the lookups that read them:
  
     ```ts
     export const fieldStyles = {
       // …
       "&::placeholder": { color: colors.placeholderColor },
       "&:hover": {
         boxShadow: theme.boxShadows.surface,
       },
       "&:focus-visible": {
         backgroundColor: "transparent",
         outlineWidth: theme.outlines.outlineWidth,
         boxShadow: theme.boxShadows.surface,
       },
       "&:disabled": disabledStyles,
     } satisfies StyleObject;
  
     export const checkableStyles = {
       // …
       "&:where(label:hover *)": { boxShadow: fieldStyles["&:hover"].boxShadow },
       "&:focus-visible": { outlineWidth: fieldStyles["&:focus-visible"].outlineWidth },
       "&:disabled": { ...fieldStyles["&:disabled"], boxShadow: "none" },
     } satisfies StyleObject;
     ```
  
     The comment above `focusVisibleStyles` now says to use it as the value of a `"&:focus-visible"` key.
  
     In `styles/theme.ts`, the comment above `boxShadows` no longer asks for a fixed spacing in a string value, because the token lookup now ignores extra whitespace:
  
     ```ts
     // You can set each boxShadow to a boxShadow string or pass an array of boxShadow objects to the serializeBoxShadow function.
     // If you want to use the object syntax along with a single-layer boxShadow style, then you can set a single object inside the array.
     // A style that uses one of these values gets the token name in its class, such as "boxShadow_boxShadows-surface". That
     // holds for a hand-written copy of the value too, whatever its spacing.
     ```
  
     Every component's bare keys were changed to `&` keys too. In your own styles, replace each bare `":…"` key with `"&:…"`. The build lists every one it finds.
  
  4. **`animations` now comes after `keyframes` in `styles/theme.ts`.**
  
     Not breaking. This only reorders the code, and the generated CSS doesn't change. Move the `animations` object from above `keyframes` to below it, so each animation sits after the keyframe it runs:
  
     ```ts
     const keyframes = {
       // …unchanged
     } satisfies Keyframes;
  
     const animations = {
       "logo-spin": "logo-spin infinite 20s linear",
       "modal-in": "modal-in 200ms ease-out",
       // `forwards` keeps the modal hidden after the animation ends, until `close()` hides the dialog.
       "modal-out": "modal-out 150ms ease-in forwards",
       "backdrop-in": "backdrop-in 200ms ease-out",
       "backdrop-out": "backdrop-out 150ms ease-in forwards",
     };
     ```
  
     In the `theme` export, list `keyframes,` before `animations,`. An app that keeps the old order needs no change.
  
  5. **The reduced-motion rule in `css/preflight.css` stops animations only.**
  
     The rule no longer sets `transition-duration`. Its `!important` in the `reset` layer beat every atomic class, so a component couldn't use `@reducedMotion` to keep a gentle fade. Animations are still cut to one 0.01ms run. Transitions are now each component's job. Replace the comment and rule at the end of `preflight.css` with:
  
     ```css
     /*
     Turn off animations for people who ask for reduced motion in their OS settings.
     This file is in the `reset` layer, and an `!important` declaration in a lower layer beats a normal declaration in a
     higher layer, so this rule wins over the atomic classes. A 0.01ms duration, rather than none, still fires
     `animationend` events.
     Transitions are each component's job: give every transition an `@reducedMotion` style, such as
     `"@reducedMotion": { transition: "none" }` or a short opacity fade. Write it at the outer level, not inside a
     breakpoint, so it wins at every screen size.
     */
  
     @media (prefers-reduced-motion: reduce) {
     	*,
     	::before,
     	::after {
     		animation-duration: 0.01ms !important;
     		animation-iteration-count: 1 !important;
     		scroll-behavior: auto !important;
     	}
     }
     ```
  
     After this change, a transition plays for reduced-motion users unless its style turns it off. Add an `@reducedMotion` style next to each of your own transitions, at the outer level (not inside `@md` and the like):
  
     ```ts
     transition: "left 0.25s ease",
     "@reducedMotion": { transition: "none" },
     ```
  
     Every Design Engine Component with a transition now has one. Run `pnpm exec dsngn diff buttons checkboxes radio-buttons` to see them:
  
     - `Button.styles.ts`, in `btnBaseStyles`:
  
       ```ts
       transition: "outline-color 150ms ease",
       // Reduced-motion users get the outline color at once, without the fade.
       "@reducedMotion": { transition: "none" },
       ```
  
     - `Checkbox.tsx` and `RadioButton.tsx`, in `"&::before"`:
  
       ```ts
       transition: theme.transitions.transform,
       // Reduced-motion users get the mark at once, without the scale animation.
       "@reducedMotion": { transition: "none" },
       ```
  
     The Modal has animations only, not transitions, so the preflight rule still covers it and it is unchanged.
