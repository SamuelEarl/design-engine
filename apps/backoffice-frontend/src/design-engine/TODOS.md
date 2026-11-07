# Design Engine TODOs

**I need to do a code review of the Design Engine. (I can ask Claude Code in plan mode, "Are there any other issues with the Design Engine?")**

## Goal

Replace Panda CSS with a hand-rolled atomic Design Engine. The engine will own class name generation, CSS rule injection, and the variant/recipe system.

## Current state

The runtime engine is working (`css.ts` + `engine.ts`). It accepts style objects, flattens nested keys, generates atomic class names, and injects rules into a `<style>` element at runtime. `Input.tsx` is migrated. `Button.tsx`, `Card.tsx` and `AuthShell.tsx` still use Panda.

The Vite plugin (`vite-plugin.ts`) generates `generated.css` at build time and regenerates it whenever any `.ts` or `.tsx` file changes during dev. `App.tsx` imports `generated.css`, so Vite serves it as a `<link>` tag and sends a CSS-only HMR update whenever the file changes on disk — no page reload required.

**What the static CSS file contains today:** base selector rules from `base.ts` (body font, background, typography, scrollbar styles, table styles, etc.) and atomic rules for every style in the style modules, such as `elements.styles.ts`. Those rules set field colors, border, outline, padding, and pseudo-states. These cover SSR styles and the shared component tokens.

**Known HMR limitation — inline `css()` calls in root-level components:** `App.tsx` uses `css({...})` inline with literal values (hardcoded hex colors for the nav bar, link styles, etc.). These calls run at runtime in the browser, not at build time, so they are not present in `generated.css`. When you edit one of those inline style objects, the following happens:

1. Vite detects the `.tsx` file change and the plugin regenerates `generated.css`. Because the inline `css()` values are not part of `base.ts` or `elements.*`, the generated file content does not change. Vite compares the old and new file content — they are identical — and sends no HMR update.
2. Even if Vite did send a module update for `App.tsx`, SolidJS's Vite plugin cannot safely re-execute the root component in place. Re-mounting the root would tear down the entire app and lose all reactive state. So the module is replaced but the running component tree is never re-run. The `css()` call never fires again, and the class attribute on the existing DOM element does not change.
3. The style change is invisible in the browser until you do a full manual reload.

Leaf components like `Input.tsx` do not have this problem because Vite can re-mount them in isolation without disrupting the rest of the app.

**Why source scanning is the fix:** if the plugin reads every `.tsx` file at build time, finds all `css({...})` call arguments, evaluates the style objects (resolving `theme.*` references against the live imported values), and writes the resulting CSS rules into `generated.css`, then any change to an inline style object causes the generated file content to change, and Vite sends a real CSS-only HMR update. The browser receives the new `.css` file and applies it immediately — no re-mount of any component required, root or otherwise. See item 2 below.

## Next phase: build-time static CSS + HMR

Right now the engine injects styles at runtime. Panda generates a static `.css` file at build time and Vite serves it — no JS overhead, cacheable, no flash of unstyled content. This phase replicates that behavior.

### What needs to happen

**1. Vite plugin**

Write a Vite plugin that runs the class-name and CSS-rule generation logic (same algorithm as `css.ts`) in Node.js instead of the browser, and outputs a static `.css` file. The plugin hooks into:
- `buildStart` / `transform` — scan source files, extract `css()` calls, generate CSS, write the output file
- `configureServer` — watch source files and theme files during dev; when they change, regenerate the CSS and send an HMR update via `server.ws.send({ type: 'full-reload' })` or a CSS-only update

  **HMR stale-rule caveat:** if using a CSS-only update, the plugin must replace the entire file content on each change, not append to it. The runtime engine appends rules to a `<style>` element and never removes them — deleting a style from source leaves its rule in the DOM until the next full reload. A static CSS file avoids this because it is written from scratch on every change.

**2. Source scanning** ← required to fully fix the inline `css()` HMR limitation described above

