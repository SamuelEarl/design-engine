# Fanny Pack UI

Copy-paste Solid components, styled with the [Design Engine](../design-engine/README.md).

Fanny Pack UI is not a component library you install and import. It's a CLI that copies components into your app. Once a component is copied, the copy is yours: edit it however you like. The package never updates or overwrites your copies. To bring in later fixes, you compare your copies with the current master copy and merge what you want by hand.

## The app owns the copy

- Components live in your app's `src/components/`, one folder per component, such as `src/components/buttons/`.
- Each folder comes with the component's docs (such as `BUTTONS.md`), so they travel with the code. The components' tests stay in the master copy and aren't copied.
- Change your copies freely. `add` never overwrites a file your app already has.
- Never `import` from `@thega/fanny-pack-ui`. The package has no importable exports, on purpose: it holds only the CLI and a snapshot of the components for its release.
- Copied components keep their `@/design-engine` imports, so your app's own theme applies to them.

## Requirements

- Node 20.12 or newer.
- A Solid 2 app with the Design Engine set up. If it isn't set up yet, run this in the app root:
  ```sh
  pnpm dlx @thega/design-engine init
  ```
- A `@` alias that points at the app's `src/` folder, in both `vite.config.ts` and `tsconfig.json`. Copied components import `@/design-engine` and `@/components/...`.
- `solid-icons`, which some components use for their icons.

## Commands

Run the commands in the app root, next to `vite.config.ts`.

### `add`

```sh
pnpm dlx @thega/fanny-pack-ui add <component>...
```

`add` copies each named component into `src/components/`, with the components it depends on and the shared files it needs (such as `types.ts`). For example, `add links` also copies `buttons/` and `types.ts`, because `ButtonLink` uses the button styles.

- It checks for the Design Engine first. If the app has neither `design-engine.config.ts` nor `src/design-engine/`, it writes nothing, exits with code 1 and prints:
  ```
  ✖ design-engine is not set up in this app (no design-engine.config.ts or src/design-engine/).
    Run:  pnpm dlx @thega/design-engine init
    then re-run this command.
  ```
- It keeps every file the app already has, even if the file differs from the master copy, and lists the kept files. So `add links` after `add buttons` copies only `links/`. To see how the kept files differ, run the `diff` command it prints.
- It re-exports the components from your barrel, `src/components/index.tsx` (or `index.ts` if your app has that), so pages can import them from `@/components`. It adds an `export * from "./<folder>/<File>";` line for each component file (`.tsx`) of the named components and the components they depend on, and lists the lines it added. It creates the barrel if it's missing, skips a file the barrel already re-exports in any form, such as `export { Button } from "./buttons/Button";`, and never changes or removes your own lines.
- An unknown component name makes it exit with code 1 before writing anything. The message lists the component names.

### `diff`

```sh
pnpm dlx @thega/fanny-pack-ui diff <component>...
pnpm dlx @thega/fanny-pack-ui diff --all
```

`diff` shows how the app's copies differ from the master copy in the package, as a unified diff per file. Lines starting with `-` are in your copy, and lines starting with `+` are in the master copy. Merge the changes you want by hand.

