# CSS Engine TODOs

## Goal

Replace Panda CSS with a hand-rolled atomic CSS engine. The engine will own class name generation, CSS rule injection, and the variant/recipe system.

## Current state

The runtime engine is working (`css.ts`). It accepts style objects, flattens nested keys, generates atomic class names, and injects rules into a `<style>` element at runtime. `Input.tsx` is migrated. `Button.tsx`, `Card.tsx`, `AuthShell.tsx`, and `Counter.tsx` still use Panda.

**Known HMR limitation:** style changes in `App.tsx` (the root component) do not reflect in the browser without a manual refresh. SolidJS's Vite plugin cannot safely re-mount the root component in place — it would tear down the entire app and lose state — so the module is replaced but the running component tree is never re-executed. `css()` calls in root-level components never re-evaluate, and class attributes on existing DOM elements do not update. Leaf components like `Input.tsx` hot-reload correctly because they can be re-mounted in isolation. This limitation goes away with the build-time static CSS file, where the browser receives a fresh CSS file regardless of which component owns the styles.

## Next phase: build-time static CSS + HMR

Right now the engine injects styles at runtime. Panda generates a static `.css` file at build time and Vite serves it — no JS overhead, cacheable, no flash of unstyled content. This phase replicates that behavior.

### What needs to happen

**1. Vite plugin**

Write a Vite plugin that runs the class-name and CSS-rule generation logic (same algorithm as `css.ts`) in Node.js instead of the browser, and outputs a static `.css` file. The plugin hooks into:
- `buildStart` / `transform` — scan source files, extract `css()` calls, generate CSS, write the output file
- `configureServer` — watch source files and theme files during dev; when they change, regenerate the CSS and send an HMR update via `server.ws.send({ type: 'full-reload' })` or a CSS-only update

  **HMR stale-rule caveat:** if using a CSS-only update, the plugin must replace the entire file content on each change, not append to it. The runtime engine appends rules to a `<style>` element and never removes them — deleting a style from source leaves its rule in the DOM until the next full reload. A static CSS file avoids this because it is written from scratch on every change.

**2. Source scanning**

The plugin needs to find every `css(...)` call and evaluate the style objects. The values come from `theme.ts` (oklch strings, size values), so the plugin must import and evaluate `theme.ts` at build time — not parse it as a string. The simplest approach: use Vite's own module runner to load `theme.ts` inside the plugin, then call the generation logic against the resolved values.

**3. Pseudo-states**

`_hover`, `_focus`, `_disabled` keys in theme objects need to become CSS pseudo-class rules. The class name format for these is not yet decided. Panda uses `_hover` as a condition key that maps to `&:hover { ... }`. A simple approach: detect keys starting with `_`, strip the underscore, use the rest as the pseudo-class.

Example: `{ _hover: { ol: { width: "1px" } } }` → `.ol-width-1px\:hover:hover { outline-width: 1px }`

**4. Variant/recipe system**

`Button.tsx` uses Panda's `cva`-style variant patterns. Once Panda is removed, a `cva()` equivalent is needed. This is a separate utility from `css()` — it takes a base style object and a variants map, and returns a function that resolves to a class name string given a set of variant props.

**5. `cx()` replacement**

Trivial — just `(...classes: (string | undefined | false)[]) => classes.filter(Boolean).join(" ")`. Can live in `css.ts` or a separate file.

**6. Token references**

`apps/admin/src/styles/mixins.ts` uses Panda token syntax (`{colors.fields.background.disabled}`). These will stop working once Panda is removed. Either rewrite `mixins.ts` to use direct `theme.ts` values, or build a token resolver that maps `{...}` references to their resolved values at build time.

**7. Migrate remaining components**

Once the above is in place, migrate `Button.tsx`, `Card.tsx`, `AuthShell.tsx`, and `Counter.tsx` off Panda. This includes replacing `css()` and `cx()` imports and rewriting any variant/recipe logic.

**8. Research specificity handling**

Two approaches worth studying before deciding how the custom engine handles specificity:

- **Panda / `@layer`:** Panda wraps generated CSS in `@layer` rules. Layered styles have lower specificity than un-layered styles, so user overrides always win regardless of selector order. Panda uses layers named `reset`, `base`, `tokens`, `recipes`, and `utilities`.
- **StyleX:** Meta's StyleX takes a different approach — it uses atomic class names and a deterministic merge function (`stylex()`) to resolve conflicts at the call site rather than relying on cascade order or specificity rules. The last property passed to the merge wins, with no reliance on `@layer` or selector specificity.

Decide which model fits the custom engine before the build-time phase begins.

**9. Add tests for the CSS engine**

The engine has no tests yet. Good candidates:

- `toClassName()` — token map lookups, raw value fallback, pseudo separator format
- `flattenEntries()` — nested key flattening, expansion keys (`padding-x` → two entries)
- `processStyleObj()` — base styles, pseudo-state styles, full `css()` output string
- `buildTokenMap()` — correct reverse mapping for colors and sizes
- The injected CSS rule text for a known input (selector format, property name, value)

The engine uses `document` and `CSS.escape()`, so tests will need jsdom or a similar DOM environment. Vitest with jsdom is already used elsewhere in the project.

**10. Remove Panda**

Once all components are migrated, remove `@pandacss/dev` and the generated `~/styled-system/` directory, and delete `panda.config.ts`.

## Files to know

- `apps/admin/src/styles/css.ts` — the runtime engine; the build-time plugin reuses its generation logic
- `apps/admin/src/styles/theme.ts` — source of all design values; must be importable in the Vite plugin context
- `apps/admin/src/styles/mixins.ts` — uses Panda token syntax; needs rewriting before Panda is removed
- `apps/admin/src/components/buttons/Button.tsx` — most complex migration; uses variants and `_disabled` conditions
- `vite.config.ts` (root or admin app) — where the new plugin gets registered


## Additional TODO Items

* `cssOverrides` prop that will be passed as the second param to the css() function (or maybe a third param or even later?).
* I need to add support for media queries and determine how I want to include those. I like the `@md` syntax, but I will have to wrap the key in quotes, like this: `"@md"`.
* Incorporate autoprefixer (or an equivalent). See what other PostCSS plugins I should incorporate from my `postcss.config.ts` files. Or maybe I could use LightningCSS instead of PostCSS.
* Is there a way to tie PostCSS (or LightningCSS) into my CSS Engine so I can take advantage of the plugins?
* Shorthand vs. Longhand Resolution: StyleX understands CSS properties. If you merge a generic style like margin with a specific one like marginTop, StyleX always ensures the more specific property wins (marginTop), regardless of what order you wrote them in.