The plugin already imports `theme.ts` and evaluates it in Node at startup, so the theme values are available at build time. What it does not yet do is scan component source files for inline `css({...})` calls to extract their style objects.

The challenge: a call like `css({ backgroundColor: "#282c34", padding: "1rem" })` has literal values that are known at parse time, but a call like `css({ color: theme.canvas.fonts.colors.body })` references imported bindings that need to be resolved. A static regex or AST walk can extract the argument text; evaluating it requires either:

- A sandboxed `eval()` with the theme bindings in scope, or
- Transforming the source file with esbuild/rollup, importing the result as a module, and intercepting the `css()` calls by temporarily swapping the function with a recorder.

The simplest starting point: use `vite.ssrLoadModule()` inside the plugin to load each component file in Vite's SSR module runner, which already resolves imports against the real `theme.ts` values. Wrap `css()` with a recorder before the module executes, collect every call's arguments, then restore the original. This approach handles all import patterns without a custom evaluator.

**3. Pseudo-states**

`_hover`, `_focus`, `_disabled` keys in theme objects need to become CSS pseudo-class rules. The class name format for these is not yet decided. Panda uses `_hover` as a condition key that maps to `&:hover { ... }`. A simple approach: detect keys starting with `_`, strip the underscore, use the rest as the pseudo-class.

Example: `{ _hover: { outlineWidth: "1px" } }` → `.hover__outlineWidth_borders-borderWidth:hover { outline-width: 1px }`

**4. Variant/recipe system**

`Button.tsx` uses Panda's `cva`-style variant patterns. Once Panda is removed, a `cva()` equivalent is needed. This is a separate utility from `css()` — it takes a base style object and a variants map, and returns a function that resolves to a class name string given a set of variant props.

**5. `cx()` and `cssOverrides`**

Components in this project do not accept a raw `class` prop from callers. All style overrides flow through the Design Engine via a `cssOverrides` prop, which passes additional style properties into `css()` before class names are generated:

```tsx
// Inside Input.tsx — the component merges overrides before generating classes:
<input class={css(theme.elements.fields, props.cssOverrides)} />

// Caller — passes style properties, not class strings:
<Input cssOverrides={{ backgroundColor: colors.zinc[50] }} />
```

Because raw class strings never need to be combined with engine-generated classes, `cx()` is not needed. SolidJS v2's `class` prop already handles conditional and composed class names natively — it accepts strings, objects, and nested arrays, and skips falsy values:

```tsx
// Object form — Solid adds/removes only the affected tokens, no string rebuilding:
<div class={{
  [css({ color: colors.primary.base })]: isActive(),
  [css({ color: colors.zinc[500] })]: !isActive(),
}} />

// Array form — falsy entries (false, null, undefined) are skipped automatically:
<div class={[
  css(theme.elements.fields.base),
  props.disabled && css(theme.elements.fields._disabled),
]} />
```

The SolidJS v2 docs say: "Put conditional names in an object instead of constructing a string with concatenation, `filter(Boolean)`, or `join`. Solid can then add and remove the affected class tokens directly." String concatenation and `.filter().join()` patterns are explicitly discouraged.

`cx()` is therefore unnecessary — both for combining engine-generated classes (use `css()` with multiple args or the native array form) and for conditional logic (use the native object/array form).

**If a raw `class` prop is ever needed in the future:** some use cases genuinely require combining engine-generated class strings with external ones — integrating a third-party component, passing a layout class from a parent, or accepting Panda/Tailwind classes during a migration. If that need arises, pass the external string alongside engine output using the native array form:

```tsx
interface InputProps {
  cssOverrides?: Record<string, unknown>;
  class?: string; // escape hatch for external class strings
}

// Inside Input.tsx:
<input class={[css(theme.elements.fields, props.cssOverrides), props.class]} />
```

SolidJS v2 handles the array form natively, so no `cx()` helper is needed even then.

**6. Token references (resolved)**

`mixins.ts` has been deleted. The `disabled` object in `theme.ts` is its replacement.

**7. Migrate remaining components**

