# Agent Guide

This repo is `@thega/design-engine`: an atomic CSS engine, its Vite plugin, the templates an app copies, the Design Engine Components (copy-paste Solid components) and the `dsngn` CLI that copies them. The repo root is the published package. See [README.md](README.md) for how an app uses it, and [docs/DESIGN_ENGINE_COMPONENTS.md](docs/DESIGN_ENGINE_COMPONENTS.md) for the components.

## Layout

- `src/`: the engine, the Vite plugin and the CLI. Framework-neutral: nothing in `src/` may import Solid.
  - `index.ts` is the browser entry point (`@thega/design-engine`), and `vite-plugin.ts` is `@thega/design-engine/vite`.
  - `dsngn.ts` is the `dsngn` CLI, and `cli.ts` runs it. `unified-diff.ts` prints `dsngn diff`'s output.
  - The README's [Files](README.md#files) section lists every file.
- `bin/dsngn.js`: the `dsngn` command in this repo. It runs `src/cli.ts` through `tsx`, so it needs no build. The published package runs `dist/cli.js` instead (`publishConfig.bin`).
- `templates/`: the master copy of the files `dsngn copy templates` copies into an app: `index.ts`, `css/` and `styles/`.
- `components/`: the master copy of the Design Engine Components, one folder per component, plus shared files (`types.ts`, `utils.ts`). Each folder has its docs (such as `BUTTONS.md`) and its tests. These are **Solid 2** components.
- `registry.json`: what `dsngn copy` and `dsngn diff` copy and compare for each component: its files, the components it needs, the npm packages it imports and its shared files. `test/registry.test.ts` checks it against `components/`.
- `playground/`: `@thega/design-engine-playground`, a private workspace package. It shows every component on one page, using the master `components/` and `templates/` in place through its `@/components` and `@/design-engine` aliases. It brings Solid as its own dev dependency, so Solid never becomes a dependency of the published package.
- `test/`: package-level tests (`package.test.ts`, `registry.test.ts`, `dsngn-placeholder.test.ts`) and `test/app`, a fixture app for the Vite plugin tests.
- `scripts/test-pack.mjs`: the `test:pack` script.
- `.changeset/`: the Changesets config and the changesets waiting for the next release. `CHANGELOG.md` is what Changesets writes from them.
- `eslint.config.mjs`: the ESLint rules for the whole repo, formatting included (`@stylistic`).
- `.github/workflows/`: `ci.yml` runs every check on pull requests and on pushes to `main` and `dev`; `release.yml` opens the Version Packages PR and publishes to npm through trusted publishing.
- `placeholder/dsngn/`: the `dsngn` placeholder package on npm. It is outside the workspace and published by hand, never by the release workflow.
- `CONTRIBUTING.md`: changesets, the release checklist, the release flow and the one-time npm setup. `LICENSE`: MIT.
- `.claude/hooks/release-reminder.mjs`: a Claude Code hook (`.claude/settings.json`). After a Bash command closes an issue with `gh issue close`, as `/qa` does, it shows the release reminder.
- `docs/`: the components doc, the ADRs (`docs/adr/`) and the feature requests. The audit and feature-request records moved here from backops, and their paths and issue numbers refer to backops. Don't rewrite them.

## Words

- **The master copy**: the files in `templates/` and `components/`. **The app's copy**: what `dsngn copy` wrote into an app. The app owns its copy, and the package never rewrites it.
- **Design Engine Components**: the components' only name. The audit records in `docs/feature-requests/design-engine-audit/` use an older one; their provenance note explains it.

## Commands

pnpm is the package manager (`packageManager` in `package.json`). In docs and CLI messages, give the pnpm command first and the npm one only as an alternative.

Lint and format the whole repo (the engine, `components/`, `templates/` and the playground) from the root, with the rules in `eslint.config.mjs`:

```sh
pnpm lint:check  # eslint .
pnpm lint:fix    # eslint . --fix
```

At the root (the engine, the CLI and the registry, not the components):

```sh
pnpm install
pnpm typecheck   # tsc --noEmit
pnpm test:unit   # vitest: src/**/*.test.ts and test/*.test.ts
pnpm build       # compiles src/ into dist/
pnpm test:pack   # packs the .tgz, checks its contents, installs it into a temporary app outside the workspace, builds it and runs the dsngn commands, then builds an app linked to this repo with no Vite flag
```

