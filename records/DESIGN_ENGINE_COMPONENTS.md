# Design Engine Components

Copy-paste Solid components, styled with the [Design Engine](../README.md).

The Design Engine Components are not a component library you install and import. The `dsngn` CLI copies them into your app. Once a component is copied, the copy is yours: edit it however you like. The package never updates or overwrites your copies. To bring in later fixes, you compare your copies with the current master copy and merge what you want by hand.

## The app owns the copy

- Components live in your app's components folder, one folder per component, such as `src/components/buttons/`. The folder is `componentsDirectory` in `design-engine.config.ts` (see [Configuration](../README.md#configuration)).
- Each folder comes with the component's docs (such as `BUTTONS.md`), so they travel with the code. The components' tests stay in the master copy and aren't copied.
- Change your copies freely. `dsngn copy` never overwrites a file your app already has, unless you pass `--force`.
- Never `import` the master copy from `@thega/design-engine`. The package has no exports for the components, on purpose: it holds a snapshot of them for its release only so `dsngn copy` can copy them.
- Copied components import your app's Design Engine folder, so your app's own theme applies to them. `dsngn copy` writes their `@/design-engine` and `@/components/...` imports as `imports` in `design-engine.config.ts` says: by relative paths for `"relative"`, such as `"../../design-engine"`, or through each folder's `@` alias for `"alias"`, such as `"@/design-engine"`. `dsngn diff` allows for this, so the import lines never show up as differences.

## Requirements

- Node 20.12 or newer.
- A Solid 2 app with the Design Engine set up. If it isn't set up yet, run this in the app root:
  ```sh
  pnpm exec dsngn init
  pnpm exec dsngn copy templates
  ```
  With npm: `npx dsngn init`, then `npx dsngn copy templates`.
- With `imports: "alias"` only, a `@` alias that points at the app's `src/` folder, in both `vite.config.ts` and `tsconfig.json` (see [The `@` alias](../README.md#the--alias)). `imports: "relative"` needs no alias.
- `solid-icons`, which some components use for their icons.

## Commands

Run the commands in the app root, next to `vite.config.ts`.

The commands are part of the `dsngn` CLI that comes with `@thega/design-engine`. They read `design-engine.config.ts`, which `pnpm exec dsngn init` writes. The grammar is `dsngn <copy|diff> <target...> [--force]`, where a target is `templates`, `components` or a component name. You can mix targets, such as `dsngn copy templates buttons`, and they run in the order given. An unknown component name makes `dsngn` exit with code 1 before it copies or compares anything. The message lists the component names.

With npm, use `npx dsngn` in place of `pnpm exec dsngn`.

### `copy <component...>`

```sh
pnpm exec dsngn copy <component>...
```

`copy` copies each named component into the components folder (`componentsDirectory`), with the components it depends on and the shared files it needs (such as `types.ts`). For example, `copy links` also copies `buttons/` and `types.ts`, because `ButtonLink` uses the button styles.

- It checks for the Design Engine first. If the app's `designEngineDirectory` doesn't exist, it writes nothing, exits with code 1 and prints:
  ```
  dsngn: the Design Engine folder "src/design-engine" doesn't exist, so no components were copied. The components import their styles from it.
  Run `pnpm exec dsngn copy templates` to copy the templates into it, then run `pnpm exec dsngn copy buttons` again.
  ```