Once the above is in place, migrate `Button.tsx`, `Card.tsx`, and `AuthShell.tsx` off Panda. This includes replacing `css()` and `cx()` imports and rewriting any variant/recipe logic.

**8. Research specificity handling**

Two approaches worth studying before deciding how the custom engine handles specificity:

- **Panda / `@layer`:** Panda wraps generated CSS in `@layer` rules. Layered styles have lower specificity than un-layered styles, so user overrides always win regardless of selector order. Panda uses layers named `reset`, `base`, `tokens`, `recipes`, and `utilities`.
- **StyleX:** Meta's StyleX takes a different approach — it uses atomic class names and a deterministic merge function (`stylex()`) to resolve conflicts at the call site rather than relying on cascade order or specificity rules. The last property passed to the merge wins, with no reliance on `@layer` or selector specificity.

Decide which model fits the custom engine before the build-time phase begins.

**9. Add tests for the Design Engine**

The engine has no tests yet. Good candidates:

- `toClassName()` — token map lookups, raw value fallback, pseudo separator format
- `flattenEntries()` — string values pass through, object values throw
- `generateAtomicRules()` — base styles, pseudo-state styles, media query styles, full rule output
- `collectBaseRules()` — selector rules, `&` parent substitution, nested selectors
- `buildTokenMap()` — first-write-wins semantics, colors win over longer canvas/elements paths

`engine.ts` has no DOM dependencies, so tests can run in Node without jsdom. `css.ts` uses `document` and the `injected` set, so tests for the injection layer still need jsdom. Vitest with jsdom is already configured in `vitest.config.ts`.

**10. Remove Panda** (done)

Removed `panda.config.ts`, the generated `~/styled-system/` directory, the `@pandacss/*` packages, and the `panda codegen` step in `Dockerfile.dev`.

## Files to know

- `apps/backoffice-frontend/src/design-engine/css.ts` — the runtime engine; the build-time plugin reuses its generation logic
- `apps/backoffice-frontend/src/design-engine/styles/theme.ts` — source of all design values; must be importable in the Vite plugin context
- `apps/backoffice-frontend/src/components/buttons/Button.tsx` — most complex migration; uses variants and `_disabled` conditions
- `vite.config.ts` (root or backoffice-frontend app) — where the new plugin gets registered


## Additional TODO Items

* `cssOverrides` prop that will be passed as the second param to the css() function (or maybe a third param or even later?).
* UPDATE: Vite use LightningCSS already, so I don't need to incorporate `autoprefixer` into Design Engine. Awesome!
    * Incorporate `autoprefixer` (or an equivalent). See what other PostCSS plugins I should incorporate. Or maybe I could use LightningCSS instead of PostCSS.
    * Is there a way to tie PostCSS (or LightningCSS) into my Design Engine so I can take advantage of the plugins?
* Shorthand vs. Longhand Resolution: StyleX understands CSS properties. If you merge a generic style like margin with a specific one like marginTop, StyleX always ensures the more specific property wins (marginTop), regardless of what order you wrote them in.
* Read the notes above the `boxShadow` definitions in `theme.ts`. Should I update the logic for class name generation so `boxShadow` classes are generated correctly no matter what order the values are passed in the string format?
* How comprehensive is the CSS support in Design Engine? In other words, what other selectors or at-rules do I need to add support for? Can we have a separate file (maybe called `expansions.ts`) where a developer can list additional selectors, at-rules, etc that should be supported? Or, even better, would the `csstype` package help to ensure that all standard CSS features are supported in Design Engine?
    * `csstype` generates its types from MDN's CSS data. That gives you editor autocomplete and type errors for property names and keyword values that aren't standard CSS. It doesn't check browser support, so a standard property that some browsers lack still type-checks. The README also uses its `AtRule.FontFace` type to catch typos in `@font-face` descriptor keys.
* I want to do an audit to compare the feature set and CSS support of Design Engine to Panda and StyleX. What other features does Design Engine need to add support for so this is a comprehensive CSS framework?