The components and the playground:

```sh
pnpm --filter ./playground dev        # the playground page, on port 4200 (or: make dev)
pnpm --filter ./playground test:unit  # the playground's and the components' tests
pnpm --filter ./playground typecheck  # the playground, the components and the templates
pnpm --filter ./playground build && pnpm --filter ./playground preview  # the built, server-rendered page, on port 5200
```

Run `dsngn` from this repo against an app, from the app's folder:

```sh
node <path-to-design-engine>/bin/dsngn.js diff components
```

Run single test files while working, and every suite above once at the end. When a change touches the package's contents (`files`, `exports`, `bin`, `templates/`, `components/`, `registry.json`), run `pnpm test:pack` too: in the workspace the package is linked as source, so only `test:pack` sees what npm users get.

## Rules

- `src/` stays framework-neutral. The root `package.json` never lists Solid. The playground's Solid packages are hoisted to the root `node_modules` (`publicHoistPattern` in `pnpm-workspace.yaml`), so the root typecheck won't catch a `src/` file that imports Solid by mistake. `test:pack` will.
- When a component gains a file, imports another component or a shared file, or imports a new npm package, update `registry.json`.
- `templates` and `components` are reserved target names: no component folder may use either.
- `dsngn` error messages start with `dsngn:`, say what went wrong and give the exact `pnpm exec dsngn ...` command to run next.
- A change to what npm users get (`src/`, `templates/`, `components/`, `registry.json`, or `package.json`'s `exports`, `bin`, `files` or dependencies) needs a changeset: `pnpm changeset`. While the version is 0.x, a breaking change is a minor bump and its entry starts with **Breaking:**; anything else is a patch. See [CONTRIBUTING.md](CONTRIBUTING.md#changesets).
- A changeset for a change to `templates/` or `components/` gives the snippet an app pastes into its copy, and the `pnpm exec dsngn diff ...` command that shows the difference. An app owns its copy, so the changelog is the only way it learns of the change.
- The root package is published and must never be private; the playground must stay private. `test/package.test.ts` guards both, and the release workflow's shape.
- Never add an npm token to the release workflow: it publishes through trusted publishing, and only its publish job has `id-token: write`.
- `pnpm-workspace.yaml` excludes `@solidjs/testing-library` from `minimumReleaseAge` because it is still a prerelease. Remove the entry when it ships a stable release. The other Solid packages are stable and get no exception.

## Solid.js: ALWAYS read docs before answering questions or coding

The components and the playground use Solid 2. Before any Solid.js questions or work, find and read the relevant docs on the [SolidJS Documentation](https://docs.solidjs.com/llms.txt) page. Your training data is outdated — the online docs are the source of truth.

## Trying a change in an app: never commit the `link:` override

To try an unreleased change in an app that installs `@thega/design-engine` from npm, link the app to this clone from the app's folder, as the README's [Trying an unreleased change in an app](README.md#trying-an-unreleased-change-in-an-app) section shows:

```sh
cd apps/backoffice-frontend
pnpm link ../../../design-engine
```

With pnpm 10, `pnpm link <dir>` writes a `link:` override into the workspace root's `pnpm-workspace.yaml`, a `link:` dependency into the root `package.json`, and both into `pnpm-lock.yaml`. **Never commit them.** The `link:` path exists only on one machine.

`pnpm unlink` doesn't undo it on pnpm 10 (it prints `Nothing to unlink`). In the workspace root, restore the three files and reinstall:

```sh
git checkout -- pnpm-workspace.yaml package.json pnpm-lock.yaml
pnpm install
```

Before committing in that workspace, check that none of the three files mentions `link:`.

## Agent skills

### Issue tracker

Issues and PRDs live in GitHub Issues on SamuelEarl/design-engine, tracked on the "Design Engine" project board (#14). See `docs/agents/ISSUE_TRACKER.md`.

### Labels

Labels and column mappings are in `docs/agents/KANBAN_BOARD.md`. Status labels (prefix `status:`) drive column placement; category labels (prefix `category:`) classify issues.

### Domain docs

Single-context: one `CONTEXT.md` and `docs/adr/` at the repo root. See `docs/agents/DOMAIN.md`.
