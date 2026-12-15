# Design Engine

An atomic CSS engine: you write style objects in TypeScript, and the build writes one stylesheet. `css()` generates class names from the style objects, and the Vite plugin writes the matching CSS rules into `css/generated.css`.

## What's in the package

`@thega/design-engine` holds three things:

- **The engine and the Vite plugin** (`@thega/design-engine` and `@thega/design-engine/vite`). They are framework-neutral: they read style objects and write CSS, and work in any Vite app, with or without a UI framework. The package has no Solid dependency.
- **The templates**, which `dsngn copy templates` copies into the app: its theme, base styles, CSS entry file (`css/main.css`) and local barrel (`index.ts`).
- **The Design Engine Components**, which `dsngn copy <component>` copies into the app. They are **Solid 2** components. Copy them only into a Solid app. See [Design Engine Components](docs/DESIGN_ENGINE_COMPONENTS.md).

## Getting started

### Install

Install the package first:

```sh
pnpm add @thega/design-engine
```

With npm: `npm install @thega/design-engine`.

The package needs `vite` and `typescript` in the app.

**Install first, then run `dsngn`.** Once the package is installed, `pnpm exec dsngn` (or `npx dsngn` with npm) runs the `dsngn` that comes with it. In an app without the package, `npx dsngn` downloads the npm package named `dsngn`, a placeholder that only prints how to install `@thega/design-engine`.

### Create the config with `dsngn init`

Run this in the app root, next to `vite.config.ts`:

```sh
pnpm exec dsngn init
```

With npm: `npx dsngn init`.

`init` asks three questions and writes `design-engine.config.ts` with the answers. Press Enter to take the default answer, shown in parentheses after each question:

1. How the copied components import the app's folders: `relative` or `alias` (`relative`).
2. `designEngineDirectory`, the Design Engine folder (`src/design-engine`).
3. `componentsDirectory`, the folder for the Design Engine Components (`src/components`).

The two folders are paths relative to the app root, with no leading slash and no alias, such as `src/design-engine` or `src/ui`. `init` rejects `/src/ui` and `@/ui`, and asks again.

