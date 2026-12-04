// @vitest-environment node
// The repo root is the published package. Its engine and Vite plugin stay framework-neutral, so Solid must never be a
// dependency of any kind here. The master components need Solid for their tests, which run in the playground package
// (once it is ported), so the playground brings Solid as its own dev dependency.
import { describe, expect, it } from "vitest";
import packageJson from "../package.json";

type Manifest = Record<string, unknown> & {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  bin?: Record<string, string>;
  publishConfig?: { bin?: Record<string, string> };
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

  // Nothing is published until backops-solidjs#86.
  it("stays private", () => {
    expect(manifest.private).toBe(true);
  });

  // `dsngn` replaces the `design-engine` bin, with no alias. `fanny-pack` stays until dsngn has the component
  // targets (backops-solidjs#133).
  it("has the dsngn CLI and no design-engine bin, as source in the workspace and compiled when published", () => {
    expect(manifest.bin).toEqual({
      "dsngn": "./bin/dsngn.js",
      "fanny-pack": "./bin/fanny-pack.js",
    });
    expect(manifest.publishConfig?.bin).toEqual({
      "dsngn": "./dist/cli.js",
      "fanny-pack": "./dist/fanny-pack/cli.js",
    });
  });

  it("publishes the engine, the templates, the master components without their tests, and the registry", () => {
    expect(manifest.files).toEqual([
      "dist",
      "templates",
      "!templates/css/generated.css",
      "components",
      "!components/**/*.test.*",
      "registry.json",
    ]);
  });
});
