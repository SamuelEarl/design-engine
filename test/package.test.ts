// @vitest-environment node
// The npm package is a copy tool: the CLI plus a snapshot of the master copy. Apps must never import from it, so it
// has no entry point a bundler or Node could resolve.
import { describe, expect, it } from "vitest";
import packageJson from "../package.json";

type Manifest = Record<string, unknown> & { publishConfig?: Record<string, unknown> };
const manifest = packageJson as Manifest;

describe("package.json", () => {
  it.each(["main", "module", "browser", "types", "typings"])("has no %s, in the workspace or when published", (field) => {
    expect(manifest).not.toHaveProperty(field);
    expect(manifest.publishConfig).not.toHaveProperty(field);
  });

  // Without an exports field, a deep import such as "@thega/fanny-pack-ui/src/components/buttons/Button.tsx" would
  // still resolve. An empty exports map blocks every import of the package.
  it("blocks every import with an empty exports map", () => {
    expect(manifest.exports).toEqual({});
    expect(manifest.publishConfig).not.toHaveProperty("exports");
  });

  it("publishes only the compiled CLI, the master copy's components without their tests, and registry.json", () => {
    expect(manifest.files).toEqual(["cli/dist", "src/components", "!src/components/**/*.test.*", "registry.json"]);
    expect(manifest.publishConfig?.bin).toEqual({ "fanny-pack": "./cli/dist/cli.js" });
  });
});
