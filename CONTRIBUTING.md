# Contributing

This repo is `@thega/design-engine`. The repo root is the published package. [README.md](README.md) explains how an app uses it, and [AGENTS.md](AGENTS.md) describes the layout, the commands and the rules for changing it.

## Release checklist

**With each change** to what npm users get (`src/`, `templates/`, `components/`, `registry.json`, or `package.json`'s `exports`, `bin`, `files` or dependencies):

- [ ] Run `pnpm changeset` and commit the file it writes with the change. See [Changesets](#changesets).

**To release:**

1. [ ] Merge `dev` into `main` and push: `git switch main && git merge --ff-only dev && git push`. If `--ff-only` stops, `main` has a commit `dev` lacks: merge `main` into `dev` first.
2. [ ] Wait for the release workflow to open the **Version Packages** pull request (branch `changeset-release/main`). Check its version bump and `CHANGELOG.md` entry.
3. [ ] Merge it: on GitHub, or `git switch main && git pull && git merge origin/changeset-release/main && git push`. That push publishes the new version to npm.
4. [ ] Check the Release run passed (`gh run watch`) and the version is on npm (`npm view @thega/design-engine version`).
5. [ ] Merge `main` back into `dev`: `git switch dev && git merge main && git push`.

[Releases](#releases) explains each step.

## Setup

pnpm is the package manager, at the version in `package.json`'s `packageManager` field (`corepack enable` installs it). Use Node 22.18 or later: `@changesets/cli` needs 22.11, so `pnpm changeset` won't run on Node 20, and `pnpm test:pack` needs 22.18 to build an app linked to the repo. Node 24 matches CI.

```sh
pnpm install
```

## Checks

CI (`.github/workflows/ci.yml`) runs these on every pull request and every push to `main` and `dev`. Run them before you open a pull request:

```sh
pnpm lint:check
pnpm typecheck
pnpm test:unit
pnpm --filter ./playground typecheck
pnpm --filter ./playground test:unit
pnpm test:pack
```

`pnpm lint:check` runs ESLint on the whole repo: the engine, the master components and templates, and the playground. The rules are in `eslint.config.mjs`. The `@stylistic` plugin does the formatting too, so there's no Prettier. `pnpm lint:fix` fixes whatever ESLint can fix by itself. `make lint-check` and `make lint-fix` run the same two scripts.

`make typecheck` and `make test-unit` run the root's script and then the playground's, `make test-pack` runs `pnpm test:pack`, and `make build` runs `pnpm build`.

`pnpm test:unit` includes the release guards in `test/package.test.ts`: the root package must not be private, the playground must stay private, and the release workflow must test the package before it publishes and publish without an npm token.

## Playground

The playground shows every Design Engine Component on one page, at http://localhost:4200:

```sh
pnpm --filter ./playground dev
```

Or `make dev`. `make kill` stops whatever is listening on port 4200, and `make kill 5200` stops whatever is listening on port 5200. To see the built, server-rendered page at http://localhost:5200, run `pnpm --filter ./playground build && pnpm --filter ./playground preview`, or `make preview`.

## Branches

Work on a branch off `dev` and open the pull request into `dev`. `main` is the release branch: a push to `main` runs the release workflow. To release, open a pull request from `dev` into `main` and merge it; the changesets it carries start the release below.

## Changesets

Every pull request that changes what npm users get needs a changeset: `src/`, `templates/`, `components/`, `registry.json`, or `package.json`'s `exports`, `bin`, `files` or dependencies. A change to the docs, the tests, the playground or CI doesn't need one.

```sh
pnpm changeset
```

Pick `@thega/design-engine` and the bump, then write the entry. It goes into `CHANGELOG.md` word for word. While the version is 0.x:

- **minor** (0.1.0 → 0.2.0): a breaking change. Start the entry with **Breaking:**.
- **patch** (0.1.0 → 0.1.1): anything else, such as a new feature or a fix.

Commit the new `.changeset/*.md` file with the change.

### Template and component changes

An app owns its copy of the templates and components, and the package never rewrites it. So when a file in `templates/` or `components/` changes, the changeset has to tell the app how to make the same change in its copy:

1. Say what changed and whether it breaks an app that doesn't make the change.
2. Give the snippet to paste, with the file it goes in, as it is in the master copy.
3. Point to the command that shows the difference in the app's copy: `pnpm exec dsngn diff templates`, `pnpm exec dsngn diff <component>` or `pnpm exec dsngn diff components` (with npm: `npx dsngn diff …`).

The 0.1.0 entry in `CHANGELOG.md` shows the format.

## Releases

Releases run in `.github/workflows/release.yml`, on every push to `main`:

1. When `main` has changesets, the workflow opens a **Version Packages** pull request into `main` (or updates the open one). It bumps the version in `package.json`, writes `CHANGELOG.md` and deletes the changesets.
2. Merge the Version Packages PR. The workflow sees a version that isn't on npm yet, runs `pnpm test:pack`, packs the tarball and publishes it to npm through [trusted publishing](https://docs.npmjs.com/trusted-publishers): no npm token, with provenance. Then it pushes the `@thega/design-engine@<version>` tag and creates the GitHub release.
3. Merge `main` back into `dev`.

Only the publish job can request the OIDC token npm needs. The playground is private, so Changesets never versions or publishes it.

CI doesn't run on the Version Packages PR: GitHub runs no workflows for a pull request that a workflow's own token opens. That PR only changes the version, `CHANGELOG.md` and `.changeset/`, and the release workflow runs `pnpm test:pack` again before it publishes.

### The `dsngn` placeholder

`placeholder/dsngn/` is the `dsngn` package on npm. It holds the name, so `npx dsngn` in an app without `@thega/design-engine` prints how to install it instead of running someone else's package. It sits outside the workspace, so the release workflow never publishes it. To change it, bump its version and publish it by hand from a clean `main`:

```sh
cd placeholder/dsngn
pnpm publish
```

(with npm: `npm publish`). pnpm refuses to publish from another branch or with uncommitted changes. Add `--no-git-checks` only when that is on purpose, as in the first publish under [One-time setup](#one-time-setup).

### One-time setup

A maintainer does this once, before the first release:

1. Create the free npm organization `thega` on npmjs.com, so the `@thega` scope exists, then log in with `pnpm login` (with npm: `npm login`).
2. Publish 0.1.0 by hand. npm can only add a trusted publisher to a package that exists, so the release workflow can't publish the first version. Wait until the pull request that carries 0.1.0 is approved and nothing more will change, so the 0.1.0 on npm matches what lands on `main`. Then publish from that branch (it isn't `main`, hence `--no-git-checks`):

   ```sh
   pnpm install
   pnpm test:pack
   pnpm publish --access public --no-git-checks
   ```

3. Publish the placeholder from the same branch: `cd placeholder/dsngn && pnpm publish --no-git-checks` (with npm: `npm publish`).
4. On npmjs.com, open `@thega/design-engine` → Settings → Trusted publishing, and add a GitHub Actions publisher: owner `SamuelEarl`, repository `design-engine`, workflow `release.yml`. Then, under Publishing access, choose "Require two-factor authentication and disallow tokens".
5. In the repo's Settings → Actions → General, "Allow GitHub Actions to create and approve pull requests" must be on, so the workflow can open the Version Packages PR.
6. Merge the branch into `dev`, then open a pull request from `dev` into `main` and merge it, as in [Branches](#branches). The release workflow finds 0.1.0 already on npm and has nothing to publish.
