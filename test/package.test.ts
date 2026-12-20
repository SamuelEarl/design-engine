// @vitest-environment node
// The repo root is the published package. Its engine and Vite plugin stay framework-neutral, so Solid must never be a
// dependency of any kind here. The master components need Solid for their tests, which run in the playground package,
// so the playground brings Solid as its own dev dependency.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import packageJson from "../package.json";

const root = join(import.meta.dirname, "..");
const readJson = (path: string) => JSON.parse(readFileSync(join(root, path), "utf-8")) as Record<string, unknown>;

type Manifest = Record<string, unknown> & {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  bin?: Record<string, string>;
  publishConfig?: { bin?: Record<string, string> };
  scripts?: Record<string, string>;
  packageManager: string;
};
const manifest = packageJson as Manifest;

const isSolid = (name: string) => name === "solid-js" || name.startsWith("@solidjs/");

describe("package.json", () => {
  it("has only the engine's runtime dependencies", () => {
    expect(Object.keys(manifest.dependencies ?? {}).sort()).toEqual(["css-tree", "csstype", "mdn-data"]);
  });

  it("has typescript and vite as its only peer dependencies", () => {
    expect(Object.keys(manifest.peerDependencies ?? {}).sort()).toEqual(["typescript", "vite"]);
  });

  it.each(["dependencies", "peerDependencies", "devDependencies", "optionalDependencies"] as const)(
    "has no Solid package in %s",
    (field) => {
      expect(Object.keys(manifest[field] ?? {}).filter(isSolid)).toEqual([]);
    },
  );

  // The release guard: the package is published to npm, so it must never go back to private.
  it("is not private", () => {
    expect(manifest.private).toBeUndefined();
  });

  it("is published publicly, under the MIT license, from this repository", () => {
    expect(manifest.license).toBe("MIT");
    expect(manifest.publishConfig).toMatchObject({ access: "public" });
    // npm's provenance statement needs the repository to match the repository the release workflow runs in.
    expect(manifest.repository).toEqual({
      type: "git",
      url: "git+https://github.com/SamuelEarl/design-engine.git",
    });
  });

  it("releases through Changesets", () => {
    expect(manifest.scripts).toMatchObject({ changeset: "changeset" });
    // The release workflow packs and publishes with the Changesets actions: no script runs `changeset publish`.
    expect(manifest.scripts).not.toHaveProperty("release");
  });

  // Changesets publishes with `pnpm publish <tgz> --no-git-checks`, and pnpm hands the tarball to `npm publish`.
  // pnpm before 10.20 passes its own flags on to npm too, and npm 12 refuses `--no-git-checks`.
  it("pins a pnpm that keeps its own flags away from npm publish", () => {
    const match = /^pnpm@(\d+)\.(\d+)\.\d+$/.exec(manifest.packageManager);
    expect(match, `packageManager is ${manifest.packageManager}`).not.toBeNull();
    const [major, minor] = [Number(match![1]), Number(match![2])];
    expect(
      major > 10 || (major === 10 && minor >= 20),
      `packageManager is ${manifest.packageManager}: it needs pnpm 10.20 or later, or pnpm passes --no-git-checks on to npm publish`,
    ).toBe(true);
  });

  // `dsngn` is the only bin, with no alias.
  it("has only the dsngn CLI, as source in the workspace and compiled when published", () => {
    expect(manifest.bin).toEqual({ dsngn: "./bin/dsngn.js" });
    expect(manifest.publishConfig?.bin).toEqual({ dsngn: "./dist/cli.js" });
  });

  it("publishes the engine, the templates, the master components without their tests, the registry and the changelog", () => {
    expect(manifest.files).toEqual([
      "dist",
      // tsc writes a virtual-module.js with no code beside virtual-module.d.ts; only the types are needed.
      "!dist/virtual-module.js",
      "templates",
      "!templates/css/generated.css",
      "components",
      // The playground's barrel. `dsngn copy` writes each app its own.
      "!components/index.tsx",
      "!components/**/*.test.*",
      "!components/**/*.test-d.*",
      "registry.json",
      "CHANGELOG.md",
    ]);
  });
});