- It keeps every file the app already has, even if the file differs from the master copy, and lists the kept files. So `copy links` after `copy buttons` copies only `links/`. To see how the kept files differ, run the `diff` command it prints.
- It re-exports the components from your barrel, `index.tsx` in the components folder (or `index.ts` if your app has that), so pages can import them from the folder. It adds an `export * from "./<folder>/<File>";` line for each component file (`.tsx`) of the named components and the components they depend on, and lists the lines it added. It creates the barrel if it's missing, skips a file the barrel already re-exports in any form, such as `export { Button } from "./buttons/Button";`, and never changes or removes your own lines.
- It checks the app's `package.json` for the npm packages the copied components import (their `packages` in `registry.json`), including the components copied as dependencies. A package counts as installed when the app's `package.json` lists it in `dependencies`, `devDependencies`, `peerDependencies` or `optionalDependencies`. In a pnpm workspace, a package the workspace root's `package.json` lists counts too, because the app can import it from there. dsngn finds the root by looking for `pnpm-workspace.yaml` in the folders above the app. Any other package gets a warning with the components that import it and the command that installs it in the app. The files are copied anyway, and the exit code stays 0. For example, `copy tables` in an app without `solid-icons` ends with:
  ```
  Warning: the copied components import npm packages that the app's package.json doesn't list:
    solid-icons, imported by tables
  Run `pnpm add solid-icons` in the app to install them.
  ```
  `copy components` checks the same way. `copy templates` doesn't check.

### `copy <component...> --force`

```sh
pnpm exec dsngn copy <component>... --force
```

`--force` overwrites the named components' own files with the master copy, and lists them. It still copies the components they depend on and the shared files when the app doesn't have them, but it keeps the ones the app has. So `copy links --force` overwrites `links/` and keeps your `buttons/` and `types.ts`.

### `copy components`

```sh
pnpm exec dsngn copy components
pnpm exec dsngn copy components --force
```

`copy components` copies every component and every shared file, and keeps the files the app already has. `copy components --force` overwrites them all with the master copy. It is the only command that overwrites the shared files, which other components may depend on.

### `diff <component...>` and `diff components`

```sh
pnpm exec dsngn diff <component>...
pnpm exec dsngn diff components
```

`diff` shows how the app's copies differ from the master copy in the package, as a unified diff per file, in the same format as `diff templates`. Lines starting with `-` are in your copy, and lines starting with `+` are in the master copy. Merge the changes you want by hand.

