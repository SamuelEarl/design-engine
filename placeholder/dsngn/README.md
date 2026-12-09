# dsngn

This package is a placeholder. The `dsngn` CLI comes with [`@thega/design-engine`](https://www.npmjs.com/package/@thega/design-engine).

Install that package in your app, then run `dsngn` from the app root:

```sh
pnpm add @thega/design-engine
pnpm exec dsngn copy templates
```

With npm: `npm install @thega/design-engine`, then `npx dsngn copy templates`.

Once `@thega/design-engine` is installed, `pnpm exec dsngn` and `npx dsngn` run the `dsngn` that comes with it. In an app without it, `npx dsngn` downloads this package, which prints these steps and exits with an error.

This package holds the `dsngn` name on npm, so `npx dsngn` never runs someone else's package. Its source is in [`placeholder/dsngn`](https://github.com/SamuelEarl/design-engine/tree/main/placeholder/dsngn) in the Design Engine repository. It is published by hand, not by the release workflow.
