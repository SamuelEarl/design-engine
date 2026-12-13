---
"@thega/design-engine": minor
---

**Breaking:** `design-engine.config.ts` is now required, and its three fields have no defaults. The new `dsngn init` command writes it.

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