describe("LICENSE", () => {
  it("is the MIT license", () => {
    expect(readFileSync(join(root, "LICENSE"), "utf-8")).toMatch(/^MIT License/);
  });
});

// The release guard: the playground is a private workspace package and is never published.
describe("the playground", () => {
  it("stays private", () => {
    expect(readJson("playground/package.json").private).toBe(true);
  });
});

describe("the Changesets config", () => {
  it("publishes publicly from main and leaves the private playground alone", () => {
    expect(readJson(".changeset/config.json")).toMatchObject({
      access: "public",
      baseBranch: "main",
      privatePackages: { version: false, tag: false },
    });
  });
});

// Changesets reads its packages from the pnpm-workspace.yaml globs, and leaves the workspace root out unless a glob
// matches it. The root is the published package, so "." must stay in the list.
describe("pnpm-workspace.yaml", () => {
  it("lists the root as a workspace package, so Changesets sees @thega/design-engine", () => {
    const yaml = readFileSync(join(root, "pnpm-workspace.yaml"), "utf-8");
    const packages = /^packages:\n((?:  - .+\n)+)/m.exec(yaml)?.[1] ?? "";
    expect(packages.split("\n").filter(Boolean).map((line) => line.replace(/^  - /, "").replace(/^["']|["']$/g, "")))
      .toEqual([".", "playground"]);
  });
});

// The release guard for .github/workflows/release.yml. Read as text: each job is the block under `jobs:` that starts
// at its two-space-indented name.
describe("the release workflow", () => {
  const workflow = readFileSync(join(root, ".github/workflows/release.yml"), "utf-8");
  const jobs = Object.fromEntries(
    workflow
      .slice(workflow.indexOf("\njobs:\n"))
      .split(/\n(?=  [\w-]+:\n)/)
      .slice(1)
      .map((block) => [/^  ([\w-]+):/.exec(block)![1], block]),
  );

  it("has the select-mode, version, pack and publish jobs", () => {
    expect(Object.keys(jobs)).toEqual(["select-mode", "version", "pack", "publish"]);
  });

  it("runs test:pack before it packs the tarball to publish", () => {
    const testPack = jobs.pack.indexOf("run: pnpm test:pack");
    expect(testPack).toBeGreaterThan(-1);
    expect(testPack).toBeLessThan(jobs.pack.indexOf("uses: changesets/action/pack@"));
  });

  it("publishes through trusted publishing: only the publish job can request an OIDC token, and no npm token is used", () => {
    expect(workflow).toMatch(/^permissions: \{\}$/m);
    for (const [name, block] of Object.entries(jobs)) {
      expect(block.includes("id-token: write"), name).toBe(name === "publish");
    }
    expect(workflow).not.toMatch(/NPM_TOKEN|NODE_AUTH_TOKEN|registry-url/);
    expect(jobs.publish).toMatch(/NPM_CONFIG_PROVENANCE: true/);
  });

  // In a shallow clone, `changeset version` fetches more history to date the changesets, and that fetch has no
  // credentials (persist-credentials: false), so the version job fails before it opens the Version Packages PR.
  it("checks out the full history in the version job", () => {
    expect(jobs.version).toContain("fetch-depth: 0");
  });

  // The publish job can request an OIDC token, so no dependency's install script may run in it.
  it("installs without install scripts in the publish job", () => {
    expect(jobs.publish).toContain("run: pnpm install --frozen-lockfile --ignore-scripts");
  });

  it("pins every action to a commit SHA", () => {
    const uses = [...workflow.matchAll(/uses: (\S+)/g)].map((match) => match[1]);
    expect(uses.length).toBeGreaterThan(0);
    for (const action of uses) expect(action).toMatch(/@[0-9a-f]{40}$/);
  });
});