- `diff <component>` compares the component's own files and its shared files. It doesn't compare the components it depends on: name them too, or use `diff components`.
- `diff components` compares every component the app has, and skips the ones it doesn't have. It also compares every shared file the app has, even one none of its components use. It never compares the templates: use `diff templates` for those.
- A file in the master copy that your copy doesn't have is listed as `Missing:`. Files that only your app has are ignored.
- `diff` never writes anything. It exits with code 0 even when copies differ, so it can run as a warning step in CI. It exits with code 1 when you name a component the app doesn't have. The other named components' changes still print.
- The changes print to stdout, and error messages (such as a component the app doesn't have) to stderr, so `dsngn diff components > changes.diff` saves just the changes.

To pick up the latest fixes, update `@thega/design-engine` and run `diff components` again.

### From this repo

The master copy is in `components/`. A fix meant for every app goes there first, and then into each app by hand, with `diff` showing what changed.

In this repo, `bin/dsngn.js` runs the TypeScript source in `src/` through `tsx`, so it needs no build. Run it from the app's folder, with the path to this repo:

```sh
node <path-to-design-engine>/bin/dsngn.js diff components
```

The published package runs the compiled `dist/cli.js` instead. `pnpm build` compiles it, and `prepack` runs that before packing.

## `registry.json`

`registry.json` tells `dsngn copy` and `dsngn diff` what to copy and compare. Each component is keyed by its folder name. `templates` and `components` are reserved target names, so no component can have either name:

```json
{
  "components": {
    "links": {
      "files": ["links/ButtonLink.tsx", "links/LINKS.md", "links/Link.tsx"],
      "components": ["buttons"],
      "packages": ["@solidjs/web", "solid-js"],
      "sharedFiles": ["types.ts"]
    }
  }
}
```

- `files`: every file in the component's folder except its tests, including its docs, relative to `components/` here and to the components folder in an app.
- `components`: the other registry components it imports. `copy` copies them too, and the components they need in turn.
- `packages`: the npm packages its files import, by package name (`solid-icons` for `solid-icons/ri`). App aliases (`@/…`) and relative imports aren't listed. The app must have these packages installed: `copy` warns about any that neither its `package.json` nor its pnpm workspace root's lists.
- `sharedFiles`: loose files in `components/` that it imports, such as `types.ts` and `utils.ts`.

Test files (`*.test.ts`, `*.test.tsx`) are left out of the registry, so `copy` never copies them and `diff` never compares them. They aren't published in the npm package either. Fixtures that a component's tests share get a test file's name too, ending in `-test-helpers.test.ts`, so the same rules leave them out, and `playground/vite.config.ts` keeps Vitest from running them as tests.

`components/index.tsx`, the barrel the playground imports the components from, is also left out of the registry and the npm package: `dsngn copy` writes each app its own. Add a new component's exports to it.

`test/registry.test.ts` checks the registry against the master copy on disk. When you add a file to a component, or a component imports another component, a shared file or an npm package, update `registry.json` too, or that test fails.

## The master copy and the playground

The master copy is in `components/`. The playground in `playground/` shows every component without an app. It uses the master copies in place, with no copies of its own: its `design-engine.config.ts` sets `imports: "alias"`, its `@/components` alias points to `components/` and its `@/design-engine` alias to `templates/`. Its Vite plugin writes `generated.css` into `templates/css/`, where Git ignores it.

```bash
pnpm --filter ./playground dev        # the page, on port 4200
pnpm --filter ./playground test:unit  # the playground's and the components' tests
pnpm --filter ./playground typecheck  # the playground, the components and the templates
pnpm --filter ./playground build && pnpm --filter ./playground preview  # the built page, on port 5200
```

The playground is server-rendered, like the apps the components ship into: the server renders the page, and the browser hydrates it. So a component must not touch `document`, `window` or another browser API while it renders, only in an effect or an event handler, and it must render the same markup on the server and in the browser. `playground/src/Playground.ssr.test.ts` renders the page on the server and checks that every component's section is there. Hydration is checked in a browser: open the page from `dev` and from `preview`, use the components, and check that the console shows no hydration warnings or errors.

The components need Solid, so they're tested and typechecked in the playground, a private workspace package that brings Solid as its own dev dependency. At the root, `pnpm test:unit` and `pnpm typecheck` cover the engine, the CLI and the registry, but not the components. `pnpm-workspace.yaml` links the playground's Solid packages into the root `node_modules` (`publicHoistPattern`), so the components outside the playground can find them; the root `package.json` still doesn't list Solid.

## Components

Each component's folder has a Markdown file with usage examples and its props:

| Component | Folder | Docs |
| --- | --- | --- |
| `Button` | `buttons/` | [`BUTTONS.md`](../components/buttons/BUTTONS.md) |
| `Checkbox` | `checkboxes/` | [`CHECKBOXES.md`](../components/checkboxes/CHECKBOXES.md) |
| `FieldWrapper` | `field-wrappers/` | [`FIELD_WRAPPER.md`](../components/field-wrappers/FIELD_WRAPPER.md) |
| `TextInput`, `CurrencyInput` | `inputs/` | [`TEXT_INPUT.md`](../components/inputs/TEXT_INPUT.md), [`CURRENCY_INPUT.md`](../components/inputs/CURRENCY_INPUT.md) |
| `Link`, `ButtonLink` | `links/` | [`LINKS.md`](../components/links/LINKS.md) |
| `Modal` | `modals/` | [`MODALS.md`](../components/modals/MODALS.md) |
| `RadioButton` | `radio-buttons/` | [`RADIO_BUTTONS.md`](../components/radio-buttons/RADIO_BUTTONS.md) |
| `Table`, `DataTable` | `tables/` | [`TABLES.md`](../components/tables/TABLES.md) |
| `ThemePicker` | `theme-picker/` | [`THEME_PICKER.md`](../components/theme-picker/THEME_PICKER.md) |

## Styling with the Design Engine

Components are styled with the app's own Design Engine, in `src/design-engine/`. See the [Design Engine README](../README.md) for the full rules, including cascade layers and the order of pseudo-state and at-rule rules.

Import `css` and the theme from `@/design-engine`. Since this is Solid, the attribute is `class`, not `className`.

```tsx
import { css, elementStyles, theme, type StyleObject } from "@/design-engine";

const { colors, sizes, borders, fontFamilies } = theme;

// -------------------------
// Referencing your tokens:
// -------------------------
// Tokens are values on the theme object, not strings. A typo is a type error.
css({ borderRadius: borders.borderRadius })        // 5px
css({ fontFamily: fontFamilies.body })             // 'Inter Variable', sans-serif
css({ color: colors.textColor })                   // var(--colors-textColor), zinc 800 in light mode
css({ border: borders.surfaceInternalBorder })     // 1px solid var(--colors-surfaceInternalBorderColor)
css({ marginBottom: sizes[4] })                    // 1rem

// Values are strings. Write fontWeight: "600", not 600.
css({ fontWeight: "bold" })

// --------------------------------------------
// Conditions (hover, focus, disabled states):
// --------------------------------------------
// "&" keys nest like native CSS; see "Pseudo-states" in the Design Engine README.
css({
  backgroundColor: colors.canvasBackgroundColor,
  "&:hover": { boxShadow: theme.boxShadows.surface },
  "&:focus-visible": { backgroundColor: "transparent" },
  "&:disabled": elementStyles.disabledStyles,
})

// ------------------------------------------------------------------
// At-rule aliases (breakpoints go narrowest to widest, then the rest):
// ------------------------------------------------------------------
// "@" keys come from atRuleAliases in src/design-engine/styles/theme.ts: @sm, @md, @lg, @xl, @xxl,
// @reducedMotion, @containerSm, @supportGrid. A later alias wins over an earlier one.
// Write the small-screen value as a plain value, then override it at wider breakpoints.
css({
  paddingInline: sizes[2],
  "@md": { paddingInline: sizes[4] },
  "@lg": { paddingInline: sizes[6] },
  "@reducedMotion": { transition: "none" },
})

// ----------------
// In a component:
// ----------------
// Reuse the shared styles in src/design-engine/styles/elements.styles.ts, and pass cssOverrides last
// so the parent's values win.
export function TextInput(props: { cssOverrides?: StyleObject }) {
  return (
    <input
      class={css(
        elementStyles.fieldStyles,
        elementStyles.fieldSizes.md,
        { fontFamily: fontFamilies.body },
        props.cssOverrides,
      )}
    />
  );
}
```

`src/components/inputs/TextInput.tsx` is a complete example of this pattern.

### Values known only at runtime

`css()` only takes values it can read at build time (see "Dynamic values" in the [Design Engine README](../README.md)). A prop such as a height, a width or an alignment is only known at runtime, so it can't go straight into `css()`. There are three ways around it:

1. **A lookup object** for a fixed set of choices. Each choice is a style object that `css()` can read at build time:
   ```tsx
   const alignStyles = {
     left: { textAlign: "left" },
     right: { textAlign: "right" },
   } satisfies Record<"left" | "right", StyleObject>;

   <td class={css(alignStyles[props.align ?? "left"])} />
   ```
2. **A CSS variable** for any value, when the element's other styles come from `css()`. The class reads the variable, and `style` sets it:
   ```tsx
   <div
     class={css({ height: "var(--table-height)" })}
     style={{ "--table-height": props.height }}
   />
   ```
3. **An inline style** for a one-off value, such as a column width:
   ```tsx
   <th style={props.width ? { width: props.width } : undefined} />
   ```

Theme values are plain strings, so a page can pass one to a runtime prop, for example `width: theme.sizes[24]` on a table column. The table components in `src/components/tables/` use all three ways. See `TABLES.md`.

## Importing other components

Inside `src/components`, import a component from its own file, not from a barrel such as `@/components`:

```tsx
// In src/components/tables/Table.tsx
import { Button } from "@/components/buttons/Button";
```

`dsngn copy` keeps a barrel in `src/components/index.tsx` (see [`copy <component...>`](#copy-component)). A component that imports from the barrel and the barrel import each other. That works only while the imported component is used at render time. It fails if the file reads the import while it first loads, such as in a top-level constant.

Pages and other code outside `src/components` can import from the barrel.
