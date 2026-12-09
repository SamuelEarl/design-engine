// @vitest-environment node
// `dsngn` on npm is a placeholder that holds the name, so `npx dsngn` in an app without @thega/design-engine never
// downloads and runs someone else's package. It says to install @thega/design-engine first, and exits with an error.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const placeholderDir = join(import.meta.dirname, "..", "placeholder", "dsngn");
const manifest = JSON.parse(readFileSync(join(placeholderDir, "package.json"), "utf-8")) as Record<string, unknown>;

describe("the dsngn placeholder package", () => {
  it("is the public dsngn package, with one dsngn bin and nothing to install", () => {
    expect(manifest.name).toBe("dsngn");
    expect(manifest.private).toBeUndefined();
    expect(manifest.license).toBe("MIT");
    expect(manifest.bin).toEqual({ dsngn: "./index.js" });
    expect(manifest.dependencies).toBeUndefined();
    expect(manifest.repository).toEqual({
      type: "git",
      url: "git+https://github.com/SamuelEarl/design-engine.git",
      directory: "placeholder/dsngn",
    });
  });

  it("says to install @thega/design-engine first, then run dsngn, and exits with an error", () => {
    const result = spawnSync(process.execPath, [join(placeholderDir, "index.js"), "copy", "templates"], {
      encoding: "utf-8",
    });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("@thega/design-engine");
    expect(result.stderr).toContain("pnpm add @thega/design-engine");
    expect(result.stderr).toContain("npm install @thega/design-engine");
    expect(result.stderr).toContain("pnpm exec dsngn copy templates");
    expect(result.stderr).toContain("npx dsngn copy templates");
  });

  it("quotes an argument with whitespace in the commands it suggests", () => {
    const result = spawnSync(process.execPath, [join(placeholderDir, "index.js"), "diff", "my file", "it's"], {
      encoding: "utf-8",
    });

    expect(result.stderr).toContain(`pnpm exec dsngn diff 'my file' 'it'\\''s'`);
  });

  it("repeats the arguments it was given in the commands it suggests, or suggests --help without any", () => {
    const result = spawnSync(process.execPath, [join(placeholderDir, "index.js")], { encoding: "utf-8" });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("pnpm exec dsngn --help");
    expect(result.stderr).toContain("npx dsngn --help");
  });
});