- `diff <component>` compares the component's own files and its shared files. It doesn't compare the components it depends on: name them too, or use `--all`.
- `diff --all` compares every component the app has, and skips the ones it doesn't have.
- A file in the master copy that your copy doesn't have is listed as `Missing:`. Files that only your app has are ignored.
- `diff` never writes anything. It exits with code 0 even when copies differ, so it can run as a warning step in CI. It exits with code 1 when you name a component the app doesn't have, or a component that isn't in the registry. The other named components' changes still print.
- The changes print to stdout, and error messages (such as a component the app doesn't have) to stderr, so `diff --all > changes.diff` saves just the changes.

To pick up the latest fixes, run `diff` with the newest release, for example `pnpm dlx @thega/fanny-pack-ui@latest diff --all`.

### In this monorepo

The apps here (`apps/backoffice-frontend` and `apps/storefront`) own their copies too. A fix meant for every app goes into the master copy in `packages/fanny-pack-ui/src/components` first, and then into each app by hand, with `diff` showing what changed.

In the workspace, `bin/fanny-pack.js` runs the TypeScript source through `tsx`, so it needs no build. Run it from the app's folder:

```sh
cd apps/backoffice-frontend
node ../../packages/fanny-pack-ui/bin/fanny-pack.js diff --all
```

The published package runs the compiled `cli/dist/cli.js` instead. `pnpm build:cli` compiles it, and `prepack` runs that before packing.

## `registry.json`

`registry.json` tells `add` and `diff` what to copy and compare. Each component is keyed by its folder name:

```json
{
  "components": {
    "links": {
      "files": ["links/ButtonLink.tsx", "links/LINKS.md", "links/Link.tsx"],
      "dependencies": ["buttons"],
      "sharedFiles": ["types.ts"]
    }
  }
}
```

- `files`: every file in the component's folder except its tests, including its docs, relative to `src/components`.
- `dependencies`: the other components it imports. `add` copies them too, and their dependencies in turn.
- `sharedFiles`: loose files in `src/components` that it imports, such as `types.ts` and `utils.ts`.

Test files (`*.test.ts`, `*.test.tsx`) are left out of the registry, so `add` never copies them and `diff` never compares them. They aren't published in the npm package either.

`test/registry.test.ts` checks the registry against the master copy on disk. When you add a file to a component, or a component imports another component or a shared file, update `registry.json` too, or that test fails.

## The master copy and the playground

The master copy is in `src/components`. `src/` is laid out like an app's `src/`, with its own `src/design-engine/`, so the components' `@/` imports resolve here unchanged.

The playground shows every component without an app:

```sh
pnpm --filter @thega/fanny-pack-ui dev
```

It runs on port 4200. Set `HOST=0.0.0.0` to reach it from outside a container or sandbox. `pnpm --filter @thega/fanny-pack-ui test:unit` runs the components' tests, the registry test and the CLI's tests.

## Components

Each component's folder has a Markdown file with usage examples and its props:

| Component | Folder | Docs |
| --- | --- | --- |
| `Button` | `buttons/` | [`BUTTONS.md`](src/components/buttons/BUTTONS.md) |
| `Checkbox` | `checkboxes/` | [`CHECKBOXES.md`](src/components/checkboxes/CHECKBOXES.md) |
| `FieldWrapper` | `field-wrappers/` | [`FIELD_WRAPPER.md`](src/components/field-wrappers/FIELD_WRAPPER.md) |
| `TextInput`, `CurrencyInput` | `inputs/` | [`TEXT_INPUT.md`](src/components/inputs/TEXT_INPUT.md), [`CURRENCY_INPUT.md`](src/components/inputs/CURRENCY_INPUT.md) |
| `Link`, `ButtonLink` | `links/` | [`LINKS.md`](src/components/links/LINKS.md) |
| `Modal` | `modals/` | [`MODALS.md`](src/components/modals/MODALS.md) |
| `RadioButton` | `radio-buttons/` | [`RADIO_BUTTONS.md`](src/components/radio-buttons/RADIO_BUTTONS.md) |
| `Table`, `DataTable` | `tables/` | [`TABLES.md`](src/components/tables/TABLES.md) |

## Styling with the Design Engine

Components are styled with the app's own Design Engine, in `src/design-engine/`. See the [Design Engine README](../design-engine/README.md) for the full rules, including cascade layers and the order of pseudo-state and at-rule rules.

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
// "&" keys nest like native CSS; see "Pseudo-states" in packages/design-engine/README.md.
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

`css()` only takes values it can read at build time (see "Dynamic values" in the [Design Engine README](../design-engine/README.md)). A prop such as a height, a width or an alignment is only known at runtime, so it can't go straight into `css()`. There are three ways around it:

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

`add` keeps a barrel in `src/components/index.tsx` (see [`add`](#add)). A component that imports from the barrel and the barrel import each other. That works only while the imported component is used at render time. It fails if the file reads the import while it first loads, such as in a top-level constant.

Pages and other code outside `src/components` can import from the barrel.