See [Configuration](#configuration) for the three fields, and [`dsngn init`](#init) for its flags. The Vite plugin and every other `dsngn` command need the config.

### Copy the templates with `dsngn copy templates`

Run this in the app root:

```sh
pnpm exec dsngn copy templates
```

With npm: `npx dsngn copy templates`.

`copy templates` copies the templates into the app's Design Engine folder, `designEngineDirectory` in `design-engine.config.ts`:

- `index.ts`: the local barrel (see [The local barrel](#the-local-barrel))
- `css/main.css` and `css/preflight.css`
- `styles/theme.ts`, `styles/base.ts` and `styles/elements.styles.ts`

Then it prints the next steps. It never writes `design-engine.config.ts`, so it can be run again at any time.

The copies belong to the app, the same way shadcn components do: edit them freely. The package never rewrites them. `copy templates` keeps every template file the app already has, copies the missing ones and lists the files it kept. To replace them all with the current templates, run `pnpm exec dsngn copy templates --force`.

[The `dsngn` CLI](#the-dsngn-cli) covers every command.

### Register the Vite plugin

```ts
// vite.config.ts
import { defineConfig } from "vite";
import { designEnginePlugin } from "@thega/design-engine/vite";

export default defineConfig({ plugins: [designEnginePlugin()] });
```

Then import `css/main.css` once in the app's entry file, such as `import "./design-engine/css/main.css";` in `src/App.tsx`. The plugin writes `css/generated.css` on every build and dev rebuild. See [Configuration](#configuration) for `design-engine.config.ts`.

### The local barrel

Components import from the app's own `src/design-engine/index.ts`, not from the package, by a relative path or through the `@/design-engine` alias, as `imports` in `design-engine.config.ts` says (see [Configuration](#configuration)):

```ts
import { css, theme } from "../../design-engine"; // imports: "relative"
import { css, theme } from "@/design-engine";     // imports: "alias"
```

The barrel builds the app's `css()` from the app's theme with `createCSS(theme)`, and re-exports the package's types with the app's `theme`, `base` and `elementStyles`. Because it's a copy, an app can add its own exports to it.

### Update the templates with `dsngn diff templates`

The package never updates the app's copies, so after upgrading it, merge any template changes by hand. To see how the app's copies differ from the current templates, run this in the app root:

```sh
pnpm exec dsngn diff templates
```

With npm: `npx dsngn diff templates`.

It prints a unified diff for each template file that differs from the app's copy. Lines starting with `-` are in the app's copy, and lines starting with `+` are in the template. It also lists any template file the app doesn't have, and ignores files that only the app has, such as `css/generated.css`. Merge the changes you want by hand. `diff` never writes anything, so it can't be combined with `--force`.

## The `dsngn` CLI

`dsngn` writes the app's `design-engine.config.ts`, copies the master copy of the templates and the Design Engine Components into the app, and shows how the app's copies differ from the master copy. Run it in the app root, next to `vite.config.ts`, after [installing the package](#install). With npm, use `npx dsngn` in place of `pnpm exec dsngn`.

The grammar is:

```sh
pnpm exec dsngn init [--imports <alias|relative>] [--design-engine-directory <path>] [--components-directory <path>]
pnpm exec dsngn <copy | diff> <target...> [--force]
```

| Command | Description |
| --- | --- |
| `pnpm exec dsngn init` | Creates `design-engine.config.ts` in the app root. In a terminal it asks for the three fields; elsewhere, give them as flags (see [Init](#init)). It never changes a config the app already has. Every other command below needs the config: run one before it exists and it fails with an error that says to run `pnpm exec dsngn init` first. |
| `pnpm exec dsngn copy templates` | Copies the templates (`index.ts`, `css/` and `styles/`) into `designEngineDirectory`. It keeps the files the app already has; `--force` overwrites them. |
| `pnpm exec dsngn diff templates` | Shows how the app's copies of the templates differ from the current templates. Writes nothing. |
| `pnpm exec dsngn copy buttons` | Copies the named components (here `buttons`) into `componentsDirectory`, with the components they depend on and their shared files, and re-exports them from the folder's `index.tsx`. Name several at once, such as `copy buttons links`. |
| `pnpm exec dsngn diff buttons` | Shows how the app's copies of the named components differ from the master copy. Writes nothing. |
| `pnpm exec dsngn copy components` | Copies every Design Engine Component and the shared files into `componentsDirectory`. |
| `pnpm exec dsngn diff components` | Shows how every component the app has differs from the master copy. Writes nothing. |

- `init` writes `design-engine.config.ts` (see [Init](#init)).
- `copy` copies each target's master copy into the app. It keeps every file the app already has, and lists the files it kept.
- `diff` prints how the app's copies differ from the master copy, as a unified diff per file. Lines starting with `-` are in the app's copy, and lines starting with `+` are in the master copy. It never writes anything.

A target is one of:

- `templates`: `index.ts`, `css/` and `styles/` in the app's Design Engine folder.
- `components`: every Design Engine Component, plus the shared files such as `types.ts`.
- a component name, such as `buttons` or `links`: a folder name in `components/`, as `registry.json` lists it. An unknown name makes `dsngn` print the list.

`pnpm exec dsngn --help` prints the usage. With no arguments, an unknown verb, an unknown option or no target, `dsngn` prints the usage and exits with code 1.

`copy` and `diff` read `design-engine.config.ts`, every target included. In an app without one, they copy and compare nothing, exit with code 1 and say to run `pnpm exec dsngn init` first. A config with a missing or invalid field fails the same way, with a message that names the field.

### Init

```sh
pnpm exec dsngn init
```

In a terminal, `init` asks for the three fields of `design-engine.config.ts`, one question each (see [Create the config with `dsngn init`](#create-the-config-with-dsngn-init)). It checks each answer with the config's rules and asks again after an invalid one. Then it writes the config and prints the next step, `pnpm exec dsngn copy templates`. It copies nothing.

Each flag answers one question, so `init` skips it:

```sh
pnpm exec dsngn init --imports relative --design-engine-directory src/design-engine --components-directory src/components
```

- `--imports <alias|relative>` sets `imports`.
- `--design-engine-directory <path>` sets `designEngineDirectory`.
- `--components-directory <path>` sets `componentsDirectory`.

Each flag also takes its value after `=`, such as `--imports=alias`.

With `imports: "alias"`, `init` doesn't read `tsconfig.json`: it only reminds you that the copied components need the `@` alias (see [The `@` alias](#the--alias)). `copy templates` works without it, and `copy <component>` stops with the steps to add it when it's missing.

Without a terminal, such as in CI, a script or an agent, give all three flags: `init` never guesses an answer. A missing flag makes it exit with code 1, write nothing and print the full command above. An invalid flag value fails the same way.

When the app already has `design-engine.config.ts`, `init` changes nothing and exits with code 1. Edit the file by hand, or delete it and run `pnpm exec dsngn init` again.

### Copy

```sh
pnpm exec dsngn copy templates             # the templates
pnpm exec dsngn copy buttons               # one component
pnpm exec dsngn copy buttons links tables  # several components
pnpm exec dsngn copy components            # every component and every shared file
```

- `copy <component...>` also copies the components it depends on and the shared files it needs. `copy links` copies `links/`, `buttons/` (`ButtonLink` uses the button styles) and `types.ts`.
- It copies the components into the app's components folder, `componentsDirectory` in `design-engine.config.ts`, and prints their paths there. It rewrites their `@/design-engine` and `@/components/...` imports to match `imports` in the config (see [Configuration](#configuration)).
- It re-exports each copied component from the components folder's `index.tsx`, so pages can import it from the folder.
- The components import their styles from the app's Design Engine folder, so copying a component when `designEngineDirectory` doesn't exist copies nothing and exits with code 1. Run `pnpm exec dsngn copy templates` first.

### `--force`: what it overwrites

`copy` never overwrites a file the app has unless you pass `--force`, and `--force` overwrites only what you named:

| Command | Overwrites | Keeps |
| --- | --- | --- |
| `copy templates --force` | every template file | nothing |
| `copy links --force` | the named components' own files (`links/`) | the components they depend on (`buttons/`) and the shared files (`types.ts`) |
| `copy components --force` | every component and every shared file | nothing |

To refresh a component a named one depends on, name it too: `pnpm exec dsngn copy buttons links --force`. `copy components --force` is the only command that overwrites the shared files, which other components may depend on.

### Diff

```sh
pnpm exec dsngn diff templates       # the app's templates
pnpm exec dsngn diff buttons links   # the named components' own files and their shared files
pnpm exec dsngn diff components      # every component the app has, and every shared file it has
```

- `diff <component>` doesn't compare the components it depends on: name them too, or use `diff components`. Naming a component the app doesn't have prints an error and exits with code 1. The other components are still compared.
- `diff components` skips the components the app doesn't have, and never compares the templates.
- A master file the app doesn't have is listed as `Missing:`. Files only the app has are ignored.
- `diff` exits with code 0 even when the copies differ. The diff goes to stdout and errors to stderr, so `pnpm exec dsngn diff components > changes.diff` saves just the changes.
- `diff` has no `--force`: `diff ... --force` exits with code 1.

### Mixed targets

One command can mix targets. They run in the order given. Component names next to each other run together, so `copy buttons links` lists each file once, and a target named twice runs once:

```sh
pnpm exec dsngn copy templates buttons links  # set up a new app in one step
pnpm exec dsngn diff templates components     # everything the app copied
```

`dsngn` checks every target before running any. An unknown name, such as `button`, makes it exit with code 1 before it copies or compares anything, and the message lists the component names. The exit code is 1 if any target fails.

### Missing npm packages

The copied components import npm packages, such as `solid-js`, `@solidjs/web` and `solid-icons`. After copying, `copy` checks that the app's `package.json` lists each of them in `dependencies`, `devDependencies`, `peerDependencies` or `optionalDependencies`. In a pnpm workspace, the workspace root's `package.json` counts too. It warns about every package that neither lists, with the components that import it and the command that installs it:

```
Warning: the copied components import npm packages that the app's package.json doesn't list:
  solid-icons, imported by tables
Run `pnpm add solid-icons` in the app to install them.
```

In a workspace, the first line reads "Warning: the copied components import npm packages that neither the app's package.json nor the workspace root's lists:".

It only warns: the files are copied anyway, and the exit code stays 0. `copy templates` doesn't check. See [Design Engine Components](docs/DESIGN_ENGINE_COMPONENTS.md#commands) for more on the component commands.

## Trying an unreleased change in an app

To try a change to this repo in an app before it's published, link the app to your clone. This is for an app that installs `@thega/design-engine` from npm. Run `pnpm install` in this repo first, so the clone has its dev dependencies: a linked package runs from its TypeScript source, and its `dsngn` runs through `tsx`.

In the app's folder, run `pnpm link` with the path to your clone, relative to the app. In BackOps, with `design-engine` cloned next to `backops`:

```sh
cd apps/backoffice-frontend
pnpm link ../../../design-engine
```

The app now uses your clone: edits to the engine show up without publishing, and `pnpm exec dsngn` runs your clone's CLI. The clone's `package.json` points the package at its TypeScript source in `src/`, not the built `dist/`, and Node runs that source directly. So the app needs Node 22.18 or later, but no extra Vite flag.

> **Never commit the link.** With pnpm 10, `pnpm link <dir>` changes three files at the workspace root:
>
> - `pnpm-workspace.yaml` gets an `overrides` entry such as `'@thega/design-engine': link:../design-engine`;
> - `package.json` gets a `link:` dependency on the clone;
> - `pnpm-lock.yaml` records both.
>
> The `link:` path exists only on your machine, so a commit with it breaks every other clone and CI.

When you're done, undo the link before committing. With pnpm 10 (tested on 10.11), `pnpm unlink` doesn't undo `pnpm link <dir>`: it prints `Nothing to unlink` and leaves the three files changed. Restore them instead, in the workspace root:

```sh
git checkout -- pnpm-workspace.yaml package.json pnpm-lock.yaml
pnpm install
```

If those files have other changes you want to keep, remove just the `link:` lines by hand, then run `pnpm install`. Check `git status` before committing: none of the three files should still mention `link:`.

## Core Principles

- Design Engine uses a TypeScript representation of standard CSS.
    - Property keys are standard CSS property names in camelCase (`backgroundColor`, `paddingBlock`). The engine has no aliases or shorthand keys of its own.
    - All property values evaluate to strings.
- The `theme.ts` file holds the entire theme for a project, which is composed of reusable tokens (the TypeScript equivalent of CSS variables).
    - As a best practice, `theme.ts` should only hold reusable styles.
    - Any styles that are only used in a single component should be defined in that component and should reference the reusable styles in the `theme.ts` file.
- Style objects are used to define the styles for an element.
    - Style objects are passed inline to elements through a `css()` function:
    ```ts
    import { css, theme } from "@/design-engine";

    <button
      class={css({
        backgroundColor: theme.colors.primaryFillColor,
        color: theme.colors.primaryTextColor,
        border: theme.borders.primaryBorder,
        outline: theme.outlines.primaryOutline,
      })}
    />
    ```
    - Each value in a style object references a token from the `theme.ts` file.
- Colors come in two parts. See [Color tokens](#color-tokens).
- Every TypeScript propery key/value pair in a style object must convert to its CSS equivalent. 
    - Property Keys: Any property keys that are normally written in kebab-case in CSS must be written in camelCase in TypeScript (e.g. `background-color` > `backgroundColor`, `font-family` > `fontFamily`) so that the TypeScript version can be converted to the correct CSS equivalent. All other property keys (that are not written in kebab-case) must be written as they are normally written in CSS.
    - Property Values: All values must be written as strings. References to anything other than a string (e.g. object, array, Boolean) will cause errors.
    - The style types in `types.ts` check property keys and value types. See [Style types](#style-types).
- If a reference to a theme token returns something other than a string, then a TypeScript error will occur. For example, `theme.borders` is an object, so `backgroundColor: theme.borders` throws a TypeScript error. The value reference needs to chain another nested reference to the end (e.g. `theme.borders.surfaceInternalBorder`).
- Generated atomic class names use this syntax: `propertyKey_propertyValue`.
- When customizing the tokens in the `theme.ts` file, it is recommended to name all parent objects with a plural form and the actual token value with a singular form. This will help you to identify whether you have set a string value in your style objects (required for CSS class generation) or an object value (throws a TypeScript error). For example: `theme.fontFamilies.body`, `theme.colors.canvasBackgroundColor`

## Grid System

This theme uses an 8px baseline grid system in most places, but also uses a 4px variant along with a few 2px sizes.

**8px Grid System**

A design layout method that uses the number 8 and its multiples (8, 16, 24, 32, 48, etc.) to size and space elements on a digital screen.

**The 4px Variant**

For smaller details like tight icon padding or borders, designers often use a 4px half-step while staying compatible with the overall grid.

**Baseline Grid** 

Consists of horizontal lines or rows at even intervals. They create consistency and rhythm and make sure your vertical spacing is consistent.

**8px Baseline Grid** 

You position elements relative to the baseline. The vertical spacing between elements is always a multiple of 8 (e.g. 8px, 16px, 24px, 32px, 40px). Where an 8px grid system dictates the sizing and spacing dimensions using multiples of 8 (e.g., 8, 16, 24), an 8px baseline grid system adds a strict horizontal row structure (often aligned to 4 or 8 points) to govern the vertical rhythm (i.e. alignment) of text lines.

**Why is 8 the base spacer (i.e. the base size)?**

Most breakpoints are multiples of 8. So the space within a breakpoint divides evenly by 8.

**Font sizes and line heights**

The type (font) sizes are rounded to the nearest whole number that is a multiple of 8 (e.g. 8px, 16px, 24px, 32px, 40px). The same is true for line heights, but the line height (i.e. line-height) should be the next multiple above the font size. For example, if the font size is 16px, then the line height should be 24px.

## Configuration

The plugin (see [Register the Vite plugin](#register-the-vite-plugin)) and `dsngn` read `design-engine.config.ts` in the app root. `pnpm exec dsngn init` writes it (see [Init](#init)):

```ts
// design-engine.config.ts
import { defineConfig } from "@thega/design-engine";

export default defineConfig({
  // How the copied components import the two folders: "relative" or "alias".
  imports: "relative",
  // The folders are always paths relative to the app root, with no leading slash and no alias, such as
  // "src/design-engine" and "src/components".
  designEngineDirectory: "src/design-engine",
  componentsDirectory: "src/components",
});
```

Every field is required, and none has a default. `defineConfig`'s type makes TypeScript flag a missing field, and the build and `dsngn` fail with an error that names it. Without the config, the build fails and says to run `pnpm exec dsngn init`.

- `imports` is how the components that `dsngn copy` copies import the two folders: `"relative"` or `"alias"` (see the table below).
- `designEngineDirectory` is the Design Engine folder: the templates, the local barrel and `css/generated.css`.
- `componentsDirectory` is the folder `dsngn copy` copies the Design Engine Components into, with their `index.tsx` barrel. `dsngn copy` and `dsngn diff` read it. The plugin only checks it.

The master copy imports `@/design-engine` and `@/components/...`. As `dsngn copy` copies a component's `.ts` and `.tsx` files, it rewrites those imports to match `imports`. With `componentsDirectory: "src/ui"`, a file in `src/ui/buttons/` imports:

| `imports` | The Design Engine folder | A shared file in the components folder |
| --- | --- | --- |
| `"relative"` | `"../../design-engine"` | `"../types"` |
| `"alias"`, with `"@/*": ["./src/*"]` in `tsconfig.json` | `"@/design-engine"` | `"@/ui/types"` |

With `"alias"`, each folder needs an alias in `compilerOptions.paths` in the app's `tsconfig.json` that resolves to it (see [The `@` alias](#the--alias)). Without one, `dsngn copy` and `dsngn diff` stop with an error that shows how to add it. `dsngn` reads `tsconfig.json` with TypeScript, so `extends` and comments work, and it follows the project `references` when `tsconfig.json` has no `paths` of its own. The docs (`.md`) are copied unchanged. `dsngn diff` compares the app's copy with the master copy as `dsngn copy` would write it, so these import lines never show up as differences.

The rules for both folders:

- The folders are always paths, never aliases. Write each one relative to the app root, with no leading slash. `imports` alone decides whether the copied components import the folders through aliases:

  | Write | Not |
  | --- | --- |
  | `"src/design-engine"` | `"/src/design-engine"` (leading slash) |
  | `"src/components"` | `"@/components"` (alias) |
  | `"src/ui"` | `"@ui"` (alias) |
  | `"app/design-engine"` | `"."` or `"./"` (the app root) |

  A value that starts with `@` is an alias, so the build and `dsngn` reject it. The folder may not be the app root itself (`"."`, `"./"`, or `""`), because the default style module glob would then scan `node_modules`.
- `designEngineDirectory` may be outside the app, such as `"../shared/design-engine"`. `componentsDirectory` may not, because `dsngn` won't copy or compare components outside the app.
- The two folders must differ. The components' `index.tsx` barrel would otherwise sit next to the Design Engine's `index.ts`, and `dsngn copy` would add the components to the file they import their styles from.
- The Design Engine folder must hold `index.ts`, `styles/theme.ts`, and `styles/base.ts`.

The build and `dsngn` fail with a clear error when any of these rules is broken, and so does `init` for its answers and flags. The plugin writes `css/generated.css` inside the Design Engine folder. Saving `design-engine.config.ts` takes a dev server restart.

### The `@` alias

`imports: "alias"` needs an `@` alias for `src/`, so the copied components can import `@/design-engine` and `@/components`. Add it to both `tsconfig.json`, for the type checker, and `vite.config.ts`, for the build:

```jsonc
// tsconfig.json
{
  "compilerOptions": {
    "paths": { "@/*": ["./src/*"] }
  }
}
```

```ts
// vite.config.ts
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { designEnginePlugin } from "@thega/design-engine/vite";

export default defineConfig({
  plugins: [designEnginePlugin()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
```

`imports: "relative"` needs no alias.

## Files

- `css.ts` holds the `css()` function, which is the public API. It returns class names and writes no CSS. `createCSS(theme)` builds the app's `css()`, which reads the shorthand entries and, for the dev check, the class list from the `virtual:design-engine` module. The app's `index.ts` exports it as `css`
- `engine.ts` — core class name and CSS generation logic; `createEngine(theme, shorthands)` binds class names and the at-rule aliases to a theme, and uses the shorthand table to order rules
- `shorthands.ts` builds the shorthand table from the `computed` lists in `mdn-data`, plus hand-written entries for the logical longhands (`margin` covers `marginInline`) and reset-only longhands (`border` covers `borderImage`, and `font` covers `fontKerning`). It also fixes mdn-data's wrong entries for the logical border sides, and adds the longhands of `fontVariant`, `fontSynthesis`, and `whiteSpace`, which mdn-data doesn't list. `pickShorthands` keeps the entries for the shorthands the generated rules use. It runs only in Node, so mdn-data never reaches the browser bundle
- `builder.ts` has `buildCSS({ theme, colorModes, base, styles })`, which returns the full generated CSS text and reads no files. `styles` is keyed by where each style came from, such as `src/design-engine/styles/elements.styles.ts#elementSizes.md`. It validates every declaration and base selector after theme values resolve, every alias in `theme.atRuleAliases` and every `@` key in a style, and every font face descriptor, font stack, and color token name and value. It writes the `@font-face` rules first, outside the layers. On failure it throws one error that lists every problem. `pnpm build` then fails, and `pnpm dev` shows the error in the terminal and in Vite's error overlay. `buildRuntimeData({ theme, styles })` returns the class list and the shorthand entries for the `virtual:design-engine` module
- `validator.ts` — checks declarations with the css-tree lexer and selectors with the css-tree parser. It skips custom properties and values that use `var()`, which css-tree can't match. It also catches what css-tree lets through: `!important`, `var()` not written in lowercase, a selector list ending in a comma, a combinator with no selector on one side (`a > > b`), and keyframe stops other than `from`, `to`, or 0% to 100%. `!important` isn't needed: `css()` already makes the last argument win, so pass the override as a later argument. An `!important` atomic class would also lose to an `!important` rule in the lower `reset` layer, such as the reduced-motion rule in `preflight.css`, because `!important` reverses the layer order (see "Layers"). Base styles, keyframes, and color tokens aren't `css()` arguments, so each gets its own reason: an `!important` base rule would beat every atomic class, browsers ignore `!important` in a keyframe, and a color token holds only a color. It checks `@font-face` descriptors with the css-tree lexer, requires `font-family` and `src`, and checks that the first name in each font stack is a declared font face or a generic family. It checks each alias in `theme.atRuleAliases`: the name is `@` followed by letters and digits, and the value is one `@media`, `@container`, or `@supports` rule with a condition and no block, which css-tree parses. A width alias, an `@media` alias whose whole condition is `(min-width: X)` or `(width >= X)`, must use a length such as `900px` or `40rem`, because a media query rejects `auto` and percentages. The width aliases must also use one unit and go from narrowest to widest, because at-rule rules come out in alias order (see "Layers"). Other aliases skip the width check. It runs only in Node, so css-tree never reaches the browser bundle
- `scanner.ts` reads every `css()` call and `cssOverrides` attribute in a source file with the TypeScript compiler, and returns the styles they can pass with their line and column, or errors. It runs only in Node (see [Inline styles](#inline-styles))
- `styles/elements.styles.ts` holds the shared element styles: `disabledStyles`, `fieldStyles`, `checkableStyles`, `buttonSizes`, `fieldSizes`, and `widthStyles`. It is a style module (see [Style modules](#style-modules))
- `styles/base.ts` exports `base`, the selector styles for elements such as `body`, headings, lists, and tables
- `css/main.css` — entry point imported by `App.tsx`; imports `preflight.css` into the `reset` layer, then `generated.css`
- `css/generated.css` — build-time generated CSS output; do not edit by hand
- `css/preflight.css` — CSS reset/preflight styles
- `styles/theme.ts` — design tokens: colors, sizes, borders, shadows, etc.
- `mappings.ts` holds the pseudo-selector list
- `types.ts` holds the style types and the `ClassNames` type
- `utils.ts` — utility functions (e.g. `serializeBoxShadow`)
- `vite-plugin.ts` is the Vite plugin. It loads the theme and its color modes, base styles, and every style module, scans the source files, calls `buildCSS`, and writes `css/generated.css`. It also serves the `virtual:design-engine` module, which exports `classNames` (every class in `generated.css`), `shorthands` (the shorthand table entries for the shorthands in the generated rules) and `buildError` (the last dev build's error message, or `null`). It reads the Design Engine folder from `designEngineDirectory` in the app's `design-engine.config.ts`, and fails the build when the app has no config, and loads `styles/theme.ts` and `styles/base.ts` from it on every build. Saving `theme.ts`, `base.ts`, a style module or a scanned source file rebuilds `generated.css` in Vite's `hotUpdate` hook, without a restart. Vite sends a CSS-only update for the new stylesheet. When the class list changed, the new virtual module goes in the same update as the saved file, and in a server-rendered app in the server's update too, because the server has its own copy. If the build fails in dev, the server stays up, keeps the last good `generated.css` and class list, and sends the error to every browser that connects. The browser keeps its code until the save that fixes the build reloads the page. A server-rendered app's server still takes the update, with the last good class list and the build error, so a reload gets the same code from the server and the browser. While the last build failed, it answers a missing-class report from `css()` with the build error, because the class list may be empty. In `pnpm build` and `pnpm test` the error stops the run instead
- `dev-events.ts` holds the name and data type of the event `css()` sends to the dev server on a missing class. `css.ts` and `vite-plugin.ts` both import it
- `virtual-module.ts` holds the types for `virtual:design-engine`. It only declares an ambient module; `css.ts` references it, so the build writes `dist/virtual-module.d.ts` and `dist/css.d.ts` references it. The `dist/virtual-module.js` the build also writes holds no code, so it is left out of the package (`files`)
- `config.ts` holds `defineConfig()` and the `DesignEngineConfig` type for an app's `design-engine.config.ts`
- `app-folders.ts` checks the fields of the app's `design-engine.config.ts` (`imports`, `designEngineDirectory` and `componentsDirectory`) for the plugin and `dsngn`. With `imports: "alias"`, it finds the alias for each folder in `compilerOptions.paths` in the app's `tsconfig.json` with the TypeScript API. It rewrites the master copy's `@/design-engine` and `@/components/...` imports to match the config
- `dsngn.ts` is the `dsngn` CLI. `init` writes `design-engine.config.ts`, asking for each field it isn't given as a flag. `copy templates` copies `templates/` into the app's Design Engine folder, and `diff templates` prints how the app's copies differ from it. `copy`/`diff` with `components` or a component name do the same for the components in `components/`, as `registry.json` lists them. It reads the config with the plugin's own loader. `cli.ts` runs it with the process's arguments, and asks `init`'s questions with Node's `readline` when stdin is a terminal. The published `bin` is `dist/cli.js`, and in the workspace `bin/dsngn.js` runs `cli.ts` through `tsx`
- `templates/` holds the files `dsngn copy templates` copies into an app: `index.ts`, `css/` and `styles/`
- `index.ts` is the browser entry point (`@thega/design-engine`). It exports what an app's barrel and theme files import. The Vite plugin is exported from `@thega/design-engine/vite`

The repo's other files:

- `CHANGELOG.md` lists every release. When a template or component changes, its entry has the snippet an app pastes into its copy. The published package includes it
- `LICENSE` is the MIT license
- `CONTRIBUTING.md` explains how to work on the package, add a changeset and release
- `.changeset/` holds the Changesets config and the changesets waiting for the next release
- `eslint.config.mjs` holds the ESLint rules for the whole repo. The `@stylistic` plugin does the formatting, so there's no Prettier. `pnpm lint:check` runs it, and `pnpm lint:fix` fixes what it can
- `.github/workflows/ci.yml` lints and checks every pull request and every push to `main` and `dev`, and `.github/workflows/release.yml` opens the Version Packages PR and publishes to npm
- `placeholder/dsngn/` is the `dsngn` package on npm, which only tells whoever runs it to install `@thega/design-engine`. It is published by hand, outside the workspace and the release workflow

## How css() works

`css()` accepts one or more style objects and returns a space-separated string of class names with the type `ClassNames`. Each property-value pair becomes its own atomic class.

`css()` merges its arguments per selector and property. It resolves every key path to its full selector and at-rules, and a later argument replaces the earlier value for the same selector, at-rules, and property. So overriding `outlineColor` under `"&:hover"` keeps the other `"&:hover"` properties. `css()` skips an argument of `false`, `null`, or `undefined`, so `props.hollow && hollowStyles` works. It also skips a property set to `undefined` or `null`, so that property keeps its earlier value. A later shorthand drops the earlier longhands it covers. See [Merging and overrides](#merging-and-overrides).

```ts
css(
  { backgroundColor: "black", "&:hover": { outlineColor: "black", boxShadow: "none" } },
  { backgroundColor: "red", "&:hover": { outlineColor: "red" } },
)
// merges to { backgroundColor: "red", "&:hover": { outlineColor: "red", boxShadow: "none" } }
```

`css()` accepts only style objects and falsy values. A `css()` result or other class string isn't a valid argument, because a class name doesn't say which property it sets, so it can't take part in the merge.

A style object has no `base` key. Default-state styles are top-level keys. The types reject `base`, and if untyped code still passes one, `css()` and the build throw an error that says to remove it.

```ts
css({ backgroundColor: colors.canvasBackgroundColor, paddingInline: sizes[3] })
// → "backgroundColor_canvasBackgroundColor paddingInline_size-3"
```

`css()` only returns class names. It writes no CSS. The build writes a rule for every class into `generated.css`, from the style modules and from the `css()` calls the scanner reads. `main.css` loads it, so the page is styled before JavaScript runs. In `pnpm dev`, `css()` throws if a class it returns has no rule. See [Dynamic values](#dynamic-values).

## Layers

`generated.css` puts its rules in cascade layers, lowest priority first:

```css
@layer reset, base, tokens, atomic-classes;
```

- `reset` holds `preflight.css`. `main.css` imports it with `layer(reset)`.
- `base` holds the base styles from `base.ts` and the theme's keyframes. Base styles can use `@` aliases. See [Aliases in base styles](#aliases-in-base-styles).
- `tokens` holds the color token variables for light and dark mode. See [Color tokens](#color-tokens).
- `atomic-classes` holds the atomic classes.

A rule in a later layer beats a rule in an earlier layer, whatever their specificity. So a base selector such as `tbody tr:last-child` can't beat an atomic class. `!important` reverses the order: an `!important` declaration beats every normal one, and an `!important` declaration in an earlier layer beats one in a later layer. That is why the `!important` reduced-motion rule in `preflight.css` beats the atomic classes, and why the validator rejects `!important`. Unlayered CSS beats all layered CSS, so every stylesheet the app loads must go in a layer.

Inside one layer the browser compares specificity before source order, so the order of the rules only decides **ties**: two rules with the same specificity that set the same property on one element. `.\&\:hover__color_blue:hover` has higher specificity than `.\@md__color_green`, so a hover style still wins at every screen size, wherever its rule is. An at-rule rule and a plain rule have the same specificity, so the at-rule rule wins when its condition matches because it comes later.

The engine sorts the rules inside `atomic-classes` so that a tie always goes the same way, whatever order the build reads the files in. The groups are not sub-layers. The rules come in this order:

1. **Plain rules**, such as `.color_red`.
2. **Selector rules**: every rule whose selector has a condition and no pseudo-element, such as `&:hover`, `& > li`, or `label:hover &`. A `:where()` condition adds no specificity, so coming after the plain rules is what makes `"&:where(label:hover *)"` beat a plain value.
3. **Pseudo-element rules**, such as `&::before` or `&:checked::before`. A pseudo-element rule styles its own box, not the element, so it never competes with a rule from the first two groups.
4. **At-rule rules** (the `@` keys from `theme.atRuleAliases`). They sort by their aliases first, in the order of `theme.atRuleAliases`, so a later alias wins over an earlier one for the same property. A rule with nested aliases sorts by its outer alias, then by the next alias, and a rule whose aliases stop sooner comes first (see [How nested aliases sort](#how-nested-aliases-sort)). Rules with the same aliases then sort in the three groups above.
5. **Starting-style rules** (an alias whose value is `@starting-style`) come after every other rule. See [`@starting-style`](#starting-style).

The breakpoints are `width >=` queries, so a wider breakpoint comes later and wins on wide screens. The build fails if the width aliases don't go from narrowest to widest, or if they mix units. A `rem` breakpoint moves with the browser's font size setting, so it can't be ordered against a `px` one. `@reducedMotion` comes after the breakpoints, so a reduced-motion value wins at every screen size. See [Editing `atRuleAliases`](#editing-atrulealiases).

Inside a group, rules sort by:

1. The place of their highest-listed pseudo-class in `pseudoSelectors` in `mappings.ts`, so a `:disabled` rule comes after a `:hover` rule and wins. See [Ordering a pseudo-state](#ordering-a-pseudo-state).
2. The number of conditions, so a longer chain comes later. `&:hover:not(:disabled)` has two, `&:hover` has one.
3. Shorthands before the shorthands and longhands they cover: `margin`, then `marginInline`, then `marginInlineStart`, and `border` before `borderColor`. See [Shorthands and longhands](#shorthands-and-longhands).
4. The selector text, so the last ties never depend on the order the files were read in.

To make a rule win, don't rely on this order. Make it more specific instead. See [Changing a winner](#changing-a-winner).

`generated.css` is the only CSS the engine writes, so this order holds on a live page too. `css()` creates no `<style>` element.

## Color tokens

`theme.ts` splits colors into three objects:

- `palette` holds the raw colors, such as `palette.zinc[200]`. Only the color modes use it. It is not in `theme.colors`, so `colors.zinc[200]` in a style fails the typecheck.
- `light` holds the color tokens. Each token's name says what the color is for and ends in `Color`, such as `canvasBackgroundColor` or `mutedTextColor`. A fill color and the text color that goes on it share a prefix, such as `primaryFillColor` and `primaryTextColor`.
- `dark` holds the dark mode value of each token. It is typed `typeof light`, so a token without a dark value fails the typecheck.

`theme.colors` maps each token to its CSS variable, and the builder writes each `light` value as that variable on `:root`:

```ts
// theme.ts
export const light = { canvasBackgroundColor: palette.zinc[200], /* ... */ };
export const colors = colorVariables(light);
// colors.canvasBackgroundColor === "var(--colors-canvasBackgroundColor)"
```

```css
/* generated.css */
@layer tokens{
:root{color-scheme:light;--colors-canvasBackgroundColor:oklch(0.92 0.004 286.32);...}
[data-theme="dark"]{color-scheme:dark;--colors-canvasBackgroundColor:oklch(0.21 0.006 285.885);...}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){color-scheme:dark;--colors-canvasBackgroundColor:oklch(0.21 0.006 285.885);...}}
}
@layer atomic-classes{
.backgroundColor_canvasBackgroundColor{background-color:var(--colors-canvasBackgroundColor)}
}
```

The class holds the variable, not the raw color. Dark mode only sets the variables to other values, so class names don't change between modes and every class gets the new color.

A color token can't hold a `firstThatWorks()` fallback, and a fallback can only use a color token as its last value. See [Fallbacks and color tokens](#fallbacks-and-color-tokens).

### Light and dark mode

The `tokens` layer has three blocks:

- `:root` holds the light variables.
- `[data-theme="dark"]` holds the dark variables.
- `@media (prefers-color-scheme: dark)` holds the dark variables too, on `:root:not([data-theme="light"])`. It applies when the OS is set to dark and `data-theme="light"` is not set.

The theme choice sets `data-theme` on `<html>`. System leaves it unset, so the OS setting decides. Light sets `data-theme="light"`, which the media query block skips. Dark sets `data-theme="dark"`. Until the theme toggle exists, you can see dark mode by setting `data-theme="dark"` on `<html>` in DevTools or by switching the OS to dark.

Each block also sets `color-scheme`, so the browser draws native controls, such as checkboxes and date pickers, and the standard scrollbars in the same mode. The `::-webkit-scrollbar` styles in `base.ts` use color tokens, so they follow the mode too.

The dark values are not an inversion of the light ones. The canvas is dark gray rather than black, surfaces are lighter than the canvas so raised parts stand out, the fills use lighter shades, and the text is off-white. Body text needs 4.5:1 contrast against its background and UI parts need 3:1. The build doesn't check contrast yet, so check a new or changed dark value by hand.

`theme.ts` also exports `colorModes`, which holds `light` and `dark`. It is not in `theme`, so a style can't read a raw color as `theme.colorModes.light.textColor`. `vite-plugin.ts` passes it to `buildCSS({ theme, colorModes, base, styles })`.

A style can only read `theme` from `theme.ts`. Importing `palette`, `light`, `dark`, `colorModes`, or any other export of `theme.ts` into a style fails the build, and so does `import * as` of `theme.ts`. A class built from a raw color would keep that color in dark mode. The error says to use a color token from `theme.colors`, and links to this section. In a style module the import itself fails, even with no `css()` call, because the plugin reads the module's exports directly.

To add a token, add a key to `light` and to `dark` with a palette value each, and use `colors.<key>` in a style. The builder checks each token value in both modes as a CSS color, because the validator skips values that use `var()`. A bad value fails the build with an error such as `color token "canvasBackgroundColor": color: oklch(0.9 0`, or `color token "canvasBackgroundColor" (dark): ...` for a dark value. A token name can only use letters, digits, `-`, and `_`, because it goes into the variable name and the class name without escaping.

## Merging and overrides

This section uses `Button` as its running example. `Button` passes its style objects to `css()` in this order:

```tsx
class={css(
  btnBaseStyles,
  btnVariantStyles[variant()],
  props.hollow && hollowBtnStyles[variant()],
  elementStyles.buttonSizes[props.size ?? "md"],
  props.width && elementStyles.widthStyles[props.width],
  props.isLoading && loadingStyles,
  props.cssOverrides,
)}
```

### The merge rule

`css()` resolves every key path in its arguments to a full selector, at-rules, and property, and merges per that triple. A later argument replaces the earlier value. The element gets one class per selector, at-rules, and property, so the stylesheet order doesn't decide which value wins.

This table shows the merge for `<Button variant="primary" hollow cssOverrides={{ color: theme.colors.tertiaryFillColor, "&:hover": { outlineColor: theme.colors.tertiaryFillColor } }}>`. Each row is a key and each column is an argument. The result is the one class the button gets for that key.

| Key | btnBaseStyles | primary | hollow | overrides | Result |
|---|---|---|---|---|---|
| `backgroundColor` | | primaryFillColor | transparent | | `backgroundColor_[transparent]` |
| `color` | | primaryTextColor | primaryFillColor | tertiaryFillColor | `color_tertiaryFillColor` |
| `outlineColor` | transparent | | | | `outlineColor_[transparent]` |
| `&:hover` `outlineColor` | | primaryFillColor | | tertiaryFillColor | `&:hover__outlineColor_tertiaryFillColor` |
| `&:focus-visible` `outlineColor` | | primaryFillColor | | | `&:focus-visible__outlineColor_primaryFillColor` |

The class names use the color token names, because `theme.colors.tertiaryFillColor` is `var(--colors-tertiaryFillColor)`. `transparent` is not a token, so its class name wraps the raw value in brackets.

**Merge with `css(a, b)`, never by joining two `css()` strings.** `` `${css(a)} ${css(b)}` `` gives the element both classes for a property, and the stylesheet order, not the argument order, decides which one wins. Pass both style objects to one `css()` call, so the later one replaces the earlier value.

### Conditions merge separately

Overriding `outlineColor` under `"&:hover"` leaves the plain `outlineColor` and the `"&:focus-visible"` `outlineColor` alone. Default-state styles are top-level keys in every style object, so an override's `backgroundColor` replaces the variant's `backgroundColor` directly.

Merging is per selector. A conditional argument such as `isDisabled && { color: "gray" }` overrides only the plain `color`. It doesn't remove a `"&:hover"` `color` from an earlier argument. To drop the hover style, leave it out instead: `!isDisabled && { "&:hover": { color: … } }`.

Two keys that resolve to the same selector and at-rules merge as one key, whichever way they are written:

- The flat and the nested form of one chain: `"&:hover:not(:disabled)"` and `"&:hover": { "&:not(:disabled)": … }`.
- An alias outside or inside a selector key: `"@md": { "&:hover": … }` and `"&:hover": { "@md": … }`. The class takes the form of the argument that wins, such as `@md__&:hover__color_[red]` or `&:hover__@md__color_[red]`.

These don't merge, because they resolve to different rules:

- The same pseudo-classes in two orders, such as `"&:hover:focus"` and `"&:focus:hover"`.
- Two aliases nested in two orders, such as `"@md": { "@reducedMotion": … }` and `"@reducedMotion": { "@md": … }`. They also sort differently. See [How nested aliases sort](#how-nested-aliases-sort).

### Shorthands and longhands

The merge handles shorthands the same way plain CSS does when every declaration is written into one rule in argument order, and in key order within each argument. This follows the `application-order` mode of StyleX.

A later shorthand drops the earlier longhands it covers, under the same selector and at-rules. "Earlier" means an earlier argument, or an earlier key in the same argument. The shorthand table in `shorthands.ts` lists every longhand each shorthand covers, so `margin` covers `marginTop` and `marginInline`, and `border` covers `borderColor`, `borderTopColor`, and `borderImage`.

```ts
css({ backgroundColor: "red" }, { background: "blue" })
// → "background_[blue]"
```

A later longhand doesn't drop an earlier shorthand, because the shorthand still sets the other longhands. Both classes stay, and the longhand rule comes after the shorthand rule in the stylesheet, so the longhand wins:

```ts
css({ margin: "0" }, { marginTop: "8px" })
// → "margin_[0] marginTop_[8px]": an 8px top margin, and 0 on the other sides
```

Key order works the same way inside one argument:

```ts
css({ backgroundColor: "red", background: "blue" })
// → "background_[blue]"
css({ background: "blue", backgroundColor: "red" })
// → "background_[blue] backgroundColor_[red]": a red background
```

A physical longhand and a logical longhand never drop each other, because neither covers the other. In right-to-left text they set different sides, so both apply. In left-to-right text `marginLeft` and `marginInlineStart` set the same side, and the logical one always wins, whatever the argument order. Two shorthands cover `marginInlineStart` (`margin` and `marginInline`) but only one covers `marginLeft`, so the `marginInlineStart` rule comes later in the stylesheet:

```ts
css({ marginInlineStart: "4px" }, { marginLeft: "8px" })
// → both classes: a 4px left margin in left-to-right text
```

To avoid this, use either physical or logical properties for a side, not both.

Some shorthands share longhands, but neither covers the other. `borderTop` and `borderColor` both set `borderTopColor`, and `whiteSpace` and `textWrap` both set `textWrapMode`. Neither one drops the other, so both classes apply. The same number of shorthands covers each of them (`border` alone, for `borderTop` and `borderColor`), so their order in the stylesheet depends on which one the build sees first, not on the argument order:

```ts
css({ borderTop: "1px solid red" }, { borderColor: "blue" })
// → both classes: the top border can come out red or blue
```

Don't set two of these shorthands on one element. Set a longhand instead, such as `borderTopColor: "blue"`, which comes after `borderTop` in the stylesheet and always wins.

The loading button is the real case. `btnBaseStyles` sets `"&:disabled"` to the disabled styles, which include `backgroundColor`. `loadingStyles` comes later and sets `background` under `"&:disabled"` to a gradient. The `background` shorthand drops the `"&:disabled"` `backgroundColor`, so a loading button gets `&:disabled__background_[...]` and no `&:disabled__backgroundColor_*` class. The gradient doesn't depend on which rule comes first.

### Breakpoints beat plain overrides

Atomic classes are in the `atomic-classes` layer, above the base styles, so a base selector such as `tbody tr:last-child` can't beat a class. Breakpoint rules, like every at-rule rule, always come after plain rules (see [Layers](#layers)). So a parent's plain `width` in `cssOverrides` doesn't beat a component's `@md` width on screens where `@md` matches. To override it, the parent sets `@md` too:

```tsx
<Button variant="primary" cssOverrides={{ width: "auto", "@md": { width: "auto" } }}>Save</Button>
```

### Why components pass cssOverrides last

The last argument wins by the merge rule. `Button` passes `props.cssOverrides` last, so a parent's value beats every variant, size, and state style. Every component that accepts `cssOverrides` must do the same.

### How the build finds override values

The scanner in `scanner.ts` does this.

#### The problem from Button's side

When the scanner reads `Button.tsx`, it sees this:

```tsx
class={css(
  btnBaseStyles,
  ...
  props.cssOverrides,   // what's in here?
)}
```

`props.cssOverrides` is a prop. From inside `Button.tsx`, the scanner has no way to know what any parent will pass. If it had to work that out from Button's side, the build would have to find every place that renders `<Button>` and follow each `cssOverrides` value through the props into Button. That cross-file tracing is the hard, fragile part of static extraction, and the scanner doesn't do it.

#### Generate the rules where the values are written

The values aren't unknown. They're written as a literal in the parent's file:

```tsx
// SomePage.tsx
<Button variant="primary" cssOverrides={{ width: "auto" }}>Save</Button>
```

When the scanner reads `SomePage.tsx`, it finds the `cssOverrides={{...}}` attribute, resolves `width: "auto"`, and generates `width_auto` right there. It doesn't need to know which component receives the prop or what that component does with it.

At runtime, Button's `css()` gets `{ width: "auto" }` as its last argument and merges it. The `width_auto` rule is already in the stylesheet, because the scanner generated it from the parent's file.

So two things are true together:

- In Button's file, passing a whole style object like `props.cssOverrides` to `css()` is allowed. Every value it could hold was generated wherever someone wrote it.
- In the parent's file, the override must be scannable: a literal, a same-file `const`, or a style module export. Something like `cssOverrides={{ width: props.w }}` fails the build with the dynamic-value error. Forwarding the prop is fine, as in `<Button cssOverrides={props.cssOverrides} />` inside a wrapper component, because the original literal was generated where it was written.

The dynamic-value rule applies to values inside a style object, not to a whole style object passed through a prop. That's why `props.cssOverrides` doesn't fail while `{ width: props.width }` does.

## Style modules

Any file that matches the plugin's `styleModulesGlob` is a style module. The glob is relative to the Vite root. It takes one glob or a list, and defaults to `src/**/*.styles.ts` plus `<designEngineDirectory>/**/*.styles.ts`, so a new `*.styles.ts` file needs no registration, even when the Design Engine folder is outside `src`. Setting the option replaces both defaults. In `pnpm dev` the plugin rebuilds the CSS when a style module is added, saved, or deleted, or when a file that a style module imports is saved. It also rebuilds when a scanned source file is added, saved, or deleted. See [Inline styles](#inline-styles). Saving any other file, such as a test, doesn't rebuild.

```ts
designEnginePlugin({ styleModulesGlob: ["src/**/*.styles.ts", "src/design-engine/**/*.styles.ts"] })
```

The plugin imports each style module in Node and walks its exports. An object with a CSS property set to a string, or with a `&` or `@` key, is a style, and the plugin generates its rules. Any other object is a group, and the walk looks inside it, at any depth. The walk skips arrays and values that aren't objects.

```ts
// elements.styles.ts
export const disabledStyles = { backgroundColor: colors.disabledBackgroundColor, pointerEvents: "none" }; // style
export const fieldStyles = { color: colors.fieldTextColor, "&:focus": { ... } };                 // style
export const elementSizes = { sm: { ... }, md: { ... }, lg: { ... } };                        // group
```

The builder validates style module values like every other style. An error names the file and the export path, such as `style "src/design-engine/styles/elements.styles.ts#elementSizes.md"`.

`theme.ts` and `base.ts` keep their names and their place in `styles/`, because the plugin imports them by path.

## Inline styles

The plugin scans every file that matches `sourceGlob` and no `sourceExclude` glob. It reads the styles in each `css()` call and each `cssOverrides={{...}}` attribute, generates their rules, and validates them like style module styles. An error names the file and position, such as `style "src/App.tsx:30:20"`.

```ts
designEnginePlugin({
  sourceGlob: "src/**/*.{ts,tsx}",
  sourceExclude: ["**/*.test.{ts,tsx}", "**/*.test-d.ts", "**/*.d.ts", "**/*.fixture.{ts,tsx}"],
})
```

These are the defaults. The plugin skips tests and fixtures, because some hold invalid styles on purpose.

`sourceGlob` can reach a folder next to the Vite root, such as shared components in a monorepo: `"{src,../shared}/**/*.{ts,tsx}"`. A `sourceExclude` glob that starts with `**/` skips files in that folder too, so the defaults still leave out its tests.

The scanner works out every value a style can have at build time. A style can use:

- string and number literals, and template strings built from them
- `theme.*`, with `theme` imported from the Design Engine
- exports of style modules
- `const` values declared in the same file, including destructured ones
- ternaries, `&&`, `||`, and `??`. The scanner generates every branch.
- a lookup on an object literal or a same-file `const`, such as `btnVariantStyles[variant()]`. A key that is only known at runtime generates every key of the object.

The scanner doesn't follow other imports or calls to helper functions. The build fails on:

- A value inside a style that depends on a prop, a signal, or another runtime value. Use a CSS variable set in `style`, or a lookup object. See [Dynamic values](#dynamic-values).
- A whole style that comes from a call or a signal. A whole style from a prop, such as `props.cssOverrides`, is allowed, and so is one from props passed through Solid's `merge()` or `omit()`. See [Whole styles and `cssOverrides`](#whole-styles-and-cssoverrides).
- A style imported from a file that isn't a style module. Move it to a `.styles.ts` file. See [Style modules](#style-modules).
- A computed key, such as `[prop]: "red"`. Write the key out. See [Fix B uses a lookup object](#fix-b-uses-a-lookup-object).

Each error names the file, line, column, and expression, says how to fix it, and links to the section of this README that explains the fix. The links go to the package's [npm page](https://www.npmjs.com/package/@thega/design-engine). Each error also names the section in plain text, so it still makes sense where the link can't be opened:

```
design-engine: can't resolve a style value at build time
  src/components/ProgressBar.tsx:4:28
  width: `${pct()}%`
  The value depends on pct(), which is only known at runtime.
  Fix: use a CSS variable set in `style`, or a lookup object.
  See "Dynamic values" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#dynamic-values
```

`pnpm build` and `pnpm test` fail on an error. `pnpm dev` shows it in the terminal and in Vite's error overlay.

## Dynamic values

The scanner reads the source files at build time. It can't see a value that only exists while the page runs, such as a progress bar's percentage:

```tsx
export function ProgressBar(props: { value: number }) {
  const pct = () => props.value * 100;

  return <div class={css({ width: `${pct()}%` })} />;
}
```

`css()` would return `width_[37%]` at 37% and `width_[38%]` at 38%. The build can't write a rule for every number, so it fails:

```
design-engine: can't resolve a style value at build time
  src/components/ProgressBar.tsx:4:28
  width: `${pct()}%`
  The value depends on pct(), which is only known at runtime.
  Fix: use a CSS variable set in `style`, or a lookup object.
  See "Dynamic values" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#dynamic-values
```

Fix A and Fix B below handle a value. A whole style object has its own rules, in [Whole styles and `cssOverrides`](#whole-styles-and-cssoverrides). There is no dynamic style helper: the Design Engine audit decided against one, because these two fixes cover the same cases ([backops#24](https://github.com/SamuelEarl/backops/issues/24)).

### Fix A uses a CSS variable set in `style`

Use this for values with no fixed list, such as percentages, pixel positions, and colors a user picks. The style sets the property to a CSS variable, and the `style` attribute sets the variable:

```tsx
<div class={css({ width: "var(--progress)" })} style={{ "--progress": `${pct()}%` }} />
```

The build writes one rule, `width: var(--progress)`. The browser reads the variable from the element's `style` attribute, which updates when `pct()` changes. The server renders the `style` attribute too, so this works with SSR.

### Fix B uses a lookup object

Use this when the value comes from a fixed set. This helper fails the build, because the scanner doesn't follow calls to helper functions:

```tsx
function paddingFor(density: "compact" | "spacious") {
  return density === "compact" ? theme.sizes[2] : theme.sizes[4];
}

<td class={css({ padding: paddingFor(props.density) })} />
```

Write each choice as a style in an object, and look it up by key. The scanner generates every key of the object, because the key is only known at runtime:

```tsx
const cellPadding = {
  compact: { padding: theme.sizes[2] },
  spacious: { padding: theme.sizes[4] },
};

<td class={css(cellPadding[props.density])} />
```

To share the object between files, move it to a style module. `widthStyles` in `elements.styles.ts` is a lookup object that `Button` and `TextInput` share.

A component's variants use the same pattern. See [Variants](#variants).

### Whole styles and `cssOverrides`

A whole style object passed to `css()`, spread into a style, or passed as `cssOverrides` is only allowed when the build can see where it was written. A whole style from a helper call or a signal fails, because no file writes it out, so nothing generates its classes:

```tsx
const [style] = createSignal({ color: "red" });

<div class={css(sized(props.w))} />
<p class={css({ ...style() })} />
```

```
design-engine: can't resolve a style at build time
  src/components/Box.tsx:3:17
  sized(props.w)
  The style depends on sized(props.w), which is only known at runtime.
  Fix: write the style object in this file, or take it as a prop such as `cssOverrides`.
  See "Whole styles and cssOverrides" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#whole-styles-and-cssoverrides
```

The spread of `style()` fails the same way, with its own error.

A whole style from a prop, such as `props.cssOverrides`, is allowed, and so is one from props passed through Solid's `merge()` or `omit()`. The parent writes the object in its own file, and the scan of that file generates its classes. See [How the build finds override values](#how-the-build-finds-override-values). The values inside the parent's object must still be known at build time, so `cssOverrides={{ width: props.w }}` fails with the runtime value error.

To fix the error, do one of these:

- Write the style object in this file, or in a style module, and pass it to `css()`.
- Choose between whole styles with a lookup object, as in [Fix B](#fix-b-uses-a-lookup-object): `css(sizeStyles[props.size])`.
- Take the style as a prop, such as `cssOverrides`, so the parent writes it.

### Why there's no staticCss list

Panda has a `staticCss` option that lists values to generate whether or not the code uses them. This engine has no such list. With one, a call like `` css({ width: `${pct()}%` }) `` would work for the listed values and render unstyled for the rest, and the call itself wouldn't say which. Fix A and Fix B keep every value next to the code that uses it, and the scanner checks them on every build.

### The dev check

In `pnpm dev`, `css()` checks each class it returns against `classNames` in the `virtual:design-engine` module, which lists every class in `generated.css`. If a class has no rule, `css()` throws:

```
design-engine: class "width_[37%]" has no rule in the generated stylesheet.
  css({"width":"37%"})
  See "The dev check" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#the-dev-check
```

The error shows in the browser console, in the terminal, and in Vite's error overlay.

While the last build of `generated.css` failed, the class list is the one from the last good build, so a class added since then has no rule. Then the error names the build error as the cause:

```
design-engine: class "height_[5emm]" has no rule, because the last build of the generated stylesheet failed:
    design-engine: 1 CSS validation error
      style "src/Card.tsx:5:42": height: 5emm
        Mismatch
        ...
  Fix that error and save. Once a build succeeds, css() checks the class against the new stylesheet.
  css({"height":"5emm"})
  See "The dev check" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#the-dev-check
```

In a server-rendered app, `css()` runs the check on the server too, and there the error fails the server render, so Vite's dev server answers with a 500 error page that shows the error in the overlay, in place of the page. The scanner fails the build on every runtime value it reads, so this error means a style reached `css()` from somewhere the scanner doesn't read, such as a file that matches a `sourceExclude` glob.

`pnpm build` drops the check and the class list from the bundle. Unit tests skip the check, because component tests pass styles from test files, which the scanner skips. `css.test.ts` tests the check through `createCSS`.

## Variants

A component with variants, such as a primary, secondary and tertiary button, keeps one style per variant in a lookup object and passes the chosen one to `css()`. StyleX defines variants with the same pattern. This section uses the Design Engine Components' `Button` as the example.

### The variant lookup object

`Button.styles.ts` keys one style by each variant name:

```ts
// Button.styles.ts
export const btnVariantStyles = {
  primary: {
    backgroundColor: colors.primaryFillColor,
    borderColor: colors.primaryFillColor,
    color: colors.primaryTextColor,
    "&:hover": {
      backgroundColor: colors.primaryFillColorHovered,
      boxShadow: theme.boxShadows.surface,
    },
    "&:active": { /* ... */ },
    "&:focus-visible": { /* ... */ },
  },
  secondary: { /* ... */ },
  tertiary: { /* ... */ },
} satisfies Record<string, StyleObject>;
```

`satisfies` checks each variant as a `StyleObject` and keeps the object's own keys in its type. A type annotation such as `const btnVariantStyles: Record<string, StyleObject>` would widen the keys to `string`.

The prop's type comes from those keys:

```tsx
// Button.tsx
type ButtonProps = Omit<ComponentProps<"button">, "class"> & {
  variant?: keyof typeof btnVariantStyles;
  size?: keyof typeof elementStyles.buttonSizes;
  hollow?: boolean;
  // ...
};
```

`variant` is `"primary" | "secondary" | "tertiary"`. A new key in `btnVariantStyles` is a new variant, and the type follows with no other change.

### Shared size styles

A lookup object doesn't have to live in the component's own style module. `Button` takes its sizes from `elementStyles.buttonSizes` in `elements.styles.ts`, which `ButtonLink` uses too, so the two stay the same size:

```ts
// elements.styles.ts
export const buttonSizes = {
  xs: { fontSize: sizes[3], paddingBlock: sizes[0], paddingInline: sizes[4], gap: sizes[3] },
  sm: { /* ... */ },
  md: { /* ... */ },
  lg: { /* ... */ },
  xl: { /* ... */ },
  xsIcon: { /* ... */ },
  // ... an icon size for each text size
} satisfies Record<string, StyleObject>;
```

The `size` prop is `keyof typeof elementStyles.buttonSizes`, the same way `variant` is typed, so it takes the icon sizes too.

### Default variants

The component sets the defaults, with `??`:

```tsx
const variant = () => props.variant ?? "primary";
// ...
elementStyles.buttonSizes[props.size ?? "md"],
```

`variant` is a function, not a `const` set once, because a Solid component runs once. The function reads `props.variant` each time `css()` runs, so the class changes when the prop does. `variant()` is used twice, so the default is written once.

### Compound variants

A style for a combination of props is a conditional argument. `hollowBtnStyles` is a second lookup object keyed by variant, and it applies only when `hollow` is set:

```ts
// Button.styles.ts
export const hollowBtnStyles = {
  primary: { backgroundColor: "transparent", color: colors.primaryFillColor },
  secondary: { backgroundColor: "transparent", color: colors.secondaryFillColor },
  tertiary: { backgroundColor: "transparent", color: colors.tertiaryFillColor },
} satisfies Record<string, CSSProperties>;
```

```tsx
props.hollow && hollowBtnStyles[variant()],
```

When `hollow` isn't set, the argument is `false` or `undefined`, and `css()` skips it. When it is set, it comes after `btnVariantStyles[variant()]`, so its `backgroundColor` and `color` replace the variant's. The variant's `"&:hover"` styles stay, because conditions merge separately. See [Conditions merge separately](#conditions-merge-separately).

### Overrides go last

`Button` passes every style to one `css()` call. A later argument wins, and `cssOverrides` goes last:

```tsx
class={css(
  btnBaseStyles,
  btnVariantStyles[variant()],
  props.hollow && hollowBtnStyles[variant()],
  elementStyles.buttonSizes[props.size ?? "md"],
  props.width && elementStyles.widthStyles[props.width],
  props.isLoading && loadingStyles,
  // Last, so a parent's override always wins.
  props.cssOverrides,
)}
```

So a parent's `cssOverrides` beats every variant, size, and state style. See [Why components pass cssOverrides last](#why-components-pass-cssoverrides-last).

### Every variant has CSS

`variant()` is only known at runtime, so the scanner generates every key of the lookup object, as in [Fix B](#fix-b-uses-a-lookup-object). `btnVariantStyles[variant()]` gets the rules for `primary`, `secondary`, and `tertiary`, whichever one the page renders. No variant can render unstyled, and the build needs no list of variants.

The lookup object must be one the scanner can read: an export of a style module, such as `btnVariantStyles`, or a `const` in the same file.

## Style object shapes

### Flat

Pass an object of CSS properties with string values.

```ts
css({ backgroundColor: "red", borderWidth: "1px", borderStyle: "solid" })
```

A nested object as a value, such as `padding: { v: "1rem", h: "2rem" }`, is not valid CSS, and the engine throws an error that names the property. Use the standard block and inline properties instead:

| Instead of | Write |
| ---------- | ----- |
| `padding: { v: x, h: y }` | `paddingBlock: x, paddingInline: y` |
| `margin: { v: x, h: y }` | `marginBlock: x, marginInline: y` |
| `bg`, `fg` | `backgroundColor`, `color` |
| `bd-width`, `ol-color`, ... | `borderWidth`, `outlineColor`, ... |

`paddingInline` and `marginInline` follow writing direction. In left-to-right text, inline start is the left side and inline end is the right side. In right-to-left text they swap.

### With pseudo-states and at-rule aliases

Default-state styles are top-level keys of the object. A key that contains `&` is a selector, as in native CSS nesting, and `&` stands for the element. A key that starts with `@` is an alias from `theme.atRuleAliases`, such as a breakpoint. Every other key is a CSS property. Selector keys and alias keys can hold more of either, at any depth.

```ts
import { fieldStyles } from "@/design-engine/styles/elements.styles";

css(fieldStyles)
// top-level properties apply in the default state
// "&:hover" styles apply on :hover
// "&:focus-visible" styles apply on :focus-visible
// "&:disabled" styles apply on :disabled
```

You can pass more style objects after it to override its values:

```ts
css(fieldStyles, { width: "100%" })
```

## Pseudo-states

A pseudo-state key is written as in native CSS nesting: `&` followed by the pseudo-class or pseudo-element, such as `"&:hover"`, `"&:last-child"`, or `"&::before"`. The `StyleObject` type offers every standard pseudo-class and pseudo-element from csstype. A pseudo-class that takes an argument, such as `"&:nth-child(2n + 1)"`, `"&:not(:last-child)"`, or `"&:has(> img)"`, is typed by its name only, so TypeScript accepts any text inside the parentheses. The build checks the whole selector (see [Build checks for selectors](#build-checks-for-selectors)).

A key without `&`, such as `":hover"`, fails the typecheck and the build:

```
A pseudo-class or pseudo-element key needs "&" in front, as in native CSS nesting. Write "&:hover", or "& :hover" for a descendant
```

### Nesting

Selector keys and alias keys nest at any depth. A nested key adds its condition to its parent's, so a nested key and the same selector written flat give the same class and the same rule:

```ts
css({ "&:hover": { "&:not(:disabled)": { color: "red" } } })
css({ "&:hover:not(:disabled)": { color: "red" } })
// both → &:hover:not(:disabled)__color_[red]
```

```css
.\&\:hover\:not\(\:disabled\)__color_\[red\]:hover:not(:disabled) { color: red }
```

They are one rule, so `css()` merges them as one key. See [Conditions merge separately](#conditions-merge-separately).

### Other selectors

A key can be any selector that contains `&`, not only a pseudo-state. An `&` inside a quoted string, such as the one in `"&[data-size='S&M']"`, is part of the text, as in CSS. The engine turns each run of whitespace in a key into one space, so `"&  >  li"` and `"& > li"` are one selector: they make one class and `css()` merges them. Whether there is any whitespace still counts, as it does for `"& :hover"` and `"&:hover"`. So `"&>li"` and `"& > li"` make two classes, which `css()` doesn't merge. Write a combinator with one space on each side.

- **A child or sibling**: `"& > li": { marginTop: "4px" }` makes `&_>_li__marginTop_[4px]`:

  ```css
  .\&_\>_li__marginTop_\[4px\] > li { margin-top: 4px }
  ```

  Its specificity is (0,1,1), one class and one type selector, so it beats a plain atomic class on the `li` itself (0,1,0), wherever the rules are. So put the class on the child when you render it, and keep `"& > li"` for children you don't render, such as slotted or third-party markup.
- **The same class twice**: `"& + &": { marginTop: "4px" }` makes `&_+_&__marginTop_[4px]`, and its selector has that class on both sides (`.C + .C`). It styles each element with the class that directly follows another one with it, such as the second and later items of a stack.
- **An ancestor condition**: `"label:hover &": { boxShadow: theme.boxShadows.surface }` makes `label:hover_&__boxShadow_boxShadows-surface`, which applies while the element is inside a hovered `<label>`.

### When `&` becomes `:is()`

As in native CSS, `&` stands for the parent selector wrapped in `:is()`. When the parent is one compound selector, such as `.c:hover`, the engine writes it without the `:is()`, which matches the same elements. When the parent is a list or contains a combinator, the `:is()` stays. `base.ts` and `css()` follow the same rule:

| Key | Nested key | Selector |
| --- | ---------- | -------- |
| `"h1, h2"` (base styles) | `"& span"` | `:is(h1, h2) span` |
| `"label:hover &"` | `".dark &"` | `.dark :is(label:hover .c)` |
| `"&:hover, &:focus-visible"` | `"& svg"` | `:is(.c:hover, .c:focus-visible) svg` |

`.c` stands for the atomic class. `:is()` takes the specificity of the most specific selector in its list, so `:is(#nav, a) span` has the specificity of `#nav span`, even on an element that matches only `a`. Native CSS nesting works the same way.

So under a list or a combinator, a nested key and the flat key with the same meaning are two selectors. `"& > li": { "&:hover": … }` gives `:is(.c > li):hover`, but `"& > li:hover"` gives `.c > li:hover`. They make two classes, and `css()` doesn't merge them, so a later argument in one form doesn't override an earlier one in the other. Write both arguments in the same form. Under one compound selector, such as `"&:hover": { "&::before": … }` and `"&:hover::before"`, the two forms make one class and merge.

### List keys

A key can be a list of selectors, such as `"&:hover, &:focus-visible"`. Every item needs `&`. At the top level, the rule's selector is the plain list. A selector key nested inside it uses `:is()`:

```ts
css({ "&:hover, &:focus-visible": { color: "red", "& svg": { color: "blue" } } })
// → &:hover,_&:focus-visible__color_[red]  :is(&:hover,_&:focus-visible)_svg__color_[blue]
```

```css
.c:hover, .c:focus-visible { color: red }
:is(.c:hover, .c:focus-visible) svg { color: blue }
```

A list ranks like `:is()`, by its highest-listed pseudo-class (see [Ordering a pseudo-state](#ordering-a-pseudo-state)). An item without `&` fails the build:

```
Every item in a list key needs "&". Write "& li" for a descendant (what native CSS assumes), "li &" for an ancestor, or "&li" for the element itself
```

### Pseudo-elements

A pseudo-element key such as `"&::before"` styles the pseudo-element's own box. Put the pseudo-classes of the element before it:

```ts
css({
  "&::before": { content: '""', transform: "scale(0)" },
  "&:checked": { "&::before": { transform: "scale(1)" } },
})
// → … &::before__transform_[scale(0)]  &:checked::before__transform_[scale(1)]
```

- **An alias inside a pseudo-element key works.** `"&::placeholder": { "@md": { color: "gray" } }` makes `&::placeholder__@md__color_[gray]`. It is the same rule as `"@md": { "&::placeholder": { color: "gray" } }`, so the two merge as one key:

  ```css
  @media (width >= 768px) { .\&\:\:placeholder__\@md__color_\[gray\]::placeholder { color: gray } }
  ```

- **A selector key inside a pseudo-element key fails the build**, because `&` can't stand for a pseudo-element, so the rule would match nothing. Write one key instead:
  - `"&:hover::before"` styles the `::before` of an element that matches `:hover`.
  - `"&::before:hover"` styles a `::before` that matches `:hover` itself. Selectors Level 4 allows a user-action pseudo-class such as `:hover` after a pseudo-element.
- **A list key with a pseudo-element item can't hold a selector key either.** Split the list into one key per item.

### Build checks for selectors

The build checks every selector, from `css()` styles and `base.ts` alike, and names the style. It fails on:

- **A selector it can't parse**, such as `"&:nth-child(2n +)"`.
- **An unknown pseudo-class or pseudo-element**, such as `"&:hovr"`. The known names are those in MDN's data plus every name in `pseudoSelectors`:

  ```
  ":hovr" is not a known pseudo-class. Check the spelling
  ```

- **The old single-colon spelling of a pseudo-element**: `:before`, `:after`, `:first-line`, and `:first-letter`. Autocomplete leaves them out too:

  ```
  ":before" is the old single-colon spelling of a pseudo-element. Write "::before"
  ```

- **A list that mixes vendor prefixes.** A browser drops a whole selector list when it doesn't know one of its items, so `"&::-webkit-scrollbar, &::before"` would lose `::before` in every browser but the WebKit ones. Native CSS drops it without a word, so the build fails instead:

  ```
  A list with "::-webkit-scrollbar" in some items and not others is dropped whole by a browser that doesn't know it. Write each item as its own key, or wrap a vendor-prefixed pseudo-class in ":is()", which forgives it
  ```

  A prefixed pseudo-class inside `:is()` or `:where()` doesn't count, because those two forgive an item they don't know. One inside `:not()` or `:has()` counts.

A name with a vendor prefix (`-webkit-`, `-moz-`, or `-ms-`), such as `"&::-webkit-scrollbar"`, passes the unknown-name check, because MDN's data doesn't list them all.

### Class names

The class name of a nested property starts with its keys, `&` included, and `__`. Whitespace in a key becomes `_`:

```
"&:hover": { outlineWidth: "4px" }            →  &:hover__outlineWidth_[4px]
"&:nth-child(2n + 1)": { color: "red" }       →  &:nth-child(2n_+_1)__color_[red]
```

The injected CSS rule:

```css
.\&\:hover__outlineWidth_\[4px\]:hover { outline-width: 4px }
```

See [Class name format](#class-name-format) for the full encoding.

## Custom properties

A key that starts with `--` sets a CSS custom property, and its value is a string. Use it to restyle a child when its parent changes state: the parent sets a variable, `&:hover` sets it again, and the child reads it with `var()`. Then no `&` selector has to style another element.

```ts
export const sidebarStyles = {
  "--childColor": colors.textColor,
  "&:hover": { "--childColor": colors.primaryFillColor },
} satisfies StyleObject;

export const sidebarLinkStyles = {
  color: "var(--childColor)",
} satisfies StyleObject;
```

```css
.--childColor_textColor { --childColor: var(--colors-textColor) }
.color_\[var\(--childColor\)\] { color: var(--childColor) }
.\&\:hover__--childColor_primaryFillColor:hover { --childColor: var(--colors-primaryFillColor) }
```

- **The name keeps its case.** Custom property names are case-sensitive, so the engine writes `--childColor` as it is, without turning it into kebab-case. The `var()` that reads it must spell it the same way.
- **It goes anywhere a property goes**: at the top level, or inside an `&` or alias key. It lands in that condition's group in the stylesheet and sorts like a property that no shorthand covers.
- **It merges like a property.** A later `css()` argument that sets the same custom property under the same condition replaces the earlier one.
- **A non-string value fails the typecheck**, such as `"--columns": 3`. Write `"--columns": "3"`.
- **The build checks the name and the value.** The name is `--` and then letters, digits, `-`, `_` or non-ASCII characters (`--` alone is reserved). The value can be almost anything, because the browser doesn't check it until a `var()` reads it. But it must stay inside its declaration: a `;`, `{` or `}` outside quotes and comments, an unclosed quote or `/*` comment, a `(` or `[` that doesn't close, a raw newline inside quotes, or a `\` at the end fails the build. Each of these would end the declaration or the rule, and write CSS that the class name doesn't describe.
- **`base.ts` takes them too.** Set a variable for the whole page under a selector, such as `":root": { "--headerHeight": "64px" }`. It keeps its case there as well.

## Value fallbacks

Some values aren't supported in every browser, such as `100dvh`. `firstThatWorks()` gives a value with fallbacks: the preferred value comes first, and each later value is a fallback for the ones before it. Import it from `@thega/design-engine`:

```ts
import { firstThatWorks } from "@thega/design-engine";

export const pageStyles = {
  minHeight: firstThatWorks("100dvh", "100vh"),
} satisfies StyleObject;
```

```css
.minHeight_\[firstThatWorks\(100dvh\,_100vh\)\] { min-height: 100vh; min-height: 100dvh }
```

The engine writes one class with one declaration per value. The CSS lists the values in reverse, so the preferred value comes last. A browser keeps the last declaration it understands, so it uses `100dvh` where it can and `100vh` where it can't.

- **The order is the same as StyleX's `stylex.firstThatWorks()` and Panda's `firstThatWorks()`**: the preferred value first. Only the CSS is reversed.
- **It takes two or more string values.** `firstThatWorks("100dvh")`, a number, or a nested `firstThatWorks()` fails the typecheck, and the call throws if untyped code still passes one.
- **The scanner reads it in `css()` calls**, the same as a string. Its arguments can be strings, consts, template strings or ternaries the scanner can resolve. Import it by name (also renamed, such as `{ firstThatWorks as ftw }`) or as a namespace from `@thega/design-engine`. A value the build can't know fails the same way as any other [dynamic value](#dynamic-values).
- **It merges like any value.** A later `css()` argument that sets the same property replaces a fallback, and a fallback replaces an earlier plain value.
- **`base.ts`, keyframes and theme tokens take it too.** In `base.ts`, `body: { minHeight: firstThatWorks("100dvh", "100vh") }` writes `body { min-height: 100vh; min-height: 100dvh }`.
- **The build checks each value**, and names the one that is invalid.
- **A custom property can't take it.** A `--` property accepts any value, so the browser always keeps the last declaration, and the build fails. Use `firstThatWorks()` with plain values on the property itself instead, such as `minHeight: firstThatWorks("100dvh", "100vh")`.
- **Only the last value can use `var()`**, and so only the last value can be a color token. See [Fallbacks and `var()`](#fallbacks-and-var) and [Fallbacks and color tokens](#fallbacks-and-color-tokens).
- **An array is an error**, such as `padding: ["1rem", "2rem"]`. For a fallback, use `firstThatWorks()`. For a value per side, use longhands, such as `paddingBlock` and `paddingInline`.
- **It can't go inside a string.** A fallback holds more than one value, so `` `calc(${sizes.screenHeight} - 4rem)` `` fails the build when `sizes.screenHeight` is a `firstThatWorks()` token. Write the whole value in each argument instead: `firstThatWorks("calc(100dvh - 4rem)", "calc(100vh - 4rem)")`.

A fallback can be a theme token. Then the class uses the token's name:

```ts
// styles/theme.ts
import { firstThatWorks } from "@thega/design-engine";

export const sizes = {
  // ...
  screenHeight: firstThatWorks("100dvh", "100vh"),
};
```

```ts
css({ minHeight: sizes.screenHeight })
// → "minHeight_size-screenHeight"
```

```css
.minHeight_size-screenHeight { min-height: 100vh; min-height: 100dvh }
```

A `firstThatWorks()` call with the same values also finds the token. A plain string token never does, so `"100dvh, 100vh"` in the theme doesn't name a fallback's class. The class name holds the call as `[firstThatWorks(...)]`, so a fallback never shares a class with a plain value. See [Class name format](#class-name-format).

### Fallbacks and `var()`

Only the last value of a `firstThatWorks()` call can use `var()`, `env()`, `attr()` or `if()`. A value before it fails the build:

```ts
minHeight: firstThatWorks("var(--screenHeight)", "100vh") // ✗ fails the build
```

This is how the browser reads custom properties, not a rule of the engine. That call would write:

```css
{ min-height: 100vh; min-height: var(--screenHeight) }
```

A fallback works because the browser drops a declaration it can't read, such as `min-height: 100dvh` in a browser without `dvh`, and keeps the one before it. But the browser can't check a value with `var()` in it until it reads the variable, so it always keeps that declaration and drops `100vh`. If `--screenHeight` then holds a value the browser doesn't support, `min-height` gets its initial value instead of `100vh`. The fallback never applies.

`env()`, `attr()` and `if()` fail for the same reason: the browser can't check `env(safe-area-inset-top)`, `attr(data-size type(<length>))` or `if(media(width >= 600px): 2rem; else: 1rem)` until it reads the value, so it never falls back from it.

The last value can use any of these functions, because it is the final fallback and has nothing after it to lose:

```ts
minHeight: firstThatWorks("100dvh", "var(--screenHeight)") // ✓
```

```css
.minHeight_\[firstThatWorks\(100dvh\,_var\(--screenHeight\)\)\] { min-height: var(--screenHeight); min-height: 100dvh }
```

A browser without `dvh` drops `100dvh` and uses the variable.

`var()`'s own fallback, such as `var(--screenHeight, 100vh)`, doesn't replace `firstThatWorks()`. It applies only when the variable isn't set at all, not when the variable holds a value the browser doesn't support.

### Fallbacks and color tokens

A color token can't hold a fallback, and a fallback can't start with a color token. Both follow from how [color tokens](#color-tokens) work: the colors are in the `light` and `dark` color modes, the build writes each one as a CSS variable on `:root`, and `theme.colors` holds only the variables:

```ts
// styles/theme.ts
export const light = { textColor: palette.zinc[800], /* ... */ };
export const colors = colorVariables(light);
// colors.textColor === "var(--colors-textColor)"
```

```css
:root { --colors-textColor: oklch(0.274 0.006 286.033) }
.color_textColor { color: var(--colors-textColor) }
```

**A fallback in a color mode fails the typecheck:**

```ts
export const light = {
  textColor: firstThatWorks("oklch(0.25 0 0)", "#222222"), // ✗ fails the typecheck
};
```

`colorVariables()` takes string values only. A fallback there would do nothing anyway: it would become the variable `--colors-textColor`, and [a custom property can't take a fallback](#value-fallbacks), because the browser keeps its last value without checking it.

**A fallback that starts with a color token fails the build:**

```ts
css({ color: firstThatWorks(colors.textColor, "#222222") }) // ✗ fails the build
css({ backgroundColor: firstThatWorks(`color-mix(in oklch, ${colors.primaryFillColor} 80%, white)`, colors.primaryFillColor) }) // ✗
```

Each color token is a `var()` value, and only the last value can use `var()`. See [Fallbacks and `var()`](#fallbacks-and-var).

**What works:**

- A color token as the last value, after a raw color the browser may not support:

  ```ts
  css({ color: firstThatWorks("color(display-p3 0.1 0.1 0.1)", colors.textColor) }) // ✓
  ```

  The raw color doesn't change in dark mode, so use this only for a color that is the same in both modes.

- Raw colors only:

  ```ts
  css({ color: firstThatWorks("oklch(0.25 0 0)", "#222222") }) // ✓
  ```

  ```css
  .color_\[firstThatWorks\(oklch\(0\.25_0_0\)\,_\#222222\)\] { color: #222222; color: oklch(0.25 0 0) }
  ```

  These don't change in dark mode either. For a color that should follow the mode, add a token to `light` and `dark` with a value that every browser you support can read.

### Production builds

The engine writes every declaration of a fallback to `generated.css`. [Lightning CSS](https://lightningcss.dev/) then removes a fallback that none of your target browsers needs. It can run twice, and each run reads its browsers from a different setting in `vite.config.ts`:

| Step | When it runs | Its browsers |
| --- | --- | --- |
| Processing | `pnpm dev` and `pnpm build`, when `css.transformer` is `"lightningcss"` | `css.lightningcss.targets`. When you don't set them, Vite uses its own default browsers, which read most fallback values, so most fallbacks are removed. |
| Minifying | `pnpm build`, with the default `build.cssMinify` | `build.cssTarget`. It defaults to `build.target`, and `"esnext"` means no browsers, so every fallback is removed. The minifier ignores `css.lightningcss.targets`. |

A fallback reaches the browser only when neither step removes it. For example, `minHeight: firstThatWorks("100dvh", "100vh")` minified for these `build.cssTarget` values:

| `build.cssTarget` | In the built CSS |
| --- | --- |
| `["chrome111", "safari16.4"]`: every target reads `dvh` | `min-height: 100dvh` |
| `["chrome100", "safari15"]`: Chrome 100 doesn't | `min-height: 100vh; min-height: 100dvh` |
| `"esnext"`: no targets | `min-height: 100dvh` |

So set `build.cssTarget` to the browsers you support, and, when `css.transformer` is `"lightningcss"`, set `css.lightningcss.targets` to the same browsers. Keep the two lists the same. Lightning CSS writes a version as `major << 16`. Set `cssTarget` on its own to keep `esnext` for the JavaScript:

```ts
// vite.config.ts
css: {
  transformer: "lightningcss",
  lightningcss: {
    targets: { chrome: 100 << 16, edge: 100 << 16, firefox: 100 << 16, safari: 15 << 16, ios_saf: 15 << 16 },
  },
},
build: {
  target: "esnext",
  cssTarget: ["chrome100", "edge100", "firefox100", "safari15", "ios15"],
},
```

`pnpm build` warns when a style uses `firstThatWorks()` and either step has no browsers of your own: `build.cssTarget` has none, or `css.transformer` is `"lightningcss"` without `css.lightningcss.targets`.

- **A fallback for a font is always removed**, such as `fontFamily: firstThatWorks("Inter", "Arial")`, because every browser reads any font name. Put the fonts in one value instead: `fontFamily: "Inter, Arial"`.
- **`build.cssMinify: "esbuild"` keeps every declaration** when it minifies. The minifying step then doesn't remove fallbacks, with any targets, and neither does `cssMinify: false`. The processing step still does, when `css.transformer` is `"lightningcss"`.

## Editing `atRuleAliases`

`theme.atRuleAliases` in your app's `styles/theme.ts` maps each `@` key a style can use to a full at-rule. The breakpoint aliases are built from `theme.breakpoints`, which holds the widths:

```ts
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
  // Reduced Motion
  "@reducedMotion": "@media (prefers-reduced-motion: reduce)",
  // Containers
  "@containerSm": "@container (width >= 400px)",
  // Supports
  "@supportGrid": "@supports (display: grid)",
  // Starting styles
  "@starting": "@starting-style",
};
```

```ts
css({
  transition: theme.transitions.transform,
  "@md": { paddingInline: sizes[6] },
  "@reducedMotion": { transition: "none" },
})
// → @media (width >= 768px) { .\@md__paddingInline_size-6 { padding-inline: 1.5rem } }
// → @media (prefers-reduced-motion: reduce) { .\@reducedMotion__transition_\[none\] { transition: none } }
```

- **You can change the aliases any time.** Add, rename, reorder or remove one, and `css()` and `cssOverrides` follow without engine changes. The allowed `@` keys come from `typeof theme`, and saving `theme.ts` rebuilds the generated CSS in dev.
- **Use `theme.breakpoints` for a width that matches a breakpoint**, such as `"@lg": { maxWidth: theme.breakpoints.lg }`. Change a breakpoint's width in `breakpoints`, and its alias and every style that uses the width follow.
- **Aliases are fixed at build time.** All CSS is generated at build time, so aliases can't be added or computed while the app runs.
- **Edit your app's own copy** of `theme.ts`, not the template in the package. The template is only what `dsngn copy templates` copies into a new app.
- **Don't annotate the object** as `Record<string, string>`. The types read alias names from the object's literal keys. With that annotation, every `@` key passes the type check, and only the build catches an unknown one.
- **Order matters.** Rules sort in alias order, so a later alias wins over an earlier one for the same property. Moving any alias, not just a breakpoint, can change which style wins. To change which alias wins, reorder `atRuleAliases`; never rename an alias for it. See [Layers](#layers).
- **Width aliases must go from narrow to wide in one unit**, or the build fails. A width alias is an `@media` alias whose whole condition is `(min-width: X)` or `(width >= X)`. Other aliases (reduced motion, `@container`, `@supports`, `max-width`, combined queries, …) skip this check and can go anywhere.
- **Renaming or removing an alias breaks every style that uses it.** You get a type error and a build error at each use. Renaming also changes class names, because the alias, `@` included, is part of the class name.

**Reduced motion is split between `preflight.css` and your components.** The reduced-motion rule in `preflight.css` covers animations only: for reduced-motion users it cuts every animation to one 0.01ms run with `!important`, so an `@reducedMotion` style can't give an animation a longer duration. Transitions are each component's job. Give every transition an `@reducedMotion` style, such as `transition: "none"` or a short opacity fade, and write it at the outer level, not inside a breakpoint, so it wins at every screen size (see the Roadmap note in [How nested aliases sort](#how-nested-aliases-sort)). The Design Engine Components' Button, Checkbox and RadioButton do this.

An alias name is `@` followed by letters and digits, such as `@md` or `@reducedMotion`. Its value is one `@media`, `@container`, or `@supports` rule with a condition and no block, or `@starting-style` with no condition. The build fails on anything else, such as an old breakpoint value like `"768px"`, and suggests the at-rule to write instead.

A raw at-rule key such as `"@media (width >= 768px)"` fails the types and the build: add an alias for it instead.

Aliases nest at any depth, inside each other and inside selector keys. The engine nests the at-rules in the order you wrote them, and never joins two conditions with `and`:

```ts
css({ "@md": { "@reducedMotion": { transition: "none" } } })
// → @media (width >= 768px) { @media (prefers-reduced-motion: reduce) { .\@md__\@reducedMotion__transition_\[none\] { transition: none } } }
```

### How nested aliases sort

A rule with nested aliases sorts by its **outer** alias first, in the order of `atRuleAliases`, then by the next alias, and so on. A rule whose aliases stop sooner comes first. So a nested `@reducedMotion` wins over its own outer alias, but not over a later outer alias.

**Case A: a nested alias wins over its parent.** The `@reducedMotion` rule comes after the `@md` rule, so on a wide screen with reduced motion on, the transition is `none`:

```ts
css({
  "@md": {
    transition: "transform 300ms",
    "@reducedMotion": { transition: "none" },
  },
})
```

```css
@media (width >= 768px) { .\@md__transition_\[transform_300ms\] { transition: transform 300ms } }
@media (width >= 768px) { @media (prefers-reduced-motion: reduce) { .\@md__\@reducedMotion__transition_\[none\] { transition: none } } }
```

**Case B: two nested aliases under one parent sort in `atRuleAliases` order.** With a custom `"@touch": "@media (pointer: coarse)"` alias listed before `@reducedMotion`:

```ts
css({
  "@md": {
    "@touch": { transition: "transform 150ms" },
    "@reducedMotion": { transition: "none" },
  },
})
```

```css
@media (width >= 768px) { @media (pointer: coarse) { .\@md__\@touch__transition_\[transform_150ms\] { transition: transform 150ms } } }
@media (width >= 768px) { @media (prefers-reduced-motion: reduce) { .\@md__\@reducedMotion__transition_\[none\] { transition: none } } }
```

On a wide touch screen with reduced motion on, both match and `@reducedMotion` wins because it comes later in `atRuleAliases`. If `@touch` came after `@reducedMotion`, the touch transition would win instead.

> **Roadmap:** the outer alias decides the order, so a `@reducedMotion` nested inside `@md` loses to a plain `"@lg"` rule for the same property on screens where both match. To make reduced motion win at every screen size, write it at the outer level, such as `"@reducedMotion": { "@md": { … } }`, or on its own. This design may be revisited.

### Aliases in base styles

`base.ts` takes the same `@` keys as `css()`, so a global reduced-motion or print rule uses the same named condition as a component:

```ts
export const base = {
  html: {
    scrollBehavior: "smooth",
    "@reducedMotion": { scrollBehavior: "auto" },
  },
  "nav, footer": {
    "@print": { display: "none" },
  },
} satisfies BaseStyles;
```

`@print` isn't in the template's `atRuleAliases`. Add `"@print": "@media print"` to use it. The build writes:

```css
@layer base{
html{scroll-behavior:smooth}
@media (prefers-reduced-motion: reduce){html{scroll-behavior:auto}}
@media print{nav, footer{display:none}}
}
```

- **Alias rules come after the plain base rules**, wherever you wrote them, so an alias value wins over a plain one for the same selector.
- **They sort like atomic alias rules**: by the outer alias in the order of `atRuleAliases`, then by the next alias, with a rule whose aliases stop sooner first (see [How nested aliases sort](#how-nested-aliases-sort)). Rules with the same aliases keep the order you wrote them in.
- **A starting style always wins**, as in `css()`. Starting-style rules come last, and the engine adds `:not(#\#)` to each selector, before any pseudo-element, so `@starting-style{dialog:not(#\#){…}}` beats a more specific base rule such as `dialog[open]`. See [`@starting-style`](#starting-style).
- **Aliases nest** inside `&` keys, and `&` keys nest inside aliases. Stacked aliases nest their at-rules in the order you wrote them. A parent that is a selector list becomes `:is()`, as in a style (see [When `&` becomes `:is()`](#when--becomes-is)).
- **An `@` key goes inside a selector**, never at the top level of `base`.
- **A raw at-rule key fails the build**, such as `"@media print": { … }`. Add an alias for it instead. An unknown alias fails the build too. The `BaseStyles` type accepts any `@` key, so only the build catches these.

### `@starting-style`

An alias whose value is `@starting-style`, such as `"@starting"`, sets the values an element starts from the first time it gets its style, so a `transition` can animate from them, such as when a popover opens or an element is added to the page.

```ts
css({
  opacity: "0",
  transition: "opacity 200ms",
  "&:popover-open": {
    opacity: "1",
    "@starting": { opacity: "0" },
  },
})
```

```css
@starting-style { .\&\:popover-open__\@starting__opacity_\[0\]:not(#\#):popover-open { opacity: 0 } }
```

- **It takes no condition.** For a condition, nest it inside another alias or a selector key, such as `"@md": { "@starting": { … } }` or `"&:popover-open": { "@starting": { … } }`.
- **It needs a `transition` on the same element** for the property, or nothing animates.
- **A starting style always wins.** It describes the state before the element's own styles apply, so it must beat every other rule for the property. The engine sorts starting-style rules after all others and adds `:not(#\#)` after the atomic class. That raises the specificity by one ID and matches every element, because no element has the id `#`. A starting style nested in a selector key beats a top-level one for the same property, because the selector adds specificity.

### Using a `@container` alias

A `@container` alias such as `"@containerSm": "@container (width >= 400px)"` checks the width of a container, not the width of the screen. A container is an ancestor element that has `container-type` set. The browser finds the nearest ancestor that is a container and checks its width. An element can't be its own container, so the `container-type` goes on a parent or another ancestor, never on the element that uses `"@containerSm"`.

**If no ancestor has `container-type`, the `"@containerSm"` styles never apply.** Nothing tells you about it: the types and the build pass, the rule is in the generated CSS, and the browser shows no error. The build can't check this, because it can't know which elements will be ancestors of which on the page.

To use a `@container` alias:

1. Pick the element whose width should decide the layout, such as a product card's wrapper or a sidebar.
2. Give that element `containerType: "inline-size"` in its style. `inline-size` measures the width (in a left-to-right or right-to-left language) and leaves the height to the content, which is what you want almost every time. Don't use `"size"` unless the element has a fixed height: it also contains the height, so an element with no set height collapses to zero height.
3. Use the alias in the style of an element inside it.

```ts
// The wrapper is the container. Its width, not the screen's, decides the card's layout.
const productGridItemStyles = {
  containerType: "inline-size",
} satisfies StyleObject;

// The card is inside the wrapper, so "@containerSm" checks the wrapper's width.
const productCardStyles = {
  display: "flex",
  flexDirection: "column",
  gap: sizes[2],
  "@containerSm": { flexDirection: "row", gap: sizes[4] },
} satisfies StyleObject;
```

```tsx
<li class={css(productGridItemStyles)}>
  <article class={css(productCardStyles)}>Trail Running Shoes</article>
</li>
```

When the `<li>` is 400px wide or wider, the card puts its image and text side by side, even on a narrow screen with a wide grid column. When the `<li>` is narrower, the card stacks, even on a wide screen with a narrow column.

To check that it works, open the browser's dev tools, select the element that uses the alias, and widen and narrow its container. If the `@container` styles never apply at any width, no ancestor is a container. In Chrome, an element with `container-type` has a `container` badge in the Elements panel, so you can see which ancestor (if any) is the container.

A container alias can also name a container, such as `"@sidebarWide": "@container sidebar (width >= 400px)"`. It then checks only the nearest ancestor with `containerName: "sidebar"` (and a `containerType`), and skips other containers in between. Use a name when containers are nested and the nearest one isn't the one you mean.

Width aliases must go from narrow to wide (see the list above), but `@container` aliases skip that check. If you add more than one `@container` alias, put them from narrowest to widest yourself, because a later alias wins over an earlier one.

### Checking an alias in JavaScript

A JavaScript check of the same condition, such as `window.matchMedia`, takes the query without `@media`:

```ts
const isDesktop = window.matchMedia(theme.atRuleAliases["@xl"].replace(/^@media\s+/, "")).matches;
```

## Style types

`types.ts` defines the types that style objects use. Property keys and value keywords come from [csstype](https://github.com/frenic/csstype), so the editor autocompletes standard CSS properties.

| Type | Used by | Accepts |
| ---- | ------- | ------- |
| `CSSProperties` | every type below | standard CSS properties with string values |
| `StyleObject` | `css()`, `cssOverrides`, style modules | `CSSProperties`, plus selector keys that contain `&` (pseudo-states with autocomplete, or any other selector) and the `@` keys in `theme.atRuleAliases`, nested at any depth |
| `BaseStyles` | `base.ts` | CSS selectors mapped to `CSSProperties`, plus nested selector keys that contain `&` |
| `Keyframes` | `theme.keyframes` | animation names mapped to stops (`from`, `to`, `50%`, `0%, 100%`), and each stop to `CSSProperties`. Other stop names fail the typecheck. |
| `ClassNames` | the return value of `css()` | a branded string. A plain string isn't assignable to it. |

These mistakes fail the typecheck:

```ts
css({ backgroundColr: colors.textColor })               // unknown property
css({ backgroundColor: theme.borders })                 // object value
css({ backgroundColor: colors.zinc[100] })              // raw palette color; use a color token
css({ fontWeight: 600 })                                // number value; write "600"
css({ ":hover": { color: colors.textColor } })          // pseudo-state without "&"; write "&:hover"
css({ "&:hovr": { color: colors.textColor } })          // unknown pseudo-state
css({ "@tablet": { color: colors.textColor } })         // not in atRuleAliases
css({ "@media (width >= 768px)": { color: colors.textColor } }) // raw at-rule; use an alias
```

The build fails on the last four mistakes and names the style, so a style the types don't check is still caught.

TypeScript checks unknown keys only in an object literal written where the type is expected. A style object declared in a `const` and passed to `css()` later can skip that check. TypeScript still rejects the object if none of its keys are CSS properties, but `{ color, backgroundColr }` passes. Add `satisfies` to the declaration:

```ts
export const fieldStyles = {
  color: colors.fieldTextColor,
  "&:hover": { ... },
} satisfies StyleObject;
```

`satisfies` also keeps keyword values such as `"solid"` from widening to `string`, which some properties (`outlineStyle`, `position`, `textAlign`) reject.

The type tests are in `types.test-d.ts`. Vitest runs them through `tsc` because `typecheck.enabled` is on in `vite.config.ts`.

## Fonts

Fonts follow the same rule as style objects: TypeScript that mirrors CSS one-to-one.

### Declaring a font in theme.ts

Each `@font-face` rule is an object with camelCase descriptor keys. csstype's `AtRule.FontFace` type catches key typos in the editor.

```ts
import type { AtRule } from "csstype";

const inter = {
  fontFamily: "Inter Variable",
  fontStyle: "normal",
  fontWeight: "100 900",
  fontDisplay: "swap",
} satisfies AtRule.FontFace;

export const fontFaces: AtRule.FontFace[] = [
  {
    ...inter,
    src: "url(@fontsource-variable/inter/files/inter-latin-wght-normal.woff2) format('woff2-variations')",
    unicodeRange: "U+0000-00FF,U+0131,U+0152-0153,...",
  },
  {
    ...inter,
    src: "url(@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2) format('woff2-variations')",
    unicodeRange: "U+0100-02BA,U+02BD-02C5,...",
  },
];
```

The admin app loads the latin and latin-ext files. Together they cover English and Western and Central European accented letters. Other alphabets render in the fallback font. Copy the exact `unicodeRange` values from the package's `index.css`.

### Using a font

Build each font stack from the declared family name, so the name is typed in one place:

```ts
const fontFamilies = {
  heading: `'${inter.fontFamily}', sans-serif`,
  body:    `'${inter.fontFamily}', sans-serif`,
};
```

Style objects then use `theme.fontFamilies.body` like any other token.

### Monospace font

The theme ships without a monospace font. `<pre>` and `<code>` use the browser's built-in monospace font until you add one. To add one, declare its files in `fontFaces` and add a `monospace` stack:

```ts
const fontFamilies = {
  heading: `'${inter.fontFamily}', sans-serif`,
  body:    `'${inter.fontFamily}', sans-serif`,
  monospace: `'${jetBrainsMono.fontFamily}', monospace`,
};
```

`base.ts` sets `fontFamily` on `pre` and `code` only when `fontFamilies.monospace` exists.

### What the engine does

1. The Vite plugin writes each `fontFaces` entry as an `@font-face` rule at the top of `css/generated.css`.
2. `generated.css` is imported through `main.css`, so Vite processes its `url(...)` paths. The plugin writes each `src` as declared. Vite resolves a package path such as `url(@fontsource-variable/inter/files/...)` and a project path through the `@` or `~` alias such as `url(@/fonts/my-font.woff2)`, copies each file into the build with a hashed name, and rewrites the URL. Vite serves a file in `public`, referenced as `url(/fonts/my-font.woff2)`, as is.
3. css-tree validates each descriptor value, the same as style values. A bad `font-weight` range such as `100-900`, a `src` with a typo such as `formt('woff2')`, or an unknown descriptor fails the build. So does a font face with no `fontFamily` or `src`. css-tree doesn't know `tech()` or unquoted `format(woff2)`, so quote the format and leave out `tech()`.
4. The build fails if the first name in a `fontFamilies` stack has no matching `fontFaces` entry and isn't a generic family (`serif`, `sans-serif`, `monospace`, `ui-monospace`, `system-ui`, ...). Names match without case. A quoted generic name such as `'sans-serif'` is a family name, so it needs an entry. A stack can't use `var()`, because the build can't read its first name.

The build doesn't check that a `src` file exists. Vite leaves a path it can't resolve unchanged and logs a warning.

Fontsource packages stay installed only as the source of the font files. Do not also import them in `App.tsx`, or the font is declared twice.

### The CSS being generated

A browser loads a custom font through an `@font-face` rule:

```css
@font-face {
  font-family: 'Inter Variable';
  font-style: normal;
  font-weight: 100 900;          /* variable font: every weight in one file */
  font-display: swap;            /* show fallback text until the font loads */
  src: url(./files/inter-latin-wght-normal.woff2) format('woff2-variations');
  unicode-range: U+0000-00FF, U+0131, ...;   /* only download for these characters */
}
```

Fontsource packages split a font into one file per alphabet (latin, latin-ext, cyrillic, greek, ...). The `unicode-range` descriptor tells the browser to download a file only when the page uses those characters. Each file needs its own `@font-face` rule.

## Ordering a pseudo-state

Style keys are standard CSS property names and selectors, so a new CSS property or pseudo-class needs no engine change. Write the key in a style object and the build emits its rules.

`pseudoSelectors` in `mappings.ts` sets the order of the pseudo-classes inside each group of [Layers](#layers). A rule whose highest-listed pseudo-class comes later in the list comes later in `generated.css`, so it wins a tie. The list has six groups:

1. **Structure**: `:root`, `:scope`, `:has()`, `:first-child`, `:last-child`, `:only-child`, `:first-of-type`, `:last-of-type`, `:only-of-type`, `:nth-child()`, `:nth-last-child()`, `:nth-of-type()`, `:nth-last-of-type()`.
2. **Links and location**: `:link`, `:any-link`, `:local-link`, `:target-within`, `:target`, `:visited`, `:dir()`, `:lang()`.
3. **Form and validation**: `:enabled`, `:optional`, `:read-write`, `:default`, `:autofill`, `:empty`, `:focus-within`, `:required`, `:read-only`, `:placeholder-shown`, `:in-range`, `:out-of-range`, `:checked`, `:indeterminate`, `:blank`, `:valid`, `:invalid`, `:user-valid`, `:user-invalid`. They come before the interaction states, so a hovered invalid field shows the hover style.
4. **Element and media state**: `:defined`, `:open`, `:popover-open`, `:modal`, `:fullscreen`, `:picture-in-picture`, `:paused`, `:playing`, `:current`, `:past`, `:future`.
5. **Interaction**, from weakest to strongest: `:hover`, `:focus`, `:focus-visible`, `:active`.
6. **Disabled**: `:disabled`. A disabled element still matches `:hover`, so it comes last.

A rule ranks by the highest-listed pseudo-class in its selector:

- `:is()` and `:where()` rank by their arguments, so `&:is(:hover, :focus-visible)` ranks as `:focus-visible`.
- `:not()` ranks first, whatever its argument, so `&:not(:disabled)` doesn't rank as `:disabled`.
- `:has()` and the other functional pseudo-classes take their own place in the list, whatever their argument.
- A pseudo-class that isn't in the list ranks first.
- A list key ranks like `:is()`, by its highest-listed item.

Add a pseudo-class to `pseudoSelectors`, or move one, only when it competes with another on the same element and needs to win a tie. The style object is the same whether or not the key is in the list:

```ts
export const fieldStyles = {
  color: colors.fieldTextColor,
  "&:hover": { ... },
  "&:checked": { outlineWidth: "2px" },
} satisfies StyleObject;
```

## Changing a winner

To make a rule win, make it more specific. Nest it in another condition, and not inside `:where()`, which adds no specificity. For example, to keep the focus style while a hovered field also has a focused child:

```ts
css({
  "&:hover": {
    outlineColor: colors.tertiaryFillColor,
    "&:has(:focus-visible)": { outlineColor: colors.primaryFillColor },
  },
})
```

`&:hover:has(:focus-visible)` has higher specificity than `&:hover`, so it wins wherever its rule is.

When two rules set the same property on one element with the same specificity and the same at-rules, the later rule wins. The engine decides which is later, in this order:

1. The groups in [Layers](#layers): plain, selector, pseudo-element, at-rule, starting-style.
2. The place in `pseudoSelectors` (see [Ordering a pseudo-state](#ordering-a-pseudo-state)).
3. The number of conditions, so a longer chain comes later. In practice two rules with the same specificity and a different number of conditions differ only by `:where()`.
4. Shorthands before the longhands they cover.
5. The selector text.

If you rely on steps 3 to 5, make the rule more specific instead. They keep the order stable from build to build, but they don't say which rule you meant to win.

## Class name format

```
{key}__{key}__{propertyKey}_{propertyValue}
```

A class name is the style's keys in the order you wrote them, joined by a double underscore, and then the property key and value, joined by a single underscore. A top-level property has no key part, such as `color_[red]`.

**Property key**

- Stays camelCase: `backgroundColor`, `outlineWidth`, `paddingInline`.

**Property value**

- If the value matches a theme token, it is replaced with the token name. Token path segments are joined with hyphens: `size-4`, `boxShadows-surface`. A color token uses its own name, such as `canvasBackgroundColor`, because `theme.colors` holds `var(--colors-canvasBackgroundColor)`. The lookup collapses each run of whitespace first, so a value with extra spaces still finds its token.
- If the value has no matching token, it is wrapped in square brackets: `[0.25rem_0.75rem]`. Each run of whitespace (spaces, tabs, or newlines) becomes one space, the ends are trimmed, and the result is encoded as below. The generated CSS uses the same cleaned-up value, so a value written across several lines in a template string gets a valid class name and a one-line declaration.
- A `firstThatWorks()` value is named by its call, the values joined by `, `: `minHeight_[firstThatWorks(100dvh,_100vh)]`. A plain string can't be the text `firstThatWorks(...)`, and the build fails if it is. So `fontFamily: "Inter, Arial"` makes `fontFamily_[Inter,_Arial]` and `fontFamily: firstThatWorks("Inter", "Arial")` makes `fontFamily_[firstThatWorks(Inter,_Arial)]`: one declaration and two declarations never share a class. A fallback that matches a theme token uses the token name, such as `minHeight_size-screenHeight`. See [Value fallbacks](#value-fallbacks).

**Keys**

- A selector key keeps its `&`: `&:hover__`, `&::placeholder__`, `&:checked::before__`, `&_>_li__`.
- An alias key keeps its `@`: `@md__`, `@reducedMotion__`.
- Selector keys written one inside another join into one part, the same as the flat key: `"&:hover": { "&:not(:disabled)": … }` and `"&:hover:not(:disabled)"` both make `&:hover:not(:disabled)__`. An alias between them starts a new part: `"&:hover": { "@md": … }` makes `&:hover__@md__`, and `"@md": { "&:hover": … }` makes `@md__&:hover__`.

**Encoding**

The encoding is lossless, so two different styles never make the same class name:

- `\` becomes `\\`, then `_` becomes `\_`: `fontFamily: "my_font"` makes `fontFamily_[my\_font]`.
- Whitespace outside quotes becomes `_`: `padding: "0.25rem   0.75rem"` makes `padding_[0.25rem_0.75rem]`.
- Inside quotes, each space becomes `_`, so the spaces are kept: `content: '"a  b"'` makes `content_["a__b"]`. Any other whitespace character inside quotes, such as a tab, fails the build. Write it as a CSS escape, such as `"\9 "` for a tab.

The build also fails if two different rules would still get the same class name, and names both.

`&`, `:`, `@`, `(`, `[` and the like are valid in an HTML `class` attribute. In the generated CSS the engine escapes them with a backslash, so the selector for `&:hover__outlineWidth_[4px]` is `.\&\:hover__outlineWidth_\[4px\]:hover`: the escaped `\&`, `\:`, `\[` and `\]` are part of the class name, and the plain `:hover` at the end is the pseudo-class. If your own JavaScript looks up one of these classes with `querySelector`, escape it with `CSS.escape()` first.

Examples from the project:

| Style object property | Class name |
| --------------------- | ---------- |
| `backgroundColor: colors.canvasBackgroundColor` | `backgroundColor_canvasBackgroundColor` |
| `outlineWidth: theme.sizes[0]` | `outlineWidth_size-0` |
| `borderRadius: theme.borders.borderRadius` | `borderRadius_borders-borderRadius` |
| `boxShadow: theme.boxShadows.surface` | `boxShadow_boxShadows-surface` |
| `paddingBlock: theme.sizes[1], paddingInline: theme.sizes[3]` | `paddingBlock_size-1 paddingInline_size-3` |
| `paddingTop: sizes[1], paddingLeft: sizes[3]` | `paddingTop_size-1 paddingLeft_size-3` |
| `` padding: `${theme.sizes[1]} ${theme.sizes[3]}` `` | `padding_[0.25rem_0.75rem]` |
| `"&:hover": { outlineWidth: "1px" }` | `&:hover__outlineWidth_borders-borderWidth` |
| `"&:focus-visible": { backgroundColor: "transparent" }` | `&:focus-visible__backgroundColor_[transparent]` |
| `"@md": { paddingInline: sizes[6] }` | `@md__paddingInline_size-6` |
| `minHeight: firstThatWorks("100dvh", "100vh")` | `minHeight_[firstThatWorks(100dvh,_100vh)]` |
| `"label:hover &": { boxShadow: theme.boxShadows.surface }` | `label:hover_&__boxShadow_boxShadows-surface` |

*NOTE: The `tokenMap` uses first-write-wins, so `"1px"` enters the map via `borders.borderWidth` before `outlines.outlineWidth` is processed. Writing `outlineWidth: "1px"` and `outlineWidth: theme.outlines.outlineWidth` both produce `outlineWidth_borders-borderWidth` — same value, same class name.* 

### Two ways that class names are generated

There are two ways that class names are generated:

1. `{propertyKey}_{propertyValueRawString}`
2. `{propertyKey}_{propertyValueThemeToken}`

To illustrate when each of these versions is generated, let's say that you want to use an `image-set()` to style a hero image. You can do that in two different ways:

1. Define the `image-set()` directly in the `css()` function (or define it higher up in the component and reference it in the `css()` function):

```jsx
// Define `image-set()` directly in `css()`
<div
  class={css({
    backgroundImage: `image-set(
      url("@/assets/images/hero.avif") type("image/avif"),
      url("@/assets/images/hero.webp") type("image/webp"),
      url("@/assets/images/hero.jpg") type("image/jpeg")
    )`,
  })}
>
```

```jsx
// Define `image-set()` higher up in the component and reference it in `css()`
const heroImage = `image-set(
  url("@/assets/images/hero.avif") type("image/avif"),
  url("@/assets/images/hero.webp") type("image/webp"),
  url("@/assets/images/hero.jpg") type("image/jpeg")
)`;

<div
  class={css({
    backgroundImage: heroImage,
  })}
>
```

This will generate a class name in the `generated.css` file that is based on the raw property value string and that is difficult to read:

```css
.backgroundImage_\[image-set\(_url\(\"\@\/assets\/images\/hero\.avif\"\)_type\(\"image\/avif\"\)\,_url\(\"\@\/assets\/images\/hero\.webp\"\)_type\(\"image\/webp\"\)\,_url\(\"\@\/assets\/images\/hero\.jpg\"\)_type\(\"image\/jpeg\"\)_\)\] {
  background-image: -webkit-image-set(url("/src/assets/images/hero.avif") 1x type("image/avif"), url("/src/assets/images/hero.webp") 1x type("image/webp"), url("/src/assets/images/hero.jpg") 1x type("image/jpeg"));
  background-image: image-set("/src/assets/images/hero.avif" 1x type("image/avif"), "/src/assets/images/hero.webp" 1x type("image/webp"), "/src/assets/images/hero.jpg" 1x type("image/jpeg"));
}
```

You can see this by opening DeveloperTools, clicking the "Sources" tab, then clicking the `(index)` file and searching for the class name.

2. Define the `image-set()` in the `theme.ts` file and reference it in the `css()` function:

```ts
// theme.ts
const images = {
  heroImageSet: `image-set(
    url("@/assets/images/hero.avif") type("image/avif"),
    url("@/assets/images/hero.webp") type("image/webp"),
    url("@/assets/images/hero.jpg") type("image/jpeg")
  )`,
};
```

```jsx
<div
  class={css({    
    backgroundImage: theme.images.heroImageSet,
  })}
>
```

This will generate a class name in the `generated.css` file that is based on the theme token that is referenced in the `theme.ts` file and that is easy to read:

```css
.backgroundImage_images-heroImageSet {
  background-image: -webkit-image-set(url("/src/assets/images/hero.avif") 1x type("image/avif"), url("/src/assets/images/hero.webp") 1x type("image/webp"), url("/src/assets/images/hero.jpg") 1x type("image/jpeg"));
  background-image: image-set("/src/assets/images/hero.avif" 1x type("image/avif"), "/src/assets/images/hero.webp" 1x type("image/webp"), "/src/assets/images/hero.jpg" 1x type("image/jpeg"));
}
```

Both class name options will work, but it might be easier to inspect classes if you define them as a token in the `theme.ts` file and then reference them in the `css()` function.
